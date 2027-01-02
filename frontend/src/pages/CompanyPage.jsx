import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import Layout from '../components/Layout'
import {requestJSON} from '../api'
import {formatSavedDateTime} from '../dates'

const card='rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4'
const link='text-indigo-800 underline'
const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const mock=(track,section)=>'/core?tab=mocks&track='+track+(section?'&section='+section:'')
const target=(track,next)=>next.kind==='mistake'?'/core?tab=mistakes&mistake='+next.mistake:next.kind==='topic'?'/core?topic='+next.topic:mock(track,next.section)
const actions={section:'Open this section',mistake:'Open the fix',topic:'Practise this topic',full:'Open the full mock'}

function Section({s,track,topics}){
  const pace=s.latest?.pace
  return <li className="space-y-3 py-5 first:pt-0 last:pb-0">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 className="text-lg font-semibold">{s.label}</h3><span className="text-xs text-gray-600">{s.count} questions · {s.minutes} min</span></div>
    {s.latest?<>
      <div className="space-y-1">
        <p><strong className="text-2xl text-teal-800">{s.average}%</strong> correct{s.attempts>1?' across your last '+Math.min(3,s.attempts)+' timed attempts':' in one timed attempt'}</p>
        <div className="h-2 overflow-hidden rounded bg-teal-100" aria-hidden="true"><div className="h-full rounded-r bg-teal-700" style={{width:s.average+'%'}}/></div>
      </div>
      <p>Latest · {s.latest.score} of {s.latest.count}{s.previous?', before that '+s.previous.score+' of '+s.previous.count:''} · {formatSavedDateTime(s.latest.completed)}{s.stale?' · More than 30 days old':''}</p>
      <p>Pace · {time(s.latest.elapsed)} of {time(s.latest.seconds)} used{pace?', about '+time(pace.average)+' a question with '+time(pace.allowed)+' available':''}. {s.latest.count-s.latest.answered?s.latest.count-s.latest.answered+' left unanswered.':'Every question answered.'}</p>
      {s.pace_advice.map(text=><p key={text} className="rounded-xl bg-amber-50 p-3 text-amber-950">{text}</p>)}
    </>:<p>No timed result yet. <Link className={link} to={mock(track,s.key)}>Take this section</Link></p>}
    {!!s.mistakes.length&&<div><p className="font-semibold">Mistakes still open</p><ul className="list-disc pl-5">{s.mistakes.map(m=><li key={m.key}><Link className={link} to={'/core?tab=mistakes&mistake='+m.key}>{m.label}</Link>{m.status==='improving'?' · Improving':''}</li>)}</ul></div>}
    {!!s.weak.length&&<div><p className="font-semibold">Topics to work on</p><ul className="list-disc pl-5">{s.weak.map(w=><li key={w.topic}><Link className={link} to={'/core?topic='+w.topic}>{topics[w.topic]}</Link> · {w.right} of {w.total} correct</li>)}</ul></div>}
    {!!s.untried.length&&<details><summary className="cursor-pointer">{s.untried.length} of {s.topics} topics not practised yet</summary>
      <ul className="mt-2 list-disc pl-5">{s.untried.map(t=><li key={t}><Link className={link} to={'/core?topic='+t}>{topics[t]}</Link></li>)}</ul></details>}
  </li>
}

function Detail({r,topics}){
  return <>
    <section className="space-y-3 rounded-2xl bg-teal-950 p-5 text-white sm:p-6">
      <p className="text-teal-100">Do this next</p>
      <h2 className="text-xl font-semibold">{r.next.title}</h2>
      <p>{r.next.reason}</p>
      <Link className="inline-block rounded-xl bg-white px-4 py-3 font-semibold text-teal-950" to={target(r.track,r.next)}>{actions[r.next.kind]}</Link>
    </section>
    <section className={card}>
      <div><h2 className="text-xl font-semibold">{r.name} sections</h2>
        <p className="text-gray-600">{r.timed} of {r.sections.length} {r.sections.length===1?'section has':'sections have'} a timed result.</p></div>
      <ul className="divide-y divide-stone-200">{r.sections.map(s=><Section key={s.key} {...{s,topics}} track={r.track}/>)}</ul>
    </section>
    <div className="grid items-start gap-5 md:grid-cols-2">
      <section className={card}><h2 className="text-lg font-semibold">Full mocks</h2>
        {r.full.length?<ul className="divide-y divide-stone-100">{r.full.map(f=><li key={f.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{formatSavedDateTime(f.completed)}</span><strong>{f.score}/{f.total}</strong></li>)}</ul>:<p>You have not finished this full mock yet.</p>}
        <Link className={link} to={mock(r.track)}>Open this mock</Link></section>
      <section className={card}><h2 className="text-lg font-semibold">Coding round</h2>
        {r.coding?<p>Latest · <strong>{r.coding.marks}/{r.coding.total}</strong> · {r.coding.titles.join(' and ')} · {formatSavedDateTime(r.coding.completed)}</p>:<p>No coding round yet. Many drives include one.</p>}
        <p className="text-xs text-gray-600">PrepMate has one general Python round, the same for every company.</p>
        <Link className={link} to="/core?tab=mocks&round=coding">{r.coding?'Practise another round':'See the coding round'}</Link></section>
    </div>
    <p className="text-xs text-gray-600">This page shows your own practice. Employers do not publish their cut-offs, so no score here can predict selection. {r.track!=='general-full'&&<>Sections follow reported patterns, checked {new Date(r.checked+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'medium'})}.</>} {r.note} PrepMate is not affiliated with any employer.</p>
  </>
}

export default function CompanyPage(){
  const [params,setParams]=useSearchParams()
  // An older server has no general test, so the page falls back to the first company style.
  const [base,setBase]=useState('general-full')
  const asked=params.get('track')
  const track=asked||base
  const [data,setData]=useState(null)
  const [error,setError]=useState(null)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let live=true
    requestJSON('/core/readiness/'+encodeURIComponent(track)).then(d=>{if(live){setData(d);setError(null)}})
      .catch(e=>{if(!live)return;if(!asked&&track!=='tcs-full'&&e.message.startsWith('Unknown company'))setBase('tcs-full');else setError({track,message:e.message})})
    return ()=>{live=false}
  },[asked,track,retry])
  return <Layout><div className="mx-auto max-w-3xl space-y-5 text-sm leading-relaxed">
    <header><h1 className="text-3xl font-semibold">Placement readiness</h1>
      <p className="mt-2 text-gray-600">What your timed practice shows for each section, and what to do next.</p></header>
    {data&&<div role="group" aria-label="Test" className="flex flex-wrap gap-2">{Object.entries(data.companies).map(([key,name])=>
      <button key={key} aria-pressed={key===track} aria-label={name} onClick={()=>setParams({track:key},{replace:true})} className={'flex-auto rounded-xl border px-2 py-2.5 font-semibold '+(key===track?'border-teal-800 bg-teal-800 text-white':'border-stone-300 bg-white hover:bg-stone-50')}>{name.replace(/-style$/,'')}</button>)}</div>}
    {error?.track===track?<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error.message} <button className="underline" onClick={()=>{setError(null);setRetry(n=>n+1)}}>Try again</button>{asked&&<> or <button className="underline" onClick={()=>setParams({})}>open the general test</button></>}</p>:
      data?.readiness.track===track?<Detail key={track} r={data.readiness} topics={data.topics}/>:<p role="status">Loading your results…</p>}
  </div></Layout>
}
