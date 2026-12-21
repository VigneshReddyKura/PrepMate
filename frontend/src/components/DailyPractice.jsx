import {Icon} from './Brand'
import { Link } from 'react-router-dom'
import { dailyPlan } from '../daily'

export default function DailyPractice({ data, now }) {
  const { days, items, minutes } = dailyPlan(data, now)
  const completed = items.filter(i => i.done).length
  const countdown = days == null ? '' : days < 0 ? 'Interview date passed · Update your goal' :
    days === 0 ? 'Interview today' : days === 1 ? 'Interview tomorrow' : days + ' days until interview'
  return <section className="panel today" aria-labelledby="daily-heading">
    <div className="flex between"><h3 id="daily-heading">Today’s plan</h3><span className="badge">{data.recent_activity===null?'Progress unavailable':completed+' of '+items.length+' done'}</span></div>
    {countdown && <p>{countdown}</p>}
    {items.map(item=><Link key={item.kind} to={item.to} className={'flex task '+(item.done?'done':'')}>
      <div className={'tile '+(item.done?'mint':item.kind==='communication_completed'?'blue':'sand')}>
        <Icon name={item.done?'Check':item.kind==='communication_completed'?'Mic':'Target'}/></div>
      <div><strong>{item.title}</strong><p>{item.kind.split('_')[0].replace(/^./,c=>c.toUpperCase())} practice</p></div>
      <span className="status">{item.done?'Done':item.cost+' min'}<Icon name="ChevronRight" size={16}/></span>
    </Link>)}
    <small>About {minutes} min · Any saved activity of the same type counts.</small>
    {data.settings?.pilot && <Link className="green flex" to="/feedback?feature=dashboard&pilot=1">Share pilot feedback →</Link>}
  </section>
}
