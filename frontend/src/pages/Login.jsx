import Brand from '../components/Brand'
import CheckEmail from '../components/CheckEmail'
import PasswordField from '../components/PasswordField'
import { clearGoogle, emailHint, googleDestination, readAuthLink, saveCheck, savedCheck, startGoogle } from '../signIn'
import { destination } from '../studentSession'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { prepareSignIn, serverFetch, API_URL, saveSession, accessError, retryDelay } from '../api'
const field = 'w-full rounded-xl border border-gray-300 px-4 py-3 text-sm'
const mailKey='prepmate:mail-retry-until'
function mailDeadline(){
  try{
    const value=Number(localStorage.getItem(mailKey))
    return value>Date.now() && value<=Date.now()+3600000?value:0
  }catch{return 0}
}

function limited(response,data,setUntil){
  if(response.status!==429 || !data.error?.startsWith('Email delivery'))return false
  const deadline=Date.now()+Math.min(retryDelay(response),3600000)
  setUntil(deadline)
  try{localStorage.setItem(mailKey,String(deadline))}catch{/* This tab still shows the wait. */}
  return true
}

const sentKey='prepmate:mail-request-time'
function recentSend(){
  try{
    const at=Number(sessionStorage.getItem(sentKey))
    const elapsed=Date.now()-at
    return elapsed>=0 && elapsed<60000 ? at : 0
  }catch{return 0}
}
function markSent(setSentAt){
  const at=Date.now()
  try{sessionStorage.setItem(sentKey,String(at))}catch{/* Memory-only cooldown. */}
  setSentAt(at)
}

const titles = {
  login: ['Welcome back', 'Sign in to continue where you left off.'],
  signup: ['Start your preparation', 'Build your story and practise with useful feedback.'],
  forgot: ['Forgot your password?', 'Enter your account email. We will send a recovery link if the account exists.'],
  resend: ['Get a new confirmation email', 'Enter the email you signed up with.'],
  expired: ['This link has expired or was already used', 'You may already be confirmed, so try signing in first. Otherwise, enter your email for a new link.'],
  check: ['Check your email', ''],
  confirm: ['Confirm your email', 'One tap finishes your signup and signs you in.'],
  confirmed: ['Your email is confirmed', 'Your account is ready.'],
  google: ['Signing you in with Google…', 'This takes a moment.']
}
const actions = { login: 'Log In', signup: 'Create account', forgot: 'Send recovery link', resend: 'Send a new link', expired: 'Send a new link' }
const paths = { login: '/login', signup: '/signup', forgot: '/forgot-password', resend: '/resend-confirmation', expired: '/resend-confirmation' }
const primary = 'disabled:opacity-50 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 text-sm'

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
    <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
  </svg>
}

function SharedChoice({ shared, setShared }) {
  return <label className="flex gap-3 text-sm items-start">
    <input type="checkbox" className="size-4 mt-1 shrink-0 accent-indigo-600" checked={shared} onChange={e=>setShared(e.target.checked)}/>
    <span>Shared computer<small className="block text-gray-600 mt-1">Sign out after 15 minutes of inactivity and clear this account’s unsaved drafts at logout.</small></span>
  </label>
}

