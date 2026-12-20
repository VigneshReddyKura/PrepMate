import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DailyPractice from '../components/DailyPractice'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'

const primary = 'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const secondary = 'rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const field = 'mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm'
const stages = { exploring: 'Exploring roles', starting: 'Building a foundation', practising: 'Practising for interviews', applying: 'Applying for jobs' }
const roleLink = (path, role) => path + (role ? `?role=${encodeURIComponent(role)}` : '')

const schedule = settings => ({
  daily_minutes: settings.daily_minutes || 15,
  interview_date: settings.interview_date || null,
  pilot: !!settings.pilot,
})

function GoalSetup({ settings, inferredRole, hasResume, onSaved, onClose }) {
  const [form, setForm] = useState({ ...schedule(settings), target_role: settings.target_role || inferredRole || '', stage: settings.stage || 'starting', resume_status: hasResume ? 'have' : settings.resume_status || 'have' })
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
      setForm({ ...schedule(saved), target_role: saved.target_role, stage: saved.stage, resume_status: saved.resume_status }); setVersion(saved.version)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <section aria-labelledby="setup-title" className="rounded-2xl border border-indigo-200 bg-white p-5 sm:p-7 mb-6">
    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">A starting point that fits you</p><h2 id="setup-title" className="text-xl font-semibold mt-2">What are you working towards?</h2><p className="text-sm text-gray-500 mt-2">{settings.status === 'new' ? 'Set your direction and daily routine. You can skip this and change your goal later.' : 'Update your direction when plans change. Cancel keeps your saved goal.'}</p></div>{onClose && <button aria-label="Close goal setup" className="text-gray-500 p-1" disabled={busy} onClick={onClose}>×</button>}</div>
    <form onSubmit={e => { e.preventDefault(); save('complete') }} className="mt-5 space-y-4">
      <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">Where are you in your preparation?<select className={field} value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value })}>{Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-sm text-gray-700">Target role{form.stage === 'exploring' && ' (optional)'}<input className={field} list="role-suggestions" maxLength={200} required={form.stage !== 'exploring'} value={form.target_role} onChange={e => setForm({ ...form, target_role: e.target.value })} placeholder="e.g. Backend Developer" /><datalist id="role-suggestions">{['Backend Developer', 'Frontend Developer', 'Full Stack Developer', 'Data Analyst', 'Software Engineer'].map(role => <option key={role} value={role} />)}</datalist></label>
        <label className="text-sm text-gray-700 sm:col-span-2">What about your resume?<select className={field} value={form.resume_status} onChange={e => setForm({ ...form, resume_status: e.target.value })}><option value="have">I have a resume to upload or review</option><option value="build">I want help building one</option><option value="later">I will work on it later</option></select></label>
        <label className="text-sm text-gray-700">Interview date (optional)
          <input type="date" className={field + ' min-w-0'} value={form.interview_date || ''} onChange={e => setForm({...form, interview_date:e.target.value || null})} />
        </label>
        <label className="text-sm text-gray-700">Daily practice budget
          <select className={field} value={form.daily_minutes} onChange={e => setForm({...form, daily_minutes:Number(e.target.value)})}>
            {[5,15,25].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
        <label className="flex gap-3 items-start sm:col-span-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-indigo-600" checked={form.pilot} onChange={e=>setForm({...form,pilot:e.target.checked})}/>
          <span>Join the four-week interview and speaking pilot (optional)
            <span className="block text-xs leading-relaxed text-gray-600 mt-1">The owner sees group counts of starts, reports, retries and speaking practice. No answers or recordings appear in these counts. Uncheck and save to leave the group. Ordinary activity tracking still applies.</span>
          </span>
        </label>
      </fieldset>
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700"><p>{error}</p><button type="button" disabled={busy} className="underline mt-2" onClick={reload}>Reload saved goal</button></div>}
      <div className="flex flex-wrap gap-3"><button className={primary} disabled={busy}>{busy ? 'Saving…' : 'Save my goal'}</button>{settings.status === 'new' ? <button type="button" className={secondary} disabled={busy} onClick={() => save('skipped')}>Skip for now</button> : <button type="button" className={secondary} disabled={busy} onClick={onClose}>Cancel</button>}</div>
      <p className="text-xs text-gray-500">This guides your next steps. Your saved resumes, plans and reports stay as they are.</p>
    </form>
  </section>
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
      if (active) { setData(result); setError(''); setNotice(current => current.startsWith('Goal saved.') ? 'Goal saved. Your next step has been updated.' : current) }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [attempt])
  const settings = data?.settings || { status: 'new', version: 0, stage: 'starting', target_role: '', resume_status: 'have' }
  const firstVisit = !!data && settings.status === 'new' && !data.resume && !data.roadmap && !data.interviews.length && !(data.continue_work || []).length
  const role = data?.target_role || ''
  const progress = data?.progress || { total: 0, completed: 0 }
  const recentScored = data?.interviews.find(i => i.score != null)
  const work = (data?.continue_work || []).filter(item => item.to !== data?.next_action.to)
  function saved(next) {
    setData(current => ({ ...current, settings: next })); setEditing(false)
    setNotice(next.status === 'skipped' ? 'Setup skipped. You can choose your goal whenever you are ready.' : 'Goal saved. Your next steps are being refreshed.')
    setAttempt(a => a + 1)
  }
  const tools = [['/resume','Resume'],[roleLink('/roadmap',role),'Preparation plan'],[roleLink('/interview',role),'Mock interview'],['/communication','Speaking practice'],['/jobs','Target jobs'],[roleLink('/pitch',role),'Elevator pitch'],['/cover-letter','Cover letters'],['/explore-roles','Explore roles']]
  return <Layout><div className="max-w-4xl mx-auto space-y-6 pb-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Your preparation</h1><p className="text-sm text-gray-500 mt-2">One useful step at a time.</p>
      {data && !firstVisit && <Link className="inline-block py-2 text-sm font-medium text-indigo-700 hover:underline" to={'/interview?mode=quick&role=' + encodeURIComponent(role)}>Quick practice · 3 questions →</Link>}</div>{data && <button className={secondary} onClick={() => setEditing(value => !value)}>{role ? 'Change my goal' : 'Choose my goal'}</button>}</header>
    {data?.in_core_pilot && <Link className="block rounded-xl bg-indigo-700 p-4 text-white font-semibold" to="/pilot">Continue your four-week Core pilot</Link>}
    <Link to={data?.core_learning?.seen?'/core?tab=plan':'/core'} className="block rounded-2xl border border-teal-200 bg-teal-50 text-teal-950 p-5 hover:bg-teal-100">
      <span className="font-semibold">{data?.core_learning?.seen?'Core practice · Your learning plan →':'Core practice · Daily five →'}</span>
      <span className="block text-sm mt-1">{data?.core_learning?.seen ?
        [data.core_learning.due+' due now',data.core_learning.repeated+' repeated mistakes',data.core_learning.recommended?'Next set of '+data.core_learning.recommended:'Caught up'].join(' · ') :
        'Try a short quiz or study by topic. Get explained answers without using AI credits.'}</span>
    </Link>
    {data?.core_learning && <Link to="/core?tab=paths" className="block rounded-2xl border border-indigo-200 p-5 text-indigo-950 hover:bg-indigo-50">
      <span className="font-semibold">Career paths and coding exercises</span>
      <span className="block text-sm mt-1">Practise software engineering, data analysis or QA automation with quizzes and Python exercises.</span>
    </Link>}
    {data?.core_learning && <Link to="/core?tab=mocks" className="block rounded-2xl bg-teal-950 text-white p-5 hover:bg-teal-900">
      <span className="font-semibold">Timed placement mocks</span>
      <span className="block text-sm mt-1">Choose a track, answer 10 questions in 10 minutes and compare scores.</span>
    </Link>}
    {notice && <p role="status" className="rounded-xl bg-indigo-50 text-indigo-800 p-4 text-sm">{notice}</p>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4"><p className="text-red-700 text-sm">{error}</p><button onClick={() => setAttempt(a => a + 1)} className="mt-2 text-sm text-red-800 underline">Try again</button></div>}
    {!data && !error ? <div role="status" className="h-64 rounded-2xl bg-gray-100 animate-pulse"><span className="sr-only">Loading your preparation</span></div> : data && <>
      {firstVisit && !editing && <section className="rounded-2xl bg-teal-950 text-white p-6 space-y-3">
        <h2 className="text-xl font-semibold">Try your first interview</h2>
        <p className="text-sm text-teal-100">Choose a role and answer three questions. Get feedback on each answer, then retry one. No resume or setup required.</p>
        <div className="flex flex-wrap gap-4 items-center text-sm font-semibold">
          <Link className="bg-white text-teal-950 rounded-lg px-4 py-3" to="/interview?mode=quick">Start quick practice →</Link>
          <Link className="underline" to="/communication">Practise speaking</Link>
        </div>
      </section>}
      {(editing || firstVisit) && <GoalSetup key={settings.version} settings={settings} inferredRole={role} hasResume={!!data.resume} onSaved={saved} onClose={firstVisit ? undefined : () => setEditing(false)} />}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm border-b border-gray-200 pb-4"><div className="min-w-0"><p className="font-medium break-words">{role || 'Choose a direction when you are ready'}</p><p className="text-gray-500 text-xs mt-1">{settings.status === 'complete' ? stages[settings.stage] : 'Your saved preparation'} · <span>{data.resume?.parsed_data?.name || (data.resume ? 'Saved resume' : 'No resume selected yet')}</span></p></div><Link className="text-indigo-600 text-sm" to="/resume">{data.resume ? 'Review or change resume' : 'Upload or build a resume'} →</Link></div>
      <section aria-labelledby="next-step-title" className="rounded-2xl border border-gray-200 border-l-4 border-l-indigo-600 bg-white p-6 sm:p-8 shadow-sm"><p className="text-xs font-semibold tracking-wider uppercase text-indigo-600">Your next step</p><h2 id="next-step-title" className="text-xl sm:text-2xl font-semibold mt-3 break-words">{data.next_action.title}</h2><p className="text-sm text-gray-600 mt-3 leading-relaxed max-w-2xl">{data.next_action.description}</p><Link to={data.next_action.to} className={`${primary} mt-5`}>{data.next_action.label || 'Continue preparation'} →</Link><p className="text-xs text-gray-400 mt-4">{data.next_action.reason || 'Based on your saved preparation'}</p></section>
      {!firstVisit && <DailyPractice data={data} />}
      {work.length > 0 && <section aria-labelledby="continue-title"><h2 id="continue-title" className="text-base font-semibold mb-3">Pick up where you left off</h2><div className="grid sm:grid-cols-2 gap-3">{work.slice(0,2).map(item => <Link key={item.to} to={item.to} className="rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300 min-w-0"><h3 className="text-sm font-semibold break-words">{item.title} →</h3><p className="text-xs text-gray-500 mt-2">{item.detail}</p>{item.saved_at && <p className="text-xs text-gray-400 mt-2">{formatSavedDateTime(item.saved_at)}</p>}</Link>)}</div></section>}
      <Link className="block text-indigo-700 font-medium text-sm" to="/progress">View weekly summary and practice trends →</Link>
      <details className="rounded-xl border border-gray-200 bg-white group"><summary className="cursor-pointer p-4 text-sm font-semibold">Progress and recent feedback</summary><div className="border-t border-gray-100 p-4 space-y-5"><div className="grid sm:grid-cols-3 gap-5"><div><h2 className="text-sm font-medium">Preparation plan</h2><p className="text-xl font-semibold mt-2">{data.roadmap ? `${progress.completed} / ${progress.total}` : 'Not started'}</p><progress aria-label="Roadmap task completion" className="w-full accent-indigo-600 mt-2" value={progress.completed} max={progress.total || 1} /><p className="text-xs text-gray-500">Tasks checked off</p><Link className="text-sm text-indigo-600 inline-block mt-2" to={data.roadmap ? `/roadmap?plan=${data.roadmap.id}` : roleLink('/roadmap',role)}>Open preparation plan →</Link></div><div><h2 className="text-sm font-medium">Recent interview</h2><p className="text-xl font-semibold mt-2">{recentScored ? `${recentScored.score}/100` : 'No score yet'}</p><p className="text-xs text-gray-500 mt-2">AI practice estimate; review the explanation.</p><Link className="text-sm text-indigo-600 inline-block mt-2" to={recentScored ? `/interview?session=${recentScored.id}` : roleLink('/interview',role)}>{recentScored ? 'Review interview feedback' : 'Interview practice'} →</Link></div><div><h2 className="text-sm font-medium">Communication</h2><p className="text-sm text-gray-500 mt-2">Speak, review your feedback, and try again.</p><Link className="text-sm text-indigo-600 inline-block mt-2" to="/communication">Practise speaking →</Link></div></div>{data.interviews.slice(0,3).map(item => <Link key={item.id} to={`/interview?session=${item.id}`} className="flex justify-between items-center gap-3 border-t border-gray-100 pt-3 text-sm"><span>{item.target_role || 'Mock interview'}<span className="block text-xs text-gray-400 mt-1">{formatSavedDateTime(item.created_at) || 'Saved interview'}</span></span><span className="text-indigo-600 shrink-0">{item.score != null ? `${item.score}/100` : 'Open'} →</span></Link>)}</div></details>
      <details className="rounded-xl border border-gray-200 bg-white"><summary className="cursor-pointer p-4 text-sm font-semibold">Tools and saved work</summary><div className="border-t border-gray-100 p-4 grid sm:grid-cols-2 gap-3">{tools.map(([to,title]) => <Link key={to} to={to} className="text-sm text-indigo-600 p-2 rounded-lg hover:bg-indigo-50">{title} →</Link>)}{work.slice(2).map(item => <Link key={item.to} to={item.to} className="text-sm text-indigo-600 p-2">{item.title} →</Link>)}</div></details>
      <footer className="flex flex-wrap justify-between gap-4 text-xs text-gray-500 pt-2"><Link className="hover:text-indigo-600" to="/usage">Your AI usage allowance</Link><Link className="hover:text-indigo-600" to="/feedback">Feedback and support</Link>{data.is_admin && <Link className="text-indigo-600" to="/admin">Owner analytics →</Link>}</footer>
    </>}
  </div></Layout>
}
