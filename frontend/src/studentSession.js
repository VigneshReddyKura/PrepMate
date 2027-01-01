import { draftKey } from './interview.js'

const routes = new Set(['/dashboard','/intelligence','/core','/company','/pilot','/account','/interview','/progress','/research','/usage','/jobs','/admin',
  '/resume','/resume/build','/roadmap','/explore-roles','/communication','/pitch','/cover-letter','/jd-match','/feedback'])

export function destination(from) {
  if (!routes.has(from?.pathname)) return '/dashboard'
  const search = from.search?.startsWith('?') ? from.search : ''
  const hash = /^#(?:question-\d+|suggestions)$/.test(from.hash) ? from.hash : ''
  return from.pathname + search + hash
}

export function clearMyDrafts(token, stores) {
  const sample = draftKey(token,'draft')
  if (!sample) return false
  const prefixes = ['interview','resume-builder','cover-letter','core'].map(kind =>
    sample.replace(':interview:', ':'+kind+':').slice(0,-5))
  for (const store of stores) {
    for (let i=store.length-1;i>=0;i--) {
      const key=store.key(i)
      if (prefixes.some(prefix=>key?.startsWith(prefix))) store.removeItem(key)
    }
  }
  return true
}
