import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ProgressPage from '../src/pages/ProgressPage'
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
