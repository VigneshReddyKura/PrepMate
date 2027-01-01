import {useState} from 'react'

const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const kinds={right:['Correct','✓','#0d9488'],wrong:['Incorrect','✕','#d97706'],skipped:['Unanswered','–','#a8a29e']}

// One bar per question. The mark under each bar repeats what its colour says.
export function PaceBars({seconds,states,allowed,label}){
  const [active,setActive]=useState(null)
  const top=Math.max(allowed*1.2,...seconds)
  const used=Object.keys(kinds).filter(k=>states.includes(k))
  const shown=active===null?null:kinds[states[active]]
  return <figure className="space-y-2">
    <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-gray-600">
      <span>{label}</span>
      <span className="flex flex-wrap gap-3">{used.map(k=><span key={k} className="flex items-center gap-1"><i className="inline-block size-2.5 rounded-sm" style={{background:kinds[k][2]}}/>{kinds[k][1]} {kinds[k][0]}</span>)}</span>
    </figcaption>
    <div className="relative h-28" onPointerLeave={()=>setActive(null)}>
      <div className="absolute inset-x-0 border-t border-dashed border-stone-400" style={{bottom:allowed/top*100+'%'}}>
        <span className="absolute right-0 -top-5 bg-white/80 px-1 text-xs text-gray-600">{time(allowed)} available each</span></div>
      <div className="flex h-full items-end gap-0.5">{seconds.map((s,i)=><div key={i} className="flex h-full min-w-0 flex-1 items-end justify-center" onPointerEnter={()=>setActive(i)} onPointerDown={()=>setActive(i)}>
        <div className="w-full max-w-6 rounded-t" style={{height:s?Math.max(2,s/top*100)+'%':0,background:kinds[states[i]][2],opacity:active===null||active===i?1:.45}}/></div>)}</div>
    </div>
    <div aria-hidden="true" className="flex gap-0.5 border-t border-stone-300 pt-1 text-center text-[10px] leading-tight text-gray-600">{states.map((k,i)=><span key={i} className="min-w-0 flex-1">{kinds[k][1]}<br/>{seconds.length<=10||i===0||(i+1)%5===0?i+1:''}</span>)}</div>
    <p className="min-h-5 text-xs text-gray-700">{shown?'Question '+(active+1)+' · '+time(seconds[active])+' · '+shown[0]:'Point to or tap a bar for its time.'}</p>
    <details className="text-xs"><summary className="cursor-pointer text-indigo-800">Show times as a table</summary>
      <table className="mt-2 w-full max-w-sm text-left"><thead><tr><th scope="col" className="py-1">Question</th><th scope="col">Time</th><th scope="col">Result</th></tr></thead>
        <tbody>{seconds.map((s,i)=><tr key={i} className="border-t border-stone-100"><td className="py-1">{i+1}</td><td>{time(s)}</td><td>{kinds[states[i]][0]}</td></tr>)}</tbody></table></details>
  </figure>
}

export default function Pace({row}){
  const sections=row.sections||[{key:row.track,label:'This mock',count:row.questions.length}]
  const [picked,setPicked]=useState('')
  if(!row.pace)return null
  const parts=sections.map((s,i)=>{
    const from=sections.slice(0,i).reduce((n,x)=>n+x.count,0)
    return {...s,pace:row.pace[i],states:row.choices.slice(from,from+s.count).map((c,n)=>c===null?'skipped':c===row.solutions[from+n].answer?'right':'wrong')}
  }).filter(s=>s.pace)
  const advised=parts.filter(s=>s.pace.advice.length)
  const current=parts.find(s=>s.key===picked)||advised[0]||parts[0]
  return <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5" aria-label="Pacing">
    <h3 className="text-lg font-semibold">Where your time went</h3>
    {advised.length?<ul className="space-y-2">{advised.flatMap(s=>s.pace.advice.map(text=><li key={s.key+text} className="rounded-xl bg-amber-50 p-3 text-amber-950">{parts.length>1&&<strong>{s.label} · </strong>}{text}</li>))}</ul>:
      <p>Your pace was steady. No question took more than twice its share of the time.</p>}
    {parts.length>1&&<div className="flex flex-wrap gap-2" role="group" aria-label="Section times">{parts.map(s=><button key={s.key} aria-pressed={s.key===current.key} onClick={()=>setPicked(s.key)}
      className={'rounded-lg border px-3 py-2 '+(s.key===current.key?'border-teal-800 bg-teal-50 font-semibold':'border-stone-300')}>{s.label}</button>)}</div>}
    <PaceBars key={current.key} seconds={current.pace.seconds} states={current.states} allowed={current.pace.allowed} label={current.label+' · average '+time(current.pace.average)+' on the questions you opened'}/>
  </section>
}
