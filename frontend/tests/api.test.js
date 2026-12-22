import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'

const source = (await readFile(new URL('../src/api.js', import.meta.url), 'utf8'))
  .replaceAll('import.meta.env', '({ DEV: true })')
let moduleNumber = 0

async function setup(code=source) {
  const values = new Map()
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  }
  const redirects = []
  globalThis.window = { location: { assign: path => redirects.push(path) } }
  const api = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#${moduleNumber++}`)
  api.saveSession({ access_token: 'old', refresh_token: 'refresh' })
  return { api, redirects }
}

const response = (status, body = {}) => new Response(JSON.stringify(body), { status })

test('parallel rejected requests share one refresh and retry with rotated credentials', async () => {
  const { api } = await setup()
  let refreshes = 0
  let retries = 0
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/refresh-session')) {
      refreshes++
      await new Promise(resolve => setTimeout(resolve, 10))
      return response(200, { access_token: 'new', refresh_token: 'rotated' })
    }
    if (options.headers.get('Authorization') === 'Bearer old') return response(401)
    assert.equal(options.headers.get('Authorization'), 'Bearer new')
    retries++
    return response(200, { success: true })
  }
  const results = await Promise.all([api.apiFetch('/a'), api.apiFetch('/b')])
  assert.ok(results.every(r => r.ok))
  assert.equal(refreshes, 1)
  assert.equal(retries, 2)
  assert.equal(localStorage.getItem('refresh_token'), 'rotated')
})

test('invalid refresh clears both tokens and redirects to login', async () => {
  const { api, redirects } = await setup()
  globalThis.fetch = async () => response(401)
  assert.equal((await api.apiFetch('/a')).status, 401)
  assert.equal(localStorage.getItem('access_token'), null)
  assert.equal(localStorage.getItem('refresh_token'), null)
  assert.deepEqual(redirects, ['/login'])
})

test('a temporary refresh outage preserves the session', async () => {
  const { api, redirects } = await setup()
  globalThis.fetch = async url => response(url.endsWith('/refresh-session') ? 503 : 401)
  await assert.rejects(api.apiFetch('/a'), /Could not refresh/)
  assert.equal(localStorage.getItem('refresh_token'), 'refresh')
  assert.deepEqual(redirects, [])
})

test('server errors never automatically replay a mutation', async () => {
  const { api } = await setup()
  let calls = 0
  globalThis.fetch = async () => { calls++; return response(503) }
  assert.equal((await api.apiFetch('/generate', { method: 'POST' })).status, 503)
  assert.equal(calls, 1)
})

test('logging out during refresh cannot restore the old session', async () => {
  const { api } = await setup()
  let release
  let started
  const refreshing = new Promise(resolve => { started = resolve })
  globalThis.fetch = async url => {
    if (!url.endsWith('/refresh-session')) return response(401)
    started()
    return new Promise(resolve => { release = resolve })
  }
  const request = api.apiFetch('/a')
  await refreshing
  api.clearSession()
  release(response(200, { access_token: 'new', refresh_token: 'rotated' }))
  await assert.rejects(request, /session changed/)
  assert.equal(localStorage.getItem('access_token'), null)
})

test('changing accounts during refresh preserves the new account', async () => {
  const { api, redirects } = await setup()
  let release
  let started
  const refreshing = new Promise(resolve => { started = resolve })
  globalThis.fetch = async url => {
    if (!url.endsWith('/refresh-session')) return response(401)
    started()
    return new Promise(resolve => { release = resolve })
  }
  const request = api.apiFetch('/a')
  await refreshing
  api.saveSession({ access_token: 'other-account', refresh_token: 'other-refresh' })
  release(response(401))
  await assert.rejects(request, /session changed/)
  assert.equal(localStorage.getItem('access_token'), 'other-account')
  assert.deepEqual(redirects, [])
})

