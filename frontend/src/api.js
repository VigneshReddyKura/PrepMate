export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV
  ? 'http://localhost:8000'
  : 'https://prepmate-backend-wjn4.onrender.com')

// Wake on real visits only. Share the probe across parallel requests in this tab.
let warming = null
let lastReady = 0
let enabled = false
let onWaiting = () => {}

export function enableColdStartProtection(notify = () => {}) {
  onWaiting = notify
  enabled = true
  void ready().catch(() => {}) // A later user action can start a fresh probe.
}

async function probe() {
  const deadline = Date.now() + 90000
  for (const delay of [1000, 2000, 4000, 8000, 12000, 16000, 20000, 0]) {
    try {
      const result = await fetch(API_URL + '/health', {
        cache: 'no-store', signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      })
      if (result.ok && (await result.json()).success) {
        lastReady = Date.now()
        return
      }
      if (result.status >= 400 && result.status < 500) break
    } catch { /* Render can return a gateway response without CORS while waking. */ }
    if (!delay || Date.now() + delay >= deadline) break
    await new Promise(resolve => setTimeout(resolve, delay))
  }
  throw new Error('PrepMate is still starting. Please try again in a moment.')
}

function ready() {
  if (!enabled || Date.now() - lastReady < 600000) return
  if (!warming) {
    const timer = setTimeout(() => onWaiting(true), 3000)
    warming = probe().finally(() => {
      clearTimeout(timer)
      onWaiting(false)
      warming = null
    })
  }
  return warming
}

export async function serverFetch(url, options = {}) {
  const generation = sessionGeneration
  if (enabled) await ready()
  if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
  try {
    const result = await fetch(url, options)
    if (result.status < 500) lastReady = Date.now()
    else if (!result.headers.get('content-type')?.includes('application/json')) lastReady = 0
    return result
  } catch (error) {
    lastReady = 0
    throw error
  }
}

let refreshPromise = null
let sessionGeneration = 0

export function saveSession(session) {
  sessionGeneration += 1
  persistSession(session)
}

function persistSession(session) {
  localStorage.setItem('access_token', session.access_token)
  if (session.refresh_token) localStorage.setItem('refresh_token', session.refresh_token)
  else localStorage.removeItem('refresh_token')
}

export function clearSession() {
  try { sessionStorage.removeItem('prepmate:intelligence') } catch { /* Storage may be disabled. */ }
  sessionGeneration += 1
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
}

async function refreshSession() {
  if (!refreshPromise) {
    const generation = sessionGeneration
    refreshPromise = (async () => {
      const token = localStorage.getItem('refresh_token')
      if (!token) return false
      const response = await serverFetch(`${API_URL}/refresh-session`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token }),
      })
      if (response.status === 401) return false
      if (!response.ok) throw new Error('Could not refresh your session. Please try again.')
      const session = await response.json()
      if (generation !== sessionGeneration) return false
      persistSession(session)
      return true
    })().finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

// Retry only a rejected authentication request, never arbitrary failed mutations.
export async function apiFetch(url, options = {}) {
  const generation = sessionGeneration
  const headers = new Headers(options.headers)
  const token = localStorage.getItem('access_token')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response = await serverFetch(url, { ...options, headers })
  if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
  if (response.status === 401) {
    const refreshed = await refreshSession()
    if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
    if (refreshed) {
      headers.set('Authorization', `Bearer ${localStorage.getItem('access_token')}`)
      response = await serverFetch(url, { ...options, headers })
    }
    if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
    if (response.status === 401) {
      clearSession()
      window.location.assign('/login')
    }
  }
  return response
}

export async function requestJSON(path, options = {}) {
  let response
  try {
    const generation = sessionGeneration
    response = await apiFetch(`${API_URL}${path}`, options)
    // One retry for read-only views that depend on storage. Never replay writes.
    const retryable = /^\/(core(?:\/(?:attempts|reference)\/[\w-]+)?|dashboard-summary|placement-research|progress-insights|resumes|preparation-resume|target-jobs(?:\/[\w-]+)?|interviews(?:\/[\w-]+)?)$/.test(path)
    if (retryable && (options.method || 'GET') === 'GET' &&
        [500, 502, 503, 504].includes(response.status)) {
      await new Promise(resolve => setTimeout(resolve, 300))
      if (generation !== sessionGeneration || options.signal?.aborted) {
        throw new Error('Request cancelled.')
      }
      response = await apiFetch(`${API_URL}${path}`, options)
    }
  } catch (error) {
    if (error instanceof TypeError) throw new Error('Could not reach PrepMate. Check your connection and try again.', { cause: error })
    throw error
  }
  let data
  try { data = await response.json() }
  catch { throw new Error('PrepMate is temporarily unavailable. Please try again.') }
  if (!response.ok || data.success === false) {
    const id = response.status >= 500 && response.headers.get('x-request-id')
    const reason = data.error || 'Something went wrong. Please try again.'
    throw new Error(id ? reason + ' Support ID ' + id : reason)
  }
  return data
}
