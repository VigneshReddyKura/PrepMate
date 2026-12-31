import Brand from '../components/Brand'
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

export default function Login() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState(['forgot','signup'].includes(params.get('mode')) ? params.get('mode') : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [shared,setShared]=useState(false)
  const lock = useRef(false)
  const navigate = useNavigate()
  const {state} = useLocation()
  const next = destination(state?.from)
  const [until,setUntil]=useState(mailDeadline)
  const [sentAt,setSentAt]=useState(recentSend)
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
  async function resend() {
    if(until||sentAt)return
    if (lock.current) return
    if (!email.trim()) { setError('Enter your email before requesting a new link.'); return }
    lock.current=true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response=await serverFetch(API_URL+'/resend-confirmation',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim()})
      })
      const data=await response.json()
      if(limited(response,data,setUntil))return
      if (!response.ok || !data.success) throw accessError(response,data,'Please try again later.')
      markSent(setSentAt)
      setMessage(data.message)
    } catch(e) {setError(e instanceof SyntaxError || e instanceof TypeError ? 'Could not reach PrepMate. Please try again.' : e.message)}
    finally {lock.current=false;setBusy(false)}
  }
  function changeMode(value) { setMode(value); setMessage(''); setError(''); setPassword('') }
  async function submit(event) {
    event.preventDefault()
    if(mode!=='login' && (until||sentAt))return
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const response = await serverFetch(`${API_URL}/${mode === 'forgot' ? 'forgot-password' : mode === 'signup' ? 'signup' : 'login'}`, {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),...(mode !== 'forgot' ? {password} : {})})
      })
      const data = await response.json()
      if(mode!=='login' && limited(response,data,setUntil))return
      if (!response.ok || !data.success) throw accessError(response,data,'The request could not be completed. Please try again.')
      if (mode === 'login') { saveSession(data,shared); navigate(next,{replace:true}) }
      else {
        markSent(setSentAt)
        if (mode === 'signup') {
          changeMode('login')
          setMessage('Check your email for a confirmation link, then sign in here. If you already have an account, sign in with your password or use Forgot password.')
        } else setMessage(data.message)
      }
    } catch (e) { setError(e instanceof TypeError || e instanceof SyntaxError ? 'Could not reach PrepMate. Please try again.' : e.message) }
    finally { lock.current = false; setBusy(false) }
  }
  return <main className="auth min-h-screen bg-stone-50 flex items-center justify-center p-5"><section className="w-full max-w-md rounded-2xl bg-white border border-gray-200 shadow-sm p-7 sm:p-9">
    <div className="pm"><Brand/></div>
    <h1 className="text-2xl font-semibold mt-7">{mode === 'forgot' ? 'Forgot your password?' : mode === 'signup' ? 'Start your preparation' : 'Welcome back'}</h1>
    <p className="text-sm text-gray-500 mt-2 mb-6">{mode === 'forgot' ? 'Enter your account email. We will send a recovery link if the account exists.' : mode === 'signup' ? 'Build your story and practise with useful feedback.' : 'Sign in to continue where you left off.'}</p>
    {next.startsWith('/interview?mode=quick') && <p className="text-sm text-teal-800 mb-4">Continue to three practice questions after signing in. No resume needed.</p>}
    {params.get('expired')==='1' && <p role="status" className="text-sm mb-3">Shared computer session ended after 15 minutes of inactivity.</p>}
    {next==='/pilot' && <p className="text-sm mb-3">Sign in to review the Core pilot invitation. Enter your code only on the pilot page.</p>}
    {state?.deleted && <p role="status" className="text-sm text-teal-800 mb-4">Your account and saved work have been deleted.</p>}
    {!!sentAt && !until && <div className="rounded-xl bg-indigo-50 p-4 mb-4 text-sm">
      <p>Check your inbox and spam folder. Wait until {new Date(sentAt+60000).toLocaleTimeString()} before requesting another email.</p>
      <Link className="mt-2 inline-block underline" to="/practice" target="_blank" rel="noopener noreferrer">Practise while you wait ↗</Link>
    </div>}
    {!!until && <aside role="status" className="rounded-xl bg-amber-50 text-amber-950 p-4 mb-5 text-sm">
      <strong>Email delivery is temporarily limited.</strong>
      <p className="mt-1">Try signup, confirmation or recovery again after {new Date(until).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})} local time. You can still sign in with your password.</p>
      <Link to="/practice" className="inline-block underline mt-2 font-semibold">Practise without an account</Link>
    </aside>}
    <form className="space-y-4" onSubmit={submit} onFocus={event=>{
      if(['email','password'].includes(event.target.type) && (mode==='login'||(!until&&!sentAt)))prepareSignIn()
    }}><fieldset disabled={busy} className="space-y-4">
      <label className="block text-sm font-medium">Email<input type="email" required maxLength={254} autoComplete="email" className={`${field} mt-2`} placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
      {mode !== 'forgot' && <label className="block text-sm font-medium">Password<input type="password" required minLength={mode === 'signup' ? 12 : 1} maxLength={128} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={`${field} mt-2`} placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} />{mode === 'signup' && <span className="block text-xs text-gray-500 mt-2">Use at least 12 characters.</span>}</label>}
      {mode === 'login' && <label className="flex gap-3 text-sm items-start">
        <input type="checkbox" className="size-4 mt-1 shrink-0 accent-indigo-600" checked={shared} onChange={e=>setShared(e.target.checked)}/>
        <span>Shared computer<small className="block text-gray-600 mt-1">Sign out after 15 minutes of inactivity and clear this account’s unsaved drafts at logout.</small></span>
      </label>}
      {mode === 'signup' && <p className="text-sm text-gray-600">Practice is private. Joining a pilot is optional. <Link className="underline text-indigo-700" to="/privacy">How we use your data</Link></p>}
      <button disabled={mode!=='login' && (!!until||!!sentAt)} className="disabled:opacity-50 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 text-sm">{busy ? 'Please wait…' : mode === 'forgot' ? 'Send recovery link' : mode === 'signup' ? 'Create account' : 'Log In'}</button>
    </fieldset></form>
    {error && <p role="alert" className="text-sm bg-red-50 text-red-700 p-3 rounded-xl mt-4">{error}</p>}{message && <p role="status" className="text-sm bg-indigo-50 text-indigo-800 p-3 rounded-xl mt-4">{message}</p>}
    {mode === 'login' && <button className="mt-4 text-sm text-indigo-700 underline" disabled={busy||!!until||!!sentAt} onClick={resend}>Resend confirmation email</button>}
    <div className="mt-5 space-y-4 text-sm">{mode === 'login' && <button disabled={busy} onClick={() => changeMode('forgot')} className="text-indigo-600 hover:underline">Forgot password?</button>}<p className="text-gray-500">{mode === 'login' ? <>New here? <button disabled={busy} onClick={() => changeMode('signup')} className="text-indigo-600 font-medium">Sign Up</button></> : <button disabled={busy} onClick={() => changeMode('login')} className="text-indigo-600">Back to sign in</button>}</p></div>
    <div className="border-t mt-5 pt-4 flex flex-wrap gap-4 text-sm text-indigo-700"><Link to="/help">Get help signing in</Link><Link to="/practice">Quick practice</Link><Link to="/privacy">Privacy</Link></div>
  </section></main>
}
