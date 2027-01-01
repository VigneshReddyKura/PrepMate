import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import CoverLetterPage from '../src/pages/CoverLetterPage'
import { coverDraftKey } from '../src/coverLetters'

const ID = '55555555-5555-4555-8555-555555555555'
const RESUME = '33333333-3333-4333-8333-333333333333'
const token = `h.${btoa(JSON.stringify({ sub: 'cover-test-user' }))}.s`
const copy = value => JSON.parse(JSON.stringify(value))
const paragraph = (text, id = 'p1') => ({ id, text, verified_text: text, reviewed_text: null, purpose: 'Show a real project relevant to this role.', evidence_ids: ['f2'], requirement_ids: ['r1'], uses_personalization: id === 'p1' })
const initialParagraphs = () => [paragraph('I want to join Example Company as a Backend Developer. My Task API project used Python and owner checks.'), paragraph('I welcome the opportunity to discuss my work and your team.', 'p2')]
let db, calls, failAI, failSave, lostSaveResponse, conflictSave, delayAI
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
function checks() {
  return { word_count: 280, target_min: 250, target_max: 300, length_ok: true, company_present: true, role_present: true,
    placeholders: [], repeated_sentences: [], generic_phrases: [], unsupported_requirements: [], uncovered_requirement_ids: [],
    needs_review: db.document.paragraphs.filter(p => p.text !== p.verified_text && p.text !== p.reviewed_text).map(p => p.id) }
}
const result = () => response({ success: true, letter: copy(db), checks: checks() })
const mount = (path = `/cover-letter?letter=${ID}`) => render(<MemoryRouter initialEntries={[path]}><CoverLetterPage /></MemoryRouter>)
function snapshot(label) { db.document.versions.push({ id: crypto.randomUUID(), label, created_at: '2026-10-23T08:00:00Z', paragraphs: copy(db.document.paragraphs), selected_ids: [...db.document.selected_ids] }) }