test('a shared cold start retries health only before sending requests', async () => {
  const { api } = await setup()
  const paths = []
  globalThis.fetch = async url => {
    paths.push(new URL(url).pathname)
    return paths.length === 1 ? response(503) : response(200, {success:true})
  }
  api.enableColdStartProtection()
  await Promise.all([api.serverFetch(api.API_URL+'/login',{method:'POST'}),api.apiFetch(api.API_URL+'/resumes')])
  assert.deepEqual(paths, ['/health','/health','/login','/resumes'])
})

test('a limited wake without retry instructions stops before sending a write',async()=>{
  const {api}=await setup()
  const calls=[]
  globalThis.fetch=async url=>{calls.push(url);return new Response('',{status:429})}
  api.enableColdStartProtection(()=>{},false)
  assert.equal(calls.length,0)
  await assert.rejects(api.serverFetch(api.API_URL+'/feedback',{method:'POST'}),/limiting connections/)
  assert.deepEqual(calls,[api.API_URL+'/health'])
})

test('production probes omit credentials, share backoff and do not replay signup',async()=>{
  const {api}=await setup(source.replaceAll('DEV: true','DEV: false'))
  const calls=[]
  globalThis.fetch=async (url,opts)=>{
    calls.push(url)
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.headers,undefined)
    return new Response('limited',{status:429,headers:{'retry-after':'120'}})
  }
  api.enableColdStartProtection(()=>{},false)
  await assert.rejects(api.serverFetch(api.API_URL+'/signup',{method:'POST'}),/limiting connections/)
  await assert.rejects(api.serverFetch(api.API_URL+'/signup',{method:'POST'}),/Try again after/)
  await assert.rejects(api.checkService(true),/Try again after/)
  assert.deepEqual(calls,['/status/health'])
})

test('static preview without service rewrites falls back to the API',async()=>{
  const {api}=await setup(source.replaceAll('DEV: true','DEV: false'))
  const calls=[]
  globalThis.fetch=async url=>{
    calls.push(url)
    return calls.length===1?new Response('app',{headers:{'content-type':'text/html'}}):response(200,{ready:true})
  }
  assert.equal((await (await api.checkService(true)).json()).ready,true)
  assert.deepEqual(calls,['/status/ready',api.API_URL+'/ready'])
})

test('tabs share hosting cooldown and the next successful wake',async()=>{
  const code=source.replaceAll('DEV: true','DEV: false')
  const {api:a}=await setup(code)
  const {api:b}=await setup(code)
  const original=Date.now
  let now=original()
  Date.now=()=>now
  const calls=[]
  globalThis.fetch=async url=>{
    calls.push(url)
    return calls.length===1 ? new Response('',{status:429}) : response(200,{success:true})
  }
  try{
    a.enableColdStartProtection(()=>{},false)
    b.enableColdStartProtection(()=>{},false)
    await assert.rejects(a.serverFetch(a.API_URL+'/login',{method:'POST'}),/limiting connections/)
    await assert.rejects(b.serverFetch(b.API_URL+'/login',{method:'POST'}),/Try again after/)
    assert.deepEqual(calls,['/status/health'])
    now+=61000
    await b.serverFetch(b.API_URL+'/login',{method:'POST'})
    await a.serverFetch(a.API_URL+'/dashboard-summary')
    assert.deepEqual(calls,['/status/health','/status/health',a.API_URL+'/login',a.API_URL+'/dashboard-summary'])
  }finally{Date.now=original}
})

test('JSON rate limits stay scoped and an edge block stops following writes',async()=>{
  const {api}=await setup(source.replaceAll('DEV: true','DEV: false'))
  const calls=[]
  globalThis.fetch=async url=>{
    calls.push(url)
    if(calls.length===1)return response(200,{success:true})
    if(calls.length===2)return new Response('{}',{status:429,headers:{'content-type':'application/json'}})
    if(calls.length===3)return new Response('{"error":"Email delivery is temporarily limited."}',{status:429})
    return new Response('',{status:429})
  }
  api.enableColdStartProtection(()=>{},false)
  assert.equal((await api.serverFetch(api.API_URL+'/signup',{method:'POST'})).status,429)
  assert.equal((await api.serverFetch(api.API_URL+'/forgot-password',{method:'POST'})).status,429)
  await assert.rejects(api.serverFetch(api.API_URL+'/login',{method:'POST'}),/Try again after/)
  await assert.rejects(api.serverFetch(api.API_URL+'/feedback',{method:'POST'}),/Try again after/)
  assert.equal(calls.length,4)
})

