import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ResumeBuilderPage from '../src/pages/ResumeBuilderPage'
import { builderKey } from '../src/resumeBuilder'

const ID = '66666666-6666-4666-8666-666666666666'
const ENTRY = '77777777-7777-4777-8777-777777777777'
const token = `header.${btoa(JSON.stringify({ sub: 'builder-user' }))}.signature`
const copy = value => JSON.parse(JSON.stringify(value))
let db, calls, failSave, lostResponse, conflictSave, failAI
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const result = () => response({ success: true, builder: copy(db), checks: { ready: true, required: [], suggestions: [] } })
function initial() {
  const content = { title: 'Backend resume', target_role: 'Backend Developer', contact: { name: 'Candidate', email: 'candidate@example.com', phone: '', location: '', linkedin: '', github: '', portfolio: '' }, summary: '', skills: 'Python',
    projects: [{ id: ENTRY, title: 'Task API', organization: '', dates: '2026', technology: 'Python', link: 'https://example.com/project', notes: 'Built a Python task API with owner checks and tested two users.', bullets: 'Built a Python task API.' }], experience: [],
    education: [{ id: '88888888-8888-4888-8888-888888888888', title: 'BTech', organization: 'Example College', dates: '2023–2027', technology: '', link: '', notes: '', bullets: '' }] }
  return { id: ID, version: 0, updated_at: '2026-10-23T12:00:00Z', document: { content, versions: [{ id: 'first', label: 'Starting point', created_at: '2026-10-23T12:00:00Z', content: copy(content) }], suggestion: null } }
}
function mount(path = `/resume/build?draft=${ID}`) { return render(<MemoryRouter initialEntries={[path]}><ResumeBuilderPage /></MemoryRouter>) }
beforeEach(() => {
  db = initial(); calls = []; failSave = false; lostResponse = false; conflictSave = false; failAI = false
  localStorage.clear(); localStorage.setItem('access_token', token)
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname; const body = options.body ? JSON.parse(options.body) : {}
    calls.push({ path, method: options.method, body })
    if (path === '/resume-builders' && options.method === 'POST') { db.id = body.builder_id; return result() }
    if (path === '/resume-builders') return response({ success: true, builders: [{ id: ID, title: 'Backend resume', target_role: 'Backend Developer', updated_at: db.updated_at }] })
    if (path.endsWith('/improve')) {
      if (failAI) return response({ success: false, error: 'Suggestion failed. Your draft is safe.' }, 502)
      db.document.suggestion = { id: 'suggestion', section: body.section, entry_id: body.entry_id, content_snapshot: copy(db.document.content), bullets: [{ text: 'Built a Python task API with owner checks.', evidence_quote: 'Built a Python task API with owner checks', reason: 'Shows the access control contribution.' }], follow_up: 'Which test cases did you run?' }; db.version++
      return result()
    }
    if (path.endsWith('/restore')) { db.document.content = copy(db.document.versions.find(v => v.id === body.version_id).content); db.version++; return result() }
    if (path.endsWith('/publish')) return response({ success: true, resume_id: 'published' })
    if (options.method === 'PATCH') {
      if (failSave) return response({ success: false, error: 'Save failed. Try again.' }, 503)
      if (conflictSave) { db.version++; db.document.content.contact.name = 'Changed elsewhere'; return response({ success: false, error: 'This resume changed in another tab.' }, 409) }
      if (body.expected_version === db.version) {
        db.document.content = copy(body.content); db.version++; db.document.versions.push({ id: 'saved', label: 'Saved edits', created_at: db.updated_at, content: copy(body.content) })
      }
      if (lostResponse) { lostResponse = false; throw new TypeError('Network interrupted') }
      return result()
    }
    return result()
  }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('editing persists account-scoped recovery immediately and refresh recovers it', async () => {
  const view = mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Local Candidate' } })
  expect(localStorage.getItem(builderKey(token, ID))).toContain('Local Candidate')
  expect(screen.getByRole('button', { name: 'Use for preparation' }).disabled).toBe(true)
  view.unmount(); mount()
  await screen.findByText(/Recovered your unfinished edits/)
  expect(screen.getByLabelText('Full name').value).toBe('Local Candidate')
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByText(/Draft saved/)
  expect(db.document.content.contact.name).toBe('Local Candidate')
  expect(localStorage.getItem(builderKey(token, ID))).toBeNull()
})

test('failed save keeps local work and does not publish', async () => {
  failSave = true; mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Kept locally' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  await screen.findByRole('alert')
  expect(screen.getByLabelText('Full name').value).toBe('Kept locally')
  expect(localStorage.getItem(builderKey(token, ID))).toContain('Kept locally')
  expect(calls.some(c => c.path.endsWith('/publish'))).toBe(false)
})

test('retry after a lost save response reuses the same request', async () => {
  lostResponse = true; mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Saved before network loss' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' })); await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' })); await screen.findByText(/Draft saved/)
  const saves = calls.filter(c => c.method === 'PATCH')
  expect(saves[0].body.request_id).toBe(saves[1].body.request_id)
  expect(db.version).toBe(1)
})

