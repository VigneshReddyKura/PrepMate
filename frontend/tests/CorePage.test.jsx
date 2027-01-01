import { beforeEach,afterEach,expect,test,vi } from 'vitest'
import { cleanup,fireEvent,render,screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import CorePage from '../src/pages/CorePage'
import { accuracy, coreKey, dailyQuestions, readQuiz, sample } from '../src/core'
import { clearMyDrafts } from '../src/studentSession'

const tokenFor=sub=>'a.'+btoa(JSON.stringify({sub}))+'.b'
const token=tokenFor('alice')
const questions=Array.from({length:10},(_,i)=>({
  id:'q'+i,topic:'t'+(i%5),difficulty:i<5?'Foundation':'Challenge',concept:'Concept '+i,
  prompt:'Prompt '+i,options:['Alpha','Beta','Gamma','Delta']
}))
const bank=Object.fromEntries(questions.map(q=>[q.id,q]))
const topics=Object.fromEntries(questions.map(q=>[q.topic,'Topic '+q.topic]))
const mount=(path='/core')=>render(<MemoryRouter initialEntries={[path]}><CorePage/></MemoryRouter>)
const click=name=>fireEvent.click(screen.getByRole('button',{name}))
let submissions,history,fail,learning
beforeEach(()=>{
  localStorage.setItem('access_token',token)
  learning=undefined
  submissions=[]
  history=[]
  fail=false
  vi.stubGlobal('fetch',vi.fn(async(url,options)=>{
    const path=new URL(url).pathname
    const response=data=>new Response(JSON.stringify({success:true,...data}))
    if(path==='/core')return response({questions,topics,version:1,limit:100,history,learning})
    if(path.startsWith('/core/reference/'))return response({answer:0,explanation:'Reference text'})
    if(path==='/core/attempts'){
      const body=JSON.parse(options.body)
      submissions.push(body)
      if(fail)return new Response(JSON.stringify({success:false,error:'Unavailable'}),{status:503})
      const result={...body,correct:body.choices.filter(i=>i===0).length,completed_at:new Date().toISOString(),
        solutions:body.questions.map(id=>({id,answer:0,explanation:'Feedback '+id}))}
      history.unshift(result)
      return response({result,learning})
    }
    if(path.startsWith('/core/attempts/'))return response({result:history[0]})
    throw Error('Unexpected request '+path)
  }))
})
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals()})

test('browser Back restores the previous tool without losing the selected topic',async()=>{
  function History(){
    const location=useLocation()
    const go=useNavigate()
    return <button onClick={()=>go(-1)}>Back {location.search}</button>
  }
  render(<MemoryRouter initialEntries={['/core?tab=bank&topic=t1']}><History/><CorePage/></MemoryRouter>)
  await screen.findByText('Prompt 1')
  click('All tools')
  click('Back ?tab=tools&topic=t1')
  await screen.findByText('Prompt 1')
  expect(screen.getByLabelText('Topic').value).toBe('t1')
})

test('daily mix is stable, uses five topics and samples without replacement',()=>{
  const today=new Date(2026,11,20)
  const set=dailyQuestions(questions,today)
  expect(set).toEqual(dailyQuestions(questions,today))
  expect(new Set(set.map(id=>bank[id].topic)).size).toBe(5)
  expect(new Set(sample(questions,10)).size).toBe(10)
  expect(accuracy([{correct:1,questions:['q1']},{correct:1,questions:['q1','q2','q3']}])).toBe('50%')
})

test('draft validation isolates accounts and logout cleans only this student',()=>{
  const key=coreKey(token)
  const other=coreKey(tokenFor('bob'))
  const draft={id:crypto.randomUUID(),version:1,index:0,questions:['q0'],choices:[0]}
  localStorage.setItem(key,JSON.stringify(draft))
  expect(readQuiz(localStorage,key,bank,1)).toEqual(draft)
  expect(readQuiz(localStorage,other,bank,1)).toBeNull()
  expect(readQuiz(localStorage,key,bank,2)).toBeNull()
  localStorage.setItem(other,'bad')
  expect(readQuiz(localStorage,other,bank,1)).toBeNull()
  clearMyDrafts(token,[localStorage])
  expect(localStorage.getItem(key)).toBeNull()
  expect(localStorage.getItem(other)).toBe('bad')
})

