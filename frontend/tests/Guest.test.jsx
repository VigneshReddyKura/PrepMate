import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,render,screen,fireEvent,act} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import Login from '../src/pages/Login'
import PracticePage from '../src/pages/PracticePage'

const button=name=>screen.getByRole('button',{name})
const click=name=>fireEvent.click(button(name))
const posts=fetch=>fetch.mock.calls.filter(([,options])=>options?.method==='POST').length
const mount=()=>render(<MemoryRouter initialEntries={['/login?mode=forgot']}><Login/></MemoryRouter>)
afterEach(()=>{cleanup();sessionStorage.clear();localStorage.clear();vi.useRealTimers();vi.unstubAllGlobals()})

test('guest progress is per-topic and retries only missed items',()=>{
  const fetch=vi.fn()
  vi.stubGlobal('fetch',fetch)
  render(<MemoryRouter><PracticePage/></MemoryRouter>)
  click('Queue')
  click('SQL')
  click('WHERE')
  click('Fundamentals')
  click('Next question')
  for(const answer of ['8','GET','Intersection','Referential integrity']){
    click(answer)
    click(answer==='Referential integrity'?'See results':'Next question')
  }
  screen.getByText('4 of 5 correct')
  click('Retry mistakes (1)')
  screen.getByText('Retry · Question 1 of 1')
  click('Stack')
  click('See results')
  screen.getByText('Retry · 1 of 1 correct')
  click('Try again')
  screen.getByText('Question 1 of 5')
  click('SQL')
  expect(button('WHERE').disabled).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
})

test('provider quota survives navigation and expires without automatic resubmission',async()=>{
  const fetch=vi.fn(async()=>new Response(JSON.stringify({error:'Email delivery is temporarily limited.'}),{status:429,headers:{'Retry-After':'60'}}))
  vi.stubGlobal('fetch',fetch)
  const view=mount()
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'student@example.org'}})
  click('Send recovery link')
  await screen.findByText(/Email delivery is temporarily limited/)
  expect(button('Send recovery link').disabled).toBe(true)
  click('Back to sign in')
  expect(button('Log In').disabled).toBe(false)
  click('Resend confirmation email')
  expect(button('Send a new link').disabled).toBe(true)
  click('Back to sign in')
  click('Sign Up')
  expect(button('Create account').disabled).toBe(true)
  view.unmount()
  vi.useFakeTimers()
  mount()
  expect(button('Send recovery link').disabled).toBe(true)
  act(()=>vi.advanceTimersByTime(61000))
  expect(button('Send recovery link').disabled).toBe(false)
  expect(posts(fetch)).toBe(1)
})

test('a successful recovery pauses extra mail requests but keeps sign-in available',async()=>{
  const fetch=vi.fn(async()=>new Response(JSON.stringify({success:true,message:'Check your mail'})))
  vi.stubGlobal('fetch',fetch)
  mount()
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'student@example.org'}})
  click('Send recovery link')
  await screen.findByText('Check your mail')
  cleanup()
  mount()
  expect(sessionStorage.getItem('prepmate:mail-request-time')).toMatch(/^\d+$/)
  expect(button('Send recovery link').disabled).toBe(true)
  click('Back to sign in')
  expect(button('Log In').disabled).toBe(false)
  click('Resend confirmation email')
  expect(button('Send a new link').disabled).toBe(true)
  click('Back to sign in')
  expect(posts(fetch)).toBe(1)
})

test('ordinary rate limits do not lock unrelated email actions',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>new Response('{}',{status:429})))
  mount()
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'student@example.org'}})
  click('Send recovery link')
  await screen.findByText(/Too many requests/)
  expect(button('Send recovery link').disabled).toBe(false)
})
