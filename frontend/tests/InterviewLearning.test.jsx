import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import InterviewLearning from '../src/components/InterviewLearning'
import RoadmapPage from '../src/pages/RoadmapPage'

const ID = '44444444-4444-4444-8444-444444444444'
const token = `header.${btoa(JSON.stringify({ sub: 'learning-user' }))}.signature`
const copy = value => JSON.parse(JSON.stringify(value))
const original = { score: 64, overall_feedback: 'Original summary', strengths: ['Ownership checks'], areas_to_improve: ['Explain tradeoffs'] }
const initialReview = { question_number: 1, question: 'How would you secure and measure a task API?', answer: 'I check each task owner.',
  score: 64, rubric_version: 'interview-v1', rubric: { relevance: 25, reasoning: 20, examples: 12, structure: 7, explanation: 'Relevant ownership check; missing measurement and write costs.' },
  evidence_quote: 'check each task owner', strengths: ['Ownership check is relevant'], gaps: ['No measured result'], improved_outline: ['Explain ownership', 'Show a test', 'Compare performance costs'],
  practice_task: { title: 'Measure an indexed lookup', instructions: 'Compare query plans before and after an index.', success_criteria: 'Explain one read benefit and one write cost.', selected: false, completed: false }, retries: [] }
let db, failRetry, failTask, delayRetry, loseResponse, calls
function Report() {
  const [session, setSession] = useState(() => copy(db))
  return <><h1>Interview score: {session.score}</h1><InterviewLearning session={session} onSession={setSession} /></>
}
function mount(path = `/interview?session=${ID}`) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/interview" element={<Report />} /><Route path="/roadmap" element={<RoadmapPage />} /></Routes></MemoryRouter>)
}
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); localStorage.setItem('access_token', token)
  failRetry = false; failTask = false; delayRetry = null; loseResponse = false; calls = []
  db = { id: ID, score: 64, completed: true, version: 1,
    transcript: [{ role: 'interviewer', content: initialReview.question, context: { target_role: 'Backend Developer', interview_type: 'mixed' } }, { role: 'candidate', content: initialReview.answer }],
    feedback: { ...copy(original), rubric_version: 'interview-v1', reviews: [copy(initialReview)] } }
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ path, body, method: options.method })
    if (path === '/roadmaps') return response({ success: true, roadmaps: [] })
    if (path === `/interviews/${ID}`) return response({ success: true, interview: copy(db) })
    if (path.endsWith('/answer-reviews')) {
      const before = db.feedback
      db.feedback = { ...copy(original), reviews: [copy(initialReview)], original_report: before }
      db.score = 64
      return response({ success: true, interview: copy(db) })
    }
    const review = db.feedback.reviews?.[0]
    if (path === '/interview-practice') return response({ success: true, tasks: review?.practice_task.selected ? [{ ...review.practice_task,
      session_id: ID, question_number: 1, target_role: 'Backend Developer', question: review.question, original_score: 64,
      latest_score: review.retries.filter(a => a.status === 'completed').at(-1)?.assessment.score ?? 64 }] : [] })
    if (path.endsWith('/practice')) {
      if (failTask) return response({ success: false, error: 'Could not save practice task.' }, 503)
      Object.assign(review.practice_task, body)
      if (body.selected === false) review.practice_task.completed = false
      return response({ success: true, interview: copy(db) })
    }
    if (path.endsWith('/retries')) {
      let attempt = review.retries.find(a => a.id === body.request_id)
      if (!attempt) { attempt = { id: body.request_id, answer: body.answer, status: 'pending', created_at: '2026-10-23T10:00:00Z' }; review.retries.push(attempt) }
      if (delayRetry) await delayRetry
      if (failRetry) return response({ success: false, error: 'Retry assessment is temporarily unavailable.' }, 502)
      attempt.status = 'completed'
      attempt.assessment = { ...copy(initialReview), answer: body.answer, score: 79, evidence_quote: 'measure the query plan', gaps: ['Add a production measurement'],
        rubric: { relevance: 30, reasoning: 25, examples: 16, structure: 8, explanation: 'The retry adds a benchmark method and write cost.' },
        comparison: { previous_score: 64, score_delta: 15, previous_answer: initialReview.answer, previous_evidence: initialReview.evidence_quote, previous_rubric: initialReview.rubric } }
      if (loseResponse) throw new TypeError('Connection lost after saving')
      return response({ success: true, interview: copy(db) })
    }
    throw new Error('Unexpected request: ' + path)
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('answer feedback shows the question, grounded quote, rubric, gaps and outline', () => {
  mount()
  const review = screen.getByRole('article', { name: 'Question 1 review' })
  expect(within(review).getByText('64/100')).toBeTruthy()
  expect(within(review).getByText('Relevance & correctness')).toBeTruthy()
  expect(within(review).getByText('No measured result')).toBeTruthy()
  expect(within(review).getByText('“check each task owner”')).toBeTruthy()
  fireEvent.click(within(review).getByText('A stronger answer outline'))
  expect(screen.getByText('Show a test')).toBeTruthy()
})

