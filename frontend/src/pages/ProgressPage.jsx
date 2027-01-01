import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { downloadText } from '../resumeBuilder'
import { fixList } from '../fixes'

const labels = {interview_completed:'Interview reports',communication_completed:'Speaking sessions',answer_retried:'Answer retries',task_completed:'Plan tasks',core_completed:'Core quizzes'}
const card = 'rounded-2xl bg-white border border-gray-200 p-5 sm:p-6 space-y-4'
const button = 'rounded-xl bg-indigo-600 text-white font-semibold text-sm px-4 py-2.5 hover:bg-indigo-700 disabled:opacity-50'
const date = value => new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'})
const range = week => date(week.start) + ' – ' + date(week.end)

function Trend({title,items}) {
  return <section className={card}>
    <h2 className="font-semibold">{title}</h2>
    {!items.length ? <p className="text-sm text-gray-600">Complete a practice session to see your first score.</p> :
      <div className="flex gap-2 overflow-x-auto pb-2">
        {items.map((point,index)=><div key={index} className="flex-1 min-w-14 text-center text-xs">
          <div className="flex flex-col justify-end h-32 gap-1">
            <span className="font-semibold">{point.score}</span>
            <div className="rounded-t-md bg-teal-600 max-w-10 mx-auto w-full" style={{height:Math.max(1,point.score)+'px'}}/>
          </div>
          {point.id ? <Link className="text-indigo-700 underline block mt-2" to={'/interview?session='+point.id}>{date(point.date)}</Link> : <p className="mt-2">{date(point.date)}</p>}
        </div>)}
      </div>}
    <p className="text-xs text-gray-500">Original scores out of 100 by session start date. Different questions and topics can change scores.</p>
  </section>
}

function Weekly({weeks,limited}) {
  const [selected,setSelected] = useState(weeks.length-1)
  const week = weeks[selected]
  const peak = Math.max(1,...weeks.map(w=>w.total))
  const previous = weeks[selected-1]
  const nextStep = week.interview_completed && !week.answer_retried
    ? 'Choose a question from a recent report and try the answer again.'
    : !week.communication_completed ? 'Explain one project aloud and review the transcript.'
    : !week.interview_completed ? 'Try a three-question interview based on your resume.'
    : 'Check your recent rubric trends and pick one skill to practise.'
  const change = week.total - (previous?.total || 0)
  function download(){
    const lines = ['PrepMate weekly summary',new Date(week.start).toLocaleString()+' – '+new Date(week.end).toLocaleString(),
      ...Object.entries(labels).map(([key,label])=>label+' — '+(week[key]??0)),
      'Total tracked activities — '+week.total,
      previous ? 'Previous seven days — '+previous.total : '',
      limited ? 'Limited to the latest 5,000 events.' : '',
      'Suggested next step — '+nextStep,
      'Activity counts show practice, not mastery.']
    downloadText(lines.join('\n'),'prepmate-week-'+week.end.slice(0,10)+'.txt')
  }
  return <section className={card}>
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <h2 className="font-semibold text-lg">Weekly summary</h2>
      <button className="text-indigo-700 text-sm font-medium underline" onClick={download}>Download summary</button>
    </div>
    <div className="grid grid-cols-8 gap-1 sm:gap-2">
      {weeks.map((w,i)=><button key={w.end} aria-pressed={selected===i} aria-label={range(w)+' · '+w.total+' activities'}
        onClick={()=>setSelected(i)} className="rounded-lg py-2 flex flex-col justify-end items-center gap-1 bg-stone-50 aria-pressed:bg-indigo-50 aria-pressed:ring-1 ring-indigo-400">
        <span className="text-xs font-semibold">{w.total}</span>
        <span className={'w-3/5 max-w-12 rounded-t-md '+(selected===i?'bg-indigo-600':'bg-indigo-200')} style={{height:Math.max(2,w.total/peak*80)+'px'}}/>
        <span className="text-xs text-gray-600">{i===7?'Now': '-'+(7-i)+'w'}</span>
      </button>)}
    </div>
    <p className="text-sm font-medium">{range(week)} · {week.total} {week.total===1?'activity':'activities'} {previous && <span className="font-normal text-gray-600">({change>0?'+':''}{change} vs previous week)</span>}</p>
    <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3">{Object.entries(labels).map(([key,label])=>
      <div key={key} className="border-l-2 border-teal-600 px-3"><dt className="text-gray-600 text-xs">{label}</dt><dd className="font-bold text-xl">{week[key]??0}</dd></div>)}</dl>
    <p className="rounded-xl bg-teal-50 text-teal-950 p-3 text-sm"><strong>Suggested next step · </strong>{nextStep}</p>
    <p className="text-xs text-gray-500">Select a bar for a rolling seven-day period. Only tracked, saved actions count. Quiz counts use the latest 100 Core sets. {limited && 'Showing the latest 5,000 actions.'}</p>
  </section>
}

