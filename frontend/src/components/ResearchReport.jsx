import { useState } from 'react'
import { requestJSON } from '../api'
import { plans, employers, sources, perActive } from '../research'

const usd = value => value === null ? 'Unavailable' : '$'+value.toFixed(4)
const rate = (count,total) => total ? count+' / '+total+' ('+Math.round(count*100/total)+'%)' : 'No eligible students'

function Counts({title,labels,values}) {
  return <section><h3 className="font-semibold mb-2">{title}</h3>
    <dl>{Object.entries(labels).map(([id,label])=><div key={id} className="flex justify-between gap-3 py-2 border-b border-gray-100"><dt>{label}</dt><dd className="font-semibold">{values[id]||0}</dd></div>)}</dl>
  </section>
}

export default function ResearchReport({analytics:a}) {
  const [invoice,setInvoice]=useState('')
  const [report,setReport]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function load(){
    setBusy(true)
    setReport(null)
    setError('')
    try { setReport(await requestJSON('/admin/placement-research')) }
    catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  const survey=report?.survey
  const group=report?.cohort
  return <section className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4 text-sm">
    <h2 className="font-semibold text-lg">AI cost per active student · {a.window_days} days</h2>
    <p>{a.active_users} accounts with preparation actions. Priced calls cover {a.ai_calls-a.ai_unknown_cost_calls} of {a.ai_calls} tracked calls.</p>
    <p className="font-semibold">Estimated spend per active student · {usd(perActive(a.known_estimated_usd,a.active_users))}{a.ai_unknown_cost_calls>0?' (partial)':''}</p>
    <p className="text-gray-600">Includes all tracked non-test calls in this window, even if a student did not complete an action. For actual cost, enter the provider charge for the same dates and account population. Exclude unrelated usage and test traffic. This value stays on this page.</p>
    <label className="block">Matched provider charge in USD
      <input type="number" min="0" step="any" className="border rounded-lg p-2 block mt-1 w-full max-w-xs" value={invoice} onChange={e=>setInvoice(e.target.value)}/>
    </label>
    {invoice!=='' && <p>Actual cost per active student · {usd(perActive(Number(invoice),a.active_users))}</p>}
    <div className="pt-4 border-t border-gray-200"><h2 className="font-semibold text-lg">Placement research</h2>
      <p className="my-2">Current responses across all dates. One per account. Stated interest does not measure purchases.</p>
      <button disabled={busy} className="text-indigo-700 underline" onClick={load}>{busy?'Loading…':'Load research report'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {survey && <>
      <p>{survey.total} responses · Would choose a paid pass {rate(survey.paid,survey.total)} · Prefer employer practice {rate(survey.specific,survey.total)}</p>
      <div className="grid lg:grid-cols-3 gap-6">
        <Counts title="Pass preference" labels={plans} values={survey.plan}/>
        <Counts title="Interview focus" labels={employers} values={survey.company}/>
        <Counts title="Discovery" labels={sources} values={survey.source}/>
      </div>
      <div className="bg-teal-50 rounded-xl p-4"><strong>{survey.recommendation}</strong>
        <p className="mt-1">Exploratory rule. Wait for 20 responses, then look for at least half preferring employer practice and five votes for one employer before testing a small set.</p>
      </div>
      <h3 className="font-semibold">College pilot · {report.partner || 'Enrollment closed'}</h3>
      {report.partner && (group ? <p>{group.enrolled} enrolled · First day practice {rate(group.day_active,group.day_eligible)} · Week two practice {rate(group.week_active,group.week_eligible)} · Retried after assessment {rate(group.retry_users,group.assessed_users)}</p> : <p>Reporting starts at five eligible participants.</p>)}
    </>}
  </section>
}
