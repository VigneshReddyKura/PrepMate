import { useId, useState } from 'react'
import { Icon } from './Brand'
import { passwordChecks } from '../signIn'

export default function PasswordField({ label = 'Password', value, onChange, email, isNew = false }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const rules = isNew && email !== undefined
  const [long, strong] = passwordChecks(value, email)
  const good = long.ok && strong.ok
  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="relative mt-2">
      <input id={id} type={shown ? 'text' : 'password'} required minLength={isNew ? 12 : 1} maxLength={128}
        autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
        aria-describedby={rules ? id + '-rules' : undefined}
        className="w-full rounded-xl border border-gray-300 py-3 pl-4 pr-18 text-sm" placeholder="••••••••"
        value={value} onChange={event => onChange(event.target.value)} />
      <button type="button" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}
        className="absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-medium text-indigo-700">{shown ? 'Hide' : 'Show'}</button>
    </div>
    {rules && <p id={id + '-rules'} aria-live="polite" className={`mt-2 flex gap-1.5 text-xs ${good ? 'text-teal-800' : 'text-gray-600'}`}>
      {good && <Icon name="Check" size={14} />}{good ? 'Good password' : (long.ok ? strong : long).text}</p>}
  </div>
}
