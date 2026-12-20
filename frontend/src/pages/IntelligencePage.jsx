import {useEffect,useMemo,useRef,useState} from 'react'
import {Link,useNavigate,useSearchParams} from 'react-router-dom'
import Layout from '../components/Layout'
import DeliveryCheck from '../components/DeliveryCheck'
import {requestJSON} from '../api'
import {draftKey} from '../interview'
import {preparePitch} from '../rehearsal'
import {formatSavedDateTime} from '../dates'
import {resumeChecks,matchJob,tracks,roleFor,roadmap,interview,evaluate,documents,bullet} from '../intelligence'

const tools={resume:'Resume check',match:'Job match',plan:'Roadmap',interview:'Interview',delivery:'Speaking',letter:'Cover letter',pitch:'Pitch'}
const card='rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4'
const action='inline-block rounded-xl px-4 py-3 bg-teal-800 text-white font-semibold disabled:opacity-50'
const secondary='inline-block text-indigo-800 font-semibold underline py-2 disabled:opacity-50'
const input='block w-full border border-stone-300 bg-white rounded-xl p-3 font-normal text-base mt-1'
const storageKey='prepmate:intelligence'
const empty={resume:'',job:'',name:'',title:'',company:'',story:'',interest:'',track:'',minutes:'',actionText:'',method:'',outcome:'',letter:'',pitch:'',progress:{},answers:{}}

function restore(owner){
  try{
    const saved=JSON.parse(sessionStorage.getItem(storageKey))
    if(!owner||saved?.owner!==owner)return empty
    const data=saved.work
    if(!Object.keys(empty).every(key=>typeof empty[key]===typeof data[key] && data[key]!==null))return empty
    return data
  }catch{return empty}
}