test('study filters and reference answers never create attempts',async()=>{
  mount()
  await screen.findByText('Choose your own topic')
  click('All tools')
  click(/^Question bank/)
  fireEvent.change(screen.getByLabelText('Search questions or concepts'),{target:{value:'concept 7'}})
  screen.getByText('Prompt 7')
  expect(screen.queryByText('Prompt 1')).toBeNull()
  click('Show answer')
  await screen.findByText('Reference text')
  click('Hide answer')
  expect(screen.queryByText('Reference text')).toBeNull()
  expect(submissions).toHaveLength(0)
})

test('pause, reload, failed save, retry, history review and mistakes only',async()=>{
  mount()
  await screen.findByText('Choose your own topic')
  fireEvent.change(screen.getByLabelText('Topic'),{target:{value:'t1'}})
  click('Start quiz · 2 questions')
  fireEvent.click(screen.getByLabelText('Beta'))
  click('Next question')
  click('Save & exit')
  cleanup()
  mount()
  await screen.findByText('Resume quiz')
  click('Resume quiz')
  fireEvent.click(screen.getByLabelText('Alpha'))
  fail=true
  click('Submit quiz')
  await screen.findByText(/Unavailable/)
  expect(submissions).toHaveLength(1)
  fail=false
  click('Submit quiz')
  await screen.findByText('Quiz review')
  click('Missed only (1)')
  screen.getByText('Feedback '+submissions[0].questions[0])
  expect(screen.queryByText('Feedback '+submissions[0].questions[1])).toBeNull()
  click('All answers (2)')
  screen.getByText('Feedback '+submissions[0].questions[1])
  expect(submissions[0]).toEqual(submissions[1])
  expect(localStorage.getItem(coreKey(token))).toBeNull()
  cleanup()
  mount('/core?tab=history')
  await screen.findByText('Quiz history')
  click(/Review →/)
  await screen.findByText('Retry mistakes (1)')
  click('Back to history')
  click(/Review →/)
  await screen.findByText('Retry mistakes (1)')
  click('Retry mistakes (1)')
  screen.getByText(bank[submissions[0].questions[0]].prompt)
  expect(screen.getByLabelText('Beta').checked).toBe(false)
  fireEvent.click(screen.getByLabelText('Alpha'))
  click('Submit quiz')
  await screen.findByText('100%')
  expect(submissions[2].id).not.toBe(submissions[0].id)
})

test('daily quiz requires all answers and discarding requires confirmation',async()=>{
  mount()
  await screen.findByText('Choose your own topic')
  click(/Start daily quiz/)
  click('Question 5, unanswered')
  click('Go to unanswered')
  screen.getByText(/Question 1 of 5/)
  click('Save & exit')
  click('Discard quiz')
  click('Confirm discard of unsent answers')
  expect(localStorage.getItem(coreKey(token))).toBeNull()
  expect(submissions).toHaveLength(0)
})

test('diagnostic opens its own set and shows the starting point after saving',async()=>{
  learning={...plan(),diagnostic:['q1'],recommended:['q0']}
  mount('/core?diagnostic=1')
  await screen.findByText('Prompt 1')
  fireEvent.click(screen.getByLabelText('Alpha'))
  click('Submit quiz')
  await screen.findByText('Your starting point')
  expect(submissions[0].questions).toEqual(['q1'])
})

test('study deep link narrows the bank and supports reporting after revealing',async()=>{
  mount('/core?tab=bank&topic=t1')
  await screen.findByText('Prompt 1')
  expect(screen.queryByText('Prompt 2')).toBeNull()
  fireEvent.click(screen.getAllByText('Show answer')[0])
  await screen.findByText('Reference text')
  screen.getByText(/Report a question · q1/)
  expect(submissions).toEqual([])
})

test('study recovers from empty results and starts only the selected topic',async()=>{
  mount('/core?tab=bank&topic=t1')
  fireEvent.change(await screen.findByLabelText('Search questions or concepts'),{target:{value:'xyz'}})
  click('Clear all filters')
  screen.getByText('Prompt 0')
  fireEvent.change(screen.getByLabelText('Topic'),{target:{value:'t1'}})
  click('Practise Topic t1 · 2 questions')
  const saved=JSON.parse(localStorage.getItem(coreKey(token)))
  expect(saved.questions.sort()).toEqual(['q1','q6'])
  expect(submissions).toEqual([])
})

