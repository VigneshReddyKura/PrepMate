import {useCallback,useEffect,useRef,useState} from 'react'
import {formatSavedDateTime} from '../dates'
import {Link} from 'react-router-dom'
import Prompt,{Context} from './Prompt'
import {ask} from '../prompt'
import QuestionReview from './QuestionReview'
import {Answers} from './Quiz'
import Pace from './Pace'
import {savedSpent,timedOptions,useSpent} from '../useSpent'

const card='bg-white p-5 rounded-2xl border border-stone-200 space-y-4'
const button='rounded-xl px-4 py-3 font-semibold disabled:opacity-50 '
const primary=button+'bg-teal-800 text-white'
const secondary=button+'bg-indigo-50 text-indigo-900'
const field='block w-full min-w-0 rounded-lg p-2.5 border border-stone-300 bg-white mt-1 text-base'
const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const percent=(n,total)=>total?Math.round(100*n/total)+'%':'—'
const kind=row=>row.mode==='section'?row.sections[0].label:'Full mock'
const sameTest=row=>other=>other.track===row.track&&other.mode===row.mode&&(row.mode==='full'||other.sections[0].key===row.sections[0].key)

export const GENERAL='general-full'
const short=name=>name.replace(/-style$/,'')
function lastScore(rows,key){
  for(const row of rows){
    const found=row.sections?.find(s=>s.key===key&&Number.isFinite(s.score))
    if(found)return found.score+' of '+found.count
  }
}

// Choosing a test and starting it fits on the first phone screen. Everything else opens on tap.
export function CompanyPicker({mocks,busy,send,track,setTrack,part}){
  const companies=mocks.companies
  const [section,setSection]=useState(()=>companies[track].sections.some(s=>s.key===part)?part:'')
  const company=companies[track]
  const only=company.sections.find(s=>s.key===section)
  const rows=mocks.history.filter(r=>r.track===track)
  const choice=(key,name)=><button key={key} disabled={busy} aria-pressed={key===track} aria-label={companies[key].name} onClick={()=>{setTrack(key);setSection('')}}
    className={'flex-auto rounded-xl border px-2 py-2.5 font-semibold '+(key===track?'border-teal-800 bg-teal-800 text-white':'border-stone-300 bg-white hover:bg-stone-50')}>{name}</button>
  const styles=Object.keys(companies).filter(key=>key!==GENERAL)
  const general=track===GENERAL
  const option=(key,name,detail,minutes,score)=><label key={key} className={'flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 '+(key===section?'border-teal-800 bg-teal-50 ring-1 ring-teal-800':'border-stone-300 bg-white hover:bg-stone-50')}>
    <input type="radio" name="mock-part" className="size-4 shrink-0 accent-teal-800" disabled={busy} checked={key===section} onChange={()=>setSection(key)}/>
    <span className="min-w-0 flex-1"><strong className="block">{name}</strong><span className="text-xs text-gray-600">{detail}{score&&' · Last score '+score}</span></span>
    <span className="shrink-0 font-semibold">{minutes} min</span></label>
  return <section className="space-y-3">
    <h2 className="sr-only">Full mocks</h2>
    {companies[GENERAL]&&<div className="flex">{choice(GENERAL,'General placement mock')}</div>}
    {companies[GENERAL]&&<p id="company-styles" className="text-gray-600">Or prepare for a specific company</p>}
    <div role="group" aria-label="Company style" className="flex flex-wrap gap-2">{styles.map(key=>choice(key,short(companies[key].name)))}</div>
    <fieldset className="min-w-0 space-y-2"><legend className="sr-only">What do you want to take?</legend>
      {option('','Full mock',company.sections.length+' sections · '+company.count+' questions',company.minutes)}
      {company.sections.map(s=>option(s.key,s.label,s.count+' questions',s.minutes,lastScore(rows,s.key)))}
    </fieldset>
    <button className={primary+' w-full text-base'} disabled={busy} onClick={()=>send('/start/'+track+(section?'?section='+section:''),{method:'POST'})}>Start {only?only.label:'full mock'} · {(only||company).minutes} min</button>
    <details className="text-gray-600">
      <summary className="cursor-pointer text-center">{general?'Covers what many placement tests share':company.name+' practice, not made by '+short(company.name)} · <span className="underline">{general?'Rules':'Rules and sources'}</span></summary>
      <div className="mt-3 space-y-2 rounded-xl border border-stone-200 bg-white p-4">
        <p>Each section has its own clock and cannot be reopened. The clock keeps running if you leave, and saved answers are kept.</p>
        <p>One point per correct answer, with no negative marking.</p>
        {general?<p>{company.note} The questions are our own.</p>:<p>Based on reported patterns, checked {new Date(company.checked+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'medium'})}. {company.note} PrepMate is not affiliated with any employer, and the questions are our own. Always follow the instructions for your own drive.</p>}
      </div>
    </details>
  </section>
}