function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  const anchor=document.createElement('a')
  anchor.download='prepmate-'+name+'.txt'
  anchor.href=url
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function Sources({work,set,job=false}){
  const [list,setList]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  const field=job?'job':'resume'
  const label=job?'Job description':'Resume text'
  async function load(id,file){
    pending.current?.abort()
    const controller=new AbortController()
    pending.current=controller
    const {signal}=controller
    setBusy(true)
    setError('')
    try{
      if(file){
        const body=new FormData()
        body.append('file',file)
        const r=await requestJSON('/intelligence/pdf',{method:'POST',body,signal})
        if(!signal.aborted)set({resume:r.text})
      }else if(!id){
        const r=await requestJSON(job?'/target-jobs':'/resumes',{signal})
        if(!signal.aborted)setList(job?r.jobs:r.resumes)
      }else if(job){
        const {job:j}=await requestJSON('/target-jobs/'+id,{signal})
        if(!signal.aborted)set({job:j.description,title:j.title,company:j.company||'',track:''})
      }else{
        const r=await requestJSON('/intelligence/resumes/'+id,{signal})
        if(!signal.aborted)set({resume:r.text})
      }
     }catch(e){if(!signal.aborted)setError(e.message)}
    finally{if(!signal.aborted)setBusy(false)}
  }
  return <div className="space-y-2">
    <label className="font-semibold block">{label}
      <textarea rows={job?5:8} className={input} maxLength={job?15000:50000} value={work[field]} disabled={busy}
        onChange={e=>set({[field]:e.target.value})} placeholder={job?'Paste requirements and preferred skills':'Paste text with section headings and accomplishments'}/>
    </label>
    <details>
      <summary className="cursor-pointer font-semibold text-indigo-800">{job?'Use a saved job':'Import a PDF or saved resume'}</summary>
      <p className="mt-2">Import replaces the text above{job?' and the role and company fields.':' with extracted text. Check the result for missing sections.'}</p>
      {!job && <label className="block mt-3">Text PDF · Up to 5 MB and 10 pages. Sent to PrepMate for extraction only.
        <input className="block mt-2 w-full" disabled={busy} type="file" accept="application/pdf" onChange={e=>{const file=e.target.files[0];if(file)load(null,file);e.target.value=''}}/></label>}
      <button disabled={busy} className={secondary} onClick={()=>load()}>{job?'List saved jobs':'List saved resumes'}</button>
      {list && !list.length && <p>No saved items yet.</p>}
      {list?.map((row,i)=><button key={row.id} disabled={busy} className="block text-left text-indigo-900 py-2 underline" onClick={()=>load(row.id)}>
        {i+1}. {job?[row.title,row.company].filter(Boolean).join(' · '):[row.parsed_data?.name||'Resume',formatSavedDateTime(row.uploaded_at)].join(' · ')}
      </button>)}
    </details>
    {busy && <p role="status">Loading…</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </div>
}

function BulletBuilder({work,set}){
  const result=bullet(work)
  return <details className={card}>
    <summary className="font-semibold text-indigo-800 cursor-pointer">Improve a resume bullet</summary>
    <p>Build a line from real work. Include numbers only if you can verify them.</p>
    {['actionText','method','outcome'].map((field,i)=><label className="block" key={field}>
      {['Action and object','Tool or method','Outcome (optional)'][i]}
      <input value={work[field]} className={input} maxLength={240} placeholder={['Built a dashboard','SQL and Tableau','faster weekly reporting'][i]}
        onChange={e=>set({[field]:e.target.value})}/>
    </label>)}
    {work.actionText.trim() && <>
      <p className="bg-teal-50 p-4 rounded-xl">{result}</p>
      <button className={secondary} disabled={work.resume.includes(result)||work.resume.length+result.length+1>50000}
        onClick={()=>set({resume:[work.resume.trim(),result].filter(Boolean).join('\n')})}>Append to coach resume</button>
    </>}
  </details>
}

function Plan({work,set,track,missing}){
  const [learning,setLearning]=useState(null)
  const [defaults,setDefaults]=useState({})
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let live=true
    requestJSON('/core/learning').then(r=>{if(live)setLearning(r.learning)}).catch(()=>{if(live)setFailed(true)})
    requestJSON('/preparation-settings').then(r=>{if(live)setDefaults(r.settings)}).catch(()=>{})
    return ()=>{live=false}
  },[])
  const minutes=Number(work.minutes)||defaults.daily_minutes||15
  const steps=roadmap(track,learning?.topics||[],missing,minutes)
  const keyFor=key=>track+'-'+key
  const completed=steps.filter(s=>work.progress[keyFor(s.key)]).length
  const next=steps.find(s=>!work.progress[keyFor(s.key)])
  return <section className="space-y-4">
    <div className={card}>
      <h2 className="font-semibold text-xl">Four-week practice plan</h2>
      <label>Minutes per session<select className={input} value={minutes} onChange={e=>set({minutes:e.target.value})}>
        {[5,15,25].map(n=><option key={n}>{n}</option>)}</select></label>
      {defaults.target_role && <button className={secondary} onClick={()=>set({title:defaults.target_role,track:''})}>Use my saved goal · {defaults.target_role}</button>}
      <p>Work in order. A strong topic needs one consolidation session. Due reviews add a session. Check off a step after completing its exercise.</p>
      {failed && <p role="status">Practice history unavailable. Showing the standard path.</p>}
      {!learning && !failed && <p role="status">Checking Core progress…</p>}
      <progress value={completed} max="4" aria-label="Roadmap steps" className="w-full h-2 accent-teal-700"/>
      <p>{completed} of 4 steps complete</p>
      <button className={secondary} onClick={()=>download('plan',steps.map((s,i)=>'Week '+(i+1)+' · '+s.key+' · '+s.sessions+' sessions of '+minutes+' minutes\n'+s.task+(s.focus?'\nExplore '+s.focus:'')).join('\n\n'))}>Download practice plan</button>
    </div>
    {steps.map((s,i)=><article key={s.key} className={card+(next===s?' ring-2 ring-teal-600':'')}>
      <h3 className="font-semibold text-lg">Week {i+1} · {s.key.toUpperCase()} {next===s?'· Up next':''}</h3>
      <p>{s.sessions} sessions × {minutes} minutes · {s.reason}{s.mastered!=null?' · '+s.mastered+'% mastery':''}</p>
      {i>0 && !work.progress[keyFor(steps[i-1].key)] && <p>Suggested first step · Complete the week {i} exercise.</p>}
      <p>{s.task}</p>
      {s.focus && <p className="bg-amber-50 rounded-xl p-3">Job gap · Find a small use case for {s.focus} and document what you tried.</p>}
      <Link className={secondary} to={'/core?topic='+s.key}>Practise this topic</Link>
      <label className="flex gap-2 items-center"><input className="size-4" type="checkbox" checked={!!work.progress[keyFor(s.key)]}
        onChange={e=>set({progress:{...work.progress,[keyFor(s.key)]:e.target.checked}})}/>Exercise complete</label>
    </article>)}
    {missing.length>4 && <p>Further job gaps · {missing.slice(4).map(m=>m.skill).join(', ')}</p>}
  </section>
}