function Fixes({list}){
  const [top,...rest]=list
  if(!top)return <section className={card}>
    <h2 className="text-lg font-semibold">Nothing stands out yet</h2>
    <p className="text-sm text-gray-600">Weak areas appear here after a few quizzes, a mock or an interview. One wrong answer is not a pattern.</p>
    <Link className={button+' inline-block'} to="/core">Start practising</Link>
  </section>
  return <>
    <section className="space-y-3 rounded-2xl border border-indigo-200 bg-linear-to-br from-indigo-100 to-indigo-50 p-5 sm:p-6">
      <p><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">{top.tag}</span></p>
      <div><h2 className="text-xl font-semibold tracking-tight">{top.name||top.title}</h2><p className="text-sm text-gray-600">{top.detail}</p></div>
      <Link className="block rounded-xl bg-indigo-700 px-5 py-3 text-center font-semibold text-white hover:bg-indigo-800 sm:inline-block sm:px-10" to={top.to}>{top.cta}</Link>
    </section>
    {!!rest.length&&<section className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-5 text-sm">{rest.map(item=><div key={item.key} className="flex items-center justify-between gap-3 py-4">
      <div className="min-w-0"><h2 className="font-semibold">{item.title}</h2><p className="text-gray-600">{item.detail}</p></div>
      <Link className="shrink-0 rounded-xl bg-indigo-50 px-4 py-2.5 font-semibold text-indigo-900 hover:bg-indigo-100" aria-label={item.short+' · '+item.title} to={item.to}>{item.short}</Link></div>)}</section>}
  </>
}

