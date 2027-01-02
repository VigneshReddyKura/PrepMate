import {useState} from 'react'
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react'
import TimedMocks from '../src/components/TimedMocks'
import Prompt from '../src/components/Prompt'
import {requestJSON} from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
const ids=['a','b','c','d']
const bank=Object.fromEntries(ids.map((id,i)=>[id,{id,topic:i<2?'profit':'grammar',concept:'Concept '+id,prompt:'Prompt '+id,options:['One','Two','Three','Four']}]))
const sections=[{key:'numerical',label:'Numerical ability',count:2,seconds:600,started:'2026-01-01T00:00:00Z',deadline:'2026-01-01T00:10:00Z'},
  {key:'verbal',label:'Verbal ability',count:2,seconds:600,started:'2026-01-01T00:10:00Z',deadline:'2026-01-01T00:20:00Z'}]
const active={id:'m',track:'tcs-full',mode:'full',sections,current:0,questions:ids,choices:[null,null,null,null],deadline:'2026-01-01T00:20:00Z'}
const company={name:'TCS-style',checked:'2026-12-31',note:'Note.',count:4,minutes:20,sections:sections.map(s=>({key:s.key,label:s.label,count:2,minutes:10}))}
const mocks={active:null,history:[],now:'2026-01-01T00:00:00Z',duration:600,limit:20,tracks:{general:{name:'General',topics:['sql']}},
  companies:{'tcs-full':company,'wipro-full':{...company,name:'Wipro-style'}}}
const result={...active,choices:[0,1,null,1],expired:false,elapsed:700,answered:3,score:2,completed:'2026-01-01T00:12:00Z',
  sections:[{...sections[0],score:1,answered:2,elapsed:500},{...sections[1],score:1,answered:1,elapsed:200}],
  solutions:[0,0,0,1].map(answer=>({answer,explanation:'Because'}))}
const start=vi.fn()
const setActive=vi.fn()
const refresh=vi.fn()
function Harness({preferred}){
  const [busy,setBusy]=useState(false)
  const [round,setRound]=useState('')
  return <TimedMocks {...{round,setRound}} topics={{sql:'SQL',profit:'Profit',grammar:'Grammar'}} {...{bank,start,busy,setBusy,preferred,refresh}} setMockActive={setActive}/>
}
beforeEach(()=>sessionStorage.clear())
afterEach(()=>{cleanup();vi.resetAllMocks()})

test('starts a full mock or one section for the chosen company',async()=>{
  requestJSON.mockResolvedValueOnce({mocks}).mockResolvedValue({mocks})
  render(<Harness/>)
  await screen.findByText('Full mocks')
  expect(screen.getByText(/not affiliated with any employer/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:/Wipro-style/}))
  screen.getByText('2 sections · 4 questions')
  fireEvent.click(screen.getByRole('button',{name:'Start full mock · 20 min'}))
  await vi.waitFor(()=>expect(requestJSON.mock.calls[1][0]).toBe('/core/mocks/start/wipro-full'))
  await vi.waitFor(()=>expect(screen.getByRole('radio',{name:/Verbal ability/}).disabled).toBe(false))
  fireEvent.click(screen.getByRole('radio',{name:/Verbal ability/}))
  fireEvent.click(screen.getByRole('button',{name:'Start Verbal ability · 10 min'}))
  await vi.waitFor(()=>expect(requestJSON.mock.calls[2][0]).toBe('/core/mocks/start/wipro-full?section=verbal'))
})

