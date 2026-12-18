import { useRef, useState } from 'react'
import { requestJSON } from '../api'

const choices = ['Helpful', 'Partly helpful', 'Too generic', 'Incorrect']

export default function Usefulness({ feature }) {
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const pending = useRef(null)
  const sending = useRef(false)

  async function rate(choice) {
    if (sending.current) return
    sending.current = true
    setState('sending')
    try {
      // Reuse the same request after a lost acknowledgement.
      pending.current ??= {
        id: crypto.randomUUID(), feature, message: choice,
        category: choice === 'Helpful' ? 'useful' : 'not_useful',
      }
      await requestJSON('/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pending.current),
      })
      setState('saved')
    } catch (e) {
      setError(e.message)
      setState('failed')
    } finally {
      sending.current = false
    }
  }

  return <section aria-label="Rate this feedback" className="my-5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm">
    {state === 'saved' ? <p role="status">Thank you. Your rating was saved.</p> : <>
      <h3 className="font-semibold">Did this feedback help you decide what to improve?</h3>
      <p className="mt-1 text-xs text-gray-600">Your rating goes to PrepMate support without your answers or documents.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state === 'idle' ? choices.map(choice =>
          <button key={choice} type="button" className="min-h-11 rounded-lg border border-indigo-200 bg-white px-3 font-medium text-indigo-800 hover:border-indigo-500"
            onClick={() => rate(choice)}>{choice}</button>
        ) : state === 'sending' ? <span role="status">Saving rating…</span> :
          <><span role="alert">{error}</span><button type="button" className="underline" onClick={() => rate(pending.current?.message)}>Retry rating</button></>}
      </div>
    </>}
  </section>
}
