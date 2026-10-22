import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { requestJSON } from '../api'

export default function InterviewPracticeTasks() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const alive = useRef(false)
  const lock = useRef(false)
  useEffect(() => {
    alive.current = true
    let active = true
    requestJSON('/interview-practice').then(data => { if (active) { setTasks(data.tasks); setError(''); setLoading(false) } })
      .catch(failure => { if (active) { setError(failure.message); setLoading(false) } })
    return () => { active = false; alive.current = false }
  }, [refresh])
  async function change(task, body) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      await requestJSON(`/interviews/${task.session_id}/questions/${task.question_number}/practice`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (alive.current) setRefresh(value => value + 1)
    } catch (failure) {
      if (!alive.current) return
      setError(failure.message)
      try {
        const data = await requestJSON('/interview-practice')
        if (alive.current) {
          setTasks(data.tasks)
          const saved = data.tasks.find(item => item.session_id === task.session_id && item.question_number === task.question_number)
          if ((body.selected === false && !saved) || (saved && Object.entries(body).every(([key, value]) => saved[key] === value))) setError('')
        }
      } catch { /* Explicit reload remains available if the read also fails. */ }
    }
    finally { if (alive.current) { lock.current = false; setBusy(false) } }
  }
  const completed = tasks.filter(task => task.completed).length
  return <section className="rounded-xl border border-gray-200 bg-white p-5 mb-6 max-w-3xl space-y-3" aria-label="Interview practice tasks">
    <h2 className="font-semibold">Practice from your interviews</h2>
    {loading ? <p role="status" className="text-sm text-gray-500">Loading practice tasks…</p> : <>
      {error && <p role="alert" className="text-sm text-red-700">{error} <button className="underline" onClick={() => setRefresh(value => value + 1)}>Reload practice tasks</button></p>}
      {!tasks.length && !error && <p className="text-sm text-gray-500">Add a suggested task from an <Link to="/interview" className="text-indigo-700 underline">interview report</Link> to practise a specific weakness here.</p>}
      {tasks.length > 0 && <><p className="text-xs text-gray-500">{completed} of {tasks.length} tasks completed · Completion records your practice; it does not change your interview score.</p>
        <ul className="divide-y divide-gray-100">{tasks.map(task => <li key={`${task.session_id}:${task.question_number}`} className="py-4 space-y-2">
          <label className="flex gap-3 text-sm font-medium"><input type="checkbox" className="mt-1 accent-indigo-600" checked={task.completed} disabled={busy} onChange={() => change(task, { completed: !task.completed })} />{task.title}</label>
          <p className="text-sm text-gray-600">{task.instructions}</p><p className="text-xs text-gray-500">Done when: {task.success_criteria}</p>
          <p className="text-xs text-gray-500">{task.target_role || 'Mock interview'} · Question {task.question_number} · Original {task.original_score}/100 · Latest {task.latest_score}/100</p>
          <div className="flex flex-wrap gap-4 text-sm"><Link className="text-indigo-700 underline" to={`/interview?session=${task.session_id}#question-${task.question_number}`}>Review feedback & retry question</Link><button className="text-gray-500 underline" disabled={busy} onClick={() => change(task, { selected: false })}>Remove task</button></div>
        </li>)}</ul></>}
    </>}
  </section>
}
