import test from 'node:test'
import assert from 'node:assert/strict'
import { coverDraftKey, workingDraft, readCoverDraft, coverLetterText, sourceStatus, coverFilename } from '../src/coverLetters.js'

test('cover letter drafts are isolated by account and application', () => {
  const token = sub => `h.${btoa(JSON.stringify({ sub }))}.s`
  assert.notEqual(coverDraftKey(token('a'), 'one'), coverDraftKey(token('b'), 'one'))
  assert.notEqual(coverDraftKey(token('a'), 'one'), coverDraftKey(token('a'), 'two'))
  assert.equal(coverDraftKey('invalid', 'one'), null)
})
test('draft recovery validates data and survives unavailable storage', () => {
  assert.equal(readCoverDraft({ getItem() { throw Error('disabled') } }, 'key'), null)
  assert.equal(readCoverDraft({ getItem: () => '{"base_version":0}' }, 'key'), null)
  const value = { base_version: 2, working: { paragraphs: [{ id: 'p1', text: 'My edit' }], selected_ids: ['f1'] } }
  assert.deepEqual(readCoverDraft({ getItem: () => JSON.stringify(value) }, 'key'), value)
})
test('edits invalidate generated source links and explicit review tracks exact current text', () => {
  const paragraph = { text: 'Original', verified_text: 'Original', reviewed_text: 'My edit' }
  assert.equal(sourceStatus(paragraph, 'Original'), 'Generated source links')
  assert.equal(sourceStatus(paragraph, 'My edit'), 'Sources reviewed by you')
  assert.equal(sourceStatus(paragraph, 'Another edit'), 'Edited — review supporting evidence')
})
test('download contains the current working text and safe filename', () => {
  const doc = { inputs: { company_name: 'A/B:Company', target_role: 'Backend Developer' }, resume_name: 'Candidate', selected_ids: ['f1'], paragraphs: [{ id: 'p1', text: 'Original text' }] }
  assert.match(coverLetterText(doc, [{ id: 'p1', text: 'My edited letter' }]), /Dear Hiring Manager,\n\nMy edited letter\n\nKind regards,\nCandidate/)
  assert.ok(!coverFilename(doc).includes('/'))
  assert.deepEqual(workingDraft({ document: doc }), { paragraphs: [{ id: 'p1', text: 'Original text' }], selected_ids: ['f1'], signer_name: 'Candidate' })
})
