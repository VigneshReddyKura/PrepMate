export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV
  ? 'http://localhost:8000'
  : 'https://prepmate-backend-wjn4.onrender.com')

// Public pages can opt out of preloading. Share the probe across parallel requests in this tab.
let warming = null
let lastReady = 0
let enabled = false
let onWaiting = () => {}

export function enableColdStartProtection(notify = () => {},preload=true) {
  onWaiting = notify
  enabled = true
  if(preload)void ready().catch(() => {}) // A later user action can start a fresh probe.
}

// Only anonymous GET probes use the site origin. Session tokens, form
// data and authenticated traffic stay on the configured API origin.
let resumeAt = 0
const viaSite = !import.meta.env.DEV && API_URL === 'https://prepmate-backend-wjn4.onrender.com'
function pausedMessage(){
  return 'Saved work is temporarily unavailable. Try again after '+
    new Date(resumeAt).toLocaleTimeString()+' local time. You can use guest practice now.'
}
export async function checkService(storage=false, timeout=75000){
  if(Date.now()<resumeAt)throw new Error(pausedMessage())
  const path=storage?'/ready':'/health'
  const options={cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)}
  let response=await fetch((viaSite?'/status':API_URL)+path,options)
  // Static previews or older frontend deployments can lack the two routes.
  if(viaSite && (response.status===404 || (response.ok && response.headers.get('content-type')?.includes('text/html')))){
    response=await fetch(API_URL+path,options)
  }
  if(response.status===429){
    lastReady=0
    resumeAt=Date.now()+(response.headers.get('retry-after')?retryDelay(response):60000)
  }
  return response
}

async function probe() {
  if(Date.now()<resumeAt)throw new Error(pausedMessage())
  let throttled = false
  const deadline = Date.now() + 90000
  for (const delay of [1000, 2000, 4000, 8000, 12000, 16000, 20000, 0]) {
    try {
      const result = await checkService(false,Math.max(1,deadline-Date.now()))
      if (result.ok && (await result.json()).success) {
        lastReady = Date.now()
        return
      }
      if (result.status === 429) {
        throttled = true
        if (!result.headers.get('retry-after')) break
        const wait = retryDelay(result)
        if (Date.now() + wait >= deadline) break
        await new Promise(resolve => setTimeout(resolve, wait))
        continue
      }
      if (result.status >= 400 && result.status < 500) break
    } catch (error) {
      if(Date.now()<resumeAt)throw error
      if(globalThis.navigator?.onLine===false)throw new Error('You appear to be offline. Reconnect before trying again.',{cause:error})
    }
    if (!delay || Date.now() + delay >= deadline) break
    await new Promise(resolve => setTimeout(resolve, delay))
  }
  if (throttled) throw new Error('The server is temporarily limiting connections. '+pausedMessage())
  throw new Error('PrepMate is still starting. Please try again in a moment.')
}

export function retryDelay(response) {
  const header = response.headers.get('retry-after')
  if (!header) return 30000
  const wait = /^\d+$/.test(header) ? Number(header)*1000 : Date.parse(header)-Date.now()
  return Math.max(1000,wait || 30000)
}

export function accessError(response,data,fallback) {
  const id=response.headers.get('x-request-id')
  const minutes=Math.ceil(retryDelay(response)/60000)
  const reason=response.status===429
    ? (data.error?.startsWith('Email delivery')?'Email delivery is temporarily limited.':'Too many requests.')+' Try again in about '+minutes+(minutes===1?' minute.':' minutes.')
    : data.error || fallback
  return new Error(reason + (id && (response.status===429||response.status>=500)?' Support ID '+id:''))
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
    if (generation !== sessionGeneration) throw new Error("Your session changed. Please try again.")
    if(result.status===429 && !result.headers.get('content-type')?.includes('application/json')){
      lastReady=0
      resumeAt=Date.now()+retryDelay(result)
    } else if (result.status < 500) lastReady = Date.now()
    else if (!result.headers.get('content-type')?.includes('application/json')) lastReady = 0
    return result
  } catch (error) {
    lastReady = 0
    throw error
  }
}

let refreshPromise = null
let sessionGeneration = 0
export const sharedKey = 'prepmate:shared-activity'
let onEnd = () => {}
export function onSessionEnd(cleanup) { onEnd = cleanup }
export function invalidateTab() { sessionGeneration += 1 }

export function saveSession(session,shared=false) {
  if (localStorage.getItem('access_token')) onEnd()
  if(shared) localStorage.setItem(sharedKey,String(Date.now()))
  else localStorage.removeItem(sharedKey)
  sessionGeneration += 1
  persistSession(session)
}

function persistSession(session) {
  localStorage.setItem('access_token', session.access_token)
  if (session.refresh_token) localStorage.setItem('refresh_token', session.refresh_token)
  else localStorage.removeItem('refresh_token')
}

export function clearSession() {
  onEnd()
  localStorage.removeItem(sharedKey)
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
      if (token !== localStorage.getItem('refresh_token')) throw new Error('Your session changed. Please try again.')
      if (response.status === 401) return false
      if (!response.ok) throw new Error('Could not refresh your session. Please try again.')
      const session = await response.json()
      if (generation !== sessionGeneration || token !== localStorage.getItem('refresh_token')) return false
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
    throw accessError(response,data,'Something went wrong. Please try again.')
  }
  return data
}
