import {Icon} from './Brand'
import { Link } from 'react-router-dom'

const icons={quiz:'Layers',interview:'Mic',fix:'Target'}

function Step({step,next}) {
  const body=<>
    <div className={'tile '+(step.done?'mint':step.kind==='interview'?'blue':'sand')}><Icon name={step.done?'Check':icons[step.kind]}/></div>
    <div><small className="step-label">{step.label}</small><strong>{step.title}</strong><p>{step.reason}</p></div>
    {!step.waiting && <span className="status">{step.done?'Done':next?'Up next':step.cost+' min'}<Icon name="ChevronRight" size={16}/></span>}
  </>
  const style='flex task '+(step.done?'done':step.waiting?'waiting':'')
  return <li>{step.waiting?<div className={style}>{body}</div>:<Link to={step.to} className={style}>{body}</Link>}</li>
}

export default function DailyPractice({ data, plan, loop }) {
  const { days, budget } = plan
  const { steps, next, extras, credit, done, total } = loop
  const countdown = days == null ? '' : days < 0 ? 'Interview date passed · Update your goal' :
    days === 0 ? 'Interview today' : days === 1 ? 'Interview tomorrow' : days + ' days until interview'
  return <section className="panel today" aria-labelledby="daily-heading">
    <div className="flex between"><h3 id="daily-heading">Today’s plan</h3><span className="badge">{done+' of '+total+' done'}</span></div>
    <progress aria-label="Today’s steps completed" value={done} max={total}/>
    {countdown && <p>{countdown}</p>}
    <ol>{steps.map(step=><Step key={step.kind} step={step} next={step===next}/>)}</ol>
    {credit.map(item=><Link className="flex task done" key={item.kind} to={item.to}><Icon name="Check"/>{item.title} · Also completed</Link>)}
    {data.recent_activity===null && <p>Career activity is unavailable. Core progress is tracked separately.</p>}
    <small>Practice resets daily. An interview counts for a week. Your goal is {budget} min a day.</small>
    {!!extras.length && <details className="extras-list"><summary>Optional extras ({extras.length})</summary>
      {extras.map(item=><Link key={item.kind} to={item.to} className="flex task"><div><strong>{item.title}</strong><p>{item.reason}</p></div>
        <span className="status">{item.cost} min<Icon name="ChevronRight" size={16}/></span></Link>)}
    </details>}
    {plan.mission && <Link className="green flex" to="/pilot">See week {plan.mission.week} pilot tasks →</Link>}
    {data.settings?.pilot && <Link className="green flex" to="/feedback?feature=dashboard&pilot=1">Share pilot feedback →</Link>}
  </section>
}