test('answers use positions in the whole mock and finishing a section moves on',async()=>{
  const second={...active,current:1,choices:[1,null,null,null]}
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,active}})
    .mockResolvedValueOnce({mocks:{...mocks,active:second}}).mockResolvedValueOnce({mocks:{...mocks,active:{...second,choices:[1,null,null,2]}}})
  render(<Harness/>)
  await screen.findByText('Prompt a')
  expect(screen.getByRole('timer').textContent).toBe('10:00')
  expect(screen.queryByText('Prompt c')).toBeNull()
  fireEvent.click(screen.getByText('Mark for review'))
  expect(screen.getByRole('button',{name:'Question 1, unanswered, marked'})).toBeTruthy()
  fireEvent.click(screen.getByText('Finish section'))
  expect(screen.getByText(/You cannot come back to this section/)).toBeTruthy()
  fireEvent.click(screen.getByText('Start Verbal ability'))
  await screen.findByText('Prompt c')
  expect(requestJSON.mock.calls[1][0]).toBe('/core/mocks/m/sections/0/finish')
  fireEvent.click(screen.getByText('Next question'))
  fireEvent.click(screen.getByText('Three'))
  await screen.findByText('1 of 2 answers saved')
  expect(requestJSON.mock.calls[2][1].body).toBe(JSON.stringify({index:3,choice:2}))
})

test('an expired section reloads and an expired last section is scored',async()=>{
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,active,now:sections[0].deadline}})
    .mockResolvedValueOnce({mocks:{...mocks,active:{...active,current:1},now:sections[1].deadline}})
    .mockResolvedValueOnce({result,mocks:{...mocks,history:[{...result,total:4}]}})
  render(<Harness/>)
  await screen.findByText(/Full mock report/)
  expect(requestJSON.mock.calls.slice(1).map(c=>c[0])).toEqual(['/core/mocks','/core/mocks/m/finish'])
  expect(refresh).toHaveBeenCalledTimes(1)
})

test('a late answer is explained and a failed save is not shown as chosen',async()=>{
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,active}}).mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({late:true,mocks:{...mocks,active:{...active,current:1}}})
  render(<Harness/>)
  await screen.findByText('Prompt a')
  fireEvent.click(screen.getByText('Two'))
  await screen.findByRole('alert')
  expect(screen.getByRole('radio',{name:'Two'}).checked).toBe(false)
  fireEvent.click(screen.getByText('Two'))
  await screen.findByText(/section had already closed/)
  expect(screen.getByText('Prompt c')).toBeTruthy()
})

