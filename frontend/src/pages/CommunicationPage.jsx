import { useEffect, useRef, useState } from 'react'
import Layout from '../components/Layout'
import { TOPIC_GROUPS, createPracticeRecorder, formatDuration, initialRecordingState, randomTopic, recordingSupport } from '../communication'

const primary = 'rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed'
const secondary = 'rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50'

export default function CommunicationPage({ recordingEnvironment = globalThis }) {
  const [category, setCategory] = useState('everyday')
  const [topic, setTopic] = useState(TOPIC_GROUPS.everyday.topics[0])
  const [custom, setCustom] = useState(false)
  const [duration, setDuration] = useState(60)
  const [preparation, setPreparation] = useState(true)
  const [attempt, setAttempt] = useState(null)
  const [recording, setRecording] = useState(initialRecordingState)
  const controller = useRef(null)
  const unsupported = recordingSupport(recordingEnvironment)
  const { phase } = recording
  const active = phase !== 'idle'

  useEffect(() => {
    const recorder = createPracticeRecorder(setRecording, recordingEnvironment)
    controller.current = recorder
    return () => { recorder.dispose(); controller.current = null }
  }, [recordingEnvironment])

  function begin(retry = false) {
    const next = retry ? attempt : { topic: topic.trim(), duration, preparation: preparation ? 15 : 0 }
    if (!next?.topic) return
    setAttempt(next)
    controller.current.start(next)
  }
  function changeCategory(event) {
    const next = event.target.value
    setCategory(next)
    setTopic(TOPIC_GROUPS[next].topics[0])
    setCustom(false)
  }
  const extension = recording.mimeType.includes('mp4') ? 'm4a' : recording.mimeType.includes('ogg') ? 'ogg' : 'webm'

  return <Layout>
    <div className="max-w-4xl">
      <header className="mb-7">
        <p className="text-xs uppercase tracking-widest font-semibold text-indigo-600 mb-2">One topic. One clear answer.</p>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Communication Practice</h1>
        <p className="text-sm text-gray-500 mt-2">Take a moment to think, speak in your own words, and listen back.</p>
      </header>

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
      </section>}

      {active && <section aria-labelledby="speaking-heading" className="rounded-2xl border border-gray-200 bg-white p-5 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{phase === 'review' ? 'Your recording' : 'Your topic'}</p>
        <h2 id="speaking-heading" className="text-xl font-semibold mt-3 leading-relaxed break-words">{attempt?.topic}</h2>
        <p className="text-xs text-gray-500 mt-3">{attempt?.duration} seconds speaking time{attempt?.preparation ? ' · 15 seconds preparation' : ''}</p>

        {phase === 'review' ? <div className="mt-7">
          <p className="text-sm font-medium mb-3">Recorded for {formatDuration(Math.floor(recording.elapsed))}. Listen to your answer.</p>
          <audio controls src={recording.url} className="w-full" aria-label="Your practice recording" />
          <div className="flex flex-wrap gap-3 mt-6">
            <button className={primary} onClick={() => begin(true)}>Try the same topic again</button>
            <button className={secondary} onClick={() => controller.current.reset()}>Choose another topic</button>
            <a className={secondary} href={recording.url} download={`prepmate-practice.${extension}`}>Download recording</a>
          </div>
          <div className="mt-7 rounded-xl bg-stone-50 p-4 text-sm text-gray-600">
            <h3 className="font-semibold text-gray-800">As you listen</h3>
            <ul className="list-disc pl-5 mt-2 space-y-1"><li>Did you make your main point clear?</li><li>Did you support it with an example?</li><li>Did your answer have a clear ending?</li></ul>
          </div>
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
      <p className="mt-5 text-xs text-gray-500 leading-relaxed">Your audio stays in this browser tab and is not uploaded. Download it to keep a copy; leaving this page discards it. This session is for recording and self-review; AI feedback is not available yet.</p>
    </div>
  </Layout>
}
