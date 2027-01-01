import Usefulness from '../components/Usefulness'
import { useState, useRef, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import VoiceAnswer from '../components/VoiceAnswer'
import Layout from '../components/Layout'
import InterviewLearning from '../components/InterviewLearning'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
import { draftKey, readDraft, interviewView, interviewReport, typeName } from '../interview'

const primary = 'rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50'
import { useSavedRole } from '../useSavedRole'
const secondary = 'rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const field = 'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'
const post = (path, body) => requestJSON(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export default function InterviewPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('session')
  const [session, setSession] = useState(null)
  const [stage, setStage] = useState(selected ? 'loading' : 'setup')
  const [targetRole, setTargetRole] = useState(() => (params.get('role') || '').slice(0, 200))
  useSavedRole(setTargetRole, !selected && !params.get('role') && !params.get('job'))
  const [length, setLength] = useState(() => params.get('mode') === 'quick' ? 'quick' : '')
  const [noResume, setNoResume] = useState(false)
  const [interviewType, setInterviewType] = useState('technical')
  const [projects, setProjects] = useState(null)
  const [project, setProject] = useState('')
  const [voiceActive,setVoiceActive] = useState(false)
  const [draft, setDraft] = useState({ text: '', requestId: '' })
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState([])
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const generation = useRef(0)
  const operation = useRef(false)
  const bottom = useRef(null)
  const key = draftKey(localStorage.getItem('access_token') || '', selected)
  const fromJob = !!params.get('job')
  const wantsProject = params.get('type') === 'project'
  const aboutProject = interviewType === 'project'
  // A full interview is built from a resume, unless it is about one project.
  const fullBlocked = noResume && !fromJob && !aboutProject
  const quick = fullBlocked || (length ? length === 'quick' : noResume && !fromJob)
  const view = interviewView(session || {})
  const weakest = (session?.feedback?.reviews || []).filter(review => review.score < 70 && !review.practice_task?.completed &&
    !review.retries?.some(retry => retry.status === 'completed')).sort((a, b) => a.score - b.score)[0]

  useEffect(() => {
    const epoch = ++generation.current
    operation.current = false
    // Reset alongside the saved-state read; ignore results from an older route.
    Promise.resolve().then(async () => {
      if (generation.current !== epoch) return
      setMessage(''); setBusy(''); setSession(null)
      if (!selected) {
        setStage('setup'); setHistoryLoading(true); setHistoryError('')
        try {
          const data = await requestJSON('/interviews')
          if (!Array.isArray(data.interviews)) throw new Error('Interview history is temporarily unavailable.')
          if (generation.current === epoch) setHistory(data.interviews)
        } catch (error) { if (generation.current === epoch) setHistoryError(error.message) }
        finally { if (generation.current === epoch) setHistoryLoading(false) }
        return
      }
      setStage('loading')
      try {
        const { interview } = await requestJSON(`/interviews/${selected}`)
        if (generation.current !== epoch) return
        const stored = key ? readDraft(sessionStorage, key) : null
        // A saved request may have succeeded just before a refresh or a lost response.
        const acknowledged = stored && interview.transcript.some(turn => turn.request_id === stored.requestId)
        setDraft(!acknowledged && stored ? stored : { text: '', requestId: '' })
        if (acknowledged && key) { try { sessionStorage.removeItem(key) } catch { /* Storage may be disabled. */ } }
        setSession(interview); setStage(interviewView(interview).stage)
      } catch (error) {
        if (generation.current === epoch) { setMessage(error.message); setStage('load-error') }
      }
    })
    return () => { generation.current += 1 }
  }, [selected, reload, key])

  useEffect(() => {
    if (selected || fromJob) return
    let live = true
    // Older servers have no project interviews, so the option appears only after this succeeds.
    requestJSON('/interview-projects').then(data => {
      if (!live || !Array.isArray(data.projects)) return
      setProjects(data.projects)
      if (wantsProject) setInterviewType('project')
    }).catch(() => {})
    return () => { live = false }
  }, [selected, fromJob, wantsProject])

  useEffect(() => {
    if (selected || fromJob) return
    let live = true
    // Only a clear answer changes the choices. If this fails, both lengths stay available.
    requestJSON('/preparation-resume').then(data => { if (live) setNoResume(data.resume_id === null) }).catch(() => {})
    return () => { live = false }
  }, [selected, fromJob])

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [session, busy])

  function saveDraft(next) {
    setDraft(next)
    if (key) {
      try {
        if (next.text) sessionStorage.setItem(key, JSON.stringify(next))
        else sessionStorage.removeItem(key)
      } catch { /* The interview remains usable when browser storage is disabled. */ }
    }
  }

  async function act(kind) {
    if (operation.current || voiceActive) return
    if (kind === 'start' && !targetRole.trim()) { setMessage('Enter a target role to begin.'); return }
    if (kind === 'start' && aboutProject && project.trim().length < 30) { setMessage('Describe your project in at least 30 characters.'); return }
    operation.current = true
    const epoch = generation.current
    setBusy(kind); setMessage('')
    const submitted = view.pending ? view.transcript.at(-1) : { content: draft.text.trim(), request_id: draft.requestId }
    const current = () => generation.current === epoch
    try {
      if (kind === 'start') {
        if (quick) {
          const health = await requestJSON('/health')
          if (!current()) return
          if (!health.quick_interview) throw new Error('Quick practice is currently unavailable. Choose a full interview or try again later.')
        }
        const data = await post('/start-interview', { ...(quick ? { quick: true } : {}), target_role: targetRole.trim(), interview_type: interviewType, ...(aboutProject ? { project: project.trim() } : {}), ...(params.get('job') ? {job_id:params.get('job'),excerpt_id:params.get('excerpt')} : {}) })
        if (current()) setParams({ session: data.session_id })
      } else if (kind === 'answer') {
        const data = await post('/interview-message', { session_id: selected, answer: submitted.content,
          request_id: submitted.request_id || undefined, expected_version: session.version })
        if (current()) {
          const next = { ...session, transcript: data.transcript, completed: data.is_complete, version: data.version }
          setSession(next); setStage(interviewView(next).stage)
          if (!draft.text || draft.requestId === submitted.request_id) saveDraft({ text: '', requestId: '' })
        }
      } else {
        setStage('ending')
        const data = await post('/end-interview', { session_id: selected })
        if (current()) { setSession({ ...session, completed: true, feedback: data.feedback }); setStage('feedback') }
      }
    } catch (error) {
      if (!current()) return
      setMessage(error.message)
      // Read the durable state after a failed response; never blindly replay an answer.
      if (kind !== 'start') {
        try {
          const { interview } = await requestJSON(`/interviews/${selected}`)
          if (!current()) return
          setSession(interview); setStage(interviewView(interview).stage)
          if (kind === 'answer' && interview.transcript.some(turn => submitted.request_id
            ? turn.request_id === submitted.request_id : turn.role === 'candidate' && turn.content === submitted.content)) {
            if (!draft.text || draft.requestId === submitted.request_id) saveDraft({ text: '', requestId: '' })
          }
        } catch { /* Keep the transcript and draft visible until the connection returns. */ }
      }
    } finally {
      if (current()) { setBusy(''); operation.current = false }
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([interviewReport(session)], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url; link.download = `prepmate-interview-${selected}.txt`; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <Layout>
    <div className="max-w-5xl mx-auto space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mock Interview</h1>
          <p className="mt-1 text-sm text-gray-500">{selected
            ? `${view.context.target_role || 'Saved interview'}${view.context.interview_type ? ` · ${typeName(view.context.interview_type)}` : ''}`
            : 'Choose quick practice with or without a resume, or a full interview using your saved resume.'}</p>
          {session?.created_at && <p className="mt-1 text-xs text-gray-500">{formatSavedDateTime(session.created_at) || 'Date unavailable'}</p>}
        </div>
        {selected && <button disabled={!!busy} className={secondary} onClick={() => setParams({})}>All interviews</button>}
      </header>
      {message && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{message}</p>
        {selected && <p className="mt-2">Your saved interview is kept. Retry below, or <button disabled={!!busy} className="underline" onClick={() => setReload(n => n + 1)}>reload saved interview</button>.</p>}
        {!selected && <p className="mt-2">If starting timed out, refresh your saved interviews before starting again.</p>}
      </div>}
      {stage === 'loading' && <p role="status">Loading your saved interview…</p>}
      {stage === 'load-error' && <button className={primary} onClick={() => setReload(n => n + 1)}>Retry loading</button>}
      {stage === 'setup' && <>
        <Link className="block text-sm text-teal-800 underline" to="/core">Prefer a quiz? Core practice works without AI →</Link>
        {params.get('job') && params.get('excerpt') && <p className="text-sm rounded-xl bg-indigo-50 text-indigo-800 p-4">This interview will focus on the saved job requirement you selected, using the resume from that comparison.</p>}
        <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
        <form className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 space-y-5" onSubmit={event => { event.preventDefault(); act('start') }}>
          <div><label htmlFor="target-role" className="block text-sm font-medium mb-2">Target role</label>
            <input id="target-role" required maxLength={200} disabled={!!busy} className={field} placeholder="e.g. Backend Developer" value={targetRole} onChange={event => setTargetRole(event.target.value)} /></div>
          <div><label htmlFor="interview-type" className="block text-sm font-medium mb-2">Interview type</label>
            <select id="interview-type" disabled={!!busy} className={field} value={interviewType} onChange={event => setInterviewType(event.target.value)}>
              <option value="technical">Technical</option><option value="behavioral">Behavioral</option><option value="mixed">Mixed (Technical + Behavioral)</option>
              {projects && <option value="project">My project</option>}
            </select></div>
          {aboutProject && <div className="space-y-3">
            <p className="rounded-xl bg-indigo-50 p-4 text-sm text-indigo-950">The interviewer asks about one project only, and follows up on claims without proof. If you say you improved performance, expect to be asked how you measured it.</p>
            {projects?.length > 0 && <fieldset disabled={!!busy}><legend className="text-sm font-medium mb-2">Start from your resume</legend>
              <div className="flex flex-wrap gap-2">{projects.map((item, i) => { const text = [item.title, item.description].filter(Boolean).join('. ').slice(0, 3000); return <button type="button" key={i} aria-pressed={project === text} onClick={() => setProject(text)}
                className={`rounded-lg border px-3 py-2 text-left text-sm break-words ${project === text ? 'border-indigo-600 bg-indigo-50' : 'border-gray-300'}`}>{item.title}</button> })}</div></fieldset>}
            <div><label htmlFor="project" className="block text-sm font-medium mb-2">Describe your project</label>
              <textarea id="project" required minLength={30} maxLength={3000} rows={5} disabled={!!busy} className={`${field} resize-y`} value={project} onChange={event => setProject(event.target.value)}
                placeholder="What it does, who uses it, and what you built yourself" /></div>
          </div>}
          <fieldset disabled={!!busy}>
            <legend className="text-sm font-medium mb-2">Interview length</legend>
            <div className="grid sm:grid-cols-2 gap-2">
              {[true, false].map(short => <label key={String(short)} className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-3 text-sm has-checked:border-indigo-600 has-checked:bg-indigo-50 has-disabled:cursor-not-allowed has-disabled:bg-gray-50 has-disabled:text-gray-600">
                <input type="radio" name="length" disabled={!short && fullBlocked} checked={quick === short} onChange={() => setLength(short ? 'quick' : 'full')} className="accent-indigo-600" />
                <span><strong className="block">{short ? 'Quick practice' : 'Full interview'}</strong>{short ? '3 questions' : fullBlocked ? 'Needs a saved resume' : 'Up to 8 questions'}</span>
              </label>)}
            </div>
          </fieldset>
          {!fromJob && !aboutProject && <p className="text-sm text-teal-800">{fullBlocked ? <>Questions focus on the role. <Link className="font-semibold underline" to="/resume">Add a resume</Link> to unlock a full interview about your own work.</> : quick ? 'We use your selected resume when available. Otherwise, questions focus on the role.' : 'A full interview requires a saved resume. Choose quick practice to start without one.'}</p>}
          <p className="text-sm text-gray-500">Each submitted answer is saved before the next question is generated. You can return later or finish early for feedback.</p>
          <button className={primary} disabled={!!busy}>{busy ? 'Preparing your interview…' : quick ? 'Start quick practice' : 'Start interview'}</button>
        </form>
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex justify-between gap-3"><h2 className="font-semibold">Saved interviews</h2><button disabled={!!busy} className="text-sm text-indigo-700 underline" onClick={() => setReload(n => n + 1)}>Refresh</button></div>
          {historyLoading ? <p className="mt-4 text-sm" role="status">Loading interviews…</p>
            : historyError ? <p role="alert" className="mt-4 text-sm text-red-700">{historyError}</p>
            : !history.length ? <p className="mt-4 text-sm text-gray-500">Your interviews and reports will appear here.</p>
            : <ul className="mt-3 divide-y divide-gray-100">{history.map(item => <li key={item.id}>
              <button disabled={!!busy} onClick={() => setParams({ session: item.id })} className="w-full py-4 text-left flex flex-wrap justify-between gap-2 hover:text-indigo-700">
                <span className="min-w-0"><span className="block font-medium break-words">{item.target_role || 'Mock interview'}{item.interview_type ? ` · ${typeName(item.interview_type)}` : ''}</span>
                  <span className="block mt-1 text-xs text-gray-500">{formatSavedDateTime(item.created_at) || 'Date unavailable'} · {item.question_limit === 3 ? 'Quick practice · ' : ''}{item.answer_count} {item.answer_count === 1 ? 'answer' : 'answers'}</span></span>
                <span className="text-sm">{item.has_feedback ? `View report · ${item.score}/100` : item.completed ? 'Get report →' : 'Continue →'}</span>
              </button></li>)}</ul>}
          {history.length === 50 && <p className="mt-3 text-xs text-gray-500">Showing your latest 50 interviews.</p>}
        </section>
        </div>
      </>}
      {(stage === 'interview' || stage === 'ending') && session && <section className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-3 text-xs text-gray-500">{view.answers} of {view.context.question_limit === 3 ? 3 : 8} answers saved{stage === 'ending' ? ' · Ready for assessment' : ''}</div>
        <div className="max-h-[55vh] overflow-y-auto p-4 sm:p-6 space-y-5" aria-label="Interview transcript">
          {view.transcript.map((turn, index) => <div key={index} className={`flex flex-col ${turn.role === 'candidate' ? 'items-end' : 'items-start'}`}>
            <span className="mb-1 text-xs text-gray-500">{turn.role === 'candidate' ? 'You · Saved' : 'Interviewer'}</span>
            <p className={`max-w-[95%] sm:max-w-[85%] whitespace-pre-wrap break-words rounded-2xl p-4 text-sm leading-relaxed ${turn.role === 'candidate' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-800'}`}>{turn.content}</p>
          </div>)}<div ref={bottom} />
        </div>
        <div className="border-t border-gray-100 p-4 space-y-3">
          {busy && <p role="status" className="text-sm text-indigo-700">{busy === 'assess' ? 'Assessing your answers and preparing your report…' : 'Saving your answer and preparing the next question…'}</p>}
          {stage === 'interview' && (view.pending ? <>
            <p className="text-sm text-gray-600">Your latest answer is saved. Continue to generate the interviewer’s reply.</p>
            <button className={primary} disabled={!!busy} onClick={() => act('answer')}>Retry interviewer reply</button>
            {draft.text && <p className="text-sm text-gray-600">Your separate unsent draft is kept for the next question. <button className="underline" disabled={!!busy} onClick={() => saveDraft({ text: '', requestId: '' })}>Clear unsent draft</button></p>}
          </> : <>
            <VoiceAnswer key={selected + ':' + session.version} sessionId={selected} version={session.version} disabled={!!busy}
              draft={draft.text} onActive={setVoiceActive} onUse={text => saveDraft({text,requestId:crypto.randomUUID()})}/>
            <label htmlFor="interview-answer" className="block text-sm font-medium">Your answer</label>
            <textarea id="interview-answer" rows={4} maxLength={15000} disabled={!!busy} className={`${field} resize-y`} value={draft.text}
              placeholder="Explain your reasoning and include a concrete example…"
              onChange={event => saveDraft({ text: event.target.value, requestId: crypto.randomUUID() })}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && draft.text.trim() && !busy) { event.preventDefault(); act('answer') } }} />
            <div className="flex flex-wrap items-center gap-3"><button className={primary} disabled={voiceActive || !!busy || !draft.text.trim()} onClick={() => act('answer')}>Send answer</button>
              <span className="text-xs text-gray-500">Ctrl + Enter to send · {draft.text.length}/15,000</span></div>
          </>)}
          {stage === 'ending' && <p className="text-sm text-gray-600">Your answers are saved. Generate your score and actionable feedback; you can retry if assessment fails.</p>}
          {(stage === 'ending' || view.answers > 0) && <div>
            <button className={stage === 'ending' ? primary : secondary} disabled={voiceActive || !!busy || (stage === 'interview' && !!draft.text.trim())} onClick={() => act('assess')}>
              {busy === 'assess' ? 'Preparing report…' : stage === 'ending' ? 'Assess my interview' : 'Finish interview & assess'}
            </button>
            {stage === 'interview' && <p className="mt-2 text-xs text-gray-500">Finishing closes the interview. Feedback covers submitted answers only.{draft.text.trim() ? ' Send or clear your draft first.' : ''}</p>}
          </div>}
        </div>
      </section>}
      {stage === 'feedback' && session?.feedback && <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-7 space-y-6">
        <div><h2 className="text-lg font-semibold">Your interview report</h2><p className="mt-1 text-sm text-gray-500">Saved · Based on {view.answers} answered questions</p></div>
        <div className="flex flex-col sm:flex-row gap-5"><p className="text-4xl font-bold text-indigo-700 shrink-0">{session.feedback.score}<span className="text-base text-gray-500">/100</span></p>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{session.feedback.overall_feedback}</p></div>
        <p className="text-xs text-gray-500">AI practice feedback reflects these written answers. It does not measure speaking confidence or predict hiring decisions.</p>
        <div className="grid sm:grid-cols-2 gap-5">{[['Strengths', session.feedback.strengths], ['Practise next', session.feedback.areas_to_improve]].map(([title, items]) => <div key={title} className="rounded-xl border border-gray-200 p-4">
          <h3 className="font-semibold mb-3">{title}</h3><ul className="list-disc pl-5 space-y-3 text-sm leading-relaxed">{items.map((text, index) => <li key={index}>{text}</li>)}</ul>
        </div>)}</div>
        {weakest && <Link className={`${primary} inline-block`} to={`/interview?session=${session.id}#question-${weakest.question_number}`}>Fix your weakest answer · Question {weakest.question_number}</Link>}
        <Usefulness key={session.id} feature="interview" />
        <InterviewLearning key={session.id} session={session} onSession={setSession} />
        <details className="rounded-xl border border-gray-200 p-4"><summary className="cursor-pointer text-sm font-semibold">Review interview transcript</summary>
          <div className="mt-4 space-y-4">{view.transcript.map((turn, index) => <div key={index}><p className="text-xs font-semibold text-indigo-700">{turn.role === 'candidate' ? 'You' : 'Interviewer'}</p><p className="mt-1 text-sm whitespace-pre-wrap break-words">{turn.content}</p></div>)}</div>
        </details>
        <div className="flex flex-wrap gap-3"><button className={secondary} onClick={download}>Download report</button><button className={secondary} onClick={() => setParams({})}>Back to saved interviews</button><Link className={primary} to="/dashboard">Continue today’s plan</Link></div>
      </section>}
    </div>
  </Layout>
}
