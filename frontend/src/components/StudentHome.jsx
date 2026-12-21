import {Link} from 'react-router-dom'
import {Icon} from './Brand'
import {coreKey,readQuiz} from '../core'
import DailyPractice from './DailyPractice'

function Weekly({stats,limited}) {
  const {total,days,delta}=stats
  const max=Math.max(1,...days.map(item=>item.count))
  return <article className="panel week">
    <div className="flex between"><h3>Weekly activity</h3><Link to="/core?tab=history" aria-label="Quiz history"><Icon name="ArrowRight"/></Link></div>
    <div className="flex big"><strong>{total}</strong>questions
      <span className="trend">{delta>0?'+':''}{delta}</span></div>
    <p>Core quizzes vs the previous 7 days{limited?' · Recent sets only':''}</p>
    <div className="bars">{days.map(({date,count})=><div key={date.toDateString()} title={date.toDateString()}>
      <span>{count}</span><i style={{height:Math.max(2,count*90/max)}}/>{date.toLocaleDateString('en',{weekday:'short'}).slice(0,2)}
    </div>)}</div>
  </article>
}

function PracticeCard({core}) {
  const bank=Object.fromEntries((core?.questions||[]).map(q=>[q.id,q]))
  const saved=core && readQuiz(localStorage,coreKey(localStorage.getItem('access_token')),bank,core.version)
  const draft=saved && !core.history.some(row=>row.id===saved.id) ? saved : null
  const topics=new Set(draft?.questions.map(id=>bank[id].topic))
  const count=draft?.questions.length || 5
  const answered=draft?.choices.filter(c=>c!==null).length || 0
  return <article className="resume">
    <div className="eyebrow"><i/>{draft?'CONTINUE PRACTICE':'CORE PRACTICE'}</div>
    <h2>{draft?(topics.size===1?core.topics[[...topics][0]]:'Mixed topics'):'Daily five'}</h2>
    <div className="flex sub"><Icon name="Clock" size={16}/>{count} min <b>·</b> {draft?'Saved quiz':'Mixed topics'}</div>
    <div className="flex meter">{Array.from({length:count},(_,i)=><i key={i} className={i<answered?'filled':''}/>)}<span>{answered} of {count} answered</span></div>
    <Link to={draft?'/core?resume=1':'/core?daily=1'} className="primary">{draft?'Resume quiz':'Start daily quiz'} <Icon name="ArrowRight"/></Link>
  </article>
}

export default function StudentHome({data,core,stats,name,edit,status,now}) {
  const role=data.target_role
  const skills=(core?.learning?.topics||[]).filter(row=>row.mastery!=null).sort((a,b)=>a.mastery-b.mastery).slice(0,4).reverse()
  const hour=now.getHours()
  return <div className="pm"><div className="board">
    <header className="desktop flex"><div className="flex date"><Icon name="CalendarDays" size={18}/>{now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</div>{status}</header>
    <div className="welcome flex"><div>
      <h1>Good {hour<12?'morning':hour<17?'afternoon':'evening'}{name?', '+name:''}<span>.</span></h1>
      <p>{data.core_learning?.due ? data.core_learning.due+' questions ready for review.':'Build a little momentum with a short practice session.'}</p></div>
      <button className="plain goal" onClick={edit} aria-label={role?'Change my goal':'Choose my goal'}><Icon name="Target"/><span>{role||'Choose my goal'}</span><Icon name="ChevronDown" size={16}/></button>
    </div>
    <div className="boardgrid">
      <div className="leftcol">
        <PracticeCard core={core}/>
        <DailyPractice data={data} now={now}/>
        <article className="panel quick"><h3>Quick start</h3><div className="flex">
          <Link to="/core?tab=mocks"><Icon name="Timer"/>Timed mock</Link>
          <Link to="/core?tab=paths"><Icon name="CodeXml"/>Coding</Link>
          <Link to={'/interview?mode=quick&role='+encodeURIComponent(role||'')}><Icon name="MessagesSquare"/>Interview</Link>
        </div></article>
      </div>
      <div className="rightcol">
        {core ? <Weekly stats={stats} limited={core.history.length===core.limit}/> :
          <article className="panel" role="status">{core===null?'Loading quiz activity…':'Quiz activity unavailable. Open Core practice to retry.'}</article>}
        <article className="panel mastery"><h3>Topic mastery</h3>
          {skills.map(row=><div className="skill" key={row.topic}><div className="flex between">{core.topics[row.topic]}<strong>{row.mastery}%</strong></div>
            <div><i style={{width:row.mastery+'%',background:row.mastery<60?'#e9b04e':'#218778'}}/></div></div>)}
          {!skills.length && <p>{core?'Complete a quiz to see your first topic estimates.':'Your learning plan tracks mastery by topic.'}</p>}
          <Link className="green flex" to="/core?tab=plan">{skills.length?'Review weak topics':'Open learning plan'} <Icon name="ArrowRight" size={16}/></Link>
        </article>
        <Link to="/intelligence" className="panel flex green"><Icon name="Compass"/>Open Core coach <Icon name="ArrowRight"/></Link>
      </div>
    </div>
  </div></div>
}
