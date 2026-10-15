export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV
  ? 'http://localhost:8000'
  : 'https://prepmate-backend-wjn4.onrender.com')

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
      const response = await fetch(`${API_URL}/refresh-session`, {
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
  let response = await fetch(url, { ...options, headers })
  if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
  if (response.status === 401) {
    const refreshed = await refreshSession()
    if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
    if (refreshed) {
      headers.set('Authorization', `Bearer ${localStorage.getItem('access_token')}`)
      response = await fetch(url, { ...options, headers })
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
    response = await apiFetch(`${API_URL}${path}`, options)
  } catch (error) {
    if (error instanceof TypeError) throw new Error('Could not reach PrepMate. Check your connection and try again.', { cause: error })
    throw error
  }
  let data
  try { data = await response.json() }
  catch { throw new Error('PrepMate is temporarily unavailable. Please try again.') }
  if (!response.ok || data.success === false) {
    throw new Error(data.error || 'Something went wrong. Please try again.')
  }
  return data
}
