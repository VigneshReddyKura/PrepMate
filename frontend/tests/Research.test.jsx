import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ResearchPage from '../src/pages/ResearchPage'
import ResearchReport from '../src/components/ResearchReport'
import { perActive } from '../src/research'

afterEach(()=>{cleanup();vi.unstubAllGlobals()})

test('survey is opt-in, editable and removable without pilot access',async()=>{
  const writes=[]
  vi.stubGlobal('fetch',vi.fn(async (url,opts)=>{
    const change=opts.body && JSON.parse(opts.body)
    if(change) writes.push(change)
    return new Response(JSON.stringify({version:writes.length,response:change?.response || null}))
  }))
  render(<MemoryRouter><ResearchPage/></MemoryRouter>)
  const radio=await screen.findByLabelText(/7 days/)
  expect(radio.checked).toBe(false)
  expect(screen.queryByText('Join college pilot')).toBeNull()
  fireEvent.click(radio)
  fireEvent.change(screen.getByLabelText(/Which interview/),{target:{value:'general'}})
  fireEvent.click(screen.getByText('Save response'))
  await screen.findByText('Response saved.')
  expect(writes[0]).toEqual({expected_version:0,action:'respond',response:{plan:'week49',company:'general',source:'skip'}})
  fireEvent.click(screen.getByText('Remove response'))
  await screen.findByText('Response removed.')
  expect(writes[1]).toEqual({expected_version:1, action:'remove'})
  expect(radio.checked).toBe(false)
})

test('college consent is separate and a survey is never required to leave',async()=>{
  const writes=[]
  vi.stubGlobal('fetch',vi.fn(async (url,opts)=>{
    if(opts.body)writes.push(JSON.parse(opts.body))
    return new Response(JSON.stringify({version:writes.length,available:'Demo',enrolled:writes.length===1?'Demo':null}))
  }))
  render(<MemoryRouter><ResearchPage/></MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Invitation code'),{target:{value:'demo-code'}})
  fireEvent.click(screen.getByText('Join college pilot'))
  expect(writes).toHaveLength(0)
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Join college pilot'))
  fireEvent.click(await screen.findByText('Leave college pilot'))
  await screen.findByText('You left the college pilot.')
  expect(writes).toEqual([{action:'join',expected_version:0,code:'demo-code'},{action:'leave',expected_version:1}])
})

test('unknown costs and empty activity are distinct from a free billing period',()=>{
  expect(perActive(null,12)).toBeNull()
  expect(perActive(10,0)).toBeNull()
  expect(perActive(-5,2)).toBeNull()
  expect(perActive(0,4)).toBe(0)
  expect(perActive(1,4)).toBe(0.25)
})

test('billing reconciliation stays on device and partial estimates are labelled',()=>{
  const fetch=vi.fn()
  vi.stubGlobal('fetch',fetch)
  render(<ResearchReport analytics={{window_days:30,active_users:10,ai_calls:12,ai_unknown_cost_calls:1,known_estimated_usd:5}}/>)
  screen.getByText(/0.5000 \(partial\)/)
  fireEvent.change(screen.getByLabelText(/Matched provider/),{target:{value:'20'}})
  screen.getByText(/Actual cost.*2.0000/)
  expect(fetch).not.toHaveBeenCalled()
})