function Week({fixes}){
  const {quizzes,answers,correct}=fixes.week
  return <section className={card}><h2 className="font-semibold">Last seven days</h2>
    <dl className="grid grid-cols-3 gap-3">{[[quizzes,quizzes===1?'quiz done':'quizzes done'],[answers?Math.round(100*correct/answers)+'%':'—','quiz answers correct'],[fixes.fixed,'mistakes fixed so far']].map(([value,label])=>
      <div key={label} className="flex flex-col-reverse justify-end"><dt className="text-xs text-gray-600">{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}</dl>
  </section>
}

export default function ProgressPage(){
  const [data,setData]=useState(null)
  const [reload,setReload]=useState(0)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [details,setDetails]=useState(()=>['#suggestions','#history'].includes(window.location.hash))
  useEffect(()=>{
    let active=true
    requestJSON('/progress-insights').then(result=>{if(active){setData(result);setError('')}}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[reload])
  useEffect(()=>{
    if (data && window.location.hash==='#suggestions') document.getElementById('suggestions')?.scrollIntoView()
  },[data])
  async function add(task){
    setBusy(true);setError('');setNotice('')
    try{
      await requestJSON('/interviews/'+task.session_id+'/questions/'+task.number+'/practice',{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({selected:true})})
      setData(current=>({...current,suggestions:current.suggestions.filter(t=>t!==task)}))
      setNotice('Added to your interview practice tasks.')
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  const list=data?fixList(data):[]
  return <Layout><div className="max-w-3xl mx-auto space-y-5">
    <header><h1 className="font-bold text-2xl sm:text-3xl">Weak areas</h1>
      {!!list.length&&<p className="text-gray-600 mt-2 text-sm">{list.length===1?'One thing':['','','Two','Three'][list.length]+' things'} to fix{list.length>1&&', most useful first'}</p>}</header>
    {error && <p role="alert" className="text-red-700">{error} <button className="underline" onClick={()=>setReload(v=>v+1)}>Reload</button></p>}
    {!data && !error && <p role="status">Loading saved practice…</p>}
    {data && <>
      <Fixes list={list}/>
      {data.fixes && <Week fixes={data.fixes}/>}
      <details className="group space-y-4" open={details} onToggle={e=>{if(e.target===e.currentTarget)setDetails(e.currentTarget.open)}}>
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl border border-stone-200 bg-white p-5 font-semibold [&::-webkit-details-marker]:hidden">All scores and history<span aria-hidden="true" className="text-indigo-700 group-open:rotate-90">›</span></summary>
      <div className="space-y-5 pt-4">
      <Link className="block rounded-xl p-4 text-sm bg-teal-50 text-teal-900 font-semibold" to="/core?tab=history">Quiz history · Review answers and retry missed questions →</Link>
      {data.fixes && <Link className="block rounded-xl p-4 text-sm bg-teal-50 text-teal-900 font-semibold" to="/core?tab=mistakes">My mistakes · {data.fixes.open} repeated, {data.fixes.fixed} fixed →</Link>}
      {data.core_learning && <Link className="block rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950" to="/core?tab=plan">
        <strong>Topic mastery &amp; revision →</strong>
        <span className="block mt-1">{data.core_learning.seen} questions explored · {data.core_learning.due} due for review · {data.core_learning.repeated} missed more than once</span>
      </Link>}
      <section className={card}>
        <h2 className="font-semibold text-lg">Interview and speaking skills</h2>
        <p className="text-xs text-gray-600 leading-relaxed">Each row averages up to five recent sessions using the current rubric. Interview criteria use the latest assessed retry per answer. Below 70% in two or more sessions is flagged for practice. These are coaching estimates.</p>
        {!data.skills.length && <p className="text-sm">No detailed feedback yet. <Link className="text-indigo-700 underline" to="/interview?mode=quick">Start quick practice</Link></p>}
        {data.skills.map(skill=><div key={skill.source+skill.name} className="grid sm:grid-cols-[1fr_1fr] items-center gap-2 border-t border-gray-100 pt-3 text-sm">
          <div><p className="font-medium">{skill.name} · {skill.average}%</p>
            <p className="text-xs text-gray-600">{skill.source} · {skill.samples} session{skill.samples===1?'':'s'} {skill.below>=2 && <strong className="text-amber-800">· Below 70% in {skill.below}</strong>}</p></div>
          <div><div className="h-2 bg-gray-100 rounded-full"><div className={'rounded-full h-full '+(skill.below>=2?'bg-amber-500':'bg-teal-600')} style={{width:skill.average+'%'}}/></div>
            <p className="mt-1 text-xs text-gray-600">Oldest to latest · {skill.recent.join(' → ')}</p></div>
          {skill.tip && <p className="sm:col-span-2 text-sm text-gray-700 break-words">{skill.tip} <Link className="underline text-indigo-700" to="/communication">Practise aloud</Link></p>}
        </div>)}
      </section>
      <section id="suggestions" className={card}>
        <div className="flex justify-between flex-wrap gap-2"><h2 className="font-semibold text-lg">Suggested plan changes</h2>
          <Link to="/roadmap" className="text-sm font-medium text-indigo-700">Open preparation plan →</Link></div>
        <p className="text-sm text-gray-600">Choose a task from a weaker answer. Added tasks appear alongside your weekly plan. Existing tasks stay unchanged.</p>
        {notice && <p role="status" className="text-teal-800">{notice}</p>}
        {!data.suggestions.length && <p className="text-sm">No outstanding interview suggestions. <Link to="/communication" className="text-indigo-700 underline">Practise speaking</Link></p>}
        {data.suggestions.map(task=><article key={task.session_id+':'+task.number} className="border-t border-gray-100 pt-4 space-y-2 text-sm break-words">
          <p className="text-indigo-700">{task.focus} · {task.percent}% on this answer</p>
          <h3 className="font-semibold">{task.title}</h3><p>{task.instructions}</p>
          <p className="text-gray-600">Check your work · {task.criteria}</p>
          <div className="flex flex-wrap items-center gap-4"><button className={button} disabled={busy} onClick={()=>add(task)}>Add to plan</button>
            <Link className="underline" to={'/interview?session='+task.session_id+'#question-'+task.number}>Review answer</Link></div>
        </article>)}
      </section>
      <Weekly weeks={data.weeks} limited={data.limited}/>
      {data.core_learning && <Link className="block rounded-xl p-4 text-sm font-semibold bg-teal-950 text-white" to="/core?tab=mocks">Compare timed mock scores and review missed questions</Link>}
      <div className="grid lg:grid-cols-2 gap-4"><Trend title="Interview scores" items={data.scores.interview}/><Trend title="Speaking scores" items={data.scores.speaking}/></div>
      <p className="text-xs text-gray-500">Insights review the latest 30 completed sessions of each type. Score charts show up to 10 compatible reports.</p>
      </div></details>
    </>}
  </div></Layout>
}
