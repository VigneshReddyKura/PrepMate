import {Icon} from './Brand'
import { Link } from 'react-router-dom'


export default function DailyPractice({ data, plan }) {
  const { days, items, minutes, additional, budget } = plan
  const completed = items.filter(i => i.done).length
  const remaining=items.reduce((sum,item)=>sum+(item.done?0:item.cost),0)
  const countdown = days == null ? '' : days < 0 ? 'Interview date passed · Update your goal' :
    days === 0 ? 'Interview today' : days === 1 ? 'Interview tomorrow' : days + ' days until interview'
  return <section className="panel today" aria-labelledby="daily-heading">
    <div className="flex between"><h3 id="daily-heading">Today’s plan</h3><span className="badge">{completed+' of '+items.length+' done'}</span></div>
    {!!items.length && <progress aria-label="Today’s tasks completed" value={completed} max={items.length}/>}
    {countdown && <p>{countdown}</p>}
    {items.map(item=><Link key={item.kind} to={item.to} className={'flex task '+(item.done?'done':'')}>
      <div className={'tile '+(item.done?'mint':item.kind==='communication_completed'?'blue':'sand')}>
        <Icon name={item.done?'Check':item.kind==='communication_completed'?'Mic':'Target'}/></div>
      <div><strong>{item.title}</strong><p>{item===plan.next?'Up next':item.reason}</p></div>
      <span className="status">{item.done?'Done':item.cost+' min'}<Icon name="ChevronRight" size={16}/></span>
    </Link>)}
    {additional.map(item=><Link className="flex task done" key={item.kind} to={item.to}><Icon name="Check"/>{item.title} · Also completed</Link>)}
    {data.recent_activity===null && <p>Career activity is unavailable. Core progress is tracked separately.</p>}
    <small>{remaining?'About '+remaining+' min left · ':''}{minutes} of {budget} min planned · Estimates based on saved work</small>
    {plan.mission && <Link className="green flex" to="/pilot">See week {plan.mission.week} pilot tasks →</Link>}
    {data.settings?.pilot && <Link className="green flex" to="/feedback?feature=dashboard&pilot=1">Share pilot feedback →</Link>}
  </section>
}
