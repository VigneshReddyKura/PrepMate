import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ProgressPage from '../src/pages/ProgressPage'
import { fixList } from '../src/fixes'
import { ApplicationEditor, ApplicationList } from '../src/components/ApplicationTracker'

afterEach(()=>{cleanup();vi.unstubAllGlobals()})

test('weekly history can be explored and suggested tasks require approval',async()=>{
  const weeks=[1,2].map((total,i)=>({start:'2026-10-0'+(i+1),end:'2026-10-0'+(i+2),total,answer_retried:total}))
  const data={weeks,skills:[{source:'Interview',name:'Examples',average:45,samples:2,below:2,recent:[40,50]}],
    scores:{interview:[],speaking:[]},suggestions:[{session_id:'s1',number:2,focus:'Examples',percent:40,title:'Use specific details'}]}
  const calls=[]
  vi.stubGlobal('fetch',vi.fn(async (url,opts)=>{
    if(opts.method==='PATCH')calls.push([new URL(url).pathname,JSON.parse(opts.body)])
    return new Response(JSON.stringify(url.endsWith('/progress-insights')?data:{success:true}))
  }))
  render(<MemoryRouter><ProgressPage/></MemoryRouter>)
  await screen.findByText('Use specific details')
  expect(screen.getByText(/Below 70% in 2/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:/1 activities/}))
  expect(calls).toHaveLength(0)
  fireEvent.click(screen.getByText('Add to plan'))
  await screen.findByText('Added to your interview practice tasks.')
  expect(calls).toEqual([['/interviews/s1/questions/2/practice',{selected:true}]])
  expect(screen.queryByText('Use specific details')).toBeNull()
})

test('applications filter by stage, default to saved and support an optional date',()=>{
  const onSave=vi.fn()
  const job={id:'j1',title:'API Engineer',document:{}}
  render(<MemoryRouter><ApplicationList jobs={[job,{id:'j2',title:'Analyst',application:{status:'offer'}}]}/>
    <ApplicationEditor job={job} onSave={onSave}/></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Filter by application status'),{target:{value:'saved'}})
  expect(screen.queryByText(/Analyst/)).toBeNull()
  fireEvent.change(screen.getByLabelText('Application status'),{target:{value:'interview'}})
  fireEvent.change(screen.getByLabelText('Next deadline'),{target:{value:'2030-03-04'}})
  fireEvent.click(screen.getByText('Save application update'))
  expect(onSave).toHaveBeenCalledWith({status:'interview',due:'2030-03-04',next_step:''})
})

test('the most useful fix comes first and older servers still show interview work',()=>{
  const fixes={mistake:{key:'base',label:'Using the wrong base',slips:3,chances:4,status:'open'},topic:{topic:'a b',label:'Logic',accuracy:33,seen:3}}
  const suggestions=[{session_id:'s',number:2,focus:'Examples',percent:60}]
  const skills=[{source:'Speaking',name:'Pace',average:50,below:2}]
  const list=fixList({fixes,suggestions,skills})
  expect(list.map(x=>x.to)).toEqual(['/core?tab=mistakes&mistake=base','/interview?session=s#question-2','/core?topic=a%20b'])
  expect(list[0].detail).toBe('3 of the last 4 questions with this trap')
  expect(fixList({suggestions:[],skills}).map(x=>x.to)).toEqual(['/communication'])
  expect(fixList({fixes:{mistake:{...fixes.mistake,status:'improving'},topic:null}})[0].cta).toBe('Start the check')
  expect(fixList({})).toEqual([])
})

test('weak areas lead with the repeated mistake and count mistakes the same way as My mistakes',async()=>{
  const data={weeks:[{start:'2026-10-01',end:'2026-10-02',total:0}],skills:[],scores:{interview:[],speaking:[]},suggestions:[],
    core_learning:{seen:9,due:2,repeated:0},
    fixes:{open:2,fixed:1,mistake:{key:'base',label:'Using the wrong base',slips:3,chances:4,status:'open'},topic:null,week:{quizzes:2,answers:8,correct:6}}}
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(data))))
  render(<MemoryRouter><ProgressPage/></MemoryRouter>)
  expect((await screen.findByText('Start the fix')).getAttribute('href')).toBe('/core?tab=mistakes&mistake=base')
  screen.getByText('One thing to fix')
  screen.getByText('75%')
  screen.getByText(/2 repeated, 1 fixed/)
  screen.getByText(/0 missed more than once/)
  expect(screen.queryByText(/0 repeated mistakes/)).toBeNull()
})
