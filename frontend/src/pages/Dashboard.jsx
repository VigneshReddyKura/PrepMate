import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import StudentHome from '../components/StudentHome'
import {Icon} from '../components/Brand'
import {activity} from '../activity'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'

const primary = 'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const secondary = 'rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const field = 'mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm'
const stages = { exploring: 'Exploring roles', starting: 'Building a foundation', practising: 'Practising for interviews', applying: 'Applying for jobs' }
const roleLink = (path, role) => path + (role ? `?role=${encodeURIComponent(role)}` : '')

const schedule = settings => ({
  objective: settings.objective || 'placement',
  experience: settings.experience || 'auto',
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
    {settings.status==='new' && <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-indigo-700"><Link to="/core?diagnostic=1">Try a short diagnostic →</Link><Link to="/core?daily=1">Practise now →</Link><Link to="/pilot">Use an invitation →</Link></div>}
    <form onSubmit={e => { e.preventDefault(); save('complete') }} className="mt-5 space-y-4">
      <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">Main goal<select className={field} value={form.objective}
          onChange={e=>setForm({...form,objective:e.target.value,stage:e.target.value==='explore'?'exploring':form.stage})}>
          <option value="placement">Campus placements</option><option value="internship">Internship</option>
          <option value="first-job">First job</option><option value="interview">Interview preparation</option><option value="explore">Explore career options</option>
        </select></label>
        <label className="text-sm text-gray-700">Starting level<select className={field} value={form.experience} onChange={e=>setForm({...form,experience:e.target.value})}>
          <option value="auto">Use my practice results</option><option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
        </select></label>
        <label className="text-sm text-gray-700">Where are you in your preparation?<select className={field} value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value })}>{Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-sm text-gray-700">Target role{form.stage === 'exploring' && ' (optional)'}<input className={field} list="role-suggestions" maxLength={200} required={form.stage !== 'exploring'} value={form.target_role} onChange={e => setForm({ ...form, target_role: e.target.value })} placeholder="e.g. Backend Developer" /><datalist id="role-suggestions">{['Backend Developer', 'Frontend Developer', 'Full Stack Developer', 'Data Analyst', 'Software Engineer'].map(role => <option key={role} value={role} />)}</datalist></label>
        <label className="text-sm text-gray-700 sm:col-span-2">What about your resume?<select className={field} value={form.resume_status} onChange={e => setForm({ ...form, resume_status: e.target.value })}><option value="have">I have a resume to upload or review</option><option value="build">I want help building one</option><option value="later">I will work on it later</option></select></label>
        <label className="text-sm text-gray-700">Interview date (optional)
          <input type="date" className={field + ' min-w-0'} value={form.interview_date || ''} onChange={e => setForm({...form, interview_date:e.target.value || null})} />
        </label>
        <label className="text-sm text-gray-700">Daily practice budget
          <select className={field} value={form.daily_minutes} onChange={e => setForm({...form, daily_minutes:Number(e.target.value)})}>
            {[5,15,25,30,60].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
        <label className="flex gap-3 items-start sm:col-span-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-indigo-600" checked={form.pilot} onChange={e=>setForm({...form,pilot:e.target.checked})}/>
          <span>Join the four-week interview and speaking pilot (optional) · Separate from the invitation-only Core pilot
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
  const [now,setNow]=useState(()=>new Date())
  const goal=useRef(null)
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),60000)
    return ()=>clearInterval(timer)
  },[])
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
  const core=data?.practice
  const settings = data?.settings || { status: 'new', version: 0, stage: 'starting', target_role: '', resume_status: 'have' }
  const firstVisit = !!data && settings.status === 'new' && !core?.learning?.seen && !data.resume && !data.roadmap && !data.interviews.length && !(data.continue_work || []).length
  // Scores and trends stay out of the way until there is something to show.
  const started = !!data && !!(core?.learning?.seen || core?.history?.length || core?.mocks?.length || data.roadmap || data.interviews.length || data.communication?.length)
  useEffect(()=>{
    if(!data||editing)return
    let day=new Date().toDateString()
    function refreshIfVisible(){
      if(document.hidden)return
      day=new Date().toDateString()
      setNow(new Date())
      setAttempt(a=>a+1)
    }
    const timer=setInterval(()=>{if(new Date().toDateString()!==day)refreshIfVisible()},60000)
    document.addEventListener('visibilitychange',refreshIfVisible)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refreshIfVisible)
    }
  },[data,editing])
  const role = data?.target_role || ''
  const progress = data?.progress || { total: 0, completed: 0 }
  const recentScored = data?.interviews.find(i => i.score != null)
  // The plan above already links to an open interview; other saved work stays listed.
  const work = (data?.continue_work || []).filter(item => item.to !== data?.next_action.to || !['interview','report'].includes(item.kind))
  function closeGoal(){
    setEditing(false)
    requestAnimationFrame(()=>document.getElementById('edit-goal')?.focus())
  }
  function saved(next) {
    setData(current => ({ ...current, settings: next })); closeGoal()
    setNotice(next.status === 'skipped' ? 'Setup skipped. You can choose your goal whenever you are ready.' : 'Goal saved. Your next steps are being refreshed.')
    setAttempt(a => a + 1)
  }
  const tools = [['/core?tab=bank','Question bank'],['/core?tab=mocks','Timed mocks'],['/core?tab=paths','Career paths & coding'],['/intelligence','Core coach'],['/resume','Resume'],[roleLink('/roadmap',role),'Preparation plan'],[roleLink('/interview',role),'Mock interview'],['/communication','Speaking practice'],['/jobs','Target jobs'],[roleLink('/pitch',role),'Elevator pitch'],['/cover-letter','Cover letters'],['/explore-roles','Explore roles'],...(firstVisit?[['/pilot','Use a Core pilot invitation']]:[])]
  const full=String(data?.resume?.parsed_data?.name||'').trim().split(/\s+/)
  const name=full[0].slice(0,28)
  const initials=full.slice(0,2).map(part=>part[0]).join('').toUpperCase()||'PM'
  const stats=activity(core?.history||[],now)
  const status=stats.streak>0?<span className="streak flex" title="Consecutive days of Core quizzes"><Icon name="Flame" size={18}/>{stats.streak}<span className="desktop">day quiz streak</span></span>:null
  function edit(){
    setEditing(true)
    requestAnimationFrame(()=>goal.current?.focus())
  }
  return <Layout dashboard {...{name,initials,status}}>
      {editing && <div ref={goal} tabIndex={-1} className="setup-panel"><GoalSetup key={settings.version} settings={settings} inferredRole={role} hasResume={!!data.resume} onSaved={saved} onClose={closeGoal} /></div>}
    {notice && <p role="status" className="rounded-xl bg-indigo-50 text-indigo-800 p-4 text-sm">{notice}</p>}
    {data && <StudentHome {...{data,core,stats,name,edit,status,now,firstVisit}}/>}
    <div className="home-details space-y-5">
    {data?.in_core_pilot && <Link className="block rounded-xl bg-indigo-700 p-4 text-white font-semibold" to="/pilot">Continue your four-week Core pilot</Link>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4"><Link className="underline mr-4" to="/practice">Practise without the server</Link><p className="text-red-700 text-sm">{error}</p><button onClick={() => setAttempt(a => a + 1)} className="mt-2 text-sm text-red-800 underline">Try again</button></div>}
    {!data && !error ? <div role="status" className="h-64 rounded-2xl bg-gray-100 animate-pulse"><span className="sr-only">Loading your preparation</span></div> : data && <>
      <details className="rounded-xl bg-white border border-gray-200 p-5 space-y-4">
      <summary className="cursor-pointer font-semibold text-teal-900">Career preparation · Resume, roadmap and next steps</summary>
      {firstVisit && !editing && <section className="rounded-xl bg-teal-50 p-4 space-y-2">
        <h2 className="text-xl font-semibold">Try your first interview</h2>
        <p className="text-sm text-teal-900">Choose a role and answer three questions. Get feedback on each answer, then retry one. No resume or setup required.</p>
        <div className="flex flex-wrap gap-4 items-center text-sm font-semibold">
          <Link className="bg-white text-teal-950 rounded-lg px-4 py-3" to="/interview?mode=quick">Start quick practice →</Link>
          <Link className="underline" to="/communication">Practise speaking</Link>
        </div>
      </section>}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm border-b border-gray-200 pb-4"><div className="min-w-0"><p className="font-medium break-words">{role || 'Choose a direction when you are ready'}</p><p className="text-gray-500 text-xs mt-1">{settings.status === 'complete' ? stages[settings.stage] : 'Your saved preparation'} · <span>{data.resume?.parsed_data?.name || (data.resume ? 'Saved resume' : 'No resume selected yet')}</span></p></div><Link className="text-indigo-600 text-sm" to="/resume">{data.resume ? 'Review or change resume' : 'Upload or build a resume'} →</Link></div>
      <section aria-labelledby="next-step-title" className="rounded-2xl border border-gray-200 border-l-4 border-l-indigo-600 bg-white p-6 sm:p-8 shadow-sm"><p className="text-xs font-semibold tracking-wider uppercase text-indigo-600">Career preparation</p><h2 id="next-step-title" className="text-xl sm:text-2xl font-semibold mt-3 break-words">{data.next_action.title}</h2><p className="text-sm text-gray-600 mt-3 leading-relaxed max-w-2xl">{data.next_action.description}</p><Link to={data.next_action.to} className={`${primary} mt-5`}>{data.next_action.label || 'Continue preparation'} →</Link><p className="text-xs text-gray-400 mt-4">{data.next_action.reason || 'Based on your saved preparation'}</p></section>

      </details>
      {work.length > 0 && <section aria-labelledby="continue-title"><h2 id="continue-title" className="text-base font-semibold mb-3">Pick up where you left off</h2><div className="grid sm:grid-cols-2 gap-3">{work.slice(0,2).map(item => <Link key={item.to} to={item.to} className="rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300 min-w-0"><h3 className="text-sm font-semibold break-words">{item.title} →</h3><p className="text-xs text-gray-500 mt-2">{item.detail}</p>{item.saved_at && <p className="text-xs text-gray-400 mt-2">{formatSavedDateTime(item.saved_at)}</p>}</Link>)}</div></section>}
      {started && <Link className="block text-indigo-700 font-medium text-sm" to="/progress#history">View weekly summary and practice trends →</Link>}
      {started && <details className="rounded-xl border border-gray-200 bg-white group"><summary className="cursor-pointer p-4 text-sm font-semibold">Progress and recent feedback</summary><div className="border-t border-gray-100 p-4 space-y-5"><div className="grid sm:grid-cols-3 gap-5"><div><h2 className="text-sm font-medium">Preparation plan</h2><p className="text-xl font-semibold mt-2">{data.roadmap ? `${progress.completed} / ${progress.total}` : 'Not started'}</p><progress aria-label="Roadmap task completion" className="w-full accent-indigo-600 mt-2" value={progress.completed} max={progress.total || 1} /><p className="text-xs text-gray-500">Tasks checked off</p><Link className="text-sm text-indigo-600 inline-block mt-2" to={data.roadmap ? `/roadmap?plan=${data.roadmap.id}` : roleLink('/roadmap',role)}>Open preparation plan →</Link></div><div><h2 className="text-sm font-medium">Recent interview</h2><p className="text-xl font-semibold mt-2">{recentScored ? `${recentScored.score}/100` : 'No score yet'}</p><p className="text-xs text-gray-500 mt-2">AI practice estimate; review the explanation.</p><Link className="text-sm text-indigo-600 inline-block mt-2" to={recentScored ? `/interview?session=${recentScored.id}` : roleLink('/interview',role)}>{recentScored ? 'Review interview feedback' : 'Interview practice'} →</Link></div><div><h2 className="text-sm font-medium">Communication</h2><p className="text-sm text-gray-500 mt-2">Speak, review your feedback, and try again.</p><Link className="text-sm text-indigo-600 inline-block mt-2" to="/communication">Practise speaking →</Link></div></div>{data.interviews.slice(0,3).map(item => <Link key={item.id} to={`/interview?session=${item.id}`} className="flex justify-between items-center gap-3 border-t border-gray-100 pt-3 text-sm"><span>{item.target_role || 'Mock interview'}<span className="block text-xs text-gray-400 mt-1">{formatSavedDateTime(item.created_at) || 'Saved interview'}</span></span><span className="text-indigo-600 shrink-0">{item.score != null ? `${item.score}/100` : 'Open'} →</span></Link>)}</div></details>}
      <details className="rounded-xl border border-gray-200 bg-white"><summary className="cursor-pointer p-4 text-sm font-semibold">Tools and saved work</summary><div className="border-t border-gray-100 p-4 grid sm:grid-cols-2 gap-3">{tools.map(([to,title]) => <Link key={to} to={to} className="text-sm text-indigo-600 p-2 rounded-lg hover:bg-indigo-50">{title} →</Link>)}{work.slice(2).map(item => <Link key={item.to} to={item.to} className="text-sm text-indigo-600 p-2">{item.title} →</Link>)}</div></details>
      <footer className="flex flex-wrap justify-between gap-4 text-xs text-gray-500 pt-2"><Link className="hover:text-indigo-600" to="/usage">Your AI usage allowance</Link><Link className="hover:text-indigo-600" to="/feedback">Feedback and support</Link>{data.is_admin && <Link className="text-indigo-600" to="/admin">Owner analytics →</Link>}</footer>
    </>}
  </div></Layout>
}
