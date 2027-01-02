import QuestionReview from './QuestionReview'
import {Answers} from './Quiz'
import Pace from './Pace'
import CodingRound from './CodingRound'
import {savedSpent,timedOptions,useSpent} from '../useSpent'
import Prompt,{Context} from './Prompt'
import {ask} from '../prompt'
import {GENERAL,CompanyPicker,CompanyReport,CompanyResults,CompanySession} from './CompanyMock'
import {useCallback, useEffect, useState} from 'react'
import {requestJSON} from '../api'
import {formatSavedDateTime} from '../dates'

const card='bg-white p-5 rounded-2xl border border-stone-200 space-y-4'
const button='rounded-xl px-4 py-3 font-semibold disabled:opacity-50 '
const primary=button+'bg-teal-800 text-white'
const secondary=button+'bg-indigo-50 text-indigo-900'
const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')

function Comparison({rows}){
  const [latest,previous]=rows
  if(!previous)return <p>{latest?'One score saved. Repeat this track to compare.':'Your first score will set a baseline for this track.'}</p>
  const diff=(latest.score-previous.score)*10
  return <div className="space-y-2">
    <p className="font-semibold">{diff>0?'+':''}{diff} percentage points since the previous mock on this track</p>
    <p>Score {previous.score}/10 → {latest.score}/10 · Time {time(previous.elapsed)} → {time(latest.elapsed)}</p>
    <p className="text-xs">Different questions, same topic mix. Compare completion as well as speed.</p>
  </div>
}

function Report({row, mocks, bank, topics, start, close}){
  const missed=row.questions.filter((key,i)=>row.choices[i]!==row.solutions[i].answer)
  const history=mocks.history.slice(mocks.history.findIndex(r=>r.id===row.id)).filter(r=>r.track===row.track)
  const track=mocks.tracks[row.track]
  const counts=track.topics.map(id=>[id,row.questions.filter(k=>bank[k].topic===id && !missed.includes(k)).length])
  counts.sort((a,b)=>a[1]-b[1])
  return <section className="space-y-4">
    <div className={card}>
      <button className="text-indigo-800 underline" onClick={close}>Back to mocks</button>
      <h2 className="text-xl font-semibold">{track.name} · Mock report</h2>
      <p className="font-bold text-4xl text-teal-800">{row.score}/10</p>
      <p>{row.expired?'Time expired':'Submitted'} · {time(row.elapsed)} used · {row.answered} answered · {10-row.answered} skipped</p>
      <Comparison rows={history}/>
      <ul className="divide-y divide-stone-100">
        {counts.map(([id,n])=><li key={id} className="flex justify-between py-2"><span>{topics[id]}</span><strong>{n}/2</strong></li>)}
      </ul>
      {!!missed.length && <p>Review {topics[counts[0][0]]} first. Retry questions as a regular quiz to update your learning plan.</p>}
      {!!missed.length && (start?<button className={primary} onClick={()=>start(missed)}>Retry missed and skipped ({missed.length})</button>:
        <p>Finish or discard your paused practice quiz to start a retry.</p>)}
    </div>
    <Pace row={row}/>
    {row.questions.map((key,i)=>{
      const q=bank[key], choice=row.choices[i], solution=row.solutions[i]
      return <article className={card} key={key}>
        <Prompt question={q} number={i+1} as="p" className="font-semibold"/>
        <p>{choice===null?'Skipped':(choice===solution.answer?'Correct':'Incorrect')+' · Your choice · '+q.options[choice]}</p>
        <p className="text-teal-900 font-semibold">Answer · {q.options[solution.answer]}</p>
        <p>{solution.explanation}</p>
        <QuestionReview question={q} solution={solution} choice={choice}/>
      </article>
    })}
  </section>
}

