import {useState} from 'react'
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import CodingRound from '../src/components/CodingRound'
import {requestJSON} from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
const problem=(key,title)=>({key,title,level:'Easy',topic:'Loops',prompt:'Do '+title,params:['a'],starter:'def solve(a):\n    return 0',tests:8,examples:[{call:'solve([1])',returns:'1',note:'One day.'}]})
const active={id:'r',problems:[problem('one','First'),problem('two','Second')],codes:{},submitted:{},best:{},started:'2026-01-01T00:00:00Z',deadline:'2026-01-01T00:45:00Z'}
const code={minutes:45,problems:2,limit:8,source:4000,now:'2026-01-01T00:00:00Z',active:null,history:[]}
const graded={passed:6,total:8,marks:38,groups:[{group:'Basic',passed:4,total:4},{group:'Edge cases',passed:1,total:2},{group:'Large input',passed:1,total:2}],problem:'Your answer was different.',line:null}
const result={id:'r',problems:active.problems.map(p=>({...p,approach:'Count once.',solution:'def solve(a): return 1'})),codes:{one:'def solve(a):\n    return 1'},best:{one:graded},marks:38,total:100,elapsed:600,completed:'2026-01-01T00:10:00Z'}
const setOpen=vi.fn()
function Harness(){const [busy,setBusy]=useState(false);return <CodingRound {...{busy,setBusy,setOpen}}/>}
const paths=()=>requestJSON.mock.calls.map(c=>c[0])
const sent=i=>JSON.parse(requestJSON.mock.calls[i][1].body)
beforeEach(()=>{sessionStorage.clear();vi.useFakeTimers({shouldAdvanceTime:true,now:new Date('2026-01-01T00:00:00Z')})})
afterEach(()=>{cleanup();vi.resetAllMocks();vi.useRealTimers()})

test('an older server without the round shows nothing',async()=>{
  requestJSON.mockRejectedValue(new Error('Not Found'))
  const {container}=render(<Harness/>)
  await act(async()=>{})
  expect(container.textContent).toMatch(/could not be opened/)
  cleanup()
  const list=render(<CodingRound view="" setBusy={()=>{}} {...{setOpen}}/>)
  await act(async()=>{})
  expect(list.container.textContent).toBe('')
})

test('runs examples, submits for partial marks and finishes with the latest code',async()=>{
  requestJSON.mockResolvedValueOnce({code}).mockResolvedValueOnce({code:{...code,active}})
    .mockResolvedValueOnce({examples:[{ok:false,returned:'2',error:null,line:null,output:'hi'}]})
    .mockResolvedValueOnce({code:{...code,active:{...active,best:{one:graded}}},graded})
    .mockResolvedValueOnce({code,result})
  render(<Harness/>)
  fireEvent.click(await screen.findByText('Start coding round · 45 min'))
  const box=await screen.findByLabelText('Your Python code')
  expect(screen.getByRole('timer').textContent).toBe('45:00')
  fireEvent.change(box,{target:{value:'def solve(a):\n    return 2'}})
  fireEvent.click(screen.getByText('Run examples'))
  await screen.findByText('Example 1 · Different answer')
  expect(sent(2)).toEqual({problem:'one',source:'def solve(a):\n    return 2'})
  expect(setOpen).toHaveBeenLastCalledWith(true)
  expect(screen.getByText(/Printed: hi/)).toBeTruthy()
  fireEvent.click(screen.getByText('Submit for marks · 8 hidden tests'))
  await screen.findByText('6 of 8 hidden tests passed · 38 of 50 marks')
  expect(screen.getByText('Easy · Best 38 of 50')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:/2. Second/}))
  expect(screen.getByLabelText('Your Python code').value).toBe('def solve(a):\n    return 0')
  fireEvent.click(screen.getByText('Finish the round'))
  fireEvent.click(screen.getByText('Finish and see marks'))
  await screen.findByText('38/100')
  expect(sent(4).codes.one).toBe('def solve(a):\n    return 2')
  expect(screen.getByText(/Your main idea works/)).toBeTruthy()
  expect(screen.getByText('You did not write an answer for this problem.')).toBeTruthy()
})

test('saves after typing stops, keeps code after a reload and a failed save',async()=>{
  requestJSON.mockResolvedValueOnce({code:{...code,active}}).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({saved:true})
  render(<Harness/>)
  fireEvent.change(await screen.findByLabelText('Your Python code'),{target:{value:'x = 1'}})
  await act(()=>vi.advanceTimersByTimeAsync(3100))
  expect(paths()).toEqual(['/core/code','/core/code/r/save'])
  expect(screen.getByText(/Not saved yet/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Your Python code'),{target:{value:'x = 2'}})
  await act(()=>vi.advanceTimersByTimeAsync(3100))
  expect(sent(2)).toEqual({problem:'one',source:'x = 2'})
  expect(screen.getByText(/Code saved/)).toBeTruthy()
  cleanup()
  requestJSON.mockResolvedValue({code:{...code,active}})
  render(<Harness/>)
  expect((await screen.findByLabelText('Your Python code')).value).toBe('x = 2')
})

test('the round ends by itself once, with the code on screen',async()=>{
  requestJSON.mockResolvedValueOnce({code:{...code,active,now:'2026-01-01T00:44:58Z'}}).mockResolvedValue({code,result})
  render(<Harness/>)
  await screen.findByRole('timer')
  await act(()=>vi.advanceTimersByTimeAsync(4000))
  await screen.findByText('Coding round report')
  expect(paths()).toEqual(['/core/code','/core/code/r/finish'])
})
