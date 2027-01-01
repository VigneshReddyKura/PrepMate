import { useId, useState } from 'react'
import { Icon } from './Brand'
import { passwordChecks } from '../signIn'

export default function PasswordField({ label = 'Password', value, onChange, email, isNew = false }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="relative mt-2">
      <input id={id} type={shown ? 'text' : 'password'} required minLength={isNew ? 12 : 1} maxLength={128}
        autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
        aria-describedby={isNew && email !== undefined ? id + '-rules' : undefined}
        className="w-full rounded-xl border border-gray-300 py-3 pl-4 pr-18 text-sm" placeholder="••••••••"
        value={value} onChange={event => onChange(event.target.value)} />
      <button type="button" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}
        className="absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-medium text-indigo-700">{shown ? 'Hide' : 'Show'}</button>
    </div>
    {isNew && email !== undefined && <ul id={id + '-rules'} className="mt-3 space-y-1.5 text-xs">
      {passwordChecks(value, email).map(({ text, ok }) => <li key={text} className={`flex gap-2 ${ok ? 'text-teal-800' : 'text-gray-600'}`}>
        <span className="mt-px shrink-0">{ok ? <Icon name="Check" size={14} /> : <i className="ml-1 mr-[5px] mt-1 block size-[5px] rounded-full bg-gray-400" />}</span>
        <span>{text}{ok && <span className="sr-only"> (done)</span>}</span></li>)}
    </ul>}
  </div>
}
