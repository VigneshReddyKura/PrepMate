import { draftKey } from './interview.js'

export function coverDraftKey(token, id) {
  return draftKey(token, id)?.replace(':interview:', ':cover-letter:') || null
}
export function workingDraft(row) {
  return { paragraphs: row.document.paragraphs.map(p => ({ id: p.id, text: p.text })), selected_ids: [...row.document.selected_ids], signer_name: row.document.signer_name ?? row.document.resume_name ?? '' }
}
export function sameDraft(first, second) { return JSON.stringify(first) === JSON.stringify(second) }
export function readCoverDraft(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key))
    if (!Number.isInteger(value?.base_version) || !Array.isArray(value?.working?.paragraphs) || !Array.isArray(value?.working?.selected_ids)) return null
    if (!value.working.paragraphs.every(p => typeof p.id === 'string' && typeof p.text === 'string') || !value.working.selected_ids.every(id => typeof id === 'string')) return null
    return value
  } catch { return null }
}
export function coverLetterText(document, paragraphs = document.paragraphs) {
  return `Dear Hiring Manager,\n\n${paragraphs.map(p => p.text.trim()).filter(Boolean).join('\n\n')}\n\nKind regards,\n${(document.signer_name ?? document.resume_name) || '[Your name]'}`
}
export function sourceStatus(paragraph, text) {
  if (text === paragraph.verified_text) return 'Generated source links'
  if (text === paragraph.reviewed_text) return 'Sources reviewed by you'
  return 'Edited — review supporting evidence'
}
export function coverFilename(document) {
  return `cover-letter-${document.inputs.company_name}-${document.inputs.target_role}`.replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 120) + '.txt'
}
