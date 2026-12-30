export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV
  ? 'http://localhost:8000'
  : 'https://prepmate-backend-wjn4.onrender.com')

// Public pages stay idle. Coordinate a single wake across tabs where Web Locks
// are available. Only anonymous timing hints are shared, never credentials.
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
const wakeKey='prepmate:availability:v1'
const warmFor=600000
function syncWake(){
  if(!viaSite)return
  try{
    const hint=JSON.parse(localStorage.getItem(wakeKey))
    const now=Date.now()
    if(Number.isSafeInteger(hint?.resumeAt)&&hint.resumeAt>now&&hint.resumeAt<=now+86400000){
      resumeAt=Math.max(resumeAt,hint.resumeAt)
      lastReady=0
    }else if(Number.isSafeInteger(hint?.lastReady)&&hint.lastReady<=now&&hint.lastReady>now-warmFor){
      lastReady=Math.max(lastReady,hint.lastReady)
    }
  }catch{ /* Private browsing may disable storage. */ }
}
function publishWake(){
  if(!viaSite)return
  try{
    if(!lastReady&&!resumeAt)localStorage.removeItem(wakeKey)
    else localStorage.setItem(wakeKey,JSON.stringify({lastReady,resumeAt}))
  }catch{ /* The in-memory state still works. */ }
}
function forgetWake(){
  lastReady=0
  if(resumeAt<=Date.now())resumeAt=0
  publishWake()
}
function pausedMessage(){
  return 'Saved work is temporarily unavailable. Try again after '+
    new Date(resumeAt).toLocaleTimeString()+' local time. You can use guest practice now.'
}
export async function checkService(storage=false, timeout=75000){
  syncWake()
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
    publishWake()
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
        resumeAt=0
        publishWake()
        return
      }
      if (result.status === 429) {
        throttled = true
        if (!result.headers.get('retry-after')) break
        const wait = Math.max(0,resumeAt-Date.now())+20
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
  let reason=data.error || fallback
  if(response.status===429){
    const minutes=Math.ceil(retryDelay(response)/60000)
    const wait=' Try again in about '+minutes+(minutes===1?' minute.':' minutes.')
    // Specific limits, such as the daily AI allowance, explain themselves. Only
    // promise a wait time when the server sent one.
    if(data.error?.startsWith('Email delivery'))reason='Email delivery is temporarily limited.'+wait
    else if(!data.error||data.error.startsWith('Too many requests'))reason='Too many requests.'+wait
    else if(response.headers.get('retry-after'))reason=data.error+wait
  }
  return new Error(reason + (id && (response.status===429||response.status>=500)?' Support ID '+id:''))
}

function coordinatedProbe(){
  const locks=globalThis.navigator?.locks
  if(!viaSite||!locks?.request)return probe()
  async function checkAfterLock(){
    syncWake()
    if(Date.now()<resumeAt)throw new Error(pausedMessage())
    if(Date.now()-lastReady>=warmFor)await probe()
  }
  return locks.request(wakeKey,{ifAvailable:true},lock=>{
    if(lock)return checkAfterLock()
    // A waiting tab can receive the lock before the previous holder's
    // localStorage update reaches its renderer. Give that update a turn.
    return locks.request(wakeKey,async()=>{
      await new Promise(resolve=>setTimeout(resolve,80))
      return checkAfterLock()
    })
  })
}

// Start only once the student interacts with a credential field. Never send
// the form here. A submit in another tab can share the same availability check.
export function prepareSignIn(){
  if(enabled)void ready()?.catch(()=>{})
}

function ready() {
  if(!enabled)return
  // A submit during a server-directed wait must join the pending check.
  if(warming)return warming
  syncWake()
  if(Date.now()<resumeAt)return Promise.reject(new Error(pausedMessage()))
  if(Date.now()-lastReady<warmFor)return
  const timer = setTimeout(() => onWaiting(true), 3000)
  warming = coordinatedProbe().finally(() => {
    clearTimeout(timer)
    onWaiting(false)
    warming = null
  })
  return warming
}

export async function serverFetch(url, options = {}) {
  const generation = sessionGeneration
  if (enabled) await ready()
  if (generation !== sessionGeneration) throw new Error('Your session changed. Please try again.')
  try {
    const result = await fetch(url, options)
    if (generation !== sessionGeneration) throw new Error("Your session changed. Please try again.")
    // A JSON application quota (mail, login, AI) must never block other
    // routes, even if an intermediary omitted the JSON content type.
    if(enabled && result.status===429 && !result.headers.get('content-type')?.includes('application/json')){
      const body=await result.clone().json().catch(()=>null)
      if(!body || typeof body!=='object'){
        lastReady=0
        resumeAt=Date.now()+(result.headers.get('retry-after')?retryDelay(result):60000)
        publishWake()
        throw new Error(pausedMessage())
      }
    }
    if (result.status < 500) lastReady = Date.now()
    else if (!result.headers.get('content-type')?.includes('application/json')) forgetWake()
    return result
  } catch (error) {
    forgetWake()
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
