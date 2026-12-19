import { useEffect, useRef, useState } from 'react'
import { requestJSON } from '../api'
import { createPracticeRecorder, formatDuration, initialRecordingState, recordingSupport } from '../communication'

const button = 'rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-800 disabled:opacity-50'
export default function VoiceAnswer({ sessionId, version, disabled, draft, onUse, onActive }) {
  const [audio, setAudio] = useState(initialRecordingState)
  const [pending, setPending] = useState(false)
  const [text, setText] = useState(null)
  const [error, setError] = useState('')
  const recorder = useRef(null)
  const request = useRef(null)
  const unsupported = recordingSupport()
  useEffect(() => {
    const control = createPracticeRecorder(state => {
      setAudio(state)
      onActive(state.phase !== 'idle')
    })
    recorder.current = control
    return () => {
      request.current?.abort()
      control.dispose()
      onActive(false)
    }
  }, [onActive])
  function clear() {
    request.current?.abort()
    request.current = null
    setPending(false)
    setText(null)
    setError('')
    recorder.current.reset()
  }
  async function transcribe() {
    if (request.current || !audio.blob) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    setPending(true)
    try {
      const body = new FormData()
      body.set('audio', audio.blob, 'answer')
      body.set('expected_version', String(version))
      const result = await requestJSON('/interviews/' + sessionId + '/transcribe', {method:'POST', body, signal:controller.signal})
      if (!controller.signal.aborted) setText(result.text)
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message)
    } finally {
      if (request.current === controller) { request.current = null; setPending(false) }
    }
  }
  const combined = [draft.trim(), (text || '').trim()].filter(Boolean).join('\n')
  return <section className="rounded-xl bg-indigo-50 p-3 space-y-2 text-sm" aria-label="Spoken answer">
    {audio.phase === 'idle' ? <>
      <div className="flex flex-wrap gap-3 items-center">
        <button type="button" disabled={disabled || !!unsupported} className={button} onClick={()=>recorder.current.start({duration:120})}>Record answer</button>
        <label className={button + ' cursor-pointer focus-within:ring'}>Upload audio
          <input className="sr-only" type="file" accept="audio/*" disabled={disabled} onChange={e=>{
            const file=e.target.files?.[0]
            if (file) recorder.current.load(file)
            e.target.value=''
          }}/>
        </label>
      </div>
      {unsupported && <p className="text-xs">{unsupported}</p>}
      <p className="text-xs leading-relaxed text-gray-600">Speak in English for 8–120 seconds, at least 15 words. Audio goes to PrepMate and the AI provider only when you choose Transcribe. PrepMate does not save audio. Feedback uses the text you send.</p>
    </> : <>
      {audio.phase === 'review' ? <>
        <audio controls src={audio.url} className="w-full" aria-label="Listen to your answer"/>
        {text !== null ? <>
          <label className="block">Review transcript<textarea className="block mt-1 w-full border rounded-lg p-3 bg-white" rows={4} value={text} maxLength={15000} onChange={e=>setText(e.target.value)}/></label>
          <button className={button} type="button" disabled={!text.trim() || combined.length>15000} onClick={()=>{onUse(combined);clear()}}>{draft.trim() ? 'Append to typed answer' : 'Use transcript'}</button>
          {combined.length>15000 && <p>Shorten your combined answer to 15,000 characters.</p>}
        </> : <button type="button" className={button} disabled={pending} onClick={transcribe}>{pending?'Transcribing…':'Transcribe'}</button>}
      </> : <div className="flex gap-3 items-center">
        <span role="status">{audio.phase === 'requesting' ? 'Waiting for microphone…' : audio.phase === 'recording' ? 'Recording · ' + formatDuration(audio.remaining) + ' left' : 'Finishing…'}</span>
        {audio.phase === 'recording' && <button type="button" className={button} onClick={()=>recorder.current.stop()}>Stop recording</button>}
      </div>}
      <button type="button" className="ml-3 text-sm underline" onClick={clear}>Discard recording</button>
    </>}
    {(error || audio.error) && <p role="alert" className="text-red-700">{error || audio.error}</p>}
  </section>
}
