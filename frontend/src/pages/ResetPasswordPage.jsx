import Brand from '../components/Brand'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { serverFetch, API_URL, clearSession, accessError } from '../api'
import { readRecoveryGrant, recoveryKey } from '../authRecovery'
export default function ResetPasswordPage() {
  const [grant] = useState(() => readRecoveryGrant(window.location.hash, sessionStorage))
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const lock = useRef(false)
  useEffect(() => { window.history.replaceState(window.history.state, '', '/reset-password') }, [])
  async function submit(e) {
    e.preventDefault()
    if (lock.current || !grant) return
    if (password !== confirmation) { setError('The passwords do not match.'); return }
    if (password.trim().length < 12) { setError('Use at least 12 characters.'); return }
    lock.current = true; setBusy(true); setError('')
    try {
      const response = await serverFetch(`${API_URL}/reset-password`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...grant,password})})
      const result = await response.json()
      if (!response.ok || !result.success) throw accessError(response,result,'Password recovery failed. Request a new link.')
      try { sessionStorage.removeItem(recoveryKey) } catch { /* Session-only recovery. */ }
      clearSession(); setPassword(''); setConfirmation(''); setDone(true)
    } catch (err) { setError(err instanceof TypeError ? 'Connection interrupted. If you already submitted, try signing in with your new password before requesting another link.' : err.message) }
    finally { lock.current = false; setBusy(false) }
  }
  return <main className="auth min-h-screen flex items-center justify-center bg-stone-50 p-5"><section className="max-w-md w-full border border-gray-200 rounded-2xl bg-white p-8 shadow-sm"><div className="pm"><Brand/></div><h1 className="font-semibold text-2xl mt-6">{done ? 'Password updated' : 'Choose a new password'}</h1>{done ? <><p role="status" className="mt-4 text-sm text-gray-600">Sign in with your new password. You may need to sign in again on your other devices.</p><Link to="/login" className="inline-block mt-5 text-indigo-600 font-medium">Back to sign in →</Link></> : !grant ? <div className="mt-4 space-y-4"><p role="alert" className="text-sm text-gray-600">This recovery link is missing, invalid or expired. Request a fresh link from the sign-in page.</p><Link to="/login?mode=forgot" className="text-indigo-600 text-sm font-medium">Request another link →</Link></div> : <><p className="text-sm text-gray-500 mt-3">Use at least 12 characters. This link is for password recovery only.</p><form onSubmit={submit} className="mt-5 space-y-4"><fieldset disabled={busy} className="space-y-4">{[['New password',password,setPassword],['Confirm new password',confirmation,setConfirmation]].map(([label,value,set]) => <label key={label} className="block text-sm font-medium">{label}<input type="password" autoComplete="new-password" required minLength={12} maxLength={128} className="mt-2 w-full border border-gray-300 rounded-xl px-3 py-3" value={value} onChange={e => set(e.target.value)} /></label>)}<button className="w-full bg-indigo-600 text-white rounded-xl py-3 font-medium">{busy ? 'Updating…' : 'Update password'}</button></fieldset></form>{error && <p role="alert" className="mt-4 p-3 bg-red-50 text-red-700 text-sm rounded-xl">{error}</p>}<Link to="/login?mode=forgot" className="inline-block mt-5 text-indigo-600 text-sm">Request another recovery link</Link></>}<Link className="block mt-5 text-sm text-indigo-700 underline" to="/help">Get help without signing in</Link></section></main>
}
