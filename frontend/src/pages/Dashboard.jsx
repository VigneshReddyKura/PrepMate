import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'

const primary = 'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const secondary = 'rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const field = 'mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm'
const stages = { exploring: 'Exploring roles', starting: 'Building a foundation', practising: 'Practising for interviews', applying: 'Applying for jobs' }
const roleLink = (path, role) => path + (role ? `?role=${encodeURIComponent(role)}` : '')

function GoalSetup({ settings, inferredRole, hasResume, onSaved, onClose }) {
  const [form, setForm] = useState({ target_role: settings.target_role || inferredRole || '', stage: settings.stage || 'starting', resume_status: hasResume ? 'have' : settings.resume_status || 'have' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(settings.version)
  const lock = useRef(false)
  async function save(status) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const chosen = status === 'skipped' ? { target_role: settings.target_role || '', stage: settings.stage, resume_status: settings.resume_status } : { ...form, target_role: form.target_role.trim() }
      const result = await requestJSON('/preparation-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...chosen, expected_version: version, status }) })
      onSaved(result.settings)
    } catch (e) { setError(e.message) }
    finally { lock.current = false; setBusy(false) }
  }
  async function reload() {
    setBusy(true); setError('')
    try {
      const { settings: saved } = await requestJSON('/preparation-settings')
      setForm({ target_role: saved.target_role, stage: saved.stage, resume_status: saved.resume_status }); setVersion(saved.version)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <section aria-labelledby="setup-title" className="rounded-2xl border border-indigo-200 bg-white p-5 sm:p-7 mb-6">
    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">A starting point that fits you</p><h2 id="setup-title" className="text-xl font-semibold mt-2">What are you working towards?</h2><p className="text-sm text-gray-500 mt-2">{settings.status === 'new' ? 'Three quick choices. You can skip this and change your goal later.' : 'Update your direction when plans change. Cancel keeps your saved goal.'}</p></div>{onClose && <button aria-label="Close goal setup" className="text-gray-500 p-1" disabled={busy} onClick={onClose}>×</button>}</div>
    <form onSubmit={e => { e.preventDefault(); save('complete') }} className="mt-5 space-y-4">
      <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">Where are you in your preparation?<select className={field} value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value })}>{Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-sm text-gray-700">Target role{form.stage === 'exploring' && ' (optional)'}<input className={field} list="role-suggestions" maxLength={200} required={form.stage !== 'exploring'} value={form.target_role} onChange={e => setForm({ ...form, target_role: e.target.value })} placeholder="e.g. Backend Developer" /><datalist id="role-suggestions">{['Backend Developer', 'Frontend Developer', 'Full Stack Developer', 'Data Analyst', 'Software Engineer'].map(role => <option key={role} value={role} />)}</datalist></label>
        <label className="text-sm text-gray-700 sm:col-span-2">What about your resume?<select className={field} value={form.resume_status} onChange={e => setForm({ ...form, resume_status: e.target.value })}><option value="have">I have a resume to upload or review</option><option value="build">I want help building one</option><option value="later">I will work on it later</option></select></label>
      </fieldset>
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700"><p>{error}</p><button type="button" disabled={busy} className="underline mt-2" onClick={reload}>Reload saved goal</button></div>}
      <div className="flex flex-wrap gap-3"><button className={primary} disabled={busy}>{busy ? 'Saving…' : 'Save my goal'}</button>{settings.status === 'new' ? <button type="button" className={secondary} disabled={busy} onClick={() => save('skipped')}>Skip for now</button> : <button type="button" className={secondary} disabled={busy} onClick={onClose}>Cancel</button>}</div>
      <p className="text-xs text-gray-500">This guides your next steps. Your saved resumes, plans and reports stay as they are.</p>
    </form>
  </section>
}

function JourneyStep({ number, title, description, to, current }) {
  return <Link to={to} className={`rounded-xl border p-4 transition-colors ${current ? 'border-indigo-200 bg-indigo-50' : 'border-gray-200 bg-white hover:border-indigo-300'}`}><span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${current ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-500'}`}>{number}</span><h3 className="font-semibold text-sm mt-3">{title} →</h3><p className="text-xs text-gray-500 leading-relaxed mt-1">{description}</p></Link>
}

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    requestJSON('/dashboard-summary').then(result => {
      if (active) { setData(result); setError(''); setNotice(current => current === 'Goal saved. Your next steps are being refreshed.' ? 'Goal saved. Your next step has been updated.' : current) }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [attempt])
  const settings = data?.settings || { status: 'new', version: 0, stage: 'starting', target_role: '', resume_status: 'have' }
  const firstVisit = !!data && settings.status === 'new' && !data.resume && !data.roadmap && !data.interviews.length && !(data.continue_work || []).length
  const role = data?.target_role || ''
  const progress = data?.progress || { total: 0, completed: 0 }
  const percentage = progress.total ? Math.round(progress.completed / progress.total * 100) : 0
  const recentScored = data?.interviews.find(i => i.score != null)
  const latestScore = recentScored?.score
  function saved(next) {
    setData(current => ({ ...current, settings: next })); setEditing(false)
    setNotice(next.status === 'skipped' ? 'Setup skipped. You can choose your goal whenever you are ready.' : 'Goal saved. Your next steps are being refreshed.')
    setAttempt(a => a + 1)
  }
  return <Layout><div className="max-w-6xl mx-auto">
    <header className="mb-7 flex flex-wrap justify-between items-start gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Your preparation, connected</p><h1 className="text-2xl sm:text-3xl font-bold mt-2 tracking-tight">A clear next step. Every time.</h1><p className="text-sm text-gray-500 mt-2">Build your story, practise it, and improve with feedback.</p></div>{data && <button className={secondary} onClick={() => setEditing(value => !value)}>{role ? 'Change my goal' : 'Choose my goal'}</button>}</header>
    {notice && <p role="status" className="rounded-xl bg-indigo-50 text-indigo-800 p-4 mb-5 text-sm">{notice}</p>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 mb-6"><p className="text-red-700">{error}</p><button onClick={() => setAttempt(a => a + 1)} className="mt-3 font-semibold text-red-800 underline">Try again</button></div>}
    {!data && !error ? <div role="status" className="space-y-4 animate-pulse"><div className="h-56 rounded-2xl bg-gray-200" /><div className="grid sm:grid-cols-3 gap-4">{[1, 2, 3].map(n => <div key={n} className="h-28 rounded-xl bg-gray-100" />)}</div><span className="sr-only">Loading your preparation</span></div> : data && <>
      {editing || firstVisit ? <GoalSetup key={settings.version} settings={settings} inferredRole={role} hasResume={!!data.resume} onSaved={saved} onClose={firstVisit ? undefined : () => setEditing(false)} /> : settings.status === 'new' && <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-5 py-4 mb-6 flex flex-wrap justify-between items-center gap-3"><p className="text-sm text-indigo-900">Choose a role and preparation stage to make your next steps more relevant.</p><button className="text-sm font-semibold text-indigo-700 underline" onClick={() => setEditing(true)}>Set my goal</button></div>}
      <div className="grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-5 mb-7">
        <section aria-labelledby="next-step-title" className="rounded-2xl bg-indigo-700 text-white p-6 sm:p-8 flex flex-col items-start justify-center min-w-0"><p className="text-xs uppercase tracking-widest text-indigo-200 font-semibold">Your next step</p><h2 id="next-step-title" className="text-xl sm:text-2xl font-semibold mt-3 break-words">{data.next_action.title}</h2><p className="text-indigo-100 text-sm mt-3 leading-relaxed">{data.next_action.description}</p><Link to={data.next_action.to} className="inline-flex items-center rounded-xl bg-white text-indigo-800 px-4 py-2.5 text-sm font-semibold mt-5">{data.next_action.label || 'Continue preparation'} →</Link><p className="text-xs text-indigo-200 mt-4">{data.next_action.reason || 'Based on your saved preparation'}</p></section>
        <section aria-labelledby="current-goal" className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 min-w-0"><p className="text-xs uppercase tracking-wider text-gray-500 font-semibold">Your direction</p><h2 id="current-goal" className="text-lg font-semibold mt-3 break-words">{role || 'Still finding your direction?'}</h2><p className="text-sm text-gray-500 mt-1">{settings.status === 'complete' ? stages[settings.stage] : role ? 'Inferred from your saved preparation' : 'Explore roles or choose a goal when you are ready.'}</p><div className="border-t border-gray-100 mt-5 pt-4"><h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Resume used for preparation</h3><p className="font-medium text-sm mt-2">{data.resume?.parsed_data?.name || (data.resume ? 'Saved resume' : 'No resume selected yet')}</p>{data.resume && <p className="text-xs text-gray-500 mt-1">{formatSavedDateTime(data.resume.uploaded_at)}</p>}<Link to="/resume" className="inline-block text-sm text-indigo-600 font-medium mt-3">{data.resume ? 'Review or change resume' : 'Upload or build a resume'} →</Link></div></section>
      </div>
      {(data.continue_work || []).length > 0 && <section className="mb-7" aria-labelledby="continue-title"><h2 id="continue-title" className="text-lg font-semibold mb-3">Pick up where you left off</h2><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">{data.continue_work.map(item => <Link key={`${item.kind}-${item.to}`} to={item.to} className="rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300 min-w-0"><p className="text-xs font-medium text-indigo-600">{item.kind === 'resume' ? 'Resume draft' : item.kind === 'letter' ? 'Application' : 'Interview'}</p><h3 className="font-semibold text-sm mt-2 break-words">{item.title} →</h3><p className="text-xs text-gray-500 mt-2">{item.detail}</p>{item.saved_at && <p className="text-xs text-gray-400 mt-3">{formatSavedDateTime(item.saved_at)}</p>}</Link>)}</div></section>}
      <section className="mb-7" aria-labelledby="journey-title"><div className="flex flex-wrap justify-between items-baseline gap-2 mb-3"><h2 id="journey-title" className="text-lg font-semibold">Your preparation journey</h2><Link className="text-sm text-indigo-600" to="/explore-roles">Not sure about a role? Explore →</Link></div><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3"><JourneyStep number="1" title="Build your story" description="Bring your resume and project experience together." to="/resume" current={!data.resume} /><JourneyStep number="2" title="Make a plan" description="Turn skill gaps into manageable practice tasks." to={roleLink('/roadmap', role)} current={!!data.resume && !data.roadmap} /><JourneyStep number="3" title="Practise and improve" description="Answer, review feedback, and try again." to={roleLink('/interview', role)} current={!!data.roadmap} /><JourneyStep number="4" title="Apply with purpose" description="Match a job and write a grounded cover letter." to="/jd-match" current={settings.status === 'complete' && settings.stage === 'applying'} /></div></section>
      <section className="grid sm:grid-cols-3 gap-4 mb-7" aria-label="Your saved progress">
        <div className="rounded-xl border border-gray-200 bg-white p-5"><h2 className="text-sm text-gray-500">Preparation plan</h2><p className="text-2xl font-semibold mt-2">{data.roadmap ? `${percentage}%` : 'Not started'}</p><progress aria-label="Roadmap task completion" value={progress.completed} max={progress.total || 1} className="w-full accent-indigo-600 mt-3" /><p className="text-xs text-gray-500 mt-2">{progress.completed} of {progress.total} tasks checked off{data.roadmap?.roadmap_data?.target_role ? ` · ${data.roadmap.roadmap_data.target_role}` : ''}</p><Link className="text-sm text-indigo-600 inline-block mt-3" to={data.roadmap ? `/roadmap?plan=${data.roadmap.id}` : roleLink('/roadmap', role)}>Open preparation plan →</Link></div>
        <div className="rounded-xl border border-gray-200 bg-white p-5"><h2 className="text-sm text-gray-500">Recent interview</h2><p className="text-2xl font-semibold mt-2">{latestScore != null ? `${latestScore}/100` : 'No score yet'}</p><p className="text-xs text-gray-500 mt-2">AI practice estimate. Your answer-level feedback explains the score.</p><Link className="text-sm text-indigo-600 inline-block mt-3" to={recentScored ? `/interview?session=${recentScored.id}` : roleLink('/interview', role)}>{recentScored ? 'Review interview feedback' : 'Interview practice'} →</Link></div>
        <div className="rounded-xl border border-gray-200 bg-white p-5"><h2 className="text-sm text-gray-500">Communication practice</h2><p className="text-lg font-semibold mt-2">{data.communication?.length ? 'Keep your practice going' : 'Start with one minute'}</p><p className="text-xs text-gray-500 mt-2">Speak on a topic, get specific feedback, and retry.</p><Link className="text-sm text-indigo-600 inline-block mt-3" to="/communication">Practise speaking →</Link></div>
      </section>
      {data.interviews.length > 0 && <section className="mb-7"><h2 className="text-lg font-semibold mb-3">Recent interviews and feedback</h2><div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">{data.interviews.slice(0, 3).map(item => <Link key={item.id} to={`/interview?session=${item.id}`} className="flex justify-between items-center gap-4 p-4 hover:bg-indigo-50"><div className="min-w-0"><h3 className="text-sm font-medium break-words">{item.target_role || 'Mock interview'}</h3><p className="text-xs text-gray-500 mt-1">{formatSavedDateTime(item.created_at) || 'Saved interview'} · {item.has_feedback ? 'Review feedback and retry' : item.completed ? 'Finish your report' : 'Continue session'}</p></div><span className="text-sm text-indigo-700 shrink-0">{item.score != null ? `${item.score}/100` : 'Open'} →</span></Link>)}</div></section>}
      <footer className="border-t border-gray-200 pt-5 flex flex-wrap items-center justify-between gap-4 text-sm"><p className="text-gray-500">Preparing your introduction or an application?</p><div className="flex flex-wrap gap-4"><Link className="text-indigo-600" to={roleLink('/pitch', role)}>Elevator pitch →</Link><Link className="text-indigo-600" to="/cover-letter">Cover letters →</Link></div></footer>
    </>}
  </div></Layout>
}