export function CompanyResults({mocks,busy,send,track}){
  const company=mocks.companies[track]
  const rows=mocks.history.filter(r=>r.track===track)
  const row=r=><button key={r.id} disabled={busy} className="block w-full space-y-1 border-t border-stone-100 py-3 text-left text-indigo-900" onClick={()=>send('/'+r.id)}>
    <strong className="block">{kind(r)} · {r.score}/{r.total} · Review →</strong>
    <span className="block text-xs text-gray-600">{formatSavedDateTime(r.completed)} · {r.answered} answered · {time(r.elapsed)}</span>
  </button>
  return <>
    {mocks.timing&&<Link className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 hover:text-indigo-700" to={'/company?track='+track}><span><strong className="block">Your {company.name} readiness</strong><span className="text-gray-600">Scores by section and what to do next</span></span><span aria-hidden="true">›</span></Link>}
    {!!rows.length&&<section className={card}>
      <h2 className="text-lg font-semibold">{company.name} · Your results</h2>
      <div>{rows.slice(0,3).map(row)}
        {rows.length>3&&<details><summary className="cursor-pointer border-t border-stone-100 py-3 font-semibold text-indigo-800">{rows.length-3} older {rows.length===4?'result':'results'}</summary>{rows.slice(3).map(row)}</details>}</div>
      <p className="text-xs text-gray-600">The latest {mocks.limit} mocks of all kinds are kept.</p>
    </section>}
  </>
}

const markKey=id=>'mock-marked-'+id
function savedMarks(id){
  try{const value=JSON.parse(sessionStorage.getItem(markKey(id)));return Array.isArray(value)?value:[]}catch{return []}
}

// Mounted once per section, so moving on resets the question position.
export function CompanySession({active,name,bank,busy,send,error,skew,timing}){
  const section=active.sections[active.current]
  const start=active.sections.slice(0,active.current).reduce((n,s)=>n+s.count,0)
  const choices=active.choices.slice(start,start+(section?.count||0))
  const [index,setIndex]=useState(()=>Math.max(0,choices.indexOf(null)))
  const [pending,setPending]=useState(null)
  const [confirm,setConfirm]=useState('')
  const [marked,setMarked]=useState(()=>savedMarks(active.id))
  const [now,setNow]=useState(()=>Date.now())
  const heading=useRef(null)
  const [seed]=useState(()=>savedSpent(active.id))
  const settle=useSpent(start+index,seed)
  const request=useCallback((method,body)=>timing?timedOptions(active.id,settle(),method,body):body?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{method},[active.id,settle,timing])
  const left=section?Math.max(0,Math.ceil((Date.parse(section.deadline)+skew-now)/1000)):0
  const last=active.current>=active.sections.length-1
  const following=active.sections[active.current+1]
  const expire=last?'/'+active.id+'/finish':''
  useEffect(()=>{
    const interval=setInterval(()=>setNow(Date.now()),500)
    return ()=>clearInterval(interval)
  },[])
  useEffect(()=>{
    if(left||busy||error)return
    // Building the request also keeps the times for the next section.
    const id=setTimeout(()=>{const options=request('POST');send(expire,expire?options:undefined)},0)
    return ()=>clearTimeout(id)
  },[left,busy,error,expire,send,request])
  if(!section||!left)return <section className={card}>
    <h2 className="font-semibold text-lg">{name}{section?' · '+section.label:''}</h2>
    <p role="status">Time is up. {last?'Your saved answers are being scored.':'Opening the next section.'}</p>
    <button className={primary} disabled={busy} onClick={()=>send(expire,expire?request('POST'):undefined)}>{last?'Get final result':'Continue'}</button>
  </section>
  const position=start+index
  const q=bank[active.questions[position]]
  const selected=pending?.position===position?pending.choice:choices[index]
  const answered=choices.filter(c=>c!==null).length
  const flagged=marked.includes(q.id)
  function go(i){
    setIndex(i)
    setConfirm('')
    // Bring the new question to the top, and tell screen readers where they are.
    heading.current?.focus({preventScroll:true})
    heading.current?.closest('section').scrollIntoView?.({block:'start'})
  }
  function mark(){
    const next=flagged?marked.filter(id=>id!==q.id):[...marked,q.id]
    setMarked(next)
    try{sessionStorage.setItem(markKey(active.id),JSON.stringify(next))}catch{/* Marks are only a convenience. */}
  }
  function choose(choice){
    setConfirm('')
    setPending({position,choice})
    send('/'+active.id+'/answer',request('PUT',{index:position,choice})).finally(()=>setPending(null))
  }
  return <section className={card}>
    <div className="sticky top-0 z-10 -mx-5 -mt-5 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-stone-200 bg-white px-5 py-3">
      <div><h2 className="font-semibold text-lg">{section.label}</h2><p className="text-xs text-gray-600">{name}{active.sections.length>1?' · Section '+(active.current+1)+' of '+active.sections.length:''}</p></div>
      <strong role="timer" aria-label="Time left in this section" className={'font-mono text-2xl '+(left<=60?'text-red-700':'text-teal-900')}>{time(left)}</strong>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-semibold outline-none" tabIndex={-1} ref={heading}>Question {index+1} of {section.count}</p>
      <button className="py-2 text-indigo-800 underline" aria-pressed={flagged} onClick={mark}>{flagged?'Marked for review':'Mark for review'}</button>
    </div>
    <Context question={q} id="mock-context"/>
    <fieldset disabled={busy} className="min-w-0 space-y-2">
      <legend className="mb-3 whitespace-pre-wrap text-base font-semibold">{ask(q)}</legend>
      <div className="pm"><Answers question={q} name="company-mock" value={selected} busy={busy} choose={choose}/></div>
    </fieldset>
    <div className="flex flex-wrap gap-2">
      <button className={secondary} disabled={index===0} onClick={()=>go(index-1)}>Previous</button>
      {index<section.count-1&&<button className={primary} onClick={()=>go(index+1)}>Next question</button>}
      <button className="p-2 text-indigo-800 underline" onClick={()=>setConfirm(confirm==='section'?'':'section')}>{last?'Submit mock':'Finish section'}</button>
    </div>
    <p role="status" className="text-gray-600">{busy?'Saving…':answered+' of '+section.count+' answers saved'}</p>
    {confirm==='section'&&<div className="space-y-2 rounded-xl bg-amber-50 p-4 text-amber-950">
      <p>{section.count-answered} unanswered. {last?'Submitted answers are final.':'You cannot come back to this section. '+following.label+' starts straight away, and your spare time is not carried over.'}</p>
      <button className={primary} disabled={busy} onClick={()=>send('/'+active.id+'/sections/'+active.current+'/finish',request('POST'))}>{last?'Submit now':'Start '+following.label}</button></div>}
    <div className="flex flex-wrap gap-2" role="group" aria-label="Questions in this section">{choices.map((choice,i)=>{
      const flag=marked.includes(active.questions[start+i])
      return <button key={i} aria-current={index===i?'step':undefined} aria-label={'Question '+(i+1)+(choice===null?', unanswered':', saved')+(flag?', marked':'')}
        className={'relative size-10 rounded-lg '+(index===i?'ring-2 ring-indigo-700 ':'')+(choice===null?'bg-stone-100':'bg-teal-800 text-white')} onClick={()=>go(i)}>{i+1}
        {flag&&<span aria-hidden="true" className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-amber-500"/>}</button>})}</div>
    {!last&&<div className="border-t border-stone-100 pt-3">
      <button className="text-xs text-gray-600 underline" onClick={()=>setConfirm(confirm==='all'?'':'all')}>{confirm==='all'?'Keep working':'End the whole mock'}</button>
      {confirm==='all'&&<div className="mt-2 space-y-2"><p>The remaining sections will count as skipped.</p>
        <button className={secondary} disabled={busy} onClick={()=>send('/'+active.id+'/finish',request('POST'))}>End mock and see report</button></div>}
    </div>}
  </section>
}

export function CompanyReport({row,mocks,bank,topics,start,close}){
  const [section,setSection]=useState('')
  const [all,setAll]=useState(false)
  const ranges=Object.fromEntries(row.sections.map((s,i)=>{
    const from=row.sections.slice(0,i).reduce((n,x)=>n+x.count,0)
    return [s.key,[from,from+s.count]]
  }))
  const total=row.questions.length
  const items=row.questions.map((id,i)=>({id,i,q:bank[id],choice:row.choices[i],solution:row.solutions[i],right:row.choices[i]===row.solutions[i].answer}))
  const missed=items.filter(x=>!x.right)
  const wrong=missed.filter(x=>x.choice!==null)
  const byTopic={}
  for(const x of items){
    const entry=byTopic[x.q.topic]??={right:0,total:0,skipped:0}
    entry.total++
    entry.right+=x.right
    entry.skipped+=x.choice===null
  }
  // Lowest accuracy first. Topics with only skipped answers come last, as they may just have run out of time.
  const accuracy=t=>t.total===t.skipped?1:t.right/(t.total-t.skipped)
  const weak=Object.entries(byTopic).filter(([,t])=>t.right<t.total).sort(([,a],[,b])=>accuracy(a)-accuracy(b)||b.total-b.skipped-a.total+a.skipped||b.total-a.total).slice(0,5)
  const older=mocks.history.slice(mocks.history.findIndex(r=>r.id===row.id)+1).find(sameTest(row))
  const range=ranges[section]||[0,total]
  const shown=items.filter(x=>x.i>=range[0]&&x.i<range[1]&&(all||!x.right))
  // Wrong answers first: a skipped question may only have been out of time.
  const retry=[...wrong,...missed.filter(x=>x.choice===null)].slice(0,10).map(x=>x.id)
  return <section className="space-y-4">
    <div className={card}>
      <button className="text-indigo-800 underline" onClick={close}>Back to mocks</button>
      <h2 className="text-xl font-semibold">{mocks.companies[row.track]?.name||'Full mock'} · {kind(row)} report</h2>
      <p className="text-4xl font-bold text-teal-800">{row.score}/{total}</p>
      <p>{row.expired?'Time expired':'Submitted'} · {percent(row.score,row.answered)} accuracy · {row.answered} answered · {total-row.answered} skipped · {time(row.elapsed)} used</p>
      {older&&<p className="font-semibold">Previous attempt · {older.score}/{older.total}. This attempt · {row.score}/{total}.</p>}
      <p className="text-xs text-gray-600">This is a practice score. Employers do not publish their cut-offs, so it cannot predict selection.</p>
      {mocks.timing&&<Link className="block font-semibold text-indigo-800 underline" to={'/company?track='+row.track}>See what to do next</Link>}
      <div className="overflow-x-auto [overflow-wrap:normal]"><table className="w-full text-left">
        <caption className="sr-only">Results by section</caption>
        <thead className="text-xs text-gray-600"><tr>{['Section','Score','Accuracy','Time'].map(h=><th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{row.sections.map(s=><tr key={s.key} className="border-t border-stone-100"><th scope="row" className="py-2 pr-3 font-semibold">{s.label}</th>
          <td className="pr-3">{s.score}/{s.count}</td><td className="pr-3">{percent(s.score,s.answered)}</td><td>{time(s.elapsed)} / {time(s.seconds)}</td></tr>)}</tbody>
      </table></div>
    </div>
    <Pace row={row}/>
    {!!missed.length&&<div className={card}>
      <h3 className="text-lg font-semibold">Work on these next</h3>
      <ul className="divide-y divide-stone-100">{weak.map(([id,t])=><li key={id} className="flex justify-between gap-3 py-2"><span>{topics[id]}</span><strong className="shrink-0">{t.right} of {t.total} correct{t.skipped?' · '+t.skipped+' skipped':''}</strong></li>)}</ul>
      {!!wrong.length&&<p>{wrong.length} wrong {wrong.length===1?'answer is':'answers are'} now due in your learning plan. Skipped questions are not added.</p>}
      {start?<button className={primary} onClick={()=>start(retry)}>Practise {retry.length} missed {retry.length===1?'question':'questions'}</button>:<p>Finish or discard your paused practice quiz to start a retry.</p>}
    </div>}
    <div className={card}>
      <h3 className="text-lg font-semibold">Review answers</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {row.sections.length>1&&<label className="font-medium">Section<select className={field} value={section} onChange={e=>setSection(e.target.value)}><option value="">All sections</option>{row.sections.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
        <label className="font-medium">Show<select className={field} value={all?'all':'missed'} onChange={e=>setAll(e.target.value==='all')}><option value="missed">Missed and skipped</option><option value="all">All questions</option></select></label>
      </div>
      <p role="status">{shown.length} {shown.length===1?'question':'questions'}</p>
    </div>
    {shown.map(({id,i,q,choice,solution,right})=><article className={card} key={id}>
      <p className={'font-semibold '+(right?'text-teal-800':'text-amber-800')}>{choice===null?'Skipped':right?'Correct':'Incorrect'} · {topics[q.topic]} · {q.concept}</p>
      <Prompt question={q} number={i+1}/>
      {choice!==null&&!right&&<p>Your choice · {q.options[choice]}</p>}
      <p className="font-semibold text-teal-900">Answer · {q.options[solution.answer]}</p>
      <p>{solution.explanation}</p>
      <QuestionReview question={q} solution={solution} choice={choice}/>
    </article>)}
  </section>
}
