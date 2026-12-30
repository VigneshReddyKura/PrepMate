import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ResumePage from '../src/pages/ResumePage'

let active, resumes, calls
const resume = (id, name) => ({ id, uploaded_at: '2026-10-23T12:00:00Z', parsed_data: { name, email: 'candidate@example.com', skills: ['Python'], projects: [], experience: [], education: [] } })
const response = data => new Response(JSON.stringify({ success: true, ...data }), { status: 200, headers: { 'Content-Type': 'application/json' } })
const mount = () => render(<MemoryRouter><ResumePage /></MemoryRouter>)
beforeEach(() => {
  active = 'older'; resumes = [resume('newer', 'Newer Candidate'), resume('older', 'Older Candidate')]; calls = []
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname; calls.push({ path, method: options.method })
    if (path === '/resumes') return response({ resumes })
    if (path === '/preparation-resume') {
      if (options.method === 'POST') active = JSON.parse(options.body).resume_id
      return response({ resume_id: active })
    }
    if (path === '/parse-resume') { const uploaded = resume('uploaded', 'Uploaded Candidate'); resumes.unshift(uploaded); return response({ resume_id: uploaded.id, parsed_data: uploaded.parsed_data }) }
    throw new Error('Unexpected request')
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('reopening resumes shows the active preparation resume; browsing alone never changes it', async () => {
  const view = mount(); const select = await screen.findByRole('combobox', { name: 'Saved resumes' })
  expect(select.value).toBe('older')
  fireEvent.change(select, { target: { value: 'newer' } })
  expect(active).toBe('older')
  fireEvent.click(screen.getByRole('button', { name: 'Use for preparation' }))
  await screen.findByText('This resume will be used for new preparation.')
  expect(active).toBe('newer')
  view.unmount(); mount()
  expect((await screen.findByRole('combobox', { name: 'Saved resumes' })).value).toBe('newer')
})

test('a newly uploaded resume opens for review without silently replacing the preparation choice', async () => {
  mount(); await screen.findByRole('combobox')
  fireEvent.click(screen.getByRole('button', { name: 'Upload new' }))
  fireEvent.change(screen.getByLabelText(/Browse PDF File/), { target: { files: [new File(['%PDF-synthetic'], 'resume.pdf', { type: 'application/pdf' })] } })
  fireEvent.click(screen.getByRole('button', { name: 'Upload & Analyze Resume' }))
  await waitFor(() => expect(screen.getByRole('combobox').value).toBe('uploaded'))
  expect(active).toBe('older')
  expect(calls.some(c => c.path === '/preparation-resume' && c.method === 'POST')).toBe(false)
  expect(screen.getByRole('button', { name: 'Use for preparation' }).disabled).toBe(false)
})

test('comparison shows extracted differences without changing the preparation resume',async()=>{
  mount()
  const toggle=await screen.findByText('Compare saved versions')
  fireEvent.click(toggle)
  await screen.findByText('Removed (1)')
  expect(screen.getByText('Added (1)')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Before'),{target:{value:'newer'}})
  expect(screen.getByText('Choose two different versions.')).toBeTruthy()
  expect(active).toBe('older')
  expect(calls.some(c=>c.method==='POST')).toBe(false)
})

test('upload problems are announced as errors, never as success', async () => {
  mount(); await screen.findByRole('combobox')
  fireEvent.click(screen.getByRole('button', { name: 'Upload new' }))
  const large = new File(['%PDF-synthetic'], 'large.pdf', { type: 'application/pdf' })
  Object.defineProperty(large, 'size', { value: 5 * 1024 * 1024 + 1 })
  fireEvent.change(screen.getByLabelText(/Browse PDF File/), { target: { files: [large] } })
  expect(screen.getByRole('alert').textContent).toBe('Resume must be smaller than 5 MB.')
  expect(calls.some(c => c.path === '/parse-resume')).toBe(false)
  const reply = fetch.getMockImplementation()
  fetch.mockImplementation(async (url, options) => {
    if (new URL(url).pathname === '/parse-resume') throw new TypeError('Network interrupted')
    return reply(url, options)
  })
  fireEvent.change(screen.getByLabelText(/Browse PDF File/), { target: { files: [new File(['%PDF-synthetic'], 'resume.pdf', { type: 'application/pdf' })] } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Upload & Analyze Resume' }))
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toMatch(/Check your saved resumes/)
  expect(alert.className).toContain('text-red-700')
})
