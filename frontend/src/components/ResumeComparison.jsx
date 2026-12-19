import { useState } from 'react'
import { resumePlainText } from '../resumeBuilder'
import { formatSavedDateTime } from '../dates'

function lines(row) {
  if (row.content) return resumePlainText(row.content).split('\n').map(s=>s.trim()).filter(Boolean)
  const p=row.parsed_data || {}
  return [p.name,p.email,p.summary,p.target_role,...(p.skills || []),
    ...['projects','experience','education'].flatMap(key=>(p[key] || []).map(entry=>
      [entry.title,entry.role,entry.organization,entry.degree,entry.institution,entry.description].filter(Boolean).join(' · ')))]
    .filter(value=>typeof value==='string' && value.trim())
}

function subtract(left,right){
  const remaining=new Map()
  for(const value of right) remaining.set(value,(remaining.get(value)||0)+1)
  return left.filter(value=>{
    if(!remaining.get(value))return true
    remaining.set(value,remaining.get(value)-1)
    return false
  })
}

export default function ResumeComparison({rows}){
  const [open,setOpen]=useState(false)
  const [first,setFirst]=useState('')
  const [last,setLast]=useState('')
  if (!rows || rows.length<2) return null
  const before=rows.find(r=>r.id===first) || rows[1]
  const after=rows.find(r=>r.id===last) || rows[0]
  const a=open?lines(before):[], b=open?lines(after):[]
  const removed=subtract(a,b), added=subtract(b,a)
  const scores=before.parsed_data?.analysis?.scores, next=after.parsed_data?.analysis?.scores
  function selector(label,row,set){
    return <label className="min-w-0">{label}<select className="w-full rounded-lg border p-2 mt-1 bg-white" value={row.id} onChange={e=>set(e.target.value)}>
      {rows.map((v,index)=><option key={v.id} value={v.id}>{rows.length-index} · {v.label||v.parsed_data?.name||'Resume'} · {formatSavedDateTime(v.created_at||v.uploaded_at)}</option>)}
    </select></label>
  }
  return <details onToggle={e=>setOpen(e.currentTarget.open)} className="mt-4 border-t border-gray-100 pt-3 text-sm">
    <summary className="cursor-pointer font-medium text-indigo-700">Compare saved versions</summary>
    {open && <>
    <div className="grid sm:grid-cols-2 gap-3 my-4">{selector('Before',before,setFirst)}{selector('After',after,setLast)}</div>
    {before.id===after.id ? <p>Choose two different versions.</p> : <>
      <p className="text-xs text-gray-600 mb-3">{before.content?'Compares saved export lines, excluding private notes.':'Compares extracted facts rather than the original PDF layout. AI scores may use different rubrics.'} Reordered lines are ignored.</p>
      {scores && next && <div className="flex flex-wrap gap-2 mb-3">{Object.keys(scores).filter(k=>typeof next[k]==='number' && typeof scores[k]==='number').map(k=>
        <span key={k} className="bg-gray-50 rounded-lg p-2 capitalize">{k.replaceAll('_',' ')} · {scores[k]} → {next[k]}</span>)}</div>}
      {[['Removed',removed,'bg-amber-50'],['Added',added,'bg-teal-50']].map(([title,list,color])=>
        <div key={title} className={color+' p-3 rounded-lg mb-2 break-words'}><h4 className="font-semibold">{title} ({list.length})</h4>
          <ul className="space-y-1 list-disc pl-5">{list.map((line,i)=><li key={i}>{line}</li>)}</ul>
        </div>)}
    </>}
    </>}
  </details>
}