beforeEach(() => {
  localStorage.clear(); localStorage.setItem('access_token', token)
  calls = []; failAI = false; failSave = false; lostSaveResponse = false; conflictSave = false; delayAI = null
  db = { id: ID, resume_id: RESUME, version: 1, created_at: '2026-10-23T08:00:00Z', updated_at: '2026-10-23T08:00:00Z', document: {
    inputs: { target_role: 'Backend Developer', company_name: 'Example Company', job_description: 'Python REST APIs', company_interest: 'I use your collaboration tools for student projects.', tone: 'natural', length: 'standard' },
    resume_name: 'Candidate', resume_saved_at: '2026-10-20T06:00:00Z',
    facts: [{ id: 'f1', kind: 'Skill', text: 'Python' }, { id: 'f2', kind: 'Project', text: 'Task API — Python API with owner checks.' }],
    mapping: [{ id: 'r1', requirement_quote: 'Python REST APIs', explanation: 'Relevant API project.', evidence_ids: ['f2'] }], mapping_ready: true,
    selected_ids: ['f2'], paragraphs: initialParagraphs(), proposals: [], versions: [], pending: null, requests: [] } }
  snapshot('First generated draft')
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ path, method: options.method || 'GET', body })
    if (path === '/resumes') return response({ success: true, resumes: [
      { id: RESUME, uploaded_at: '2026-10-20T06:00:00Z', parsed_data: { name: 'Candidate' } },
      { id: 'older-resume', uploaded_at: '2026-09-01T06:00:00Z', parsed_data: { name: 'Older resume' } }] })
    if (path === '/cover-letters' && options.method !== 'POST') return response({ success: true, letters: [{ id: ID, target_role: 'Backend Developer', company_name: 'Example Company', updated_at: db.updated_at, has_draft: !!db.document.paragraphs.length }] })
    if (path === '/cover-letters' && options.method === 'POST') {
      db.id = body.letter_id; db.resume_id = body.resume_id; db.document.inputs = { ...body }; db.document.paragraphs = []; db.document.versions = []; db.document.selected_ids = []; db.document.mapping_ready = false; db.document.mapping = []
      return result()
    }
    if (path === `/cover-letters/${db.id}` && options.method !== 'PATCH') return result()
    if (path === `/cover-letters/${db.id}` && options.method === 'PATCH') {
      if (failSave) return response({ success: false, error: 'Save is temporarily unavailable.' }, 503)
      if (conflictSave) { db.document.paragraphs[0] = paragraph('A change saved from another tab.'); db.version++; return response({ success: false, error: 'This letter changed elsewhere.' }, 409) }
      if (body.checkpoint) snapshot('Before saved edits')
      if (body.paragraphs) for (const p of db.document.paragraphs) p.text = body.paragraphs.find(edit => edit.id === p.id).text
      if (body.selected_ids) db.document.selected_ids = body.selected_ids
      if (body.signer_name !== undefined) db.document.signer_name = body.signer_name
      if (body.reviewed_ids) for (const p of db.document.paragraphs) if (body.reviewed_ids.includes(p.id)) p.reviewed_text = p.text
      if (body.checkpoint) snapshot(body.checkpoint)
      db.version++
      if (lostSaveResponse) throw new TypeError('Connection lost after saving')
      return result()
    }
    if (path.endsWith('/ai')) {
      db.document.pending = { id: body.request_id, request: body }; db.version++
      if (delayAI) await delayAI
      if (failAI) return response({ success: false, error: 'AI is temporarily unavailable.' }, 502)
      if (body.kind === 'mapping') { db.document.mapping_ready = true; db.document.mapping = [{ id: 'r1', requirement_quote: 'Python REST APIs', explanation: 'Relevant API project.', evidence_ids: ['f2'] }] }
      else if (!db.document.paragraphs.length) { db.document.paragraphs = initialParagraphs(); snapshot('First generated draft') }
      else db.document.proposals.push({ id: body.request_id, kind: body.kind, created_at: db.updated_at, applied: false, paragraphs: [paragraph('A shorter, more specific opening for Example Company.', body.paragraph_id || 'p1')] })
      db.document.pending = null; db.version++
      return result()
    }
    if (path.endsWith('/cancel-ai')) { db.document.pending = null; db.version++; return result() }
    if (path.endsWith('/apply')) {
      const proposal = db.document.proposals.find(p => p.id === body.proposal_id)
      snapshot('Before applying suggestion')
      db.document.paragraphs = db.document.paragraphs.map(p => proposal.paragraphs.find(next => next.id === p.id) || p)
      proposal.applied = true; snapshot('Applied suggestion'); db.version++; return result()
    }
    if (path.endsWith('/restore')) {
      const version = db.document.versions.find(v => v.id === body.version_id)
      snapshot('Before restoring version'); db.document.paragraphs = copy(version.paragraphs); db.document.selected_ids = [...version.selected_ids]; snapshot('Restored version'); db.version++; return result()
    }
    throw new Error('Unexpected request: ' + path)
  }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('application uses the chosen resume and user company motivation', async () => {
  mount('/cover-letter')
  await screen.findByLabelText('Resume to use')
  fireEvent.change(screen.getByLabelText('Resume to use'), { target: { value: 'older-resume' } })
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Backend Developer' } })
  fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'Example Company' } })
  fireEvent.change(screen.getByLabelText(/Job description/), { target: { value: 'Python REST APIs' } })
  fireEvent.change(screen.getByLabelText(/Why does this company interest/), { target: { value: 'I use your product for my student team.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create application' }))
  await screen.findByRole('button', { name: 'Match job requirements' })
  const creation = calls.find(c => c.path === '/cover-letters' && c.method === 'POST')
  expect(creation.body.resume_id).toBe('older-resume')
  expect(creation.body.company_interest).toBe('I use your product for my student team.')
  fireEvent.click(screen.getByRole('button', { name: 'Match job requirements' }))
  await screen.findByText('Relevant API project.')
  fireEvent.click(screen.getByRole('checkbox', { name: /Project Task API/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Generate letter' }))
  expect(await screen.findByText('Your letter')).toBeTruthy()
  expect(calls.some(c => c.method === 'PATCH' && c.body.selected_ids.includes('f2'))).toBe(true)
})

test('edits survive remount locally and save into server versions with stale source links', async () => {
  let page = mount()
  const input = await screen.findByLabelText('Paragraph 1')
  fireEvent.change(input, { target: { value: 'My own edited application paragraph.' } })
  expect(screen.getByText('Edited — review supporting evidence')).toBeTruthy()
  page.unmount(); page = mount()
  expect((await screen.findByLabelText('Paragraph 1')).value).toBe('My own edited application paragraph.')
  expect(screen.getByText(/Recovered your local draft/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByText('Draft saved.')
  expect(db.document.paragraphs[0].text).toBe('My own edited application paragraph.')
  expect(db.document.versions[0].paragraphs[0].text).toContain('Task API')
  expect(localStorage.getItem(coverDraftKey(token, ID))).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'I checked the supporting facts' }))
  await screen.findByText('Sources reviewed by you')
  page.unmount()
})

test('rewrite preview needs explicit apply and old text remains restorable', async () => {
  mount()
  const before = (await screen.findByLabelText('Paragraph 1')).value
  fireEvent.click(within(screen.getByRole('article', { name: 'Paragraph 1 editor' })).getByRole('button', { name: 'Shorten' }))
  await screen.findByText('Suggestions to review')
  expect(screen.getByLabelText('Paragraph 1').value).toBe(before)
  fireEvent.click(screen.getByRole('button', { name: 'Apply suggestion' }))
  await waitFor(() => expect(screen.getByLabelText('Paragraph 1').value).toContain('A shorter, more specific opening'))
  const first = screen.getByText(/First generated draft/).closest('details')
  fireEvent.click(within(first).getByRole('button', { name: 'Restore this version' }))
  await waitFor(() => expect(screen.getByLabelText('Paragraph 1').value).toBe(before))
  expect(db.document.versions.some(v => v.paragraphs[0].text.includes('A shorter, more specific opening'))).toBe(true)
})

