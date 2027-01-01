import { beforeEach, afterEach, test, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import InterviewPage from '../src/pages/InterviewPage'
import { draftKey } from '../src/interview'

const ID = '44444444-4444-4444-8444-444444444444'
const token = `header.${btoa(JSON.stringify({ sub: 'test-user' }))}.signature`
let resumeId, projects = null, quickEnabled, db, failReply, failAssessment, failLoad, delayAssessment, fetchMock
const copy = value => JSON.parse(JSON.stringify(value))
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const feedback = { score: 73, overall_feedback: 'Your API example explained ownership clearly; cover index tradeoffs next.',
  strengths: ['Clear explanation of authorization'], areas_to_improve: ['Compare the cost of reads and writes when indexing'] }
const mount = (path = `/interview?session=${ID}`) => render(<MemoryRouter initialEntries={[path]}><InterviewPage /></MemoryRouter>)

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); localStorage.setItem('access_token', token)
  Element.prototype.scrollIntoView = vi.fn()
  resumeId = 'r1'; quickEnabled = true; failReply = false; failAssessment = false; failLoad = false; delayAssessment = null
  db = { id: ID, transcript: [{ role: 'interviewer', content: 'How do you protect task ownership?',
    context: { target_role: 'Backend Developer', interview_type: 'mixed' } }],
  completed: false, version: 0, feedback: null, created_at: '2026-10-23T09:00:00Z' }
  fetchMock = vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname
    if (path === '/interviews/'+ID+'/transcribe') {
      expect(options.body.get('expected_version')).toBe('0')
      return response({success:true,text:'A spoken example'})
    }
    const body = options.body ? JSON.parse(options.body) : null
    if (path === '/interview-projects') return projects ? response({ success: true, projects }) : response({ success: false, error: 'Not Found' }, 404)
    if (path === '/preparation-resume') return resumeId === undefined ? response({ success: false, error: 'Unavailable' }, 500) : response({ success: true, resume_id: resumeId })
    if (path === '/health') return response({ quick_interview: quickEnabled })
    if (path === '/interviews') return response({ success: true, interviews: [{ id: ID, target_role: 'Backend Developer', interview_type: 'mixed', created_at: db.created_at,
      answer_count: db.transcript.filter(t => t.role === 'candidate').length, completed: db.completed, has_feedback: !!db.feedback, score: db.feedback?.score }] })
    if (path === `/interviews/${ID}`) {
      if (failLoad) return response({ success: false, error: 'Could not load your saved interview.' }, 503)
      return response({ success: true, interview: copy(db) })
    }
    if (path === '/start-interview') return response({ success: true, session_id: ID })
    if (path === '/interview-message') {
      if (!db.transcript.some(t => t.request_id === body.request_id)) {
        db.transcript.push({ role: 'candidate', content: body.answer, request_id: body.request_id }); db.version++
      }
      if (failReply) return response({ success: false, error: 'The interviewer is temporarily unavailable.' }, 502)
      db.transcript.push({ role: 'interviewer', content: 'How did you test that?' }); db.version++
      return response({ success: true, transcript: copy(db.transcript), is_complete: false, version: db.version })
    }
    if (path === '/end-interview') {
      db.completed = true
      if (failAssessment) return response({ success: false, error: 'Assessment is temporarily unavailable.' }, 502)
      if (delayAssessment) await delayAssessment
      db.feedback = copy(feedback)
      return response({ success: true, feedback })
    }
    throw new Error('Unexpected request: ' + path)
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('failed interviewer reply stays saved, visible, discoverable and recoverable after leaving', async () => {
  mount()
  const input = await screen.findByLabelText('Your answer')
  fireEvent.change(input, { target: { value: 'I filter every query by the authenticated user ID.\nI test other-user access.' } })
  failReply = true
  fireEvent.click(screen.getByRole('button', { name: 'Send answer' }))
  await screen.findByText('The interviewer is temporarily unavailable.')
  await screen.findByRole('button', { name: 'Retry interviewer reply' })
  expect(screen.getByText(/I filter every query/).textContent).toContain('\n')
  expect(screen.queryByLabelText('Your answer')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'All interviews' }))
  await screen.findByText('Saved interviews')
  fireEvent.click(await screen.findByRole('button', { name: /Backend Developer.*Continue/ }))
  await screen.findByRole('button', { name: 'Retry interviewer reply' })
  failReply = false
  fireEvent.click(screen.getByRole('button', { name: 'Retry interviewer reply' }))
  await screen.findByText('How did you test that?')
  expect(db.transcript.filter(t => t.role === 'candidate')).toHaveLength(1)
  expect((await screen.findByLabelText('Your answer')).value).toBe('')
})

