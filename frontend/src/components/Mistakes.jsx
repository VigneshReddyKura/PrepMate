
import {useEffect} from 'react'

const card='rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4'
const action='rounded-xl bg-indigo-700 text-white px-4 py-3 font-semibold hover:bg-indigo-800'
const day=value=>new Date(value).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'})
const states={open:['Keeps happening','bg-amber-100 text-amber-950'],improving:['Improving','bg-indigo-100 text-indigo-950'],fixed:['Fixed','bg-teal-100 text-teal-950']}

const evidence=item=>item.slips+' of the last '+item.chances+(item.chances===1?' question':' questions')+' where this trap was an option'

function Lesson({item,bank,topics,start}){
  const left=Math.max(0,item.needed-item.passes)
  const checking=item.checking&&item.unseen>0
  return <div className="space-y-4">
    <div className="space-y-1"><h4 className="font-semibold">How to avoid it</h4><p>{item.rule}</p></div>
    <p className="rounded-xl bg-stone-50 p-3"><strong>Example · </strong>{item.example}</p>
    <p className="rounded-xl bg-teal-50 p-3 text-teal-950"><strong>Ask yourself in the test · </strong>{item.ask}</p>
    <div><h4 className="font-semibold">Where it happened</h4>
      <ul className="list-disc pl-5">{item.missed.map(id=><li key={id}>{topics[bank[id].topic]} · {bank[id].concept}</li>)}</ul></div>
    {item.status!=='fixed'&&<p>{item.passes>=item.needed?'You have avoided it in '+item.passes+' new questions. ':'New questions answered correctly since then · '+item.passes+' of '+item.needed+'. '}
      {item.checking?(left?'':'Get one more new question right today to mark it as fixed.'):'To prove that it lasts, one of them must be on or after '+day(item.check)+'.'}</p>}
    {!item.unseen&&<p>You have seen every question with this trap in the last three weeks. A drill is still good practice, but only questions you have not seen lately can mark it as fixed.</p>}
    {start?<button className={action} onClick={()=>start(item.drill)}>{item.status==='fixed'?'Practise it again':checking?'Check it on new questions':'Start the 5-minute fix'} · {item.drill.length} questions</button>:
      <p>Finish or discard your paused quiz to start this drill.</p>}
  </div>
}

// The single most useful mistake, for the Practice tab.
export function TopMistake({mistakes,open}){
  const item=mistakes.items.find(m=>m.status==='open'||(m.status==='improving'&&m.checking))
  if(!item)return null
  return <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-2 text-amber-950">
    <h2 className="text-lg font-semibold">{item.status==='improving'?'Time to check: ':''}{item.label}</h2>
    <p>{item.status==='improving'?'You have been getting this right. New questions will show whether it lasts.':'You did this in '+evidence(item)+'.'}</p>
    <button className={action} onClick={()=>open(item.key)}>{item.status==='improving'?'Check it now':'See the 5-minute fix'}</button>
  </section>
}

export default function Mistakes({mistakes,bank,topics,start,chosen}){
  const {items,once,answers}=mistakes
  const active=items.filter(m=>m.status!=='fixed')
  const fixed=items.filter(m=>m.status==='fixed')
  const first=items.some(m=>m.key===chosen)?chosen:active[0]?.key
  useEffect(()=>{
    if(chosen)document.getElementById('mistake-'+chosen)?.scrollIntoView?.({block:'start'})
  },[chosen])
  const list=rows=><div className="divide-y divide-stone-200">{rows.map(item=><details key={item.key+(item.key===first)} id={'mistake-'+item.key} open={item.key===first} className="scroll-mt-24 py-4">
    <summary className="cursor-pointer">
      <span className="text-base font-semibold">{item.label}</span>
      <span className={'ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold '+states[item.status][1]}>{states[item.status][0]}</span>
      <span className="mt-1 block text-gray-600">{item.status==='fixed'?'Avoided in '+item.passes+' new questions, on a later day':evidence(item)}{item.returned&&item.status!=='fixed'?' · It came back after you had fixed it':''}</span>
    </summary>
    <div className="pt-4"><Lesson {...{item,bank,topics,start}}/></div>
  </details>)}</div>
  return <>
    <section className={card}>
      <h2 className="text-xl font-semibold">Your mistake types</h2>
      <p className="text-gray-600">A wrong option is built from a common mistake. When you choose the same kind twice, in different questions, it appears here with a short fix.</p>
      {!active.length&&<p className="rounded-xl bg-teal-50 p-4 text-teal-950">{!answers?'Finish a quiz or a mock to see your mistake types.':fixed.length?'You have no repeated mistakes at the moment.':'No mistake has repeated yet.'}
        {!!once&&' '+once+(once===1?' type has':' types have')+' happened once. One slip is not a pattern.'}</p>}
      {!!active.length&&list(active)}
      {!!active.length&&!!once&&<p className="text-xs text-gray-600">{once} more {once===1?'type has':'types have'} happened once. They appear here only if they repeat.</p>}
    </section>
    {!!fixed.length&&<section className={card}><h2 className="text-lg font-semibold">Fixed</h2>{list(fixed)}</section>}
    <details className="rounded-xl border border-stone-200 bg-white p-4"><summary className="cursor-pointer font-semibold">How does this work?</summary>
      <div className="mt-3 space-y-2"><p>It uses your saved quizzes and timed mocks. Skipped questions do not count. About a quarter of wrong options have no clear type, so they are left out.</p>
        <p>A mistake is fixed after three correct answers on questions you have not seen for three weeks. The last one must come at least two days after the mistake. Repeating a question you missed helps you learn, but it does not count.</p></div></details>
  </>
}

export function MistakeNote({names}){
  return names?.length?<p className="text-amber-950"><strong>Mistake type</strong> · {names.join(' and ')}</p>:null
}

