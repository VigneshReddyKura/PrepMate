// Helpers for the sign-in page. Links and codes are read once and never stored.
import { destination } from './studentSession'

const typos = {
  'gmial.com':'gmail.com','gmal.com':'gmail.com','gamil.com':'gmail.com','gnail.com':'gmail.com','gmai.com':'gmail.com','gmail.co':'gmail.com',
  'gmaill.com':'gmail.com','gmali.com':'gmail.com','gmil.com':'gmail.com','gmaik.com':'gmail.com','gmail.in':'gmail.com','gmail.co.in':'gmail.com',
  'yaho.com':'yahoo.com','yahooo.com':'yahoo.com','yhoo.com':'yahoo.com','yahoo.co':'yahoo.com',
  'hotmial.com':'hotmail.com','hotmal.com':'hotmail.com','hotmai.com':'hotmail.com',
  'outlok.com':'outlook.com','outllook.com':'outlook.com','outlook.co':'outlook.com','iclod.com':'icloud.com','icloud.co':'icloud.com'
}

// A likely correction, or '' when the address looks fine. It is only ever a suggestion.
export function emailHint(email) {
  const [name, domain, extra] = email.trim().toLowerCase().split('@')
  if (!name || !domain || extra !== undefined) return ''
  const ending = domain.replace(/\.(con|cmo|ocm|vom|xom|comm)$/, '.com')
  const fixed = typos[ending] || ending
  return fixed === domain ? '' : email.trim().slice(0, email.trim().lastIndexOf('@') + 1) + fixed
}

const inboxes = [
  [/^(gmail|googlemail)\.com$/, 'Open Gmail', 'https://mail.google.com/mail/'],
  [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'Open Outlook', 'https://outlook.live.com/mail/'],
  [/^(yahoo|ymail)\.[a-z.]+$/, 'Open Yahoo Mail', 'https://mail.yahoo.com/']
]
export function inboxLink(email) {
  const domain = email.trim().toLowerCase().split('@')[1] || ''
  const found = inboxes.find(([pattern]) => pattern.test(domain))
  return found ? { label: found[1], url: found[2] } : null
}

// The server applies the same rule. Keep in step with easy_password in backend/auth_recovery.py.
const easyWords = 'password passwd passcode qwerty qwertyuiop asdfgh asdfghjkl zxcvbnm abcd abcde abcdef abcdefgh letmein welcome iloveyou admin prepmate'.split(' ')
const letters = text => text.toLowerCase().replace(/[^a-z]/g, '')
export function passwordChecks(password, email = '') {
  const word = letters(password), name = letters(email.split('@')[0])
  return [
    { text: 'At least 8 characters', ok: password.length >= 8 },
    { text: 'Too easy to guess. Add a word or two.',
      ok: !!word && new Set(password).size >= 5 && !easyWords.includes(word) && !(name.length > 3 && word === name) }
  ]
}

// Only shown to the student who opened the link. The server verifies the session itself.
function emailIn(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const email = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), c => c.charCodeAt(0)))).email
    return typeof email === 'string' ? email.slice(0, 254) : ''
  } catch { return '' }
}

const googleKey = 'prepmate:google-sign-in'
export function pendingGoogle(now = Date.now()) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(googleKey))
    return saved && /^[\w.~-]{43,128}$/.test(saved.verifier) && saved.at <= now && now - saved.at < 15 * 60000 ? saved : null
  } catch { return null }
}
export function clearGoogle() {
  try { sessionStorage.removeItem(googleKey) } catch { /* Nothing was stored. */ }
}

const text = value => typeof value === 'string' && value.length >= 10 && value.length <= 10000
// What the address says happened: a confirmed email, an unopened link, an error or a Google return.
export function readAuthLink(hash = '', search = '') {
  const part = new URLSearchParams(hash.replace(/^#/, ''))
  const query = new URLSearchParams(search)
  const google = pendingGoogle()
  const failure = part.get('error_code') || part.get('error') || query.get('error_code') || query.get('error')
  if (failure) return { kind: google && failure !== 'otp_expired' ? 'google-failed' : 'expired' }
  if (['signup', 'email'].includes(part.get('type'))) {
    if (text(part.get('token_hash'))) return { kind: 'confirm', token: part.get('token_hash') }
    if (text(part.get('refresh_token'))) return { kind: 'confirmed', refresh: part.get('refresh_token'), email: emailIn(part.get('access_token') || '') }
    return { kind: 'expired' }
  }
  if (text(query.get('code'))) return google ? { kind: 'google', code: query.get('code'), ...google } : { kind: 'google-failed' }
  return null
}

const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
// The verifier stays in this tab, so only the browser that started can finish signing in.
export async function startGoogle(address, from, shared) {
  const url = new URL(address)
  if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/auth/v1/authorize') throw new Error('Google sign-in is unavailable. Use your email instead.')
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  url.searchParams.set('code_challenge', encode(new Uint8Array(digest)))
  url.searchParams.set('code_challenge_method', 's256')
  const place = from ? { pathname: from.pathname, search: from.search, hash: from.hash } : null
  try { sessionStorage.setItem(googleKey, JSON.stringify({ verifier, from: place, shared, at: Date.now() })) }
  catch { throw new Error('Google sign-in needs browser storage. Turn it on or use your email instead.') }
  return url.href
}
export const googleDestination = saved => destination(saved?.from)

const checkKey = 'prepmate:check-email'
// Phones often reload this tab while the student reads the email, so keep the screen.
export function savedCheck(now = Date.now()) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(checkKey))
    return saved && typeof saved.email === 'string' && saved.at <= now && now - saved.at < 3600000 ? saved.email : ''
  } catch { return '' }
}
export function saveCheck(email) {
  try {
    if (email) sessionStorage.setItem(checkKey, JSON.stringify({ email, at: Date.now() }))
    else sessionStorage.removeItem(checkKey)
  } catch { /* The screen still works until this tab reloads. */ }
}