function Practice({work,set,track}){
  const questions=interview(track)
  const [index,setIndex]=useState(0)
  const q=questions[index]
  const key=track+'-'+q.key
  const row=work.answers[key]||{}
  const update=changes=>set({answers:{...work.answers,[key]:{...row,...changes}}})
  const review=evaluate(q,row.checked||'')
  const done=questions.filter(x=>work.answers[track+'-'+x.key]?.checked)
  return <section className={card}>
    <h2 className="text-xl font-semibold">Guided interview · {done.length} of 6 reviewed</h2>
    <p>Practise each answer and respond to a follow-up. Each check looks for one of several phrases. It cannot verify accuracy or meaning.</p>
    <div className="flex flex-wrap gap-2">{questions.map((x,i)=><button key={x.key} aria-label={'Prompt '+(i+1)} aria-pressed={i===index} onClick={()=>setIndex(i)}
      className={'rounded-xl size-10 '+(i===index?'bg-teal-800 text-white':done.includes(x)?'bg-teal-100':'bg-stone-100')}>{i+1}</button>)}</div>
    <p className="font-semibold text-lg">{q.prompt}</p>
    <label className="block">Your answer<textarea rows={6} maxLength={3500} className={input} value={row.draft||''} onChange={e=>update({draft:e.target.value})}/></label>
    <button className={action} disabled={!row.draft?.trim()} onClick={()=>update({checked:row.draft,previous:row.checked?review.score:null,follow:''})}>Check my answer</button>
    {row.checked && row.checked===row.draft && <div className="bg-teal-50 p-4 space-y-3 rounded-xl">
      <h3 className="font-semibold" role="status">{review.score}/3 concepts detected{row.previous!=null?' · Previous '+row.previous+'/3':''}</h3>
      {review.checks.map(c=><p key={c.name}><strong>{c.name}</strong> · {c.hit?'Found “'+c.hit+'”':c.probe}</p>)}
      <label className="block font-medium">Follow-up · {review.follow}
        <textarea rows={3} maxLength={1500} className={input} value={row.follow||''} onChange={e=>update({follow:e.target.value})}/></label>
      <button disabled={!row.follow?.trim()||row.draft.length+row.follow.length>=3500} className={secondary}
        onClick={()=>update({draft:row.draft+'\n'+row.follow,follow:''})}>Add follow-up to answer and revise</button>
    </div>}
    <div className="flex gap-4 flex-wrap">
      {index<5 && <button className={secondary} onClick={()=>setIndex(index+1)}>Next prompt</button>}
      {done.length>0 && <button className={secondary} onClick={()=>download('interview',done.map(x=>{
        const a=work.answers[track+'-'+x.key]
        const report=evaluate(x,a.checked)
        return [x.prompt,a.checked,report.score+'/3 concepts detected',report.follow,a.follow].filter(Boolean).join('\n')
      }).join('\n\n'))}>Download reviewed answers</button>}
    </div>
  </section>
}

