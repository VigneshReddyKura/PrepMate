import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'

const tools = [
  ['/resume', 'Resume', 'Review your evidence and improve your story.'],
  ['/roadmap', 'Preparation plan', 'Pick up your weekly practice tasks.'],
  ['/interview', 'Mock interview', 'Practise and get specific feedback.'],
  ['/communication', 'Communication practice', 'Speak on a topic, listen back, and try again.'],
  ['/jd-match', 'Job match', 'Compare your resume with a target job.'],
  ['/pitch', 'Elevator pitch', 'Prepare your introduction.'],
  ['/cover-letter', 'Cover letter', 'Write an application grounded in your experience.'],
  ['/explore-roles', 'Explore roles', 'Find a direction that fits your interests.'],
]
const date = value => formatSavedDateTime(value) || 'Saved interview'

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    requestJSON('/dashboard-summary').then(result => {
      if (active) { setData(result); setError('') }
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [attempt])
  const score = data?.resume?.parsed_data?.analysis?.scores?.overall
  const progress = data?.progress
  const percentage = progress?.total ? Math.round(progress.completed / progress.total * 100) : 0

  return <Layout>
    <div className="mb-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600 mb-2">Your preparation, connected</p>
      <h1 className="text-3xl font-bold text-gray-900">Make your next step count.</h1>
      <p className="text-sm text-gray-500 mt-2">Your resume, preparation plan, and interview feedback in one place.</p>
    </div>
    {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 mb-6">
      <p className="text-red-700">{error}</p>
      <button onClick={() => setAttempt(a => a + 1)} className="mt-3 font-semibold text-red-800 underline">Try again</button>
    </div> : !data ? <div role="status" className="grid sm:grid-cols-3 gap-4 mb-6 animate-pulse">
      {[1, 2, 3].map(n => <div key={n} className="h-28 rounded-xl bg-gray-200" />)}
      <span className="sr-only">Loading your preparation summary</span>
    </div> : <>
      <section className="rounded-2xl bg-indigo-700 text-white p-6 md:p-8 mb-6">
        <p className="text-xs uppercase tracking-widest text-indigo-200 font-semibold">Recommended next step</p>
        <h2 className="text-xl font-semibold mt-3">{data.next_action.title}</h2>
        <p className="text-indigo-100 text-sm mt-2">{data.next_action.description}</p>
        <Link to={data.next_action.to} className="inline-block mt-5 rounded-lg bg-white text-indigo-700 px-4 py-2 text-sm font-semibold">Continue preparation →</Link>
      </section>
      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm text-gray-500">Preparation resume</h2>
          <p className="text-3xl font-semibold mt-2">{score != null ? `${score}/100` : data.resume ? 'Saved' : 'Start here'}</p>
          <p className="text-xs text-gray-500 mt-2">{score != null ? 'AI rubric estimate · not a hiring prediction' : data.resume ? 'Built resume has not been scored' : 'Upload or build your first resume'}</p>
          <Link to="/resume" className="text-sm text-indigo-600 inline-block mt-3">View resume history →</Link>
        </section>
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm text-gray-500">Plan completion</h2>
          <p className="text-3xl font-semibold mt-2">{percentage}%</p>
          <progress aria-label="Roadmap task completion" value={progress.completed} max={progress.total || 1} className="w-full mt-3 accent-indigo-600" />
          <p className="text-xs text-gray-500 mt-2">{progress.completed} of {progress.total} tasks · {data.roadmap?.roadmap_data?.target_role || 'No plan yet'}</p>
        </section>
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm text-gray-500">Latest interview score</h2>
          <p className="text-3xl font-semibold mt-2">{data.interviews.find(i => i.score != null)?.score ?? '—'}<span className="text-sm text-gray-400"> /100</span></p>
          <p className="text-xs text-gray-500 mt-2">Interview practice assessment</p>
          <Link to="/interview" className="text-sm text-indigo-600 inline-block mt-3">Practise an interview →</Link>
        </section>
      </div>
      <section className="mb-8">
        <h2 className="font-semibold text-lg mb-3">Recent interviews</h2>
        {data.interviews.length === 0 ? <p className="rounded-xl border border-dashed border-gray-300 p-6 text-sm text-gray-500">Your interviews and feedback will appear here after your first session.</p> :
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">{data.interviews.map(item =>
            <Link to={`/interview?session=${item.id}`} key={item.id} className="flex justify-between gap-4 p-4 hover:bg-indigo-50 rounded-xl">
              <div><p className="text-sm font-medium">{date(item.created_at)}</p><p className="text-xs text-gray-500 mt-1">{item.feedback ? 'Review feedback and transcript' : 'Continue saved session'}</p></div>
              <span className="text-sm text-indigo-700">{item.score != null ? `${item.score}/100` : item.feedback ? 'Reviewed' : item.completed ? 'Awaiting feedback' : 'In progress'} →</span>
            </Link>)}</div>}
      </section>
    </>}
    <h2 className="font-semibold text-lg mb-3">Your preparation toolkit</h2>
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{tools.map(([to, title, description]) =>
      <Link to={to} key={to} className="rounded-xl border border-gray-200 bg-white p-5 hover:border-indigo-300 hover:shadow-sm transition-all">
        <h3 className="font-semibold text-sm text-indigo-700">{title} →</h3><p className="mt-2 text-sm text-gray-500">{description}</p>
      </Link>)}</div>
  </Layout>
}
