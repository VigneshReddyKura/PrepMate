import test from 'node:test'
import assert from 'node:assert/strict'
import { builderKey, newEntry, readBuilderDraft, resumePlainText, safeLink } from '../src/resumeBuilder.js'

test('resume recovery keys isolate accounts and do not include credentials', () => {
  const token = id => `head.${btoa(JSON.stringify({ sub: id }))}.signature`
  assert.notEqual(builderKey(token('alice'), 'draft'), builderKey(token('bob'), 'draft'))
  assert.equal(builderKey('bad', 'draft'), null)
  assert.equal(builderKey(token('alice'), 'draft'), 'prepmate:resume-builder:alice:draft')
})
test('draft reader rejects malformed recovery data and survives blocked storage', () => {
  assert.equal(readBuilderDraft({ getItem() { throw new Error('blocked') } }, 'draft'), null)
  assert.equal(readBuilderDraft({ getItem: () => '{"base_version":0,"content":{}}' }, 'draft'), null)
  const content = { title: 'My draft', target_role: '', summary: '', skills: '', contact: { name: 'Candidate', email: '', phone: '', location: '', linkedin: '', github: '', portfolio: '' }, projects: [newEntry()], experience: [], education: [] }
  assert.deepEqual(readBuilderDraft({ getItem: () => JSON.stringify({ base_version: 1, content }) }, 'draft').content, content)
})
test('download text includes every public section, excludes notes, and rejects script links', () => {
  const entry = { ...newEntry(), title: 'Task API', notes: 'Private notes', bullets: 'Built APIs', dates: '2026', link: 'https://example.com' }
  const text = resumePlainText({ contact: { name: 'Candidate', email: 'candidate@example.com' }, target_role: 'Backend Developer', summary: '', skills: 'Python', projects: [entry], experience: [], education: [] })
  assert.ok(text.includes('Built APIs')); assert.ok(text.includes('2026')); assert.ok(!text.includes('Private notes'))
  assert.equal(safeLink('javascript:alert(1)'), null); assert.equal(safeLink('https://example.com'), 'https://example.com')
})
