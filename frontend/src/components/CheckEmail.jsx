import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { inboxLink } from '../signIn'

function Resend({ sentAt, blocked, busy, onResend }) {
  const [now, setNow] = useState(() => Date.now())
  const left = sentAt ? Math.ceil((sentAt + 60000 - now) / 1000) : 0
  useEffect(() => {
    if (!sentAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [sentAt])
  return <button type="button" disabled={busy || blocked || !!sentAt} onClick={onResend} className="font-medium text-indigo-700 underline disabled:text-gray-600 disabled:no-underline">
    {left > 0 ? `Resend email in ${Math.min(left, 60)}s` : 'Resend email'}</button>
}

export default function CheckEmail({ email, unconfirmed, codes, busy, sentAt, blocked, onCode, onResend, onChangeEmail, onSignIn }) {
  const [code, setCode] = useState('')
  const inbox = inboxLink(email)
  return <div className="space-y-5 text-sm">
    <p className="leading-relaxed text-gray-600">{unconfirmed ? 'This account isn’t confirmed yet. Open the email we sent to ' : 'We’re sending a confirmation email to '}
      <strong className="break-all text-gray-900">{email}</strong>.{unconfirmed ? ' If you can’t find it, resend it below.' : ' It can take a few minutes, so check spam too.'}</p>
    {inbox && <a href={inbox.url} target="_blank" rel="noopener noreferrer" className={`block rounded-xl py-3 text-center font-semibold ${codes ? 'border border-gray-300 text-gray-900' : 'bg-indigo-600 text-white'}`}>{inbox.label} ↗</a>}
    {codes && <form className="space-y-3" onSubmit={event => { event.preventDefault(); onCode(code) }}>
      <label htmlFor="email-code" className="block font-medium">Code from the email</label>
      <input id="email-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} title="Enter the numbers from the email"
        aria-describedby="email-code-help" className="w-full rounded-xl border border-gray-300 px-4 py-3 text-lg tracking-[.3em]" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
      <p id="email-code-help" className="text-xs text-gray-600">No code in your email? Open the link in it instead.</p>
      <button disabled={busy || code.length < 6} className="w-full rounded-xl bg-indigo-600 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Please wait…' : 'Confirm email'}</button>
    </form>}
    <div className="flex flex-wrap gap-x-5 gap-y-3">
      <Resend key={sentAt} {...{ sentAt, blocked, busy, onResend }} />
      <button type="button" disabled={busy} className="font-medium text-indigo-700 underline" onClick={onChangeEmail}>Change email</button>
    </div>
    <div className="rounded-xl bg-indigo-50 p-4 text-indigo-950">
      <p>Already have an account? You won’t get a new email. <button type="button" disabled={busy} className="font-medium underline" onClick={onSignIn}>Sign in</button> instead.</p>
      <Link className="mt-2 inline-block font-medium underline" to="/practice" target="_blank" rel="noopener noreferrer">Practise while you wait ↗</Link>
    </div>
  </div>
}