test('failed AI action is visible and can resume its saved request after reopening', async () => {
  failAI = true
  let page = mount()
  await screen.findByLabelText('Paragraph 1')
  fireEvent.click(within(screen.getByRole('article', { name: 'Paragraph 1 editor' })).getByRole('button', { name: 'More natural' }))
  await screen.findByRole('alert')
  await screen.findByRole('button', { name: 'Retry saved action' })
  const id = db.document.pending.id
  page.unmount(); page = mount()
  await screen.findByRole('button', { name: 'Retry saved action' })
  failAI = false
  fireEvent.click(screen.getByRole('button', { name: 'Retry saved action' }))
  await screen.findByText('Suggestions to review')
  expect(calls.filter(c => c.path.endsWith('/ai')).map(c => c.body.request_id)).toEqual([id, id])
  page.unmount()
})

test('pending action can be cancelled without losing the current letter', async () => {
  db.document.pending = { id: 'pending', request: { kind: 'rewrite' } }
  mount()
  await screen.findByRole('button', { name: 'Cancel pending action' })
  const original = screen.getByLabelText('Paragraph 1').value
  fireEvent.click(screen.getByRole('button', { name: 'Cancel pending action' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel pending action' })).toBeNull())
  expect(screen.getByLabelText('Paragraph 1').value).toBe(original)
})

test('lost successful save response is reconciled without replaying the edit', async () => {
  lostSaveResponse = true
  mount()
  fireEvent.change(await screen.findByLabelText('Paragraph 1'), { target: { value: 'A draft saved before the connection failed.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByText('Your draft was saved; the response was interrupted.')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(calls.filter(c => c.method === 'PATCH')).toHaveLength(1)
  expect(localStorage.getItem(coverDraftKey(token, ID))).toBeNull()
})

test('a conflicting save preserves local edits and asks the user which draft to continue', async () => {
  conflictSave = true
  mount()
  fireEvent.change(await screen.findByLabelText('Paragraph 1'), { target: { value: 'My local work to keep.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByText(/The saved letter changed while you had local edits/)
  expect(screen.getByLabelText('Paragraph 1').value).toBe('My local work to keep.')
  expect(localStorage.getItem(coverDraftKey(token, ID))).toContain('My local work to keep.')
  conflictSave = false
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing my local draft' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByText('Draft saved.')
  expect(db.document.versions.some(v => v.paragraphs[0].text === 'A change saved from another tab.')).toBe(true)
})

test('saved history reopens the application and clipboard failure is honest', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) } })
  mount('/cover-letter')
  fireEvent.click(await screen.findByRole('button', { name: /Example Company · Backend Developer/ }))
  await screen.findByLabelText('Paragraph 1')
  fireEvent.click(screen.getByRole('button', { name: 'Copy letter' }))
  await screen.findByText('Copy was blocked. Download the letter or select the text instead.')
})


test('a local draft with a different paragraph structure is preserved until an explicit choice', async () => {
  const key = coverDraftKey(token, ID)
  localStorage.setItem(key, JSON.stringify({ base_version: 0, working: { paragraphs: [{ id: 'older-p1', text: 'Earlier local work to recover' }], selected_ids: ['f2'] } }))
  mount()
  await screen.findByRole('button', { name: 'Continue with saved letter' })
  expect(localStorage.getItem(key)).toContain('Earlier local work to recover')
  expect(screen.queryByRole('button', { name: 'Keep editing my local draft' })).toBeNull()
  expect(screen.getByLabelText('Paragraph 1').disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Continue with saved letter' }))
  expect(localStorage.getItem(key)).toBeNull()
  expect(screen.getByLabelText('Paragraph 1').disabled).toBe(false)
})


test('blocked local storage never claims that unsaved edits are stored on the device', async () => {
  mount()
  const input = await screen.findByLabelText('Paragraph 1')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
  fireEvent.change(input, { target: { value: 'An edit kept in memory until saving.' } })
  expect(screen.getByText('Local recovery is unavailable. Save your draft before leaving.')).toBeTruthy()
  expect(screen.queryByText(/Unsaved changes · kept on this device/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Save draft' }).disabled).toBe(false)
})

test('a saved goal fills the role on a new application but never replaces a started one', async () => {
  const base = fetch
  vi.stubGlobal('fetch', vi.fn((url, options) => new URL(url).pathname === '/preparation-settings'
    ? Promise.resolve(new Response(JSON.stringify({ success: true, settings: { target_role: 'Data Analyst' } }))) : base(url, options)))
  const view = mount('/cover-letter')
  await screen.findByDisplayValue('Data Analyst')
  fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Tester' } })
  view.unmount()
  mount('/cover-letter')
  await screen.findByLabelText('Resume to use')
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(screen.getByLabelText('Target role').value).toBe('Tester')
})
