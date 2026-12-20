import {useState} from 'react'
import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import TimedMocks from '../src/components/TimedMocks'
import {requestJSON} from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
const ids=Array.from({length:10},(_,i)=>'q'+i)
const bank=Object.fromEntries(ids.map(id=>[id,{topic:'sql',prompt:'Prompt '+id,options:['One','Two']}]))
const active={id:'a',track:'general',questions:ids,choices:ids.map(()=>null),deadline:'2026-01-01T00:10:00Z'}
const mocks={active,history:[],now:'2026-01-01T00:00:00Z',duration:600,limit:20,
  tracks:{general:{name:'General',topics:['sql']},tcs:{name:'TCS',topics:['sql']}}}
const result={...active,expired:true,elapsed:600,answered:0,score:0,solutions:ids.map(()=>({answer:0,explanation:'Explanation'}))}
const start=vi.fn()
function Harness(){
  const [busy,setBusy]=useState(false)
  const [,setMockActive]=useState(null)
  return <TimedMocks topics={{sql:'SQL'}} {...{bank,start,busy,setBusy,setMockActive}}/>
}
afterEach(()=>{cleanup();vi.resetAllMocks()})

test('resumes at first unanswered question and only confirms accepted saves',async()=>{
  const saved={...active,choices:[1,...active.choices.slice(1)]}
  let rejectSave
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,active:saved}}).mockImplementationOnce(()=>new Promise((_,reject)=>{rejectSave=reject}))
  render(<Harness/>)
  await screen.findByText('Prompt q1')
  fireEvent.click(screen.getByText('Two'))
  expect(screen.getByRole('radio',{name:'Two'}).checked).toBe(true)
  rejectSave(new Error('Offline'))
  await screen.findByRole('alert')
  expect(screen.getByRole('radio',{name:'Two'}).checked).toBe(false)
  expect(screen.getByText(/1 of 10 answers saved/)).toBeTruthy()
  expect(requestJSON.mock.calls[1][1].body).toBe(JSON.stringify({index:1,choice:1}))
})

test('expired mock finalises automatically and missed questions become a practice quiz',async()=>{
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,now:active.deadline}})
    .mockResolvedValueOnce({result,mocks:{...mocks,active:null,history:[result]}})
  render(<Harness/>)
  await screen.findByText(/Mock report/)
  expect(screen.getByText(/Time expired/)).toBeTruthy()
  expect(requestJSON.mock.calls[1][0]).toBe('/core/mocks/a/finish')
  fireEvent.click(screen.getByText('Retry missed and skipped (10)'))
  expect(start).toHaveBeenCalledWith(ids)
})

test('compares only the same track and starts the selected mix',async()=>{
  const history=[6,9,4].map((score,i)=>({id:String(i),track:i===1?'general':'tcs',score,answered:10,completed:active.deadline,elapsed:350}))
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,active:null,history}}).mockResolvedValueOnce({mocks})
  render(<Harness/>)
  await screen.findByText(/\+20 percentage points/)
  fireEvent.click(screen.getByText('Start timed mock'))
  await screen.findByText('Prompt q0')
  expect(requestJSON.mock.calls[1][0]).toBe('/core/mocks/start/tcs')
})