function Writer({work,set,tool}){
  const navigate=useNavigate()
  const [replace,setReplace]=useState(false)
  const draft=work[tool]
  const ready=work.title.trim()&&work.story.trim()&&work.name.trim()
  const make=()=>{set({[tool]:documents(work)[tool]});setReplace(false)}
  return <section className={card}>
    <h2 className="text-xl font-semibold">{tools[tool]} template</h2>
    <p>Use only facts you can support. Write full sentences in your own voice. Edit the result before sharing.</p>
    {['name','company'].map((field,i)=><label key={field} className="block">{i?'Company (optional)':'Your name'}
      <input className={input} maxLength={150} value={work[field]} onChange={e=>set({[field]:e.target.value})}/></label>)}
    <label className="block">Your contribution and result
      <textarea className={input} rows={4} value={work.story} maxLength={1500} onChange={e=>set({story:e.target.value})} placeholder="Describe what you did and how it helped."/></label>
    <label className="block">Why this role or team (optional)
      <textarea className={input} value={work.interest} maxLength={700} onChange={e=>set({interest:e.target.value})}/></label>
    {!ready && <p>Enter a target role, your name and a contribution to create a draft.</p>}
    <button className={action} disabled={!ready} onClick={()=>draft?setReplace(true):make()}>{draft?'Rebuild draft':'Create draft'}</button>
    {replace && <div className="flex gap-4"><button className={secondary} disabled={!ready} onClick={make}>Replace edited text</button><button onClick={()=>setReplace(false)}>Cancel</button></div>}
    {draft!=='' && <><label className="block">Editable draft<textarea className={input} rows={10} maxLength={6000} value={draft} onChange={e=>set({[tool]:e.target.value})}/></label>
      <p>{draft.trim().split(/\s+/).filter(Boolean).length} words · Changes to your profile only apply when you rebuild.</p>
      <div className="flex gap-4 flex-wrap">
        <button className={secondary} disabled={!draft.trim()} onClick={()=>download(tool,draft)}>Download text</button>
        {tool==='pitch' && <button className={action} disabled={!draft.trim()} onClick={()=>navigate('/communication?pitch='+preparePitch(draft))}>Rehearse aloud</button>}
      </div></>}
  </section>
}

