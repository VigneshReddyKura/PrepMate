import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { StrictMode } from 'react'
import Login from '../src/pages/Login'
import { emailHint, inboxLink, passwordChecks, readAuthLink, startGoogle } from '../src/signIn'

let replies, posts, options
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const session = { success: true, access_token: 'fresh', refresh_token: 'fresh-refresh' }
const jwt = email => 'x.' + btoa(JSON.stringify({ email })) + '.x'
function Here() { const { pathname, search } = useLocation(); return <p>at {pathname + search}</p> }
const mount = path => render(<StrictMode><MemoryRouter initialEntries={[path]}><Routes><Route path="/login" element={<Login />} /><Route path="*" element={<Here />} /></Routes></MemoryRouter></StrictMode>)
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = name => fireEvent.click(screen.getByRole('button', { name }))
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); posts = []; replies = {}; options = { success: true, email_code: true, google_url: null }
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const path = new URL(url).pathname
    if (path === '/auth-options') return options ? json(options) : json({ success: false, error: 'Not Found' }, 404)
    posts.push([path, JSON.parse(init.body)])
    return replies[path]?.() ?? json({ success: true, message: 'Sent again' })
  }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })
async function signUp(email = 'new@gmail.com') {
  mount('/login?mode=signup')
  type('Email', email); type('Password', 'river-stone-42-maple')
  click('Create account')
  await screen.findByRole('heading', { name: 'Check your email' })
}

test('signup leads to one clear screen and a code signs the student in', async () => {
  await signUp()
  expect(screen.getByText('new@gmail.com')).toBeTruthy()
  expect(screen.getByText(/Open Gmail/).href).toBe('https://mail.google.com/mail/')
  expect(screen.getByRole('button', { name: /Resend email in/ }).disabled).toBe(true)
  replies['/confirm-email'] = () => json({ success: false, error: 'This code is wrong, expired or already used.' }, 400)
  type('Code from the email', '12 34-56')
  click('Confirm email')
  await screen.findByText(/This code is wrong/)
  replies['/confirm-email'] = () => json(session)
  click('Confirm email')
  await screen.findByText('at /dashboard')
  expect(posts.at(-1)).toEqual(['/confirm-email', { email: 'new@gmail.com', code: '123456' }])
  expect(localStorage.getItem('access_token')).toBe('fresh')
  expect(sessionStorage.getItem('prepmate:check-email')).toBeNull()
})

test('the check-email screen survives a reload and an older server simply hides the code box', async () => {
  await signUp('a@college.edu')
  cleanup(); options = null
  mount('/login')
  await screen.findByRole('heading', { name: 'Check your email' })
  expect(screen.getByText('a@college.edu')).toBeTruthy()
  expect(screen.queryByLabelText('Code from the email')).toBeNull()
  expect(screen.queryByText(/Open Gmail/)).toBeNull()
  click('Sign in')
  screen.getByRole('heading', { name: 'Welcome back' })
  cleanup(); mount('/login')
  screen.getByRole('heading', { name: 'Welcome back' })
})

test('a wrong address can be corrected without waiting, but the same address must wait', async () => {
  await signUp('me@gmial.com')
  click('Change email')
  expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(true)
  fireEvent.click(screen.getByText('me@gmail.com'))
  expect(screen.getByLabelText('Email').value).toBe('me@gmail.com')
  expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(false)
})

test('resend becomes available after a minute', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await signUp()
  await act(async () => {}) // Start the countdown before moving time.
  await act(async () => { vi.advanceTimersByTime(61000) })
  click('Resend email')
  await screen.findByText('Sent again')
  expect(posts.at(-1)).toEqual(['/resend-confirmation', { email: 'new@gmail.com' }])
})

test('signing in before confirming explains it; a wrong password stays on the form', async () => {
  replies['/login'] = () => json({ success: false, error: 'Wrong email or password.' }, 400)
  mount('/login')
  type('Email', 'a@b.edu'); type('Password', 'whatever'); click('Log In')
  await screen.findByText('Wrong email or password.')
  replies['/login'] = () => json({ success: false, error: 'Confirm your email before signing in.' }, 400)
  click('Log In')
  await screen.findByText(/isn’t confirmed yet/)
  expect(screen.getByRole('button', { name: 'Resend email' }).disabled).toBe(false)
})

test('a failed email is reported and never shown as sent', async () => {
  replies['/signup'] = () => json({ success: false, error: 'We could not send the email.' }, 503)
  mount('/login?mode=signup')
  type('Email', 'a@b.edu'); type('Password', 'river-stone-42-maple'); click('Create account')
  await screen.findByText(/We could not send the email/)
  expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(false)
  expect(screen.queryByRole('heading', { name: 'Check your email' })).toBeNull()
})

