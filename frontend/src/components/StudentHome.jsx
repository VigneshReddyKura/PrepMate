import {Link} from 'react-router-dom'
import {Icon} from './Brand'
import {draftFor, preparationPlan} from '../plan'
import {practiceLoop} from '../loop'
import DailyPractice from './DailyPractice'

function Weekly({stats,limited}) {
  const {total,days,delta}=stats
  const max=Math.max(1,...days.map(item=>item.count))
  return <article className="panel week">
    <div className="flex between"><h3>Weekly activity</h3><Link to="/core?tab=history" aria-label="Quiz history"><Icon name="ArrowRight"/></Link></div>
    <div className="flex big"><strong>{total}</strong>questions
      <span className="trend">{delta>0?'+':''}{delta}</span></div>
    <p>Core quizzes vs the previous 7 days{limited?' · Recent sets only':''}</p>
    {stats.accuracy!=null && <p><strong>{stats.accuracy}% correct</strong> over 7 days
      {stats.previousAccuracy!=null && <> · {stats.previousAccuracy}% the week before</>}
      <br/>Includes retries. Difficulty can vary by set.</p>}
    <div className="bars">{days.map(({date,count})=><div key={date.toDateString()} title={date.toDateString()}>
      <span>{count}</span><i style={{height:Math.max(2,count*90/max)}}/>{date.toLocaleDateString('en',{weekday:'short'}).slice(0,2)}
    </div>)}</div>
  </article>
}

function PracticeCard({loop,draft}) {
  const {next,beyondBudget}=loop
  const answered=draft?.choices.filter(c=>c!==null).length || 0
  const resume=next?.kind==='quiz' && next.started
  return <article className="resume">
    <div className="eyebrow"><i/>{resume?'CONTINUE PRACTICE':beyondBudget?'BEYOND TODAY’S TIME GOAL':next?'UP NEXT':'TODAY’S PLAN'}</div>
    <h2>{next?.title||'All done for today'}</h2>
    {next && <div className="flex sub"><Icon name="Clock" size={16}/>{!!next.questions && next.questions+(next.questions===1?' question · ':' questions · ')}About {next.cost} min</div>}
    <p className="plan-reason">{next?.reason||'Come back tomorrow for a new practice set.'}</p>
    {resume && <div className="flex meter">{draft.questions.map((q,i)=><i key={q} className={draft.choices[i]!==null?'filled':''}/>)}<span>{answered} of {draft.questions.length} answered</span></div>}
    <Link to={next?.to||'/progress'} className="primary">{next?.cta||'See weak areas'} <Icon name="ArrowRight"/></Link>
  </article>
}

export default function StudentHome({data,core,stats,name,edit,status,now,firstVisit}) {
  const role=data.target_role
  const draft=draftFor(core)
  const plan=preparationPlan(data,now,draft)
  const loop=practiceLoop(data,now,draft,plan)
  const skills=(core?.skills||[]).filter(row=>row.mastery!=null).sort((a,b)=>a.mastery-b.mastery).slice(0,4)
  const hour=now.getHours()
  return <div className="pm"><div className="board">
    <header className="desktop flex"><div className="flex date"><Icon name="CalendarDays" size={18}/>{now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</div>{status}</header>
    <div className="welcome flex"><div>
      <h1>Good {hour<12?'morning':hour<17?'afternoon':'evening'}{name?', '+name:''}<span>.</span></h1>
      <p>{plan.mission?'Core pilot · Week '+plan.mission.week+' ends '+new Date(plan.mission.deadline).toLocaleDateString():plan.budget+' minutes today · '+(role||'Explore your options')}</p></div>
      <button id="edit-goal" className="plain goal" onClick={edit} aria-label={role?'Change my goal':'Choose my goal'}><Icon name="Target"/><span>{role||'Choose my goal'}</span><Icon name="ChevronDown" size={16}/></button>
    </div>
    <div className="boardgrid">
      <div className="leftcol">
        <PracticeCard loop={loop} draft={draft}/>
        {firstVisit && !draft && <p className="first-hint">You can start without a resume or goal. Pause a quiz and return on this device.</p>}
        <DailyPractice data={data} plan={plan} loop={loop}/>
      </div>
      <div className="rightcol">
        {core && !firstVisit && <Weekly stats={stats} limited={core.history.length===core.limit}/>}
        {core && !draft && !!core.learning.diagnostic?.length && !core.learning.seen && <article className="panel">
          <h3>Find your starting point</h3><p>Try {core.learning.diagnostic.length} foundation questions. Your answers will shape future sets.</p>
          <Link className="green flex" to="/core?diagnostic=1">Take optional diagnostic <Icon name="ArrowRight"/></Link>
        </article>}
        {!!skills.length && <article className="panel mastery"><h3>Topic mastery</h3>
          <p>Lowest mastery first. Select a topic to review its questions.</p>
          {skills.map(row=><div className="skill" key={row.topic}><div className="flex between"><Link className="green" to={'/core?tab=bank&topic='+encodeURIComponent(row.topic)}>{core.topics[row.topic]}</Link><strong>{row.mastery}%</strong></div>
            <div><i style={{width:row.mastery+'%',background:row.mastery<60?'#e9b04e':'#218778'}}/></div><small>{row.seen}/{row.total} seen · {row.accuracy}% accuracy · {row.retained} retained</small></div>)}

          <Link className="green flex" to="/core?tab=plan">{skills.length?'Review weak topics':'Open learning plan'} <Icon name="ArrowRight" size={16}/></Link>
          <p>Mastery includes topic coverage and spaced recall.</p>
        </article>}
      </div>
    </div>
  </div></div>
}
