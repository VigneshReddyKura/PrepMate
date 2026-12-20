import DeliveryCheck from '../components/DeliveryCheck'
import Usefulness from '../components/Usefulness'
import { useEffect, useRef, useState } from 'react'
import { readPitch } from '../rehearsal'
import Layout from '../components/Layout'
import { Link, useSearchParams } from 'react-router-dom'
import CommunicationFeedback from '../components/CommunicationFeedback'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
import { assessmentForm, waitForAssessment } from '../communicationApi'
import { TOPIC_GROUPS, createPracticeRecorder, formatDuration, initialRecordingState, randomTopic, recordingSupport } from '../communication'

const primary = 'rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed'
const secondary = 'rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50'

export default function CommunicationPage({ recordingEnvironment = globalThis, api = requestJSON }) {
  const [params] = useSearchParams()
  const [script] = useState(() => readPitch(params.get('pitch')))
  const initialTopic = script ? 'Introduce yourself in a concise elevator pitch. Explain your background, one contribution and your goal.' : (params.get('topic') || '').slice(0,500)
  const [category, setCategory] = useState('everyday')
  const [topic, setTopic] = useState(initialTopic || TOPIC_GROUPS.everyday.topics[0])
  const [custom, setCustom] = useState(Boolean(initialTopic))
  const [duration, setDuration] = useState(60)
  const [preparation, setPreparation] = useState(true)
  const [attempt, setAttempt] = useState(null)
  const [recording, setRecording] = useState(initialRecordingState)
  const [assessment, setAssessment] = useState(null)
  const [assessing, setAssessing] = useState(false)
  const [assessmentError, setAssessmentError] = useState('')
  const [history, setHistory] = useState([])
  const [historyError, setHistoryError] = useState('')
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [historyReload, setHistoryReload] = useState(0)
  const [selectedSaved, setSelectedSaved] = useState(null)
  const controller = useRef(null)
  const audioPlayer = useRef(null)
  const requestId = useRef(null)
  const requestAbort = useRef(null)
  const run = useRef(0)
  const unsupported = recordingSupport(recordingEnvironment)
  const { phase } = recording
  const active = phase !== 'idle' || Boolean(selectedSaved)
  const displayed = selectedSaved || assessment
  const visibleAttempt = selectedSaved ? { topic: selectedSaved.topic, duration: selectedSaved.target_duration, preparation: selectedSaved.preparation_seconds } : attempt

  useEffect(() => {
    const recorder = createPracticeRecorder(setRecording, recordingEnvironment)
    controller.current = recorder
    const invalidateRequests = () => { run.current++; requestAbort.current?.abort() }
    return () => { recorder.dispose(); controller.current = null; invalidateRequests() }
  }, [recordingEnvironment])

  useEffect(() => {
    let active = true
    api('/communication/attempts').then(data => {
      if (active) { setHistory(data.attempts); setHistoryError(''); setHistoryLoaded(true) }
    }).catch(error => { if (active) { setHistoryError(error.message); setHistoryLoaded(true) } })
    return () => { active = false }
  }, [api, historyReload])

  function clearAssessment() {
    run.current++
    requestAbort.current?.abort()
    requestId.current = null
    setAssessment(null)
    setSelectedSaved(null)
    setAssessmentError('')
  }

  function practiceSettings(retry) {
    let next = { topic: topic.trim(), duration, preparation: preparation ? 15 : 0, category: custom ? 'custom' : category }
    if (retry) {
      next = selectedSaved ? { topic: selectedSaved.topic, duration: selectedSaved.target_duration, preparation: selectedSaved.preparation_seconds, category: selectedSaved.category } : { ...attempt }
      const previous = displayed?.status === 'completed' ? displayed.id : next.previous_attempt_id
      if (previous) next.previous_attempt_id = previous
    }
    return next
  }
  function begin(retry = false) {
    const next = practiceSettings(retry)
    if (!next?.topic) return
    clearAssessment()
    setAttempt(next)
    controller.current.start(next)
  }
  function resetPractice() { clearAssessment(); controller.current.reset() }
  function upload(event, retry = false) {
    const file = event.target.files?.[0]
    const next = practiceSettings(retry)
    if (!file || !next?.topic) return
    clearAssessment()
    setAttempt(next)
    controller.current.load(file)
    event.target.value = ''
  }
  async function submitAssessment() {
    if (!recording.blob || assessing) return
    const generation = ++run.current
    const abort = new AbortController()
    requestAbort.current = abort
    requestId.current ||= crypto.randomUUID()
    setAssessing(true)
    setAssessmentError('')
    try {
      const response = await api('/communication/attempts', { method: 'POST', body: assessmentForm(requestId.current, attempt, recording.blob), signal: abort.signal })
      const result = await waitForAssessment(api, response.attempt, abort.signal)
      if (run.current !== generation) return
      setAssessment(result)
      if (result.status === 'failed') requestId.current = null
      setHistoryReload(value => value + 1)
    } catch (error) {
      if (run.current === generation) setAssessmentError(error.message)
    } finally {
      if (run.current === generation) setAssessing(false)
    }
  }
  function viewSaved(row) {
    resetPractice()
    setSelectedSaved(row)
  }
  async function checkSaved() {
    const generation = ++run.current
    setAssessmentError('')
    try {
      const data = await api(`/communication/attempts/${selectedSaved.id}`)
      if (generation === run.current) { setSelectedSaved(data.attempt); setHistoryReload(value => value + 1) }
    } catch (error) { if (generation === run.current) setAssessmentError(error.message) }
  }
  function seek(seconds) {
    if (!audioPlayer.current) return
    audioPlayer.current.currentTime = seconds
    audioPlayer.current.play().catch(() => setAssessmentError('Press play on the recording to listen to this excerpt.'))
  }
  function changeCategory(event) {
    const next = event.target.value
    setCategory(next)
    setTopic(TOPIC_GROUPS[next].topics[0])
    setCustom(false)
  }
  const extension = /mp4|m4a/.test(recording.mimeType) ? 'm4a' : recording.mimeType.includes('wav') ? 'wav' : recording.mimeType.includes('ogg') ? 'ogg' : 'webm'

  return <Layout>
    <div className="max-w-4xl">
      <header className="mb-7">
        <p className="text-xs uppercase tracking-widest font-semibold text-indigo-600 mb-2">One topic. One clear answer.</p>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Communication Practice</h1>
        <p className="text-sm text-gray-500 mt-2">Practise in English. Get an explained score, a clear next step, and a chance to try again.</p>
        {!active && !script && <Link className="inline-block mt-3 text-sm font-medium text-indigo-700" to="/pitch">Build an elevator pitch and rehearse it here →</Link>}
      </header>
      {script && !selectedSaved && <details open className="mb-5 bg-indigo-50 border border-indigo-100 rounded-xl p-4">
        <summary className="font-medium text-sm cursor-pointer">Your rehearsal script</summary>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed mt-3">{script}</p>
        <p className="mt-3 text-xs text-gray-600">Try one take with your notes, then collapse this script and try again from memory.</p>
      </details>}

      {!active && <section aria-labelledby="setup-heading" className="rounded-2xl border border-gray-200 bg-white p-5 md:p-7">
        <h2 id="setup-heading" className="text-lg font-semibold">Set up your practice</h2>
        <div className="mt-5 grid sm:grid-cols-2 gap-5">
          <label className="text-sm font-medium">Category
            <select value={category} onChange={changeCategory} className="mt-2 block w-full rounded-xl border border-gray-200 p-3 bg-white">
              {Object.entries(TOPIC_GROUPS).map(([key, group]) => <option key={key} value={key}>{group.label}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Speaking time
            <select value={duration} onChange={e => setDuration(Number(e.target.value))} className="mt-2 block w-full rounded-xl border border-gray-200 p-3 bg-white">
              {[60, 90, 120].map(seconds => <option value={seconds} key={seconds}>{seconds} seconds</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 mb-2">
          <label htmlFor="practice-topic" className="text-sm font-medium">Your topic</label>
          <button className="text-sm font-semibold text-indigo-600 hover:underline" onClick={() => { setCustom(false); setTopic(randomTopic(category, topic)) }}>Surprise me ↗</button>
        </div>
        {custom ? <textarea id="practice-topic" rows={3} maxLength={500} value={topic} onChange={e => setTopic(e.target.value)} placeholder="What would you like to talk about?" className="w-full rounded-xl border border-gray-200 p-3 text-sm" />
          : <select id="practice-topic" value={topic} onChange={e => setTopic(e.target.value)} className="w-full rounded-xl border border-gray-200 p-3 text-sm bg-white">
            {TOPIC_GROUPS[category].topics.map(value => <option key={value}>{value}</option>)}
          </select>}
        {!custom && <p className="mt-3 text-sm text-gray-700 leading-relaxed sm:hidden">{topic}</p>}
        <button onClick={() => { setCustom(!custom); setTopic(custom ? TOPIC_GROUPS[category].topics[0] : '') }} className="mt-2 text-xs text-gray-500 underline">{custom ? 'Choose from suggested topics' : 'Write my own topic'}</button>
        <label className="mt-6 flex items-center gap-3 text-sm text-gray-600"><input type="checkbox" checked={preparation} onChange={e => setPreparation(e.target.checked)} className="size-4 accent-indigo-600" />Give me 15 seconds to prepare</label>
        {unsupported && <p role="alert" className="mt-4 text-sm text-red-700">{unsupported}</p>}
        {recording.error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{recording.error}</p>}
        <div className="mt-6 border-t border-gray-100 pt-5 flex flex-wrap items-center gap-4">
          <button onClick={() => begin()} disabled={Boolean(unsupported) || !topic.trim()} className={primary}>{preparation ? 'Start practice' : 'Start recording'}</button>
          <p className="text-xs text-gray-500">You can stop early. There is no penalty for finishing your answer.</p>
        </div>
        <label className={`mt-4 inline-block text-sm text-indigo-600 underline ${!topic.trim() ? 'opacity-40' : 'cursor-pointer'}`}>Or upload a recording<input className="sr-only" aria-label="Upload a practice recording" type="file" accept=".webm,.mp4,.m4a,.ogg,.wav,audio/*" disabled={!topic.trim()} onChange={upload} /></label>
        <p className="mt-2 text-xs text-gray-500">For assessment: 8–130 seconds, at least 15 understandable words, up to 10 MB.</p>
      </section>}

      {active && <section aria-labelledby="speaking-heading" className="rounded-2xl border border-gray-200 bg-white p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{selectedSaved ? 'Saved practice' : phase === 'review' ? 'Your recording' : 'Your topic'}</p>
        <h2 id="speaking-heading" className="text-xl font-semibold mt-3 leading-relaxed break-words">{visibleAttempt?.topic}</h2>
        <p className="text-xs text-gray-500 mt-3">{visibleAttempt?.duration} seconds speaking time{visibleAttempt?.preparation ? ' · 15 seconds preparation' : ''}</p>

        {phase === 'review' || selectedSaved ? <div className="mt-7">
          {!selectedSaved && <>
          <p className="text-sm font-medium mb-3">{recording.uploaded ? 'Your uploaded recording is ready.' : `Recorded for ${formatDuration(Math.floor(recording.elapsed))}.`} Listen before submitting.</p>
          <audio ref={audioPlayer} controls src={recording.url} className="w-full" aria-label="Your practice recording" />
          <details className="mt-4"><summary className="text-teal-800 cursor-pointer font-semibold">Check my speaking without AI</summary>
            <DeliveryCheck key={recording.url} blob={recording.blob} api={api}/>
          </details>
          {assessment?.status !== 'completed' && <button disabled={assessing} onClick={submitAssessment} className={`${primary} mt-5`}>{assessing ? 'Transcribing and assessing…' : assessment?.status === 'failed' || assessmentError ? 'Try assessment again' : 'Assess my answer'}</button>}
          {assessing && <p role="status" className="mt-3 text-sm text-gray-500">This can take a minute or two. Your recording remains available if assessment fails.</p>}
          </>}
          {selectedSaved && <p className="text-xs text-gray-500">{formatSavedDateTime(selectedSaved.created_at)} · Feedback and transcript are saved. Audio is not retained.</p>}
          {assessmentError && <p role="alert" className="mt-4 text-sm text-red-700">{assessmentError}</p>}
          {displayed && <CommunicationFeedback attempt={displayed} onSeek={!selectedSaved ? seek : undefined} />}
          {displayed && <Usefulness key={displayed.id} feature="communication" />}
        <div className="flex flex-wrap gap-3 mt-6">
            <button disabled={assessing} className={primary} onClick={() => begin(true)}>Try the same topic again</button>
            <button disabled={assessing} className={`${secondary} disabled:opacity-50`} onClick={resetPractice}>Choose another topic</button>
            {!selectedSaved && <a className={secondary} href={recording.url} download={recording.uploaded && recording.blob?.name ? recording.blob.name : `prepmate-practice.${extension}`}>Download recording</a>}
            {selectedSaved?.status === 'processing' && <button className={secondary} onClick={checkSaved}>Check assessment status</button>}
          </div>
          <label className="mt-4 inline-block text-sm text-indigo-600 underline cursor-pointer">Upload another take of this topic<input aria-label="Upload another take of this topic" className="sr-only" type="file" accept=".webm,.mp4,.m4a,.ogg,.wav,audio/*" disabled={assessing} onChange={event => upload(event, true)} /></label>
          {!displayed && <div className="mt-7 rounded-xl bg-stone-50 p-4 text-sm text-gray-600">
            <h3 className="font-semibold text-gray-800">As you listen</h3>
            <ul className="list-disc pl-5 mt-2 space-y-1"><li>Did you make your main point clear?</li><li>Did you support it with an example?</li><li>Did your answer have a clear ending?</li></ul>
          </div>}
        </div> : <div className="mt-8 text-center">
          <p role="status" className="text-sm font-medium text-gray-600">{phase === 'preparing' ? 'Preparation · microphone is off' : phase === 'requesting' ? 'Allow microphone access to begin' : phase === 'recording' ? 'Recording · microphone is on' : 'Finishing your recording…'}</p>
          {['preparing', 'recording'].includes(phase) && <p role="timer" aria-label={phase === 'preparing' ? 'Preparation time remaining' : 'Speaking time remaining'} className={`my-5 text-6xl font-semibold tabular-nums ${phase === 'recording' ? 'text-indigo-700' : 'text-gray-800'}`}>{formatDuration(recording.remaining)}</p>}
          {phase === 'preparing' && <p className="text-sm text-gray-500 my-5">Think of your main point, one example, and an ending.</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {phase === 'recording' && <button onClick={() => controller.current.stop()} className="rounded-xl bg-red-600 hover:bg-red-700 px-5 py-3 text-sm font-semibold text-white">Stop recording</button>}
            {phase !== 'stopping' && <button className={secondary} onClick={() => controller.current.reset()}>{phase === 'recording' ? 'Discard recording' : 'Cancel practice'}</button>}
          </div>
        </div>}
      </section>}
      <p className="mt-5 text-xs text-gray-500 leading-relaxed">Pressing Assess sends this recording to PrepMate and its AI provider for transcription and feedback. Audio is processed temporarily and is not saved by PrepMate. Your topic, transcript, feedback, and score are saved to your account. Download the recording to keep a copy. Scores are practice estimates, not confidence or hiring predictions.</p>
      {!assessing && !['preparing','requesting','recording','stopping'].includes(phase) && <section className="mt-9" aria-labelledby="practice-history">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="practice-history" className="text-lg font-semibold">Your practice history</h2><button onClick={() => setHistoryReload(value => value + 1)} className="text-sm text-indigo-600 underline">Refresh history</button></div>
        {historyError ? <p role="alert" className="text-sm text-red-700 mt-3">{historyError}</p> : !historyLoaded ? <p role="status" className="mt-3 text-sm text-gray-500">Loading saved attempts…</p> : !history.length ? <p className="mt-3 text-sm text-gray-500">Your assessed attempts will appear here.</p> : <div className="mt-3 space-y-2">{history.map(row => <button key={row.id} onClick={() => viewSaved(row)} className="w-full text-left rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300">
          <span className="block text-sm font-medium break-words">{row.topic}</span><span className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-gray-500"><span>{formatSavedDateTime(row.created_at)}</span><span className="font-semibold text-indigo-700">{row.status === 'completed' ? `${row.assessment.score}/100` : row.status === 'processing' ? 'Processing' : 'Could not assess'}</span></span>
        </button>)}</div>}
        {history.length === 20 && <p className="mt-3 text-xs text-gray-500">Showing your latest 20 attempts.</p>}
      </section>}
    </div>
  </Layout>
}