function Session({active, bank, name, busy, send, error, until, timing}){
  const [index,setIndex]=useState(()=>Math.max(0,active.choices.indexOf(null)))
  const [confirm,setConfirm]=useState(false)
  const [pending,setPending]=useState(null)
  const selected=pending??active.choices[index]
  const [now,setNow]=useState(()=>Date.now())
  const left=Math.max(0,Math.ceil((until-now)/1000))
  const count=active.choices.filter(c=>c!==null).length
  const q=bank[active.questions[index]]
  const [seed]=useState(()=>savedSpent(active.id))
  const settle=useSpent(index,seed)
  const request=useCallback((method,body)=>timing?timedOptions(active.id,settle(),method,body):body?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{method},[active.id,settle,timing])
  const finish=()=>send('/'+active.id+'/finish',request('POST'))
  useEffect(()=>{
    const interval=setInterval(()=>setNow(Date.now()),500)
    return ()=>clearInterval(interval)
  },[])
  useEffect(()=>{
    if(left || busy || error)return
    const id=setTimeout(()=>send('/'+active.id+'/finish',request('POST')),0)
    return ()=>clearTimeout(id)
  },[left,busy,error,active.id,send,request])
  function go(i){
    setIndex(i)
    setConfirm(false)
  }
  return <section className={card}>
    <div className="flex justify-between flex-wrap gap-2 items-center">
      <h2 className="font-semibold text-lg">{name} · {index+1} of 10</h2>
      <strong role="timer" className={'font-mono text-2xl '+(left<=60?'text-red-700':'text-teal-900')}>{time(left)}</strong>
    </div>
    <p role="status">{busy?'Saving…':count+' of 10 answers saved'} · {left?'The clock continues if you leave.':'Time expired.'}</p>
    {!left ? <button className={primary} disabled={busy} onClick={finish}>Get final result</button> : <>
      <Context question={q}/>
      <fieldset disabled={busy} className="min-w-0 space-y-2">
        <legend className="text-base font-semibold mb-3 whitespace-pre-wrap">{ask(q)}</legend>
        <div className="pm"><Answers question={q} name="mock" value={selected} busy={busy} choose={i=>{
            setConfirm(false)
            setPending(i)
            send('/'+active.id+'/answer',request('PUT',{index,choice:i})).finally(()=>setPending(null))
          }}/></div>
      </fieldset>
      <div className="flex gap-2 flex-wrap">{active.choices.map((choice,i)=><button key={i} disabled={busy}
        aria-current={index===i?'step':undefined} aria-label={'Question '+(i+1)+(choice===null?', unanswered':', saved')}
        className={'rounded-lg size-10 '+(index===i?'ring-2 ring-indigo-700 ':'')+(choice===null?'bg-stone-100':'bg-teal-800 text-white')}
        onClick={()=>go(i)}>{i+1}</button>)}</div>
      <div className="flex gap-2 flex-wrap">
        <button className={secondary} disabled={busy||index===0} onClick={()=>go(index-1)}>Previous</button>
        {index<9 && <button className={primary} disabled={busy} onClick={()=>go(index+1)}>Next question</button>}
        <button className="p-2 underline text-indigo-800" disabled={busy} onClick={()=>setConfirm(!confirm)}>{confirm?'Keep working':'Finish mock'}</button>
      </div>
      {confirm && <div className="space-y-2"><p>{10-count} unanswered. Submitted answers are final.</p>
        <button disabled={busy} className={primary} onClick={finish}>Submit mock</button></div>}
    </>}
  </section>
}