test('report shows each section, weak topics and retries wrong answers first',async()=>{
  const older={...result,id:'old',score:1,total:4}
  const single={...result,id:'one',mode:'section',sections:[result.sections[0]],score:0,total:2}
  requestJSON.mockResolvedValueOnce({mocks:{...mocks,history:[{...result,total:4},single,older]}}).mockResolvedValueOnce({result,mocks:{...mocks,history:[{...result,total:4},single,older]}})
  render(<Harness/>)
  fireEvent.click(await screen.findByText('Full mock · 2/4 · Review →'))
  await screen.findByText('Work on these next')
  // Compared with the earlier full mock, not the single section.
  expect(screen.getByText('Previous attempt · 1/4. This attempt · 2/4.')).toBeTruthy()
  // Profit has a wrong answer; Grammar was only skipped.
  expect(screen.getAllByText(/of 2 correct/).map(x=>x.textContent)).toEqual(['1 of 2 correct','1 of 2 correct · 1 skipped'])
  expect(refresh).not.toHaveBeenCalled()
  const row=within(screen.getByRole('table')).getByRole('row',{name:/Verbal ability/})
  expect(row.textContent).toBe('Verbal ability1/2100%3:20 / 10:00')
  expect(screen.queryByText('1. Prompt a')).toBeNull()
  fireEvent.change(screen.getByLabelText('Section'),{target:{value:'verbal'}})
  expect(screen.queryByText('2. Prompt b')).toBeNull()
  expect(screen.getByText('3. Prompt c')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Show'),{target:{value:'all'}})
  expect(screen.getByText('4. Prompt d')).toBeTruthy()
  fireEvent.click(screen.getByText('Practise 2 missed questions'))
  expect(start).toHaveBeenCalledWith(['b','c'])
})

test('tables, programs and passages are shown apart from the question',()=>{
  render(<><Prompt number={1} question={{topic:'tables',prompt:'Sales\nRegion | Q1\nNorth | 120\n\nWhich region?'}}/>
    <Prompt question={{topic:'pseudocode',prompt:'What does this print?\n\nif a > b then\n    print 1'}}/><Prompt question={{topic:'sql',prompt:'Plain'}}/></>)
  expect(screen.getByRole('rowheader',{name:'North'})).toBeTruthy()
  expect(screen.getByRole('heading',{name:'1. Which region?'})).toBeTruthy()
  expect(screen.getByLabelText('Program').textContent).toBe('if a > b then\n    print 1')
  expect(screen.getByRole('heading',{name:'Plain'})).toBeTruthy()
})

test('sends time per question only to servers that accept it',async()=>{
  vi.useFakeTimers({shouldAdvanceTime:true,now:new Date('2026-01-01T00:00:00Z')})
  const bodies=()=>requestJSON.mock.calls.filter(c=>c[1]?.method==='PUT').map(c=>JSON.parse(c[1].body))
  for(const timing of [true,undefined]){
    requestJSON.mockImplementation(async path=>path==='/core/code'?{}:{mocks:{...mocks,timing,active:{...active,current:1}}})
    render(<Harness/>)
    await screen.findByText('Prompt c')
    await act(async()=>{}) // The question clock must be running before time moves.
    vi.advanceTimersByTime(30000)
    fireEvent.click(screen.getByText('Next question'))
    vi.advanceTimersByTime(12000)
    fireEvent.click(screen.getByText('Two'))
    await vi.waitFor(()=>expect(bodies()).toHaveLength(1))
    expect(bodies()[0]).toEqual({index:3,choice:1,...(timing?{spent:{2:30,3:12}}:{})})
    cleanup()
    vi.resetAllMocks()
    sessionStorage.clear()
  }
  vi.useRealTimers()
})

test('each section shows its latest score and quick mixes open on their own view',async()=>{
  const row=(id,verbal)=>({id,track:'tcs-full',mode:'full',score:verbal+1,total:4,answered:4,elapsed:60,completed:'2026-01-01T00:12:00Z',
    sections:[{key:'numerical',label:'Numerical ability',count:2,score:1},{key:'verbal',label:'Verbal ability',count:2,score:verbal}]})
  requestJSON.mockResolvedValue({mocks:{...mocks,history:[row('new',2),row('old',0),row('c',1),row('d',1)]}})
  render(<MemoryRouter><Harness/></MemoryRouter>)
  await screen.findByText('2 questions · Last score 2 of 2')
  screen.getByText('1 older result')
  fireEvent.click(screen.getByText('Quick mix'))
  screen.getByText('Start timed mock')
  expect(screen.queryByText(/Start full mock/)).toBeNull()
  fireEvent.click(screen.getByText(/Back to mocks/))
  screen.getByText(/Start full mock/)
  cleanup()
  render(<MemoryRouter><Harness preferred="general"/></MemoryRouter>)
  await screen.findByText('Start timed mock')
})

test('the general mock is chosen first, even after a company mock, and companies stay one tap away',async()=>{
  const general={...company,name:'General placement',note:'A balanced mix.'}
  const row={id:'r',track:'wipro-full',mode:'full',score:1,total:4,answered:4,elapsed:60,completed:'2026-01-01T00:12:00Z',sections:sections.map(s=>({...s,score:1}))}
  requestJSON.mockResolvedValue({mocks:{...mocks,history:[row],companies:{...mocks.companies,'general-full':general}}})
  render(<MemoryRouter><Harness/></MemoryRouter>)
  const button=await screen.findByRole('button',{name:'General placement'})
  expect(button.getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByText(/not affiliated/)).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'Wipro-style'}))
  screen.getByText(/not affiliated with any employer/)
  fireEvent.click(button)
  fireEvent.click(screen.getByRole('button',{name:'Start full mock · 20 min'}))
  await vi.waitFor(()=>expect(requestJSON.mock.calls[1][0]).toBe('/core/mocks/start/general-full'))
})