test('a conflict preserves local edits until the user explicitly chooses a version', async () => {
  conflictSave = true; mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Keep this draft' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' })); await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Reload saved data' }))
  await screen.findByRole('button', { name: 'Keep my local edits' })
  expect(screen.getByLabelText('Full name').value).toBe('Keep this draft')
  expect(screen.getByRole('button', { name: 'Save draft' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Use saved version' }))
  expect(screen.getByLabelText('Full name').value).toBe('Changed elsewhere')
})

test('AI suggestions show evidence and require explicit application and saving', async () => {
  mount(); await screen.findByLabelText('Full name')
  fireEvent.click(screen.getByRole('button', { name: 'Suggest better bullets' }))
  await screen.findByText('Suggested wording')
  expect(screen.getByLabelText('Project 1: Bullet points (one per line)').value).toBe('Built a Python task API.')
  expect(screen.getByText(/Your notes:/).textContent).toContain('owner checks')
  fireEvent.click(screen.getByRole('button', { name: 'Apply suggested bullets' }))
  expect(screen.getByLabelText('Project 1: Bullet points (one per line)').value).toContain('owner checks')
  expect(db.document.content.projects[0].bullets).toBe('Built a Python task API.')
  expect(screen.getByRole('button', { name: 'Use for preparation' }).disabled).toBe(true)
})

test('changing the facts disables stale AI suggestions', async () => {
  db.document.suggestion = { section: 'projects', entry_id: ENTRY, content_snapshot: copy(db.document.content), bullets: [{ text: 'Suggested text', evidence_quote: 'Python', reason: 'Relevant tool' }], follow_up: '' }
  mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Project 1: Factual notes (not printed)'), { target: { value: 'Different facts' } })
  expect(screen.getByRole('button', { name: 'Apply suggested bullets' }).disabled).toBe(true)
})

test('provider failure preserves original notes and bullets', async () => {
  failAI = true; mount(); await screen.findByLabelText('Full name')
  fireEvent.click(screen.getByRole('button', { name: 'Suggest better bullets' }))
  await screen.findByRole('alert')
  expect(screen.getByLabelText('Project 1: Bullet points (one per line)').value).toBe('Built a Python task API.')
})

test('publishing requires review, uses saved content and keeps the draft editable', async () => {
  mount(); await screen.findByLabelText('Full name')
  const publish = screen.getByRole('button', { name: 'Use for preparation' })
  expect(publish.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(publish)
  await screen.findByText(/Resume saved and selected/)
  expect(calls.find(c => c.path.endsWith('/publish')).body.confirmed).toBe(true)
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'New edit' } })
  expect(screen.getByRole('checkbox').checked).toBe(false)
})

test('restore is disabled for unsaved edits and restores a saved version after saving', async () => {
  mount(); await screen.findByLabelText('Full name')
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Edited' } })
  expect(screen.getByRole('button', { name: 'Restore' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' })); await screen.findByText(/Draft saved/)
  fireEvent.click(screen.getAllByRole('button', { name: 'Restore' }).at(-1))
  await screen.findByText(/Version restored/)
  expect(screen.getByLabelText('Full name').value).toBe('Candidate')
})

test('preview excludes private notes and unsafe links; print uses the current edits', async () => {
  db.document.content.contact.github = 'javascript:alert(1)'
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  mount(); await screen.findByLabelText('Full name')
  const preview = screen.getAllByRole('article', { name: 'Resume preview' })[0]
  expect(preview.textContent).not.toContain('tested two users')
  expect(within(preview).queryByRole('link', { name: 'javascript:alert(1)' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Current unsaved preview' } })
  expect(preview.textContent).toContain('Current unsaved preview')
  fireEvent.click(screen.getByRole('button', { name: 'Print / Save as PDF' }))
  expect(print).toHaveBeenCalledOnce()
})

test('unavailable device storage never claims edits are recovered', async () => {
  mount(); await screen.findByLabelText('Full name')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Memory only' } })
  expect(screen.getByText(/Device recovery is unavailable/)).toBeTruthy()
})

test('history opens saved drafts and creating an editable copy sends the chosen resume', async () => {
  mount('/resume/build?from=saved-resume'); await screen.findByRole('button', { name: 'Create editable copy' })
  expect(screen.getByRole('link', { name: /Backend resume/ }).getAttribute('href')).toContain(ID)
  fireEvent.click(screen.getByRole('button', { name: 'Create editable copy' }))
  await waitFor(() => expect(calls.some(c => c.path === '/resume-builders' && c.body.resume_id === 'saved-resume')).toBe(true))
})

test('an imported copy says when long details were shortened, until the first save', async () => {
  db.document.import_shortened = true
  const view = mount()
  await screen.findByText(/were shortened in this copy/)
  view.unmount(); db.version = 1; mount()
  await screen.findByText('Saved draft')
  expect(screen.queryByText(/were shortened in this copy/)).toBeNull()
})