export default function Login() {
  const [params] = useSearchParams()
  const {state,hash,search} = useLocation()
  const navigate = useNavigate()
  const next = destination(state?.from)
  const [link] = useState(() => readAuthLink(hash, search))
  const [mode, setMode] = useState(() => link ? (link.kind === 'google-failed' ? 'login' : link.kind)
    : ['forgot','signup'].includes(params.get('mode')) ? params.get('mode')
      : savedCheck() && params.get('expired') !== '1' ? 'check' : 'login')
  const [email, setEmail] = useState(() => mode === 'check' ? savedCheck() : '')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState(link?.kind === 'google-failed' ? 'Google sign-in did not finish. Try again or use your email.' : '')
  const [busy, setBusy] = useState(false)
  const [shared, setShared] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [options, setOptions] = useState({})
  const [until, setUntil] = useState(mailDeadline)
  const [sentAt, setSentAt] = useState(recentSend)
  const [sentTo, setSentTo] = useState(savedCheck)
  const lock = useRef(false)
  const finishing = useRef(false)
  const title = useRef(null)
  const address = email.trim()
  // The wait is per address, so correcting a typo never has to wait.
  const waiting = !!sentAt && (!sentTo || sentTo === address.toLowerCase())
  const hint = mode === 'login' ? '' : emailHint(email)
  const form = !!actions[mode]

  // Tokens and one-time codes must not stay in the address bar or history.
  useEffect(() => { if (link) window.history.replaceState(window.history.state, '', '/login') }, [link])
  useEffect(() => {
    let live = true
    // Older servers have neither option, and the form works without them.
    serverFetch(API_URL + '/auth-options').then(r => r.ok ? r.json() : {}).then(data => { if (live && data) setOptions(data) }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(()=>{
    if(!sentAt)return
    const timer=setTimeout(()=>setSentAt(0),Math.max(0,sentAt+60000-Date.now()))
    return ()=>clearTimeout(timer)
  },[sentAt])
  useEffect(()=>{
    function sync(event){if(event.key===mailKey)setUntil(mailDeadline())}
    window.addEventListener('storage',sync)
    const timer=until?setTimeout(()=>setUntil(0),Math.max(0,until-Date.now())):null
    return ()=>{clearTimeout(timer);window.removeEventListener('storage',sync)}
  },[until])

  function changeMode(value) {
    if (value !== 'check') saveCheck('')
    setMode(value); setMessage(''); setError(''); setPassword('')
    requestAnimationFrame(() => title.current?.focus())
  }
  function finish(data, onShared, to) {
    saveCheck(''); clearGoogle()
    saveSession(data, onShared)
    navigate(to, { replace: true })
  }
  // One request at a time. Resolves to nothing when it failed or email is paused.
  async function send(path, body, mail = false) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const response = await serverFetch(API_URL + path, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) })
      const data = await response.json()
      if (mail && limited(response, data, setUntil)) return
      if (!response.ok || !data.success) throw accessError(response, data, 'The request could not be completed. Please try again.')
      if (mail) { markSent(setSentAt); setSentTo(address.toLowerCase()) }
      return data
    } catch (e) {
      const text = e instanceof TypeError || e instanceof SyntaxError ? 'Could not reach PrepMate. Please try again.' : e.message
      if (path === '/login' && text.startsWith('Confirm your email')) { checkEmail(true); return }
      setError(text)
    } finally { lock.current = false; setBusy(false) }
  }
  function checkEmail(known) {
    changeMode('check'); setUnconfirmed(known)
    saveCheck(address.toLowerCase())
  }
  async function submit(event) {
    event.preventDefault()
    const mail = mode !== 'login'
    if (mail && (until || waiting)) return
    const data = await send(paths[mode], { email: address, ...(mode === 'login' || mode === 'signup' ? { password } : {}) }, mail)
    if (!data) return
    if (mode === 'login') finish(data, shared, next)
    else if (mode === 'forgot') setMessage(data.message)
    else checkEmail(false)
  }
  async function resend() {
    if (until || waiting) return
    const data = await send('/resend-confirmation', { email: address }, true)
    if (data) setMessage(data.message)
  }
  async function confirmCode(code) {
    const data = await send('/confirm-email', { email: address, code })
    if (data) finish(data, shared, next)
  }
  async function openLink() {
    const data = link.kind === 'confirm' ? await send('/confirm-email', { token_hash: link.token })
      : await send('/refresh-session', { refresh_token: link.refresh })
    if (data) finish(data, shared, next)
  }
  async function google() {
    setError('')
    try { window.location.assign(await startGoogle(options.google_url, state?.from, shared)) }
    catch (e) { setError(e.message) }
  }
  useEffect(() => {
    if (link?.kind !== 'google' || finishing.current) return
    finishing.current = true
    clearGoogle()
    send('/auth/google', { code: link.code, verifier: link.verifier }).then(data => {
      if (data) finish(data, !!link.shared, googleDestination(link))
      else setMode('login')
    })
  })

  const [heading, intro] = titles[mode]
  return <main className="auth min-h-screen bg-stone-50 flex items-center justify-center p-5"><section className="w-full max-w-md rounded-2xl bg-white border border-gray-200 shadow-sm p-7 sm:p-9">
    <div className="pm"><Brand/></div>
    <h1 ref={title} tabIndex={-1} className="text-2xl font-semibold mt-7 outline-none">{heading}</h1>
    {intro && <p className="text-sm text-gray-600 mt-2">{intro}</p>}
    <div className="mt-6">
    {form && next.startsWith('/interview?mode=quick') && <p className="text-sm text-teal-800 mb-4">Continue to three practice questions after signing in. No resume needed.</p>}
    {params.get('expired')==='1' && !link && <p role="status" className="text-sm mb-3">Shared computer session ended after 15 minutes of inactivity.</p>}
    {form && next==='/pilot' && <p className="text-sm mb-3">Sign in to review the Core pilot invitation. Enter your code only on the pilot page.</p>}
    {state?.deleted && <p role="status" className="text-sm text-teal-800 mb-4">Your account and saved work have been deleted.</p>}
    {form && mode !== 'login' && waiting && !until && <div className="rounded-xl bg-indigo-50 p-4 mb-4 text-sm">
      <p>Check your inbox and spam folder. Wait until {new Date(sentAt+60000).toLocaleTimeString()} before requesting another email.</p>
      <Link className="mt-2 inline-block underline" to="/practice" target="_blank" rel="noopener noreferrer">Practise while you wait ↗</Link>
    </div>}
    {!!until && (form || mode === 'check') && <aside role="status" className="rounded-xl bg-amber-50 text-amber-950 p-4 mb-5 text-sm">
      <strong>Email delivery is temporarily limited.</strong>
      <p className="mt-1">Try signup, confirmation or recovery again after {new Date(until).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})} local time. You can still sign in with your password.</p>
      <Link to="/practice" className="inline-block underline mt-2 font-semibold">Practise without an account</Link>
    </aside>}

    {(mode === 'login' || mode === 'signup') && options.google_url && <>
      <button type="button" disabled={busy} onClick={google} className="flex w-full items-center justify-center gap-3 rounded-xl border border-gray-300 bg-white py-3 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50"><GoogleMark/>Continue with Google</button>
      <p className="my-5 flex items-center gap-3 text-xs text-gray-600 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">or use your email</p>
    </>}

    {form && <form className="space-y-4" onSubmit={submit} onFocus={event=>{
      if(['email','password'].includes(event.target.type) && (mode==='login'||(!until&&!waiting)))prepareSignIn()
    }}><fieldset disabled={busy} className="space-y-4">
      <div><label className="block text-sm font-medium">Email<input type="email" required maxLength={254} autoComplete="email" className={`${field} mt-2`} placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
        {hint && <p role="status" className="mt-2 text-sm text-amber-900">Did you mean <button type="button" className="break-all font-semibold underline" onClick={() => setEmail(hint)}>{hint}</button>?</p>}</div>
      {(mode === 'login' || mode === 'signup') && <PasswordField key={mode} value={password} onChange={setPassword} isNew={mode === 'signup'} email={mode === 'signup' ? email : undefined} />}
      {(mode === 'login' || mode === 'signup') && <SharedChoice {...{shared,setShared}}/>}
      {mode === 'signup' && <p className="text-sm text-gray-600">Practice is private. Joining a pilot is optional. <Link className="underline text-indigo-700" to="/privacy">How we use your data</Link></p>}
      <button disabled={mode!=='login' && (!!until||waiting)} className={primary}>{busy ? 'Please wait…' : actions[mode]}</button>
    </fieldset></form>}

    {mode === 'check' && <CheckEmail email={address} codes={!!options.email_code} blocked={!!until} sentAt={waiting ? sentAt : 0}
      {...{unconfirmed,busy}} onCode={confirmCode} onResend={resend} onChangeEmail={() => changeMode('signup')} onSignIn={() => changeMode('login')} />}

    {(mode === 'confirm' || mode === 'confirmed') && <div className="space-y-5">
      {link.email && <p className="text-sm text-gray-600">Signed up as <strong className="break-all text-gray-900">{link.email}</strong></p>}
      <SharedChoice {...{shared,setShared}}/>
      <button type="button" disabled={busy} className={primary} onClick={openLink}>{busy ? 'Please wait…' : mode === 'confirm' ? 'Confirm my email' : 'Continue to PrepMate'}</button>
    </div>}
    {mode === 'google' && <p role="status" className="text-sm text-gray-600">Please wait…</p>}
    </div>

    {error && <p role="alert" className="text-sm bg-red-50 text-red-700 p-3 rounded-xl mt-4">{error}</p>}{message && <p role="status" className="text-sm bg-indigo-50 text-indigo-800 p-3 rounded-xl mt-4">{message}</p>}
    {mode === 'login' ? <div className="mt-5 space-y-4 text-sm">
      <div className="flex flex-wrap gap-x-5 gap-y-3"><button disabled={busy} onClick={() => changeMode('forgot')} className="font-medium text-indigo-700 underline">Forgot password?</button>
        <button disabled={busy} onClick={() => changeMode('resend')} className="font-medium text-indigo-700 underline">Resend confirmation email</button></div>
      <p className="text-gray-600">New here? <button disabled={busy} onClick={() => changeMode('signup')} className="text-indigo-700 font-semibold underline">Sign Up</button></p>
    </div> : !['check','google'].includes(mode) && <button disabled={busy} onClick={() => changeMode('login')} className="mt-5 text-sm font-medium text-indigo-700 underline">Back to sign in</button>}
    <div className="border-t border-gray-200 mt-6 pt-4 flex flex-wrap gap-4 text-sm text-indigo-700"><Link to="/help">Get help signing in</Link><Link to="/practice">Quick practice</Link><Link to="/privacy">Privacy</Link></div>
  </section></main>
}