test('cross-set retry skips corrected or retired items and never replaces paused work',async()=>{
  learning=plan()
  learning.items.q1={stage:1,misses:1}
  learning.items.retired={stage:0}
  learning.items.q2={stage:0,due:'2026-01-01'}
  mount()
  fireEvent.click(await screen.findByText('Retry 2'))
  screen.getByText('Prompt 2')
  click('Save & exit')
  expect(screen.queryByText('Retry 2')).toBeNull()
  expect(JSON.parse(localStorage.getItem(coreKey(token))).questions).toEqual(['q2','q0'])
})

function plan(){
  return {seen:1,due:['q0'],upcoming:[],repeated:['q0'],recommended:['q0','q1'],
    items:{q0:{stage:0,attempts:3,misses:2,due:'2026-12-10T12:00:00Z'}},
    topics:[{topic:'t0',level:'Foundation',seen:1,total:2,mastery:0,due:1,retained:0,practice:['q0','q5']}]}
}

test('adaptive set explains recommendations and respects paused work',async()=>{
  learning=plan()
  mount()
  await screen.findByText('Why these questions?')
  fireEvent.click(screen.getByText('Why these questions?'))
  screen.getByText('Missed last time')
  screen.getByText('1 to review, 1 new')
  click('Start 2 questions')
  screen.getByText('Prompt 0')
  fireEvent.click(screen.getByLabelText('Beta'))
  click('Save & exit')
  click('All tools')
  click(/^Learning plan/)
  expect(screen.queryByText(/Start adaptive set/)).toBeNull()
  click('Resume quiz')
  expect(screen.getByLabelText('Beta').checked).toBe(true)
})

test('repeated misses, due queue and upcoming reviews respond to submission',async()=>{
  learning=plan()
  mount('/core?tab=plan')
  await screen.findByText('Questions missed more than once')
  screen.getByLabelText('Topic t0 mastery')
  click('Retry 1 question')
  fireEvent.click(screen.getByLabelText('Alpha'))
  learning={...plan(),due:[],repeated:[],upcoming:['q0'],next_due:'2026-12-21T12:00:00Z',
    items:{q0:{stage:1,attempts:4,misses:2,due:'2026-12-21T12:00:00Z'}},recommended:[]}
  click('Submit quiz')
  await screen.findByText('Open learning plan · 0 due now')
  click(/Open learning plan/)
  screen.getByText('Upcoming reviews (1)')
  expect(screen.queryByText('Questions missed more than once')).toBeNull()
  expect(screen.queryByText(/Start adaptive set/)).toBeNull()
  expect(submissions[0].questions).toEqual(['q0'])
})

test('targeted practice follows the suggested topic order',async()=>{
  learning=plan()
  mount('/core?tab=plan')
  await screen.findByText('Topic mastery')
  click('Practise Topic t0')
  screen.getByText('Prompt 0')
  click('Next question')
  screen.getByText('Prompt 5')
})

test('daily deep link, keyboard answers and review flags survive resume',async()=>{
  const view=mount('/core?daily=1')
  await screen.findByText('Question 1 of 5')
  click('Mark for review')
  fireEvent.keyDown(document,{key:'b'})
  expect(screen.getByRole('radio',{name:'Beta'}).checked).toBe(true)
  fireEvent.keyDown(document,{key:'Enter'})
  screen.getByText('Question 2 of 5')
  click('Save & exit')
  view.unmount()
  mount('/core?resume=1')
  await screen.findByText('Question 2 of 5')
  click('Question 1, answered, marked')
  expect(screen.getByRole('radio',{name:'Beta'}).checked).toBe(true)
  click('Marked')
  screen.getByText('Mark for review')
})

test('four views stay in front and every other page opens from All tools',async()=>{
  learning=plan()
  mount()
  await screen.findByText('Choose your own topic')
  const names=()=>[...screen.getByRole('group',{name:'Practice views'}).children].map(x=>x.textContent)
  expect(names()).toEqual(['Today','All tools'])
  click('All tools')
  expect(screen.getByRole('heading',{level:1}).textContent).toBe('All tools')
  click(/^History/)
  screen.getByText('Quiz history')
  expect(screen.getByRole('button',{name:'All tools'}).getAttribute('aria-pressed')).toBe('true')
  click(/Back to all tools/)
  screen.getByRole('button',{name:/^Learning plan/})
})

test('a topic link opens the builder with that topic chosen',async()=>{
  learning=plan()
  mount('/core?topic=t1')
  expect((await screen.findByLabelText('Topic')).value).toBe('t1')
  expect(screen.getByLabelText('Topic').closest('details').open).toBe(true)
  expect(screen.queryByText('1 to review, 1 new')).toBeNull()
})