export default function TimedMocks({round='',setRound,setCodeActive,part,preferred,bank,topics,start,busy,setBusy,setMockActive,refresh}){
  const [mocks,setMocks]=useState(null)
  // Difference between this device's clock and the server's.
  const [skew,setSkew]=useState(0)
  const [track,setTrack]=useState('general')
  const [report,setReport]=useState(null)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [notice,setNotice]=useState('')
  const [coding,setCoding]=useState(false)
  const [chosen,setChosen]=useState(null)
  // Opening another view drops the track from the address. That must not reload the mocks.
  const [first]=useState(preferred)

  useEffect(()=>{
    let live=true
    requestJSON('/core/mocks').then(({mocks:m})=>{
      if(!live)return
      setTrack([m.active?.track,first,...m.history.map(r=>r.track)].find(key=>Object.hasOwn(m.tracks,key))||'general')
      setMockActive(m.active)
      setMocks(m)
      setSkew(Date.now()-Date.parse(m.now))
    }).catch(e=>{if(live)setError(e.message)})
    return ()=>{live=false}
  },[retry,setMockActive,first])

  async function send(path,options){
    if(busy)return
    setBusy(true)
    setError('')
    setNotice('')
    try{
      const {mocks:m,result,late}=await requestJSON('/core/mocks'+path,options)
      if(late)setNotice('That section had already closed, so the last answer was not saved.')
      setMocks(m)
      setMockActive(m.active)
      setSkew(Date.now()-Date.parse(m.now))
      if(m.active&&Object.hasOwn(m.tracks,m.active.track))setTrack(m.active.track)
      if(result){
        setReport(result)
        // A finished mock changes what is due and which mistakes repeat.
        if(options)refresh?.()
        if(Object.hasOwn(m.tracks,result.track))setTrack(result.track)
        else if(Object.hasOwn(m.companies||{},result.track))setChosen(result.track)
      }
      if(result||path.startsWith('/start')||path.includes('/sections/'))document.getElementById('core-title')?.focus()
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  if(!mocks)return error?<p role="alert">{error} <button className={secondary} onClick={()=>{setError('');setRetry(n=>n+1)}}>Try again</button></p>:<p role="status">Loading timed mocks…</p>
  const companies=mocks.companies
  const company=companies&&[chosen,preferred,GENERAL,...mocks.history.map(r=>r.track)].find(key=>key&&Object.hasOwn(companies,key))||Object.keys(companies||{})[0]
  // Links such as ?track=general open the quick mixes directly.
  const view=!companies?'quick':['quick','coding'].includes(round)?round:Object.hasOwn(mocks.tracks,preferred)?'quick':''
  function go(next){setRound(next);document.getElementById('core-title')?.focus()}
  const current=mocks.tracks[track]
  const rows=mocks.history.filter(r=>r.track===track)
  const list=current.topics.map(key=>topics[key])
  return <>
    {error && <p role="alert" className="text-red-800">{error} Check the saved answers before continuing. Reload to sync.</p>}
    {notice && <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-950">{notice}</p>}
    {report?.sections?<CompanyReport key={report.id} {...{mocks,bank,topics,start}} row={report} close={()=>setReport(null)}/>:
      report?<Report {...{mocks,bank,topics,start}} row={report} close={()=>setReport(null)}/>:
      mocks.active?.sections?<CompanySession key={mocks.active.id+mocks.active.current} active={mocks.active} name={mocks.companies[mocks.active.track].name} {...{bank,busy,error,send,skew}} timing={mocks.timing}/>:
      mocks.active?<Session key={mocks.active.id} active={mocks.active} name={mocks.tracks[mocks.active.track].name} {...{bank,busy,error,send}} timing={mocks.timing} until={Date.parse(mocks.active.deadline)+skew}/>:
      <>
        {!coding && view && companies && <button className="font-semibold text-indigo-800 underline" disabled={busy} onClick={()=>go('')}>‹ Back to mocks</button>}
        {!coding && !view && <CompanyPicker {...{mocks,busy,send}} track={company} setTrack={setChosen} part={company===preferred?part:''}/>}
        {mocks.timing && <CodingRound {...{busy,setBusy,setCodeActive}} setOpen={setCoding} view={view} show={()=>go('coding')}/>}
        {!coding && !view && <button disabled={busy} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left hover:text-indigo-700" onClick={()=>go('quick')}>
          <span><strong className="block">Quick mix</strong><span className="text-gray-600">10 questions on one track</span></span><span className="shrink-0">{mocks.duration/60} min ›</span></button>}
        {!coding && !view && <CompanyResults {...{mocks,busy,send}} track={company}/>}
        {!coding && view==='quick' && <><section className="rounded-2xl bg-teal-950 text-white space-y-4 p-5 sm:p-6">
          <h2 className="text-xl font-semibold">{mocks.companies?'Quick 10-minute mixes':'Timed placement mocks'}</h2>
          <label className="block">Practice track
            <select className="block mt-2 p-3 rounded-xl bg-white text-teal-950 text-base w-full" disabled={busy} value={track} onChange={e=>setTrack(e.target.value)}>
              {Object.entries(mocks.tracks).map(([key,t])=><option value={key} key={key}>{t.name}</option>)}
            </select>
          </label>
          <p className="font-semibold">10 questions · {mocks.duration/60} minutes · 2 per topic</p>
          <p>{list.join(' · ')}</p>
          <p className="text-teal-100">PrepMate creates these practice mixes independently. Employers do not endorse them or provide the questions.</p>
          <p>One point per correct answer. Skips score zero. The clock keeps running across reloads. Only answers saved on the server before time runs out count.</p>
          <button disabled={busy} className={button+'bg-white text-teal-950'} onClick={()=>send('/start/'+track,{method:'POST'})}>Start timed mock</button>
        </section>
        <section className={card}>
          <h2 className="text-lg font-semibold">{current.name} · Score history</h2>
          <Comparison rows={rows}/>
          <p className="text-xs text-gray-600">Latest {mocks.limit} mocks across all tracks. Select another track to see its scores. Timed scores stay separate from regular practice.</p>
          {rows.map(r=><button key={r.id} disabled={busy} className="block w-full space-y-2 text-left py-2 text-indigo-900" onClick={()=>send('/'+r.id)}>
            <span className="block">{formatSavedDateTime(r.completed)} · {r.answered} answered · {time(r.elapsed)}</span>
            <progress max={10} value={r.score} className="block w-full h-2 accent-teal-700" aria-label="Mock score"/>
            <strong>{r.score}/10 · Review answers →</strong>
          </button>)}
        </section></>}
      </>}
  </>
}
