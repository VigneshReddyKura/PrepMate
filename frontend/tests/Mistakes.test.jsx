import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import Mistakes,{MistakeRow} from '../src/components/Mistakes'
import {topMistake} from '../src/core'
import Pace from '../src/components/Pace'
import Quiz from '../src/components/Quiz'
import QuestionReview from '../src/components/QuestionReview'

const bank=Object.fromEntries(['a','b'].map(id=>[id,{id,topic:'pct',concept:'Concept '+id,prompt:'Prompt '+id,options:['One','Two','Three','Four'],difficulty:'Foundation'}]))
const item={key:'base',label:'Using the wrong base',rule:'Find the base first.',example:'20% of 50.',ask:'Percent of what?',status:'open',returned:false,slips:4,chances:6,passes:0,needed:3,
  last:'2026-01-01T00:00:00Z',check:'2026-01-03T00:00:00Z',checking:false,topics:['pct'],missed:['a'],drill:['a','b'],unseen:9}
const topics={pct:'Percentages'}
beforeEach(()=>vi.useFakeTimers({now:new Date('2026-01-01T00:00:00Z')}))
afterEach(()=>{cleanup();vi.useRealTimers()})

test('names the mistake with its evidence and starts the drill',()=>{
  const start=vi.fn()
  render(<Mistakes mistakes={{items:[item,{...item,key:'count',label:'Counting one too many',status:'fixed',passes:3}],once:2,answers:9}} {...{bank,topics,start}}/>)
  expect(screen.getByText('4 of the last 6 questions where this trap was an option')).toBeTruthy()
  expect(screen.getByText(/2 more types have happened once/)).toBeTruthy()
  expect(screen.getByText('Avoided in 3 new questions, on a later day')).toBeTruthy()
  fireEvent.click(screen.getByText('Start the 5-minute fix · 2 questions'))
  expect(start).toHaveBeenCalledWith(['a','b'])
})
test('one slip is not called a pattern, and a paused quiz blocks a drill',()=>{
  render(<Mistakes mistakes={{items:[],once:1,answers:5}} {...{bank,topics}}/>)
  expect(screen.getByText(/One slip is not a pattern/)).toBeTruthy()
  cleanup()
  render(<Mistakes mistakes={{items:[item],once:0,answers:5}} {...{bank,topics}} start={null}/>)
  expect(screen.queryByText(/Start the 5-minute fix/)).toBeNull()
})
test('the practice row waits until an improving mistake can be checked',()=>{
  const open=vi.fn()
  expect(topMistake(undefined)).toBeUndefined()
  expect(topMistake({items:[{...item,status:'improving'},{...item,status:'fixed'}]})).toBeUndefined()
  const ready={...item,status:'improving',checking:true}
  expect(topMistake({items:[ready]})).toBe(ready)
  render(<MistakeRow item={ready} open={open}/>)
  fireEvent.click(screen.getByText('Check'))
  expect(open).toHaveBeenCalledWith('base')
})
test('review shows the mistake type only for a wrong choice',()=>{
  const solution={answer:0,explanation:'Because.',reasons:['r','w','x','y'],traps:[[],['Using the wrong base'],[],[]]}
  const view=choice=>render(<MemoryRouter><QuestionReview question={bank.a} solution={solution} choice={choice}/></MemoryRouter>)
  view(1)
  expect(screen.getByText('Mistake type').parentElement.textContent).toBe('Mistake type · Using the wrong base')
  cleanup()
  view(0)
  expect(screen.queryByText('Mistake type')).toBeNull()
})
test('a quiz times each question and stops while the tab is hidden',()=>{
  let draft={id:'q',questions:['a','b'],choices:[0,1],index:0}
  const save=next=>{draft=next;view.rerender(ui())}
  const submit=vi.fn()
  const ui=()=><MemoryRouter><Quiz {...{draft,bank,topics,save,submit}} pause={()=>{}} busy={false}/></MemoryRouter>
  const view=render(ui())
  const hide=on=>{Object.defineProperty(document,'hidden',{value:on,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}
  vi.advanceTimersByTime(20000)
  hide(true);vi.advanceTimersByTime(60000);hide(false)
  act(()=>fireEvent.click(screen.getByText(/^Next/)))
  expect(draft.spent.a).toBe(20)
  vi.advanceTimersByTime(5000)
  act(()=>fireEvent.click(screen.getByText(/^Submit/)))
  const confirm=screen.queryByText(/Submit anyway|Submit now|Submit answers/)
  if(!submit.mock.calls.length&&confirm)fireEvent.click(confirm)
  expect(submit.mock.calls[0][0]).toEqual({a:20,b:5})
  delete document.hidden
})
test('pacing shows advice, a chart with a table and nothing for older mocks',()=>{
  const row={track:'t',questions:['a','b'],choices:[1,null],solutions:[{answer:0},{answer:0}],pace:[{seconds:[240,0],allowed:60,average:240,advice:['You spent 4 min on question 1.']}]}
  render(<Pace row={row}/>)
  expect(screen.getByText('You spent 4 min on question 1.')).toBeTruthy()
  expect([...document.querySelectorAll('tbody tr')].map(r=>r.textContent)).toEqual(['14:00Incorrect','20:00Unanswered'])
  cleanup()
  const {container}=render(<Pace row={{...row,pace:null}}/>)
  expect(container.textContent).toBe('')
})
