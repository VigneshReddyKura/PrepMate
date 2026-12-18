import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { dailyPlan } from '../daily'

export default function DailyPractice({ data }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(id)
  }, [])
  const { days, items, minutes } = dailyPlan(data, now)
  const completed = items.filter(i => i.done).length
  const countdown = days == null ? '' : days < 0 ? 'Interview date passed · Update your goal' :
    days === 0 ? 'Interview today' : days === 1 ? 'Interview tomorrow' : days + ' days until interview'
  return <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden" aria-labelledby="daily-heading">
    <div className="bg-teal-50 px-5 py-4 flex flex-wrap gap-3 justify-between items-center">
      <div><h2 id="daily-heading" className="text-lg font-semibold text-teal-950">Today’s practice</h2>
        <p className="mt-1 text-sm text-teal-900">{now.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})} · About {minutes} min</p></div>
      {countdown && <span className="text-sm font-medium text-teal-900">{countdown}</span>}
    </div>
    <div className="px-5 divide-y divide-gray-100">
      {items.map((item,index) => <Link key={item.kind} to={item.to} className="flex gap-3 items-center py-4 text-sm hover:text-indigo-700">
        <span className={item.done ? 'text-teal-700 font-bold' : 'text-gray-500'}>{item.done ? 'Done' : '0' + (index+1)}</span>
        <span className="min-w-0 flex-1 break-words font-medium">{item.title}</span>
        <span className="text-gray-600 text-xs">{item.cost} min →</span>
      </Link>)}
      <p className="text-xs leading-relaxed text-gray-600 py-4">{data.recent_activity === null ? 'Progress temporarily unavailable.' :
        completed + ' of ' + items.length + ' activity types completed today. Any saved activity of the same type counts.'}</p>
    </div>
    {data.settings?.pilot && <Link className="block px-5 pb-4 text-sm font-medium text-indigo-700" to="/feedback?feature=dashboard&pilot=1">How was today’s practice? Share pilot feedback →</Link>}
  </section>
}
