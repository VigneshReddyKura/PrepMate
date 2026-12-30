import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,render,screen,fireEvent} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import HelpPage from '../src/pages/HelpPage'
import {saveSession,clearSession,sharedKey,accessError} from '../src/api'
import {installSessionGuard,idleLimit} from '../src/sessionGuard'
import {coreKey} from '../src/core'

const token=id=>'a.'+btoa(JSON.stringify({sub:id}))+'.b'
let stop
afterEach(()=>{
  stop?.()
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('help is public and the connection check is read only',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>new Response('{"ready":true}')))
  render(<MemoryRouter><HelpPage/></MemoryRouter>)
  expect(screen.getByRole('link',{name:/@gmail/}).getAttribute('href')).toMatch(/^mailto:/)
  fireEvent.click(screen.getByRole('button',{name:'Check connection'}))
  await screen.findByText(/can reach saved work/)
  screen.getByText(/HTTP 200/)
  expect(fetch.mock.calls[0][0]).toMatch(/\/ready$/)
  expect(fetch.mock.calls[0][1].headers).toBeUndefined()
})

test('idle expiry clears only this account on a shared computer',()=>{
  vi.useFakeTimers()
  saveSession({access_token:token('alice'),refresh_token:'session'},true)
  localStorage.setItem(coreKey(token('alice')),'draft')
  localStorage.setItem(coreKey(token('bob')),'second')
  sessionStorage.setItem('prepmate:intelligence','private')
  const redirect=vi.fn()
  stop=installSessionGuard(redirect)
  vi.advanceTimersByTime(idleLimit-10000)
  window.dispatchEvent(new Event('keydown'))
  vi.advanceTimersByTime(30000)
  expect(redirect).not.toHaveBeenCalled()
  vi.advanceTimersByTime(idleLimit)
  expect(redirect).toHaveBeenCalledWith('/login?expired=1')
  for(const key of ['access_token','refresh_token',sharedKey,coreKey(token('alice'))])expect(localStorage.getItem(key)).toBeNull()
  expect(localStorage.getItem(coreKey(token('bob')))).toBe('second')
  expect(sessionStorage.getItem('prepmate:intelligence')).toBeNull()
})

test('another tab logging out clears this tab and returns to sign-in',()=>{
  saveSession({access_token:token('alice')})
  const redirect=vi.fn()
  stop=installSessionGuard(redirect)
  sessionStorage.setItem('prepmate:intelligence','draft')
  localStorage.removeItem('access_token')
  window.dispatchEvent(new StorageEvent('storage',{key:'access_token'}))
  expect(redirect).toHaveBeenCalledWith('/login')
  expect(sessionStorage.getItem('prepmate:intelligence')).toBeNull()
})

test('normal logout preserves local quiz drafts',()=>{
  saveSession({access_token:token('alice')})
  stop=installSessionGuard()
  localStorage.setItem(coreKey(token('alice')),'draft')
  clearSession()
  expect(localStorage.getItem(coreKey(token('alice')))).toBe('draft')
})

test('email throttling gives a retry window and support reference',()=>{
  const response=new Response('',{status:429,headers:{'Retry-After':'3600','X-Request-ID':'sample-id'}})
  expect(accessError(response,{error:'Email delivery is temporarily limited.'}).message).toMatch(/Email delivery.*60 minutes.*sample-id/)
})

test('specific limits keep their explanation and never invent a wait time',()=>{
  const allowance='The AI usage allowance has been reached. Saved work is still available; try after the daily allowance resets.'
  expect(accessError(new Response('',{status:429}),{error:allowance}).message).toBe(allowance)
  const busy=new Response('',{status:429,headers:{'Retry-After':'60'}})
  expect(accessError(busy,{error:'Sign-in service is busy.'}).message).toBe('Sign-in service is busy. Try again in about 1 minute.')
  expect(accessError(busy,{}).message).toBe('Too many requests. Try again in about 1 minute.')
})
