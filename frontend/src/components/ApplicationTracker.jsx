import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatSavedDateTime } from '../dates'

const stages = {saved:'Saved',applied:'Applied',assessment:'Assessment',interview:'Interview',offer:'Offer',rejected:'Rejected',withdrawn:'Withdrawn'}
const field = 'block w-full mt-2 text-sm p-3 border border-gray-300 rounded-xl bg-white'
function options(){
  return Object.entries(stages).map(([key,name])=><option key={key} value={key}>{name}</option>)
}

export function ApplicationEditor({job,busy,onSave}){
  const saved=job.document.application
  const [status,setStatus]=useState(saved?.status || 'saved')
  const [due,setDue]=useState(saved?.due || '')
  const [step,setStep]=useState(saved?.next_step || '')
  return <form className="rounded-2xl bg-white border border-gray-200 p-5 space-y-4 text-sm" onSubmit={e=>{
    e.preventDefault()
    onSave({status,due:due || null,next_step:step.trim()})
  }}>
    <h2 className="text-base font-semibold">Track this application</h2>
    <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
      <label>Application status<select className={field} value={status} onChange={e=>setStatus(e.target.value)}>{options()}</select></label>
      <label>Next deadline<input type="date" className={field+' min-w-0'} value={due} onChange={e=>setDue(e.target.value)}/></label>
      <label className="sm:col-span-2">Next action<input className={field} maxLength={300} value={step} placeholder="e.g. Rehearse my project walkthrough" onChange={e=>setStep(e.target.value)}/></label>
      <button className="justify-self-start rounded-xl bg-indigo-600 text-white font-semibold px-4 py-3 disabled:opacity-50">Save application update</button>
    </fieldset>
    <p className="text-xs text-gray-500">For your own records. Saving does not submit a job application or change your preparation goal.</p>
  </form>
}

export function ApplicationList({jobs}){
  const [filter,setFilter]=useState('')
  const rows=jobs.filter(job=>!filter || (job.application?.status || 'saved')===filter)
    .sort((a,b)=>(a.application?.due || '9999-12-31').localeCompare(b.application?.due || '9999-12-31'))
  const today = new Date()
  today.setHours(0,0,0,0)
  return <section>
    <div className="flex flex-wrap gap-3 items-center justify-between mb-3">
      <h2 className="font-semibold">Saved target jobs</h2>
      <select aria-label="Filter by application status" className="text-sm border rounded-lg p-2 bg-white" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">All stages ({jobs.length})</option>{options()}
      </select>
    </div>
    {jobs.length===200 && <p className="mb-2 text-xs text-gray-500">Showing the 200 most recently updated jobs.</p>}
    {rows.length ? <div className="border border-gray-200 rounded-xl bg-white divide-y divide-gray-100">{rows.map(job=>{
      const {status='saved',due,next_step:step}=job.application || {}
      const deadline=due ? new Date(due+'T00:00:00') : null
      const overdue=deadline && deadline<today && !['rejected','withdrawn','offer'].includes(status)
      return <Link key={job.id} to={'/jobs?job='+job.id} className="block p-4 text-sm hover:bg-indigo-50 break-words">
        <div className="flex gap-2 justify-between items-start"><h3 className="font-semibold min-w-0">{job.title} →</h3>
          <span className="text-xs rounded-full bg-teal-50 text-teal-900 px-3 py-1">{stages[status]}</span></div>
        <p className="text-xs text-gray-600 mt-1">{job.company||'Company not specified'} · Updated {formatSavedDateTime(job.updated_at)}</p>
        {step && <p className="mt-2">{step}</p>}
        {deadline && <p className={overdue?'text-amber-800 mt-1':'text-gray-600 mt-1'}>{overdue?'Overdue':'Due'} · {deadline.toLocaleDateString()}</p>}
      </Link>
    })}</div> : <p className="text-sm text-gray-500">{filter?'No jobs at this stage.':'Your saved applications will appear here.'}</p>}
  </section>
}
