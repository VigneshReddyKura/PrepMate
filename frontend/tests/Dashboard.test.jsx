import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Dashboard from '../src/pages/Dashboard'
import InterviewPage from '../src/pages/InterviewPage'

let data, calls, failSave, conflict, failSummary
const copy = value => JSON.parse(JSON.stringify(value))
const response = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
const empty = () => ({ success: true, settings: { version: 0, status: 'new', stage: 'starting', target_role: '', resume_status: 'have' }, target_role: '', resume: null, roadmap: null, interviews: [], continue_work: [], communication: [], progress: { total: 0, completed: 0 }, next_action: { title: 'Start with your resume', description: 'Upload or build a resume.', to: '/resume', label: 'Add a resume', reason: 'Start your preparation' } })
const openGoal = async () => fireEvent.click(await screen.findByRole('button',{name:'Choose my goal'}))
const mount = () => render(<MemoryRouter><Dashboard /></MemoryRouter>)
beforeEach(() => {
  data = empty(); calls = []; failSave = false; conflict = false; failSummary = false
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname; const body = options.body ? JSON.parse(options.body) : null
    calls.push({ path, body, method: options.method })
    if (path === '/dashboard-summary') return failSummary ? response({ success: false, error: 'Could not load your preparation.' }, 503) : response(copy(data))
    if (path === '/preparation-settings' && options.method === 'PUT') {
      if (failSave) return response({ success: false, error: 'Save unavailable. Try again.' }, 503)
      if (conflict) return response({ success: false, error: 'Your preparation goal changed in another tab.' }, 409)
      data.settings = { ...body, version: data.settings.version + 1 }; delete data.settings.expected_version
      data.target_role = body.target_role
      data.next_action = { title: `Prepare for ${body.target_role || 'your next step'}`, description: 'Your saved goal guides this step.', to: '/roadmap?role=' + encodeURIComponent(body.target_role), label: 'Create preparation plan' }
      return response({ success: true, settings: copy(data.settings) })
    }
    if (path === '/preparation-settings') return response({ success: true, settings: { ...data.settings, version: 3, target_role: 'Saved elsewhere' } })
    if (path === '/interviews') return response({ success: true, interviews: [] })
    throw new Error('Unexpected request: ' + path)
  }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('a new user gets optional setup and no empty progress sections', async () => {
  mount(); await openGoal(); await screen.findByRole('heading', { name: 'What are you working towards?' })
  expect(screen.getByRole('button', { name: 'Skip for now' })).toBeTruthy()
  expect(screen.getByText('No resume selected yet')).toBeTruthy()
  expect(screen.queryByText('No score yet')).toBeNull()
  expect(screen.queryByText(/View weekly summary/)).toBeNull()
  expect(screen.queryByText('Weekly activity')).toBeNull()
  expect(screen.queryByText('Take optional diagnostic')).toBeNull()
  expect(screen.getAllByText('Your first practice set').length).toBeGreaterThan(0)
  expect(screen.getByText(/Use a Core pilot invitation/).getAttribute('href')).toBe('/pilot')
  expect(calls.some(c => c.method === 'PUT')).toBe(false)
})

test('saving a goal persists choices and refreshes the next action', async () => {
  mount(); await openGoal(); await screen.findByRole('heading', { name: 'What are you working towards?' })
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Backend Developer' } })
  fireEvent.change(screen.getByLabelText('Where are you in your preparation?'), { target: { value: 'practising' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save my goal' }))
  await screen.findByRole('heading', { name: 'Prepare for Backend Developer' })
  const save = calls.find(c => c.method === 'PUT')
  expect(save.body.stage).toBe('practising'); expect(save.body.expected_version).toBe(0)
  expect(screen.queryByRole('heading', { name: 'What are you working towards?' })).toBeNull()
})

test('skip is durable and does not reappear when the dashboard is reopened', async () => {
  const view = mount(); await openGoal(); await screen.findByRole('button', { name: 'Skip for now' })
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Unconfirmed role' } })
  fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
  await screen.findByText(/Setup skipped/)
  expect(data.settings.status).toBe('skipped')
  expect(data.settings.target_role).toBe('')
  view.unmount(); mount(); await screen.findByRole('heading', { name: /Prepare for/ })
  expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Choose my goal' }))
  expect(screen.getByRole('button', { name: 'Save my goal' })).toBeTruthy()
})

test('failed save keeps the entered goal and supports an explicit reload after conflict', async () => {
  conflict = true; mount(); await openGoal(); await screen.findByLabelText('Target role')
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'My unsaved role' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save my goal' })); await screen.findByRole('alert')
  expect(screen.getByLabelText('Target role').value).toBe('My unsaved role')
  fireEvent.click(screen.getByRole('button', { name: 'Reload saved goal' }))
  await waitFor(() => expect(screen.getByLabelText('Target role').value).toBe('Saved elsewhere'))
})

test('canceling a goal edit preserves the saved goal without a write', async () => {
  data.settings = { ...data.settings, version: 1, status: 'complete', target_role: 'Backend Developer' }; data.target_role = 'Backend Developer'
  mount(); await screen.findByRole('button', { name: 'Change my goal' })
  fireEvent.click(screen.getByRole('button', { name: 'Change my goal' }))
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Unsaved change' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(data.settings.target_role).toBe('Backend Developer')
  expect(calls.some(c => c.method === 'PUT')).toBe(false)
})

test('existing users keep access to saved work without being forced through setup', async () => {
  data.resume = { id: 'resume', uploaded_at: '2026-10-24T10:00:00Z', parsed_data: { name: 'Candidate' } }
  data.continue_work = [{ kind: 'interview', title: 'Continue your interview', detail: 'Your answers are saved.', to: '/interview?session=existing', saved_at: '2026-10-24T10:00:00Z' }]
  mount(); await screen.findByRole('heading', { name: 'Pick up where you left off' })
  expect(screen.queryByRole('button', { name: 'Save my goal' })).toBeNull()
  expect(screen.getByRole('link', { name: /Continue your interview/ }).getAttribute('href')).toBe('/interview?session=existing')
  fireEvent.click(screen.getByRole('button', { name: 'Choose my goal' }))
  expect(screen.getByRole('button', { name: 'Save my goal' })).toBeTruthy()
})

test('feedback action links to its exact saved question and zero scores remain visible', async () => {
  data.settings.status = 'complete'; data.settings.target_role = 'Backend Developer'; data.target_role = 'Backend Developer'
  data.next_action = { title: 'Practise from feedback', description: 'Explain a tradeoff.', to: '/interview?session=existing#question-2', label: 'Review and retry' }
  data.interviews = [{ id: 'existing', score: 0, has_feedback: true, completed: true, target_role: 'Backend Developer' }]
  mount(); await screen.findByRole('link', { name: 'Review and retry →' })
  expect(screen.getByRole('link', { name: 'Review and retry →' }).getAttribute('href')).toBe('/interview?session=existing#question-2')
  expect(screen.getAllByText('0/100').length).toBeGreaterThan(0)
})

test('the plan moves on from finished practice to the interview, then to the weak answer', async () => {
  const today = new Date().toISOString()
  data.practice = { topics: {}, index: {}, skills: [], mocks: [], labs: {}, limit: 100, version: 1, history: [{ id: 'set', completed_at: today, count: 5, correct: 3 }],
    learning: { seen: 5, recommended: ['a', 'b'], reason: 'Due now', diagnostic: [] } }
  data.weak_answer = null
  const view = mount(); const start = await screen.findByRole('link', { name: /Start interview/ })
  expect(start.getAttribute('href')).toBe('/interview?mode=quick&role=')
  expect(screen.getByText('1 of 2 done')).toBeTruthy()
  view.unmount()
  data.interviews = [{ id: 'done', completed: true, has_feedback: true, created_at: today, score: 60 }]
  data.weak_answer = { to: '/interview?session=done#question-2', description: 'Explain the tradeoff.' }
  mount(); const fix = await screen.findByRole('link', { name: /^Review and retry/ })
  expect(fix.getAttribute('href')).toBe('/interview?session=done#question-2')
  expect(screen.getByText('2 of 3 done')).toBeTruthy()
})

test('load failures provide retry without fabricating progress', async () => {
  failSummary = true; mount(); await screen.findByRole('alert')
  expect(screen.queryByRole('progressbar')).toBeNull()
  failSummary = false; fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('link', { name: /Start daily quiz/ })
})

test('navigation leads with the loop and keeps every other tool under More', async () => {
  mount()
  const nav = await screen.findByRole('navigation', {name:'Student navigation'})
  const menu = document.querySelector('dialog')
  menu.showModal = () => menu.setAttribute('open','')
  menu.close = () => menu.removeAttribute('open')
  expect(within(nav).getAllByRole('link').map(link=>[link.textContent,link.getAttribute('href')])).toEqual([
    ['Home','/dashboard'],['Practice','/core'],['Interview','/interview'],['Weak areas','/progress']])
  fireEvent.click(within(nav).getByRole('button',{name:'More'}))
  expect(screen.getByRole('dialog',{name:'More'})).toBeTruthy()
  const reachable=within(menu).getAllByRole('link').map(link=>link.getAttribute('href'))
  for(const path of ['/core?tab=plan','/core?tab=paths','/roadmap','/intelligence','/core?tab=bank','/practice','/core?tab=mocks','/communication',
    '/interview?mode=quick','/pitch','/resume','/explore-roles','/jobs','/jd-match','/cover-letter','/core?tab=history','/help','/feedback',
    '/research','/pilot','/account','/usage','/privacy'])expect(reachable).toContain(path)
  expect(within(menu).getByRole('link',{name:'Resume builder'}).getAttribute('href')).toBe('/resume/build')
  fireEvent.click(within(menu).getByRole('link',{name:'Resume'}))
  expect(menu.hasAttribute('open')).toBe(false)
})

test('interview entry point accepts a role from the dashboard without starting AI', async () => {
  render(<MemoryRouter initialEntries={['/interview?role=Data%20Analyst']}><Routes><Route path="/interview" element={<InterviewPage />} /></Routes></MemoryRouter>)
  const input = await screen.findByPlaceholderText('e.g. Backend Developer')
  expect(input.value).toBe('Data Analyst')
  expect(calls.some(c => c.path === '/start-interview')).toBe(false)
})

test('schedule and optional pilot are explicit choices and appear on the dashboard', async () => {
  mount(); await openGoal()
  fireEvent.change(await screen.findByLabelText('Target role'), { target: { value:'Backend Developer' } })
  fireEvent.change(screen.getByLabelText(/Interview date/), {target:{value:'2030-02-01'}})
  fireEvent.change(screen.getByLabelText(/Daily practice budget/), {target:{value:'5'}})
  const pilot = screen.getByRole('checkbox',{name:/Join the four-week/})
  expect(pilot.checked).toBe(false)
  fireEvent.click(pilot)
  fireEvent.click(screen.getByText('Save my goal'))
  await screen.findByText('Today’s plan')
  await screen.findByText(/Share pilot feedback/)
  expect(calls.find(c=>c.method==='PUT').body).toMatchObject({daily_minutes:5,interview_date:'2030-02-01',pilot:true})
})
