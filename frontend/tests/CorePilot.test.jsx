import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import CorePilotPage from '../src/pages/CorePilotPage'
import CorePilotAdmin from '../src/components/CorePilotAdmin'
import {requestJSON} from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
vi.mock('../src/components/Layout',()=>({default:({children})=><main>{children}</main>}))
const join={open:true,closes:'2027-01-07T00:00:00Z',consent:'core-1'}
const member={joined:'2027-01-01T00:00:00Z',ends:'2027-01-29T00:00:00Z',week:1,
  weeks:Array.from({length:4},()=>({quizzes:0,labs:0,mocks:0}))}
const page=()=>render(<MemoryRouter><CorePilotPage/></MemoryRouter>)
const click=async name=>fireEvent.click(await screen.findByRole('button',{name}))
afterEach(()=>{cleanup();vi.resetAllMocks()})

test('closed pilot preserves access to regular practice',async()=>{
  requestJSON.mockResolvedValueOnce({open:false})
  page()
  await screen.findByText('Enrollment is closed')
  expect(screen.getByText('Practise independently').getAttribute('href')).toBe('/core')
  expect(screen.queryByLabelText('Invitation code')).toBeNull()
})

test('explicit enrollment, feedback and confirmed withdrawal',async()=>{
  requestJSON.mockResolvedValueOnce(join).mockResolvedValueOnce({member})
    .mockResolvedValueOnce({member:{...member,useful:true}}).mockResolvedValueOnce({member:null,withdrawn:true})
  page()
  fireEvent.change(await screen.findByLabelText('Invitation code'),{target:{value:' student-invite '}})
  expect(screen.getByText('Join Core pilot').disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox'))
  await click('Join Core pilot')
  expect((await screen.findByText('Take the baseline mock')).getAttribute('href')).toBe('/core?tab=mocks&track=general')
  expect(JSON.parse(requestJSON.mock.calls[1][1].body)).toEqual({agree:true,code:'student-invite',consent:'core-1'})
  await click('Yes')
  await screen.findByText(/You chose yes/)
  await click('Leave Core pilot')
  expect(requestJSON).toHaveBeenCalledTimes(3)
  await click('Confirm withdrawal')
  await screen.findByText(/You left the pilot/)
  expect(requestJSON.mock.calls[3][1].method).toBe('DELETE')
})

test('week four compares zero scores and ends without locking withdrawal',async()=>{
  requestJSON.mockResolvedValueOnce({member:{...member,week:5,baseline:0,followup:2}})
  page()
  await screen.findByText(/20 percentage points/)
  expect(screen.queryByText('Yes')).toBeNull()
  expect(screen.getByText('Leave Core pilot')).toBeTruthy()
})

test('owner must save codes and confirm opening, with masked small cells',async()=>{
  const status={prepared:true,revision:'example',capacity:40,remaining:40}
  requestJSON.mockResolvedValueOnce({status:{prepared:false,configured:true}})
    .mockResolvedValueOnce({status,codes:['test-token']})
    .mockResolvedValueOnce({status:{...status,open:true}})
    .mockResolvedValueOnce({results:{enrolled:2,weeks:[null,null,null,null],change:null}})
  render(<CorePilotAdmin/>)
  await click('Load pilot controls')
  await click('Prepare private invitations')
  expect(requestJSON).toHaveBeenCalledTimes(1)
  await click('Confirm · Prepare private invitations')
  await screen.findByText(/Download 1 private codes/)
  expect(screen.queryByText('Open enrollment')).toBeNull()
  await click('I saved them · Clear from page')
  await click('Open enrollment')
  await click('Confirm · Open enrollment')
  await screen.findByText(/Enrollment open/)
  await click('Load group results')
  await screen.findByText(/2 enrolled/)
  expect(screen.getAllByText('—').length).toBeGreaterThan(5)
})