test('assessment failure is visible, survives remount, retries and reopens the same report', async () => {
  db.transcript.push({ role: 'candidate', content: 'I filter each query by the current user.' }, { role: 'interviewer', content: 'Explain index tradeoffs.' })
  let page = mount()
  await screen.findByLabelText('Your answer')
  failAssessment = true
  fireEvent.click(screen.getByRole('button', { name: 'Finish interview & assess' }))
  await screen.findByText('Assessment is temporarily unavailable.')
  await screen.findByRole('button', { name: 'Assess my interview' })
  page.unmount(); page = mount()
  await screen.findByRole('button', { name: 'Assess my interview' })
  expect(screen.queryByLabelText('Your answer')).toBeNull()
  failAssessment = false
  fireEvent.click(screen.getByRole('button', { name: 'Assess my interview' }))
  await screen.findByText('Your interview report')
  expect(screen.getByText('Clear explanation of authorization')).toBeTruthy()
  expect(screen.getByText('73')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Download report' })).toBeTruthy()
  page.unmount(); mount()
  await screen.findByText('Your interview report')
  fireEvent.click(screen.getByRole('button', { name: 'Back to saved interviews' }))
  expect(await screen.findByRole('button', { name: /View report · 73\/100/ })).toBeTruthy()
})

test('unsent multiline draft survives navigation and refresh without submitting it', async () => {
  let page = mount()
  fireEvent.change(await screen.findByLabelText('Your answer'), { target: { value: 'Draft reasoning\nConcrete example' } })
  expect(screen.getByRole('button', { name: 'Send answer' }).disabled).toBe(false)
  page.unmount(); page = mount()
  expect((await screen.findByLabelText('Your answer')).value).toBe('Draft reasoning\nConcrete example')
  expect(db.transcript).toHaveLength(1)
  expect(sessionStorage.getItem(draftKey(token, ID))).toContain('Draft reasoning')
  page.unmount()
})

test('a lost success response is reconciled from the saved transcript without retaining a duplicate draft', async () => {
  const key = draftKey(token, ID)
  sessionStorage.setItem(key, JSON.stringify({ text: 'Already saved', requestId: 'request-one' }))
  db.transcript.push({ role: 'candidate', content: 'Already saved', request_id: 'request-one' }, { role: 'interviewer', content: 'Next question?' })
  mount()
  expect((await screen.findByLabelText('Your answer')).value).toBe('')
  expect(sessionStorage.getItem(key)).toBeNull()
  expect(screen.getByText('Already saved')).toBeTruthy()
})

test('saved interview load error has a working retry', async () => {
  failLoad = true
  mount()
  await screen.findByRole('alert')
  failLoad = false
  fireEvent.click(screen.getByRole('button', { name: 'Retry loading' }))
  expect(await screen.findByLabelText('Your answer')).toBeTruthy()
})

test('an assessment in flight cannot double-submit and does not update an unmounted page', async () => {
  db.transcript.push({ role: 'candidate', content: 'My answer' }, { role: 'interviewer', content: 'Next question?' })
  let finish
  delayAssessment = new Promise(resolve => { finish = resolve })
  const page = mount()
  await screen.findByLabelText('Your answer')
  fireEvent.click(screen.getByRole('button', { name: 'Finish interview & assess' }))
  expect((await screen.findByRole('button', { name: 'Preparing report…' })).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Preparing report…' }))
  expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/end-interview'))).toHaveLength(1)
  page.unmount()
  finish()
  await waitFor(() => expect(db.feedback?.score).toBe(73))
  mount()
  expect(await screen.findByText('Your interview report')).toBeTruthy()
})

test('new interview validates a role, sends mixed settings and opens its saved URL', async () => {
  mount('/interview')
  await screen.findByText('Saved interviews')
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Backend Developer' } })
  fireEvent.change(screen.getByLabelText('Interview type'), { target: { value: 'mixed' } })
  fireEvent.click(screen.getByRole('button', { name: 'Start interview' }))
  await screen.findByLabelText('Your answer')
  const call = fetchMock.mock.calls.find(([url]) => url.endsWith('/start-interview'))
  expect(JSON.parse(call[1].body)).toEqual({ target_role: 'Backend Developer', interview_type: 'mixed' })
  expect(screen.getByText('Backend Developer · mixed')).toBeTruthy()
})


test('a separate unsent draft survives recovery of an earlier pending answer', async () => {
  const key = draftKey(token, ID)
  sessionStorage.setItem(key, JSON.stringify({ text: 'A separate draft to keep', requestId: 'new-draft' }))
  db.transcript.push({ role: 'candidate', content: 'Earlier saved answer', request_id: 'earlier-request' })
  mount()
  await screen.findByRole('button', { name: 'Retry interviewer reply' })
  expect(screen.getByText(/Your separate unsent draft is kept/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry interviewer reply' }))
  expect((await screen.findByLabelText('Your answer')).value).toBe('A separate draft to keep')
  expect(sessionStorage.getItem(key)).toContain('A separate draft to keep')
})

test('quick practice keeps role and restores the saved question limit', async () => {
  db.transcript[0].context.question_limit = 3
  mount('/interview?mode=quick&role=QA')
  fireEvent.click(await screen.findByRole('button', {name: 'Start quick practice'}))
  await screen.findByText(/0 of 3 answers saved/)
  const call = fetchMock.mock.calls.find(([url]) => url.endsWith('/start-interview'))
  expect(JSON.parse(call[1].body)).toMatchObject({ quick: true, target_role: 'QA' })
})

test('legacy backend cannot start a full interview in place of quick practice', async () => {
  quickEnabled = false
  mount('/interview?mode=quick&role=QA')
  fireEvent.click(await screen.findByRole('button', {name: 'Start quick practice'}))
  await screen.findByText(/Quick practice is currently unavailable/)
  expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/start-interview'))).toBe(false)
})

test('audio requires explicit transcription and review before appending to a typed draft', async () => {
  const create=URL.createObjectURL, revoke=URL.revokeObjectURL
  URL.createObjectURL=vi.fn(()=> 'blob:demo')
  URL.revokeObjectURL=vi.fn()
  try {
    mount()
    const draft=await screen.findByLabelText('Your answer')
    fireEvent.change(draft,{target:{value:'Existing text'}})
    fireEvent.change(screen.getByLabelText('Upload audio'),{target:{files:[new File(['test'],'sample.wav')]}})
    expect(fetchMock.mock.calls.some(([url])=>url.endsWith('/transcribe'))).toBe(false)
    fireEvent.click(await screen.findByText('Transcribe'))
    const transcript=await screen.findByLabelText('Review transcript')
    expect(draft.value).toBe('Existing text')
    fireEvent.change(transcript,{target:{value:'Corrected example'}})
    fireEvent.click(screen.getByText('Append to typed answer'))
    expect(draft.value).toBe('Existing text\nCorrected example')
    expect(fetchMock.mock.calls.some(([url])=>url.endsWith('/interview-message'))).toBe(false)
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  } finally {cleanup();URL.createObjectURL=create;URL.revokeObjectURL=revoke}
})

test('a report points to the weakest answer still waiting for a retry', async () => {
  const review = (question_number, score, retries = []) => ({ question_number, score, question: 'Q', answer: 'A', evidence_quote: 'A', retries,
    rubric: { relevance: 20, reasoning: 15, examples: 8, structure: 5, explanation: 'Clear direction.' }, strengths: [], gaps: [], improved_outline: [],
    practice_task: { title: 'Practise', instructions: 'Try again', success_criteria: 'One result' } })
  db.completed = true; db.feedback = { ...feedback, reviews: [review(1, 65), review(2, 50), review(3, 90)] }
  const page = mount()
  expect((await screen.findByRole('link', { name: /Fix your weakest answer/ })).getAttribute('href')).toBe(`/interview?session=${ID}#question-2`)
  expect(screen.getByRole('link', { name: 'Continue today’s plan' }).getAttribute('href')).toBe('/dashboard')
  page.unmount(); db.feedback.reviews = [review(3, 90)]
  mount(); await screen.findByText('Your interview report')
  expect(screen.queryByRole('link', { name: /Fix your weakest answer/ })).toBeNull()
})

test('a project interview starts from a resume project and sends its description', async () => {
  projects = [{ title: 'Hostel chat', description: 'A chat app with saved messages and login.' }]
  mount('/interview?type=project&mode=quick&role=Developer')
  const box = await screen.findByLabelText('Describe your project')
  fireEvent.change(box, { target: { value: 'Too short' } })
  fireEvent.submit(box.closest('form'))
  await screen.findByText('Describe your project in at least 30 characters.')
  fireEvent.click(screen.getByRole('button', { name: 'Hostel chat' }))
  expect(box.value).toBe('Hostel chat. A chat app with saved messages and login.')
  fireEvent.click(screen.getByRole('button', { name: 'Start quick practice' }))
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/start-interview'))).toBe(true))
  const body = JSON.parse(fetchMock.mock.calls.find(([url]) => url.endsWith('/start-interview'))[1].body)
  expect(body).toMatchObject({ interview_type: 'project', project: box.value, quick: true, target_role: 'Developer' })
  projects = null
})

test('an older server does not offer project interviews', async () => {
  mount('/interview?type=project')
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/interview-projects'))).toBe(true))
  await screen.findByText('Saved interviews')
  expect(screen.queryByRole('option', { name: 'My project' })).toBeNull()
  expect(screen.getByLabelText('Interview type').value).toBe('technical')
})

test('without a resume the form starts on quick practice and explains how to unlock a full interview', async () => {
  resumeId = null; projects = []
  mount('/interview')
  await screen.findByText('Needs a saved resume')
  expect(screen.getByRole('radio', { name: /Quick practice/ }).checked).toBe(true)
  expect(screen.getByRole('radio', { name: /Full interview/ }).disabled).toBe(true)
  expect(screen.getByText('Add a resume').getAttribute('href')).toBe('/resume')
  // A project interview needs only the description, so both lengths are available.
  await screen.findByRole('option', { name: 'My project' })
  fireEvent.change(screen.getByLabelText('Interview type'), { target: { value: 'project' } })
  fireEvent.click(screen.getByRole('radio', { name: /Full interview/ }))
  expect(screen.getByRole('radio', { name: /Full interview/ }).checked).toBe(true)
  fireEvent.change(screen.getByLabelText('Interview type'), { target: { value: 'mixed' } })
  expect(screen.getByRole('radio', { name: /Quick practice/ }).checked).toBe(true)
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Tester' } })
  fireEvent.click(screen.getByRole('button', { name: 'Start quick practice' }))
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/start-interview'))).toBe(true))
  const [, options] = fetchMock.mock.calls.find(([url]) => url.endsWith('/start-interview'))
  expect(JSON.parse(options.body)).toEqual({ quick: true, target_role: 'Tester', interview_type: 'mixed' })
})

test('a saved resume or a failed check leaves the full interview as the default', async () => {
  for (const id of ['r1', undefined]) {
    resumeId = id
    mount('/interview')
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/preparation-resume'))).toBe(true))
    await screen.findByText(/Backend Developer · /)
    const full = screen.getByRole('radio', { name: /Full interview/ })
    expect([full.checked, full.disabled]).toEqual([true, false])
    cleanup(); fetchMock.mockClear()
  }
})
