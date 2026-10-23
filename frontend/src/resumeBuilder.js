import { draftKey } from './interview.js'

export const builderKey = (token, id) => draftKey(token, id)?.replace(':interview:', ':resume-builder:') || null
export const sameContent = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function newEntry() { return { id: crypto.randomUUID(), title: '', organization: '', dates: '', technology: '', link: '', notes: '', bullets: '' } }
export function readBuilderDraft(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key))
    const c = value?.content
    if (!Number.isInteger(value?.base_version) || value.base_version < 0 || !c || !c.contact) return null
    if (!['title', 'target_role', 'summary', 'skills'].every(k => typeof c[k] === 'string')) return null
    if (!['name', 'email', 'phone', 'location', 'linkedin', 'github', 'portfolio'].every(k => typeof c.contact[k] === 'string')) return null
    if (!['projects', 'experience', 'education'].every(k => Array.isArray(c[k]) && c[k].length <= 10 && c[k].every(e => e && ['id', 'title', 'organization', 'dates', 'technology', 'link', 'notes', 'bullets'].every(field => typeof e[field] === 'string')))) return null
    return value
  } catch { return null }
}
export function resumePlainText(c) {
  return [c.contact.name, ...['email', 'phone', 'location', 'linkedin', 'github', 'portfolio'].map(k => c.contact[k]), c.target_role, c.summary,
    c.skills && `SKILLS\n${c.skills}`, ...['projects', 'experience', 'education'].flatMap(k => c[k].length ? [k.toUpperCase(), ...c[k].map(e => [e.title, e.organization, e.dates, e.technology, e.link, e.bullets].filter(Boolean).join('\n'))] : [])].filter(Boolean).join('\n\n')
}
export function downloadText(text, filename, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const safeLink = value => /^https?:\/\/\S+$/i.test(value || '') ? value : null
