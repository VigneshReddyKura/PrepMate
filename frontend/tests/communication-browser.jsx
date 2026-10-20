// Development-only browser fixture, excluded from the Vite production build.
// Exercises real MediaRecorder/Blob/playback with a generated tone, never a mic.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import CommunicationPage from '../src/pages/CommunicationPage'
import feedbackFixture from './communication-feedback-fixture.json'
import '../src/index.css'

let activeStreams = 0
let denyNext = false
let failNextAssessment = false
const savedAttempts = new Map()
// UI-only replay of the real provider's synthetic speech results. Not an AI API.
async function fixtureApi(path, options = {}) {
  if (options.method === 'POST') {
    const form = options.body
    const id = form.get('attempt_id')
    if (savedAttempts.has(id)) return { attempt: savedAttempts.get(id) }
    const previous = savedAttempts.get(form.get('previous_attempt_id'))
    const assessment = structuredClone(previous ? feedbackFixture.improved : feedbackFixture.first)
    if (previous) {
      assessment.comparison = {
        previous_attempt_id: previous.id, score_before: previous.assessment.score, score_after: assessment.score,
        score_change: assessment.score - previous.assessment.score, previous_focus: previous.assessment.next_action,
        categories: assessment.categories.map((item,index) => ({ key:item.key,label:item.label,before:previous.assessment.categories[index].points,after:item.points,change:item.points-previous.assessment.categories[index].points })),
        note:'Synthetic UI replay; same-topic practice estimates, not proof of mastery.',
      }
    }
    const row = { id, topic:form.get('topic'), category:form.get('category'), target_duration:Number(form.get('target_duration')), preparation_seconds:Number(form.get('preparation_seconds')), created_at:new Date().toISOString(), status:'completed', assessment }
    savedAttempts.set(id,row)
    if (failNextAssessment) { failNextAssessment=false; throw new Error('Synthetic connection failure. The recording is still available.') }
    return { attempt:row }
  }
  if (path === '/communication/attempts') return { attempts:[...savedAttempts.values()].reverse() }
  return { attempt:savedAttempts.get(path.split('/').at(-1)) }
}
const recordingEnvironment = {
  isSecureContext: window.isSecureContext,
  MediaRecorder: window.MediaRecorder,
  Blob: window.Blob,
  URL: window.URL,
  performance: window.performance,
  setInterval: window.setInterval.bind(window),
  clearInterval: window.clearInterval.bind(window),
  navigator: { mediaDevices: { async getUserMedia() {
    if (denyNext) { denyNext = false; throw new DOMException('Synthetic denial', 'NotAllowedError') }
    const context = new AudioContext()
    await context.resume()
    const tone = context.createOscillator()
    const output = context.createMediaStreamDestination()
    tone.connect(output)
    tone.start()
    activeStreams++
    for (const track of output.stream.getTracks()) {
      const originalStop = track.stop.bind(track)
      let stopped = false
      track.stop = () => {
        if (stopped) return
        stopped = true
        originalStop()
        tone.stop()
        void context.close()
        activeStreams--
      }
    }
    return output.stream
  } } },
}

export default function Fixture() {
  const [mounted, setMounted] = useState(true)
  const [streams, setStreams] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setStreams(activeStreams), 100)
    return () => clearInterval(timer)
  }, [])
  return <>
    <aside className="bg-amber-100 p-3 text-sm flex flex-wrap items-center gap-4">
      <strong>Synthetic UI test · saved feedback fixtures · no audio uploaded</strong>
      <span>Active test streams: {streams}</span>
      <button className="underline" onClick={() => { denyNext = true }}>Deny next request</button>
      <button className="underline" onClick={() => { failNextAssessment=true }}>Fail next assessment response</button>
      <button className="underline" onClick={() => setMounted(value => !value)}>{mounted ? 'Unmount practice page' : 'Mount practice page'}</button>
    </aside>
    {mounted && <CommunicationPage recordingEnvironment={recordingEnvironment} api={fixtureApi} />}
  </>
}

createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><Fixture /></BrowserRouter></StrictMode>)
