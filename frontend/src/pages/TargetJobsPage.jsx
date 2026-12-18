import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import JDMatchPage from './JDMatchPage'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
import { builderKey } from '../resumeBuilder'
const field='w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white'
const button='border border-gray-300 rounded-xl px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const primary='bg-indigo-600 text-white rounded-xl px-4 py-2.5 text-sm font-medium hover:bg-indigo-700 disabled:opacity-50'
const send=(path,body,method='POST')=>requestJSON(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
const blank=()=>({id:crypto.randomUUID(),title:'',company:'',description:''})
export default function TargetJobsPage({quick=false}){
 const [matching,setMatching]=useState(quick)
 const [params,setParams]=useSearchParams();const selected=params.get('job')
 const key=builderKey(localStorage.getItem('access_token')||'','target-job-form')
 const [form,setForm]=useState(()=>{try{const saved=JSON.parse(localStorage.getItem(key));return saved?.id&&typeof saved.description==='string'&&typeof saved.title==='string'&&typeof saved.company==='string'?saved:blank()}catch{return blank()}})
 const [history,setHistory]=useState([]),[resumes,setResumes]=useState([]),[resumeId,setResumeId]=useState(''),[row,setRow]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[reload,setReload]=useState(0)
 const lock=useRef(false),lastCompare=useRef(null),generation=useRef(0)
 useEffect(()=>{generation.current+=1;return()=>{generation.current+=1}},[selected,reload])
 useEffect(()=>{let active=true;Promise.all([requestJSON('/target-jobs'),requestJSON('/resumes'),requestJSON('/preparation-resume'),selected?requestJSON(`/target-jobs/${selected}`):null]).then(([h,r,p,j])=>{if(active){setHistory(h.jobs);setResumes(r.resumes);setRow(j?.job||null);setResumeId(j?.job?.document.resume_id||p.resume_id||r.resumes[0]?.id||'');setError('');setLoaded(true)}}).catch(e=>{if(active){setError(e.message);setLoaded(true)}});return()=>{active=false}},[selected,reload])
 function edit(name,value){const next={...form,[name]:value};setForm(next);if(matching)return;try{if(key)localStorage.setItem(key,JSON.stringify(next))}catch{setNotice('Device recovery is unavailable. Save this target job before leaving.')}}
 async function run(action){if(lock.current)return;const current=generation.current;lock.current=true;setBusy(true);setError('');setNotice('');const commit=fn=>{if(current===generation.current)fn()};try{await action(commit)}catch(e){commit(()=>setError(e.message))}finally{lock.current=false;setBusy(false)}}
 function create(e){e.preventDefault();run(async commit=>{const data=await send('/target-jobs',form);try{localStorage.removeItem(key)}catch{/* Optional recovery. */}commit(()=>{setForm(blank());setParams({job:data.job.id})})})}
 function compare(){run(async commit=>{const signature=JSON.stringify({job:row.id,version:row.version,resumeId});if(lastCompare.current?.signature!==signature)lastCompare.current={signature,body:{request_id:crypto.randomUUID(),expected_version:row.version,resume_id:resumeId}};const data=await send(`/target-jobs/${row.id}/compare`,lastCompare.current.body);commit(()=>{setRow(data.job);lastCompare.current=null;setNotice('Comparison saved. Review the linked source facts before practising.')})})}
 function review(item){run(async commit=>{const data=await send(`/target-jobs/${row.id}/excerpts/${item.excerpt_id}`,{expected_version:row.version,reviewed:!item.reviewed},'PATCH');commit(()=>setRow(data.job))})}
 function useDescription(){
   setMatching(false)
   if(key && matching && form.description) {
     try {localStorage.setItem(key,JSON.stringify(form))}
     catch {setNotice("Draft recovery unavailable. Save before leaving.")}
   }
 }
 const job=row?.id===selected?row:null
 return <Layout><div className="max-w-4xl mx-auto space-y-6"><header className="flex flex-wrap justify-between items-start gap-3"><div><h1 className="text-2xl font-semibold">Target jobs</h1><p className="text-sm text-gray-500 mt-2">Connect job requirements to your real experience and focused practice.</p></div>{selected&&<Link className={button} to="/jobs">All target jobs</Link>}</header>{error&&<p role="alert" className="rounded-xl bg-red-50 text-red-700 p-4 text-sm">{error} <button disabled={busy} onClick={()=>setReload(v=>v+1)} className="underline">Reload saved data</button></p>}{notice&&<p role="status" className="rounded-xl bg-indigo-50 text-indigo-800 p-4 text-sm">{notice}</p>}
 {!loaded?<p role="status">Loading saved work…</p>:!selected?<>
 <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Job tools">
   <button className={matching?button:primary} aria-pressed={!matching} onClick={useDescription}>Save and practise</button>
   <button className={matching?primary:button} aria-pressed={matching} onClick={()=>setMatching(true)}>Quick match</button>
 </div>
 {!matching && <form onSubmit={create} className="border border-gray-200 bg-white rounded-2xl p-5 space-y-4"><h2 className="font-semibold">Save a job to prepare for</h2><fieldset disabled={busy} className="space-y-4"><div className="grid sm:grid-cols-2 gap-4"><label className="block text-sm">Job title<input className={`${field} mt-2`} required maxLength={200} value={form.title} onChange={e=>edit('title',e.target.value)} placeholder="e.g. Backend Developer" /></label><label className="block text-sm">Company (optional)<input className={`${field} mt-2`} maxLength={200} value={form.company} onChange={e=>edit('company',e.target.value)} /></label></div><label className="block text-sm">Job description<textarea className={`${field} mt-2`} required minLength={30} maxLength={30000} rows={7} value={form.description} onChange={e=>edit('description',e.target.value)} placeholder="Paste the description and requirements here." /></label>{form.description.length>15000 && <p className="text-amber-800 text-sm">Shorten this description to 15,000 characters to save it, or use Quick match.</p>}<button disabled={form.description.length>15000} className={primary}>{busy?'Saving…':'Save target job'}</button><p className="text-xs text-gray-500">Saving does not call AI. Compare the job when you are ready.</p></fieldset></form>}
 {matching && <section className="p-5 bg-white rounded-2xl border border-gray-200 space-y-4">
   <h2 className="font-semibold">Quick job match</h2>
   <p className="text-xs text-gray-600">Changes here stay in this tab until you switch to the saved job form. Job title and company are optional for scoring.</p>
   <label className="block text-sm">Job description<textarea className={field+' mt-2'} rows={7} maxLength={30000} value={form.description} onChange={e=>edit('description',e.target.value)} /></label>
   <label className="block text-sm">Resume to score<select className={field+' mt-2'} value={resumeId} onChange={e=>setResumeId(e.target.value)}>
     {!resumes.length && <option value="">Preparation resume</option>}
     {resumes.map(r=><option key={r.id} value={r.id}>{r.parsed_data.name||'Resume'} · {formatSavedDateTime(r.uploaded_at)}</option>)}
   </select></label>
   <JDMatchPage key={resumeId} jobDescription={form.description} resumeId={resumeId}/>
   <button className={button} onClick={useDescription}>Use this description for a saved job →</button>
 </section>}
 <section><h2 className="font-semibold mb-3">Saved target jobs</h2>{history.length?<div className="border border-gray-200 rounded-xl bg-white divide-y divide-gray-100">{history.map(j=><Link key={j.id} to={`/jobs?job=${j.id}`} className="block p-4 hover:bg-indigo-50"><h3 className="font-medium text-sm">{j.title} →</h3><p className="text-xs text-gray-500 mt-1">{j.company||'Company not specified'} · {formatSavedDateTime(j.updated_at)}</p></Link>)}</div>:<p className="text-sm text-gray-500">Your saved applications will appear here.</p>}</section></>:job?<>
 <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4"><div><h2 className="font-semibold text-xl">{job.title}</h2><p className="text-sm text-gray-500 mt-1">{job.company||'Company not specified'}</p></div><details><summary className="cursor-pointer text-sm text-indigo-600">Full saved job description</summary><p className="text-sm text-gray-600 whitespace-pre-wrap break-words mt-3">{job.description}</p></details><label className="block text-sm">Resume to compare<select className={`${field} mt-2`} value={resumeId} disabled={busy} onChange={e=>setResumeId(e.target.value)}><option value="">Choose a saved resume</option>{resumes.map(r=><option key={r.id} value={r.id}>{r.parsed_data.name||'Saved resume'} · {formatSavedDateTime(r.uploaded_at)}</option>)}</select></label><div className="flex flex-wrap items-center gap-3"><button disabled={busy||!resumes.some(r=>r.id===resumeId)} onClick={compare} className={primary}>{busy?'Working…':job.document.mapping.length?'Compare again':'Compare with my resume'}</button><Link to="/resume" className="text-sm text-indigo-600">Add or review a resume →</Link></div><p className="text-xs text-gray-500">The selected comparison does not change your global preparation resume. AI highlights up to 12 job excerpts and links supporting resume facts. Review the full description; this is not a hiring prediction.</p>{job.document.excerpt_total>40&&<p className="text-xs text-amber-700">The first 40 text sections are available to the comparison. Consider saving a shorter description focused on requirements.</p>}</section>
 <details className="rounded-xl border border-gray-200 bg-white p-5"><summary className="cursor-pointer font-semibold text-sm mb-2">Quick score and bullet suggestions</summary>
   <JDMatchPage key={job.id+resumeId} jobDescription={job.description} resumeId={resumeId}/>
 </details>
 {job.document.mapping.length>0&&<section className="space-y-4"><div><h2 className="text-lg font-semibold">Evidence and practice</h2><p className="text-xs text-gray-500 mt-2">Compared with {job.document.resume_name} · {formatSavedDateTime(job.document.resume_saved_at)}. Source links do not guarantee that an AI interpretation is correct.</p></div>{job.document.mapping.map(item=><article key={item.excerpt_id} className="border border-gray-200 bg-white rounded-xl p-5 space-y-3"><h3 className="font-semibold text-sm whitespace-pre-wrap">{item.source}</h3><p className={`text-xs font-medium ${item.evidence.length?'text-indigo-700':'text-amber-800'}`}>{item.evidence.length?'Resume evidence linked':'Not shown in these resume facts'}</p><p className="text-sm text-gray-600">{item.explanation}</p>{item.evidence.length>0&&<details><summary className="text-sm text-indigo-600 cursor-pointer">Show supporting resume facts</summary><ul className="space-y-2 mt-3">{item.evidence.map(f=><li key={f.id} className="text-sm bg-gray-50 rounded-lg p-3"><span className="block text-xs font-medium text-gray-400 mb-1">{f.kind}</span>{f.text}</li>)}</ul></details>}<p className="text-sm"><span className="font-medium">Practise:</span> {item.practice_question}</p><div className="flex flex-wrap items-center gap-3 pt-1"><Link className={button} to={`/interview?role=${encodeURIComponent(job.title)}&job=${job.id}&excerpt=${item.excerpt_id}`}>Interview practice →</Link><Link className="text-sm text-indigo-600" to={`/communication?topic=${encodeURIComponent(item.practice_question)}`}>Practise aloud →</Link><label className="text-xs text-gray-500 flex items-center gap-2"><input type="checkbox" checked={item.reviewed} disabled={busy} onChange={()=>review(item)} />Reviewed this requirement</label></div></article>)}</section>}
 </>:null}</div></Layout>
}
