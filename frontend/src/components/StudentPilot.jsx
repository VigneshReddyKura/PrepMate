import { useState } from 'react'
import { requestJSON } from '../api'

function rate(count, total) {
  return total ? Math.round(count * 100 / total) + '% (' + count + '/' + total + ')' : 'No eligible activity'
}

export default function StudentPilot() {
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function refresh() {
    setBusy(true)
    setError('')
    try { setData(await requestJSON('/admin/student-pilot')) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <h2 className="font-semibold">Interview and speaking pilot</h2>
      <button className="text-sm font-semibold text-indigo-700" disabled={busy} onClick={refresh}>{busy ? 'Loading…' : data ? 'Refresh pilot' : 'Load pilot results'}</button>
    </div>
    <p className="text-sm text-gray-600">Invite 20–30 students to choose “Join the four-week interview and speaking pilot” in their dashboard goal settings. Participation is optional.</p>
    <details className="text-sm text-gray-700">
      <summary className="cursor-pointer font-medium text-indigo-700">Invitation for students</summary>
      <p className="mt-2 leading-relaxed">Preparing for placements? Try PrepMate for four weeks at {window.location.origin}. Choose your goal on the dashboard and tick “Join the four-week interview and speaking pilot” before saving. Start with one practice session, then try improving an answer. Use the dashboard feedback link to tell us what helped or got in the way. Participation is voluntary and you can leave in goal settings.</p>
    </details>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {data && <div className="space-y-4">
      <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Participants',data.enrolled],
          ['Practice in first 24 hours', rate(data.day_active,data.day_eligible)],
          ['Practice in week two', rate(data.week_active,data.week_eligible)],
          ['Reports received',rate(data.reports,data.started)],
          ['Still open after 24 hours',rate(data.open_after_day,data.eligible)],
          ['Students who retried',rate(data.retry_users,data.assessed_users)],
        ].map(([label,value])=><div key={label} className="bg-teal-50 rounded-xl p-4">
          <dt className="text-xs text-teal-900">{label}</dt><dd className="mt-2 font-semibold">{value}</dd>
        </div>)}
      </dl>
      <p className="text-sm">{data.started} interviews started · {data.awaiting_report} closed without reports</p>
      {data.features.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{['Feature','Actions','Students','Multiple days'].map(label=><th className="p-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{data.features.map(row=><tr key={row.feature} className="border-t border-gray-100">
          <td className="p-2 capitalize">{row.feature.replaceAll('_',' ')}</td><td className="p-2">{row.actions}</td><td className="p-2">{row.students}</td><td className="p-2">{row.repeat}</td>
        </tr>)}</tbody>
      </table></div>}
      <p className="text-xs text-gray-600 leading-relaxed">Includes current volunteers who joined in the past 90 days. Uses each student’s first 28 days, independent of the activity window. First-day and second-week rates count interview reports or completed speaking attempts after 24 hours and 14 days of observation respectively. Open rate uses interviews at least one day old and their current status. Students may still return. Retry rate counts students with a tracked report followed by any assessed retry. Repeat use requires activity on separate UTC days. Only tracked actions count.</p>
    </div>}
  </section>
}
