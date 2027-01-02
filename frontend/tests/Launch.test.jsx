import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import ProtectedRoute from '../src/components/ProtectedRoute'
import AccountPage from '../src/pages/AccountPage'
import Login from '../src/pages/Login'
import { destination, clearMyDrafts } from '../src/studentSession'
import { dailyPlan } from '../src/daily'

afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();sessionStorage.clear()})

function Result(){
  const {search} = useLocation()
  return <p>{search}</p>
}

test('guide entry returns to quick practice after login and confirmation resend',async()=>{
  const calls=[]
  vi.stubGlobal('fetch',vi.fn(async (url,options)=>{
    calls.push([new URL(url).pathname,JSON.parse(options.body)])
    if(calls.length===1)return new Response(JSON.stringify({success:false,error:'Confirm your email before signing in.'}),{status:400})
    return new Response(JSON.stringify({success:true,message:'Check your inbox',access_token:'test'}))
  }))
  render(<MemoryRouter initialEntries={['/interview?mode=quick']}>
    <Routes>
      <Route path="/interview" element={<ProtectedRoute><Result/></ProtectedRoute>}/>
      <Route path="/login" element={<Login/>}/>
    </Routes>
  </MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Email'),{target:{value:'test@example.org'}})
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'synthetic-password'}})
  fireEvent.click(screen.getByText('Log In'))
  await screen.findByRole('heading',{name:'Check your email'})
  fireEvent.click(screen.getByText('Resend email'))
  await screen.findByText('Check your inbox')
  fireEvent.click(screen.getByText('Sign in'))
  expect(calls[1]).toEqual(['/resend-confirmation',{email:'test@example.org'}])
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'synthetic-password'}})
  fireEvent.click(screen.getByText('Log In'))
  await screen.findByText('?mode=quick')
})

test('only known student pages can be restored',()=>{
  for(const pathname of ['//outside.invalid','https://outside.invalid','/login','/reset-password','/unknown']){
    expect(destination({pathname})).toBe('/dashboard')
  }
  expect(destination({pathname:'/pilot'})).toBe('/pilot')
  expect(destination({pathname:'/interview',search:'?session=a',hash:'#question-3'})).toBe('/interview?session=a#question-3')
})

test('optional cleanup only removes current student drafts',()=>{
  const token='x.'+btoa(JSON.stringify({sub:'alice'}))+'.x'
  for(const store of [sessionStorage,localStorage]){
    for(const key of ['interview','resume-builder','cover-letter'])store.setItem('prepmate:'+key+':alice:123','test')
    store.setItem('prepmate:interview:alice2:123','test')
    store.setItem('other','test')
  }
  expect(clearMyDrafts(token,[localStorage,sessionStorage])).toBe(true)
  for(const store of [sessionStorage,localStorage]){
    expect(store.length).toBe(2)
    expect(store.getItem('prepmate:interview:alice2:123')).toBe('test')
  }
})

test('a student deferring resume setup gets a role-based quick interview',()=>{
  const data={settings:{resume_status:'later'},target_role:'Data analyst',next_action:{to:'/resume'}}
  expect(dailyPlan(data).items[0].to).toBe('/interview?mode=quick&role=Data%20analyst')
})

test('account deletion requires explicit review and refuses stale confirmation after cancel',async()=>{
  const calls=[]
  vi.stubGlobal('fetch',vi.fn(async (url,options)=>{
    if(url.endsWith('/account/delete')) calls.push(JSON.parse(options.body))
    return new Response(JSON.stringify({success:false,error:'Check your password'}),{status:403})
  }))
  render(<MemoryRouter><AccountPage/></MemoryRouter>)
  fireEvent.click(screen.getByText('Review account deletion'))
  const button=screen.getByText('Permanently delete my account')
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Current password'),{target:{value:'test-only'}})
  fireEvent.change(screen.getByLabelText('Type DELETE to confirm'),{target:{value:'DELETE'}})
  fireEvent.click(button)
  await screen.findByText('Check your password')
  expect(calls).toEqual([{password:'test-only',confirmation:'DELETE'}])
  expect(button.disabled).toBe(true)
  fireEvent.click(screen.getByText('Cancel'))
  fireEvent.click(screen.getByText('Review account deletion'))
  expect(screen.getByLabelText('Type DELETE to confirm').value).toBe('')
})
