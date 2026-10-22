import test from 'node:test'
import assert from 'node:assert/strict'
import { interviewView, draftKey, readDraft, interviewReport } from '../src/interview.js'

test('saved interviews recover as ongoing, pending reply, awaiting report, or reported', () => {
  const session = { transcript: [{ role: 'interviewer', content: 'Question', context: { target_role: 'Backend' } }, { role: 'candidate', content: 'Answer' }] }
  assert.equal(interviewView(session).pending, true)
  assert.equal(interviewView(session).stage, 'interview')
  assert.equal(interviewView(session).answers, 1)
  assert.equal(interviewView(session).context.target_role, 'Backend')
  assert.equal(interviewView({ ...session, completed: true }).pending, false)
  assert.equal(interviewView({ ...session, completed: true }).stage, 'ending')
  assert.equal(interviewView({ ...session, feedback: { score: 70 } }).stage, 'feedback')
  assert.equal(interviewView({}).pending, false)
})

test('draft keys isolate accounts and interviews without storing tokens', () => {
  const token = sub => `header.${btoa(JSON.stringify({ sub }))}.signature`
  const a = draftKey(token('alice'), 'one')
  assert.notEqual(a, draftKey(token('bob'), 'one'))
  assert.notEqual(a, draftKey(token('alice'), 'two'))
  assert.equal(draftKey('broken', 'one'), null)
  assert.equal(a.includes('signature'), false)
})

test('draft reader survives unavailable storage and rejects malformed content', () => {
  assert.equal(readDraft({ getItem() { throw new Error('disabled') } }, 'key'), null)
  assert.equal(readDraft({ getItem: () => '{' }, 'key'), null)
  assert.equal(readDraft({ getItem: () => '{"text":4}' }, 'key'), null)
  assert.deepEqual(readDraft({ getItem: () => '{"text":"draft","requestId":"uuid"}' }, 'key'), { text: 'draft', requestId: 'uuid' })
})

test('download report contains the persisted score, feedback, and complete transcript', () => {
  const text = interviewReport({ transcript: [{ role: 'interviewer', content: 'Explain SQL' }, { role: 'candidate', content: 'My answer\nAn example' }],
    feedback: { score: 72, overall_feedback: 'Good reasoning', strengths: ['Evidence'], areas_to_improve: ['Explain tradeoffs'] } })
  for (const part of ['72/100', 'Good reasoning', 'Evidence', 'Explain tradeoffs', 'Interviewer: Explain SQL', 'You: My answer\nAn example']) assert.ok(text.includes(part))
  assert.ok(!text.includes('undefined'))
})


test('download includes answer breakdown, selected tasks and saved retry progress', () => {
  const review = { question_number: 1, question: 'Explain indexes', answer: 'My first answer', score: 64,
    rubric: { relevance: 25, reasoning: 20, examples: 12, structure: 7, explanation: 'Explain the write cost' },
    evidence_quote: 'first answer', strengths: ['Relevant'], gaps: ['No cost comparison'], improved_outline: ['Compare costs'],
    practice_task: { title: 'Measure a query', instructions: 'Use a query plan', success_criteria: 'Compare read and write cost', selected: true, completed: false },
    retries: [{ status: 'completed', answer: 'My improved answer', assessment: { score: 79, comparison: { score_delta: 15 }, rubric: { explanation: 'Better reasoning' }, evidence_quote: 'improved answer', gaps: ['Measure latency'] } }] }
  const text = interviewReport({ transcript: [], feedback: { score: 64, overall_feedback: 'Summary', strengths: [], areas_to_improve: [], reviews: [review] } })
  for (const part of ['Question 1: Explain indexes', 'relevance 25/40', 'Evidence: first answer', 'Measure a query', 'In preparation plan: Yes', 'My improved answer', 'change: 15 points']) assert.ok(text.includes(part))
  assert.ok(!text.includes('undefined'))
})