test('a confirmed link offers one tap in, using only the refresh token', async () => {
  replies['/refresh-session'] = () => json(session)
  mount('/login#access_token=' + jwt('me@b.edu') + '&refresh_token=refresh-token-1&type=signup')
  await screen.findByRole('heading', { name: 'Your email is confirmed' })
  expect(screen.getByText('me@b.edu')).toBeTruthy()
  expect(posts).toEqual([]); expect(localStorage.getItem('access_token')).toBeNull()
  click('Continue to PrepMate')
  await screen.findByText('at /dashboard')
  expect(posts).toEqual([['/refresh-session', { refresh_token: 'refresh-token-1' }]])
})

test('a new-style link is used only after a tap, so mail scanners cannot use it up', async () => {
  replies['/confirm-email'] = () => json(session)
  mount('/login#type=signup&token_hash=' + 'h'.repeat(40))
  await screen.findByRole('heading', { name: 'Confirm your email' })
  expect(posts).toEqual([])
  click('Confirm my email')
  await screen.findByText('at /dashboard')
  expect(posts).toEqual([['/confirm-email', { token_hash: 'h'.repeat(40) }]])
})

test('an expired link says so and can send a new one', async () => {
  mount('/login#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid')
  await screen.findByRole('heading', { name: /This link has expired/ })
  type('Email', 'a@b.edu'); click('Send a new link')
  await screen.findByRole('heading', { name: 'Check your email' })
  expect(posts).toEqual([['/resend-confirmation', { email: 'a@b.edu' }]])
})

test('Google appears only when the server offers it and finishes once in the same tab', async () => {
  const view = mount('/login')
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  expect(screen.queryByText('Continue with Google')).toBeNull()
  view.unmount()
  options.google_url = 'https://p.supabase.co/auth/v1/authorize?provider=google'
  mount('/login'); await screen.findByText('Continue with Google'); cleanup()

  const url = new URL(await startGoogle(options.google_url, { pathname: '/core', search: '?tab=mocks', hash: '' }, true))
  const { verifier } = JSON.parse(sessionStorage.getItem('prepmate:google-sign-in'))
  expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
  expect(url.href).not.toContain(verifier)
  replies['/auth/google'] = () => json(session)
  mount('/login?code=google-return-code')
  await screen.findByText('at /core?tab=mocks')
  expect(posts).toEqual([['/auth/google', { code: 'google-return-code', verifier }]])
  expect(sessionStorage.getItem('prepmate:google-sign-in')).toBeNull()
  expect(localStorage.getItem('prepmate:shared-session') || Object.keys(localStorage).some(k => k.includes('shared'))).toBeTruthy()
})

test('a Google code from another browser is refused, and unsafe addresses are never opened', async () => {
  mount('/login?code=someone-elses-code')
  await screen.findByText(/Google sign-in did not finish/)
  expect(posts).toEqual([])
  await expect(startGoogle('https://p.supabase.co/other', null, false)).rejects.toThrow(/unavailable/)
  await expect(startGoogle('javascript:alert(1)', null, false)).rejects.toThrow()
})

test('the password can be shown, and hints follow what is typed', () => {
  mount('/login?mode=signup')
  expect(screen.getByLabelText('Password').type).toBe('password')
  click('Show password')
  expect(screen.getByLabelText('Password').type).toBe('text')
  expect(passwordChecks('aaaaaaaaaaaa').map(c => c.ok)).toEqual([true, false])
  expect(passwordChecks('Nikhil@2004', 'nikhil@b.edu').map(c => c.ok)).toEqual([true, false])
  for (const easy of ['Password@123', '98765432', 'qwerty12']) expect(passwordChecks(easy).map(c => c.ok)).toEqual([true, false])
  expect(passwordChecks('river42x', 'a@b.edu').map(c => c.ok)).toEqual([true, true])
})

test('email hints only fix clear mistakes', () => {
  expect(emailHint('Me@gmial.com')).toBe('Me@gmail.com')
  expect(emailHint('a@college.con')).toBe('a@college.com')
  for (const fine of ['a@gmail.com', 'a@ymail.com', 'a@mail.com', 'a@iith.ac.in', 'a@yahoo.co.in', 'a@', 'a']) expect(emailHint(fine)).toBe('')
  expect(inboxLink('a@outlook.in').label).toBe('Open Outlook')
  expect(inboxLink('a@college.edu')).toBeNull()
  expect(readAuthLink('#practice', '')).toBeNull()
  expect(readAuthLink('#access_token=x&refresh_token=long-enough-token', '')).toBeNull()
})

test('signup asks only for an email and a password, and shared mode stays on sign-in', () => {
  mount('/login')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Shared computer' }))
  screen.getByText(/signed out after 15 minutes/)
  click('Sign Up')
  expect(document.querySelectorAll('form input')).toHaveLength(2)
  screen.getByText('At least 8 characters')
  type('Password', 'aaaaaaaaaaaa'); screen.getByText(/Too easy to guess/)
  type('Password', 'river-stone-42-maple'); screen.getByText('Good password')
  click('Sign in')
  expect(screen.getByRole('checkbox').checked).toBe(false)
})
