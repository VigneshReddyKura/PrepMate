import { useEffect, useState } from 'react'
import { useSavedRole } from '../useSavedRole'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import InterviewPracticeTasks from '../components/InterviewPracticeTasks'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'

export default function RoadmapPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('plan') || ''
  const [plans, setPlans] = useState([])
  const [plan, setPlan] = useState(null)
  const [targetRole, setTargetRole] = useState(() => (params.get('role') || '').slice(0, 200))
  useSavedRole(setTargetRole, !params.get('role'))
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await requestJSON('/roadmaps')
        const id = selected || result.roadmaps[0]?.id
        const detail = id ? await requestJSON(`/roadmaps/${id}`) : null
        if (active) {
          setPlans(result.roadmaps); setPlan(detail?.roadmap || null); setError(''); setLoading(false)
        }
      } catch (err) { if (active) { setError(err.message); setLoading(false) } }
    }
    load()
    return () => { active = false }
  }, [selected, reload])

  async function generate(event) {
    event.preventDefault()
    if (!targetRole.trim() || generating) return
    setGenerating(true); setError('')
    try {
      const result = await requestJSON('/generate-roadmap', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_role: targetRole.trim() }),
      })
      setLoading(true)
      setParams({ plan: result.roadmap_id })
    } catch (err) { setError(err.message) }
    finally { setGenerating(false) }
  }

  async function toggle(task) {
    if (saving) return
    setSaving(true); setError('')
    try {
      const result = await requestJSON(`/roadmaps/${plan.id}/tasks`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_key: task.key, completed: !task.completed }),
      })
      setPlan(result.roadmap)
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }
  const completed = plan?.tasks.filter(t => t.completed).length || 0

  return <Layout>
    <h1 className="text-2xl font-bold">Your preparation plan</h1>
    <p className="text-sm text-gray-500 mt-2 mb-6">Turn your resume gaps into weekly practice. Your completed tasks stay saved.</p>
    <Link className="inline-block text-sm text-indigo-700 font-semibold mb-4" to="/progress#suggestions">Review suggested tasks from my feedback →</Link>
    <InterviewPracticeTasks />
    <form onSubmit={generate} className="rounded-xl bg-white border border-gray-200 p-5 mb-6 max-w-3xl">
      <label htmlFor="target-role" className="block text-sm font-medium mb-2">Create a plan for a target role</label>
      <div className="flex flex-col sm:flex-row gap-3">
        <input id="target-role" required maxLength={200} value={targetRole} onChange={e => setTargetRole(e.target.value)} placeholder="e.g. Backend Developer" className="border border-gray-200 rounded-lg px-3 py-2 flex-1 min-w-0" />
        <button disabled={generating || loading || saving} className="bg-indigo-600 text-white px-4 py-2 rounded-lg disabled:opacity-50">{generating ? 'Generating…' : 'Generate new plan'}</button>
      </div>
      <p className="text-xs text-gray-500 mt-3">Generating a new plan keeps your previous plans and progress.</p>
    </form>
    {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-4">{error} <button className="underline ml-2" onClick={() => { setLoading(true); setReload(r => r + 1) }}>Retry loading</button></div>}
    {loading ? <p role="status" className="text-gray-500">Loading saved plans…</p> : <>
      {plans.length > 0 && <div className="max-w-3xl mb-6"><label htmlFor="saved-plan" className="text-sm font-medium block mb-2">Saved plans (latest 50)</label>
        <select id="saved-plan" value={plan?.id || ''} disabled={saving || generating} onChange={e => { setLoading(true); setParams({ plan: e.target.value }) }} className="w-full rounded-lg border border-gray-200 bg-white p-3">
          {plans.map(p => <option value={p.id} key={p.id}>{p.roadmap_data.target_role}{formatSavedDateTime(p.created_at) ? ` · ${formatSavedDateTime(p.created_at)}` : ''}</option>)}
        </select></div>}
      {!plan ? (!error && <div className="border border-dashed border-gray-300 p-8 rounded-xl text-gray-500 max-w-3xl">Upload or build a resume, then create your first preparation plan.</div>) : <div className="max-w-3xl">
        <div className="mb-6"><h2 className="text-xl font-semibold">{plan.roadmap_data.target_role}</h2>
          <p className="text-sm text-gray-500 mt-2">{completed} of {plan.tasks.length} tasks completed{saving ? ' · Saving…' : ''}</p>
          <progress aria-label="Plan completion" className="w-full mt-2 accent-indigo-600" value={completed} max={plan.tasks.length || 1} />
          <div className="flex flex-wrap gap-2 mt-3">{plan.roadmap_data.identified_gaps.map((gap, i) => <span key={i} className="text-xs bg-amber-50 text-amber-800 px-3 py-1 rounded-full">{gap}</span>)}</div>
        </div>
        <div className="space-y-4">{plan.roadmap_data.weeks.map((week, wi) => <section key={wi} className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Week {week.week_number}</p>
          <h3 className="font-semibold mt-1">{week.focus_area}</h3><p className="text-sm text-gray-500 mt-2 mb-4">{week.goal}</p>
          <div className="space-y-2">{plan.tasks.filter(t => t.key.startsWith(`${wi}:`)).map(task => <label key={task.key} className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 cursor-pointer">
            <input type="checkbox" checked={task.completed} disabled={saving} onChange={() => toggle(task)} className="mt-1 accent-indigo-600 w-4 h-4" />
            <span className={task.completed ? 'text-sm line-through text-gray-400' : 'text-sm text-gray-700'}>{task.title}</span>
          </label>)}</div>
        </section>)}</div>
      </div>}
    </>}
  </Layout>
}
