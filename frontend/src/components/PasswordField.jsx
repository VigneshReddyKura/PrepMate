import { useId, useState } from 'react'
import { Icon } from './Brand'

export default function PasswordField({ label = 'Password', value, onChange, isNew = false, hint = isNew }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const good = value.length >= 6
  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="relative mt-2">
      <input id={id} type={shown ? 'text' : 'password'} required minLength={isNew ? 6 : 1} maxLength={128}
        autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
        aria-describedby={hint ? id + '-rules' : undefined}
        className="w-full rounded-xl border border-gray-300 py-3 pl-4 pr-18 text-sm" placeholder="••••••••"
        value={value} onChange={event => onChange(event.target.value)} />
      <button type="button" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}
        className="absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-medium text-indigo-700">{shown ? 'Hide' : 'Show'}</button>
    </div>
    {hint && <p id={id + '-rules'} aria-live="polite" className={`mt-2 flex gap-1.5 text-xs ${good ? 'text-teal-800' : 'text-gray-600'}`}>
      {good && <Icon name="Check" size={14} />}At least 6 characters</p>}
  </div>
}
