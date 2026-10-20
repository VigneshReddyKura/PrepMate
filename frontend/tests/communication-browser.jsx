// Development-only browser fixture, excluded from the Vite production build.
// Exercises real MediaRecorder/Blob/playback with a generated tone, never a mic.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import CommunicationPage from '../src/pages/CommunicationPage'
import '../src/index.css'

let activeStreams = 0
let denyNext = false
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
      <strong>Synthetic audio test · no microphone requested</strong>
      <span>Active test streams: {streams}</span>
      <button className="underline" onClick={() => { denyNext = true }}>Deny next request</button>
      <button className="underline" onClick={() => setMounted(value => !value)}>{mounted ? 'Unmount practice page' : 'Mount practice page'}</button>
    </aside>
    {mounted && <CommunicationPage recordingEnvironment={recordingEnvironment} />}
  </>
}

createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><Fixture /></BrowserRouter></StrictMode>)