test('submit joins a sign-in wake respecting Retry-After before a single POST',async()=>{
  const {api}=await setup(source.replaceAll('DEV: true','DEV: false'))
  const calls=[]
  globalThis.fetch=async (url,options)=>{
    calls.push([url,options.method||'GET'])
    if(calls.length===1)return new Response('',{status:429,headers:{'Retry-After':'1'}})
    return response(200,{success:true})
  }
  api.enableColdStartProtection(()=>{},false)
  api.prepareSignIn()
  await new Promise(resolve=>setTimeout(resolve,10))
  await api.serverFetch(api.API_URL+'/login',{method:'POST'})
  assert.deepEqual(calls,[['/status/health','GET'],['/status/health','GET'],[api.API_URL+'/login','POST']])
})

test('a queued tab waits for delayed storage propagation before checking again',async()=>{
  const {api}=await setup(source.replaceAll('DEV: true','DEV: false'))
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const locks={request:async(key,options,callback)=>{
    if(callback)return callback(null)
    setTimeout(()=>localStorage.setItem(key,JSON.stringify({lastReady:Date.now(),resumeAt:0})),10)
    return options({})
  }}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks}})
  try{
    const calls=[]
    globalThis.fetch=async url=>{calls.push(url);return response(200,{success:true})}
    api.enableColdStartProtection(()=>{},false)
    await api.serverFetch(api.API_URL+'/login',{method:'POST'})
    assert.deepEqual(calls,[api.API_URL+'/login'])
  }finally{
    if(original)Object.defineProperty(globalThis,'navigator',original)
    else delete globalThis.navigator
  }
})

test('logout during wake cancels pending requests before they leave the tab', async () => {
  const { api } = await setup()
  let finish
  globalThis.fetch = () => new Promise(resolve => { finish = resolve })
  api.enableColdStartProtection()
  const request = api.apiFetch(api.API_URL+'/feedback',{method:'POST'})
  api.clearSession()
  finish(response(200,{success:true}))
  await assert.rejects(request,/session changed/)
})

test('a temporary dashboard 500 recovers once, without retrying mutations', async () => {
  const {api} = await setup()
  let count = 0
  globalThis.fetch = async () => ++count === 2 ? response(200,{success:true}) : response(500,{error:'Unavailable'})
  assert.deepEqual(await api.requestJSON('/dashboard-summary'), {success:true})
  assert.equal(count,2)
  await assert.rejects(api.requestJSON('/dashboard-summary',{method:'POST'}),/Unavailable/)
  assert.equal(count,3)
  await assert.rejects(api.requestJSON('/dashboard-summary'),/Unavailable/)
  assert.equal(count,5)
})

test('parallel job and resume reads recover independently and PATCH is never replayed', async () => {
  const {api} = await setup()
  const calls = {}
  globalThis.fetch = async (url, options) => {
    const key = (options.method || 'GET') + new URL(url).pathname
    calls[key] = (calls[key] || 0) + 1
    return calls[key] === 1 ? response(500,{error:'Unavailable'}) : response(200,{success:true})
  }
  await Promise.all(['/target-jobs/test-id','/resumes','/preparation-resume','/progress-insights'].map(path => api.requestJSON(path)))
  assert.deepEqual(Object.values(calls), [2,2,2,2])
  await assert.rejects(api.requestJSON('/target-jobs/test-id',{method:'PATCH'}), /Unavailable/)
  assert.equal(calls['PATCH/target-jobs/test-id'], 1)
})