export default function IntelligencePage(){
  const [params,setParams]=useSearchParams()
  const tool=Object.hasOwn(tools,params.get('tool'))?params.get('tool'):'resume'
  const [owner]=useState(()=>draftKey(localStorage.getItem('access_token')||'','coach'))
  const [work,setWork]=useState(()=>restore(owner))
  const latest=useRef(work)
  const [warning,setWarning]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [generation,setGeneration]=useState(0)
  const check=useMemo(()=>resumeChecks(work.resume),[work.resume])
  const match=useMemo(()=>matchJob(work.resume,work.job),[work.resume,work.job])
  const missing=match.items.filter(i=>!i.match)
  const track=Object.hasOwn(tracks,work.track)?work.track:roleFor(work.title)
  function set(changes){
    const next={...latest.current,...changes}
    latest.current=next
    setWork(next)
    try{
      if(!owner||owner!==draftKey(localStorage.getItem('access_token')||'','coach'))throw new Error()
      sessionStorage.setItem(storageKey,JSON.stringify({owner,work:next}))
      setWarning('')
    }catch{setWarning('Draft storage unavailable. Keep this page open and download your work.')}
  }
  function clear(){
    try{sessionStorage.removeItem(storageKey);setWarning('')}
    catch{setWarning('Could not clear browser storage. Close this tab on shared devices.')}
    latest.current=empty
    setWork(empty)
    setGeneration(n=>n+1)
    setConfirm(false)
  }
  const go=key=>{setParams({tool:key});setConfirm(false);document.getElementById('coach-heading')?.focus()}
  return <Layout><div className="max-w-3xl mx-auto space-y-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
    <header className="bg-teal-950 text-white rounded-2xl p-6 space-y-3">
      <p className="text-teal-200 font-semibold">PrepMate Intelligence Engine · No AI credits</p>
      <h1 id="coach-heading" tabIndex={-1} className="text-3xl font-bold tracking-tight">Core coach</h1>
      <p>Use one profile to check your resume, prepare for a job and practise your answers. Text checks use rules in this browser.</p>
    </header>
    <div role="group" aria-label="Coaching tools" className="flex flex-wrap gap-2">
      {Object.entries(tools).map(([key,label])=><button key={key} aria-pressed={tool===key} className={tool===key?action:'px-4 py-3 border border-stone-200 rounded-xl bg-white font-semibold'} onClick={()=>go(key)}>{label}</button>)}
    </div>
    <div className="text-gray-600">
      Drafts stay in this tab until cleared or signed out. Speaking input clears when you switch tools.{' '}
      {confirm?<><button className={secondary} onClick={clear}>Confirm clear all coach drafts</button> <button onClick={()=>setConfirm(false)}>Cancel</button></>:
        <button className={secondary} onClick={()=>setConfirm(true)}>Clear coach drafts</button>}
    </div>
    {warning && <p role="alert">{warning}</p>}
    <div className="space-y-4" key={generation}>
      {tool!=='delivery' && <div className="grid sm:grid-cols-2 gap-3">
        <label>Target role<input className={input} value={work.title} maxLength={200} placeholder="e.g. Data analyst" onChange={e=>set({title:e.target.value,track:''})}/></label>
        {['plan','interview'].includes(tool) && <label>Practice path<select className={input} value={track} onChange={e=>set({track:e.target.value})}>
          {Object.entries(tracks).map(([k,[name]])=><option key={k} value={k}>{name}</option>)}</select></label>}
      </div>}
      {['resume','match'].includes(tool) && <section className={card}>
        <Sources {...{work,set}}/>
        {tool==='match' && <Sources {...{work,set}} job/>}
      </section>}
      {tool==='resume' && <BulletBuilder {...{work,set}}/>}
      {tool==='resume' && work.resume.trim() && <section className={card}>
        <h2 className="font-semibold text-xl">Resume checklist · {check.score}%</h2>
        <p>Seven equally weighted text checks. This does not predict hiring or inspect visual layout. Verify detected skills and headings.</p>
        {check.checks.map(([name,evidence,tip])=><article key={name} className={'rounded-xl p-4 '+(evidence?'bg-teal-50':'bg-amber-50')}>
          <h3 className="font-semibold">{name} · {evidence?'Found':'Check'}</h3><p>{evidence||tip}</p>
        </article>)}
        <button className={secondary} onClick={()=>download('resume',work.resume)}>Download resume text</button>
        <div><button className={action} onClick={()=>go('match')}>Compare a job description</button></div>
      </section>}
      {tool==='match' && <section className={card}>
        <h2 className="text-xl font-semibold">Skill coverage{match.total>0 && work.resume.trim()?' · '+match.score+'%':''}</h2>
        <p>Required terms weigh 3 points, other mentions 2 and preferred terms 1. Each skill counts once. Keyword matches cannot establish proficiency or understand every qualification.</p>
        {!work.resume.trim() && <p>Add resume text to calculate coverage.</p>}
        {!!work.job.trim() && !match.total && <p>No known skills detected. Check requirements manually.</p>}
        {!!match.total && !!work.resume.trim() && <>
          <p>{match.earned} of {match.total} weighted points · {missing.length} missing terms</p>
          {match.items.map(item=><details key={item.skill} className="border-b border-stone-200 pb-2">
            <summary className="cursor-pointer font-semibold">{item.skill} · {item.match?'Found':'Gap'} · Weight {item.points}</summary>
            <p className="text-gray-700 mt-2">{item.source}</p>
          </details>)}
          <button className={action} onClick={()=>go('plan')}>Plan my practice</button>
        </>}
      </section>}
      {tool==='plan' && <Plan {...{work,set,track,missing}}/>}
      {tool==='interview' && <Practice key={track} {...{work,set,track}}/>}
      {tool==='delivery' && <DeliveryCheck/>}
      {['letter','pitch'].includes(tool) && <Writer key={tool} {...{work,set,tool}}/>}
    </div>
  </div></Layout>
}