test('selected task appears in the real preparation page, completion persists, and link returns to source question', async () => {
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Add to preparation plan' }))
  fireEvent.click(await screen.findByRole('link', { name: 'View preparation plan' }))
  const checkbox = await screen.findByRole('checkbox', { name: 'Measure an indexed lookup' })
  expect(checkbox.checked).toBe(false)
  fireEvent.click(checkbox)
  await screen.findByText(/1 of 1 tasks completed/)
  expect(db.feedback.reviews[0].practice_task.completed).toBe(true)
  expect(db.score).toBe(64)
  fireEvent.click(screen.getByRole('link', { name: 'Review feedback & retry question' }))
  const sourceQuestion = await screen.findByRole('article', { name: 'Question 1 review' })
  expect(document.activeElement).toBe(sourceQuestion)
  expect(screen.getByText('Completed')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Remove from preparation plan' }))
  await screen.findByRole('button', { name: 'Add to preparation plan' })
  expect(db.feedback.reviews[0].practice_task.selected).toBe(false)
})

test('failed retry assessment survives remount and safely retries the saved answer with comparison', async () => {
  let page = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  fireEvent.change(screen.getByLabelText('Improved answer for question 1'), { target: { value: 'I measure the query plan and compare read and write cost.' } })
  failRetry = true
  fireEvent.click(screen.getByRole('button', { name: 'Assess improved answer' }))
  await screen.findByRole('alert')
  await screen.findByRole('button', { name: 'Assess saved retry' })
  expect(db.feedback.reviews[0].retries).toHaveLength(1)
  const savedId = db.feedback.reviews[0].retries[0].id
  page.unmount(); page = mount()
  await screen.findByRole('button', { name: 'Assess saved retry' })
  failRetry = false
  fireEvent.click(screen.getByRole('button', { name: 'Assess saved retry' }))
  await screen.findByText(/Attempt 1 · 79\/100 · \+15 points from original/)
  expect(db.feedback.reviews[0].retries).toHaveLength(1)
  expect(calls.filter(c => c.path.endsWith('/retries')).map(c => c.body.request_id)).toEqual([savedId, savedId])
  expect(screen.getByText('Previous answer')).toBeTruthy()
  expect(screen.getByText('Retry answer')).toBeTruthy()
  expect(screen.getByText('Interview score: 64')).toBeTruthy()
  page.unmount(); mount()
  expect(screen.getByText(/Attempt 1 · 79\/100/)).toBeTruthy()
})

test('an unsent retry draft survives reopening without being assessed', async () => {
  const page = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  fireEvent.change(screen.getByLabelText('Improved answer for question 1'), { target: { value: 'Draft retry\nMy own example' } })
  page.unmount(); mount()
  expect(screen.getByLabelText('Improved answer for question 1').value).toBe('Draft retry\nMy own example')
  expect(calls.filter(c => c.path.endsWith('/retries'))).toHaveLength(0)
})

test('older report upgrade keeps its original report and adds question practice', async () => {
  db.feedback = { ...copy(original), score: 80 }
  db.score = 80
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Add answer breakdown' }))
  await screen.findByRole('article', { name: 'Question 1 review' })
  expect(screen.getByText('Original report before answer breakdown · 80/100')).toBeTruthy()
  expect(screen.getByText('Interview score: 64')).toBeTruthy()
})

test('task save failure is visible and does not pretend the task was selected', async () => {
  failTask = true
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Add to preparation plan' }))
  await screen.findByRole('alert')
  expect(db.feedback.reviews[0].practice_task.selected).toBe(false)
  failTask = false
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add to preparation plan' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Add to preparation plan' }))
  await screen.findByRole('link', { name: 'View preparation plan' })
})

test('in-flight retry disables duplicate submission and leaving does not discard saved answer', async () => {
  let finish
  delayRetry = new Promise(resolve => { finish = resolve })
  const page = mount()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  fireEvent.change(screen.getByLabelText('Improved answer for question 1'), { target: { value: 'I measure the query plan.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Assess improved answer' }))
  expect((await screen.findByRole('button', { name: 'Saving and assessing…' })).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Saving and assessing…' }))
  expect(calls.filter(c => c.path.endsWith('/retries'))).toHaveLength(1)
  page.unmount(); finish()
  await waitFor(() => expect(db.feedback.reviews[0].retries[0].status).toBe('completed'))
  mount()
  expect(screen.getByText(/Attempt 1 · 79\/100/)).toBeTruthy()
})


test('a lost successful retry response is recovered without an extra submission or stale draft', async () => {
  loseResponse = true
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  fireEvent.change(screen.getByLabelText('Improved answer for question 1'), { target: { value: 'I measure the query plan.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Assess improved answer' }))
  await screen.findByText(/Attempt 1 · 79\/100/)
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(calls.filter(c => c.path.endsWith('/retries'))).toHaveLength(1)
  expect(screen.queryByLabelText('Improved answer for question 1')).toBeNull()
})


test('closing a populated retry form keeps its draft for reopening', async () => {
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  fireEvent.change(screen.getByLabelText('Improved answer for question 1'), { target: { value: 'Draft to keep' } })
  fireEvent.click(screen.getByRole('button', { name: 'Close retry form' }))
  expect(screen.queryByLabelText('Improved answer for question 1')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Practise this question' }))
  expect(screen.getByLabelText('Improved answer for question 1').value).toBe('Draft to keep')
})

test('recovering a pending retry preserves a different unsent draft', async () => {
  db.feedback.reviews[0].retries.push({ id: 'earlier-request', answer: 'I measure the query plan.', status: 'pending' })
  sessionStorage.setItem(`prepmate:interview:learning-user:${ID}:retry:1`, JSON.stringify({ text: 'A different draft', requestId: 'new-request' }))
  mount()
  fireEvent.click(screen.getByRole('button', { name: 'Assess saved retry' }))
  await screen.findByText(/Attempt 1 · 79\/100/)
  expect(screen.getByLabelText('Improved answer for question 1').value).toBe('A different draft')
})
