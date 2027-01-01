import {useCallback,useEffect,useRef,useState} from 'react'
import {requestJSON} from '../api'
import {formatSavedDateTime} from '../dates'
import CodeEditor from './CodeEditor'

const card='bg-white p-5 rounded-2xl border border-stone-200 space-y-4'
const button='rounded-xl px-4 py-3 font-semibold disabled:opacity-50 '
const primary=button+'bg-teal-800 text-white'
const secondary=button+'bg-indigo-50 text-indigo-900'
const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const box=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
const draftKey=id=>'code-round-'+id
function savedDrafts(active){
  const starters=Object.fromEntries(active.problems.map(p=>[p.key,active.codes[p.key]??p.starter]))
  try{
    const local=JSON.parse(sessionStorage.getItem(draftKey(active.id)))||{}
    for(const key in starters)if(typeof local[key]==='string')starters[key]=local[key]
  }catch{/* Code is also saved on the server. */}
  return starters
}

function Groups({graded}){
  return <ul className="grid gap-2 sm:grid-cols-3">{graded.groups.map(g=><li key={g.group} className={'rounded-lg p-3 '+(g.passed===g.total?'bg-teal-50 text-teal-950':'bg-amber-50 text-amber-950')}>
    <span className="block text-xs">{g.group}</span><strong>{g.passed} of {g.total} passed</strong></li>)}</ul>
}

function Output({out}){
  if(out.graded)return <div role="status" className="space-y-3">
    <p className="font-semibold">{out.graded.passed} of {out.graded.total} hidden tests passed · {out.graded.marks} of 50 marks</p>
    <Groups graded={out.graded}/>
    {out.graded.problem&&<p>First problem found{out.graded.line?' · line '+out.graded.line:''} · {out.graded.problem}</p>}
    <p className="text-xs text-gray-600">Your best submission counts. Hidden inputs are not shown, as in a real test.</p>
  </div>
  return <ol role="status" className="space-y-2">{out.examples.map((r,i)=><li key={i} className={'space-y-1 rounded-lg p-3 '+(r.ok?'bg-teal-50 text-teal-950':'bg-amber-50 text-amber-950')}>
    <p className="font-semibold">Example {i+1} · {r.ok?'Passed':r.error?'Stopped'+(r.line?' at line '+r.line:''):'Different answer'}</p>
    {r.error?<p>{r.error}</p>:!r.ok&&<p>Your code returned <code className="break-all">{r.returned}</code></p>}
    {r.output&&<pre className="max-h-40 overflow-auto whitespace-pre-wrap text-xs">Printed: {r.output}</pre>}</li>)}</ol>
}

function Guide({id}){
  return <details id={id} className="text-sm"><summary className="cursor-pointer font-semibold text-indigo-800">Python guide and limits</summary>
    <div className="mt-2 space-y-2"><p>Write your code inside <code>solve</code> and return the answer. You can add helper functions above it. print() shows values when you run the examples.</p>
      <p>Available: numbers, strings, lists, tuples, dictionaries, sets, loops, if, functions, recursion up to 150 levels, slicing, comprehensions, lambda, f-strings and the common built-in functions. Not available: imports, classes and try.</p>
      <p>Code can have up to 4,000 characters. Each test has a step limit, so a very slow method can fail the large inputs.</p></div></details>
}

function Session({active,skew,limit,call,busy,error}){
  const [index,setIndex]=useState(0)
  const [drafts,setDrafts]=useState(()=>savedDrafts(active))
  const [outputs,setOutputs]=useState({})
  const [confirm,setConfirm]=useState(false)
  const [saved,setSaved]=useState(()=>Object.fromEntries(active.problems.map(p=>[p.key,active.codes[p.key]??p.starter])))
  const [saving,setSaving]=useState('')
  const [now,setNow]=useState(()=>Date.now())
  const q=active.problems[index]
  const source=drafts[q.key]
  const left=Math.max(0,Math.ceil((Date.parse(active.deadline)+skew-now)/1000))
  const dirty=active.problems.find(p=>drafts[p.key]!==saved[p.key]&&drafts[p.key].trim())
  const dirtyCode=dirty&&drafts[dirty.key]
  const dirtyKey=dirty?.key
  const closing=left<=3
  const started=useRef(false)
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),500);return ()=>clearInterval(id)},[])
  const finish=useCallback(()=>call('/'+active.id+'/finish',box({codes:drafts})),[active.id,call,drafts])
  useEffect(()=>{
    if(left||busy||error||started.current)return
    const id=setTimeout(()=>{started.current=true;finish()},0)
    return ()=>clearTimeout(id)
  },[left,busy,error,finish])
  // Save shortly after typing stops, and at once when the clock is about to end.
  useEffect(()=>{
    if(!dirtyKey||busy||!left)return
    const id=setTimeout(async()=>{
      setSaving('Saving…')
      try{
        const data=await requestJSON('/core/code/'+active.id+'/save',{...box({problem:dirtyKey,source:dirtyCode}),method:'PUT'})
        if(data.saved){setSaved(old=>({...old,[dirtyKey]:dirtyCode}));setSaving('')}
      }catch{setSaving('Not saved yet. Your code is kept in this tab, and the next change tries again.')}
    },closing?0:3000)
    return ()=>clearTimeout(id)
  },[dirtyKey,dirtyCode,busy,closing,left,active.id])
  function change(value){
    const next={...drafts,[q.key]:value}
    setDrafts(next)
    setConfirm(false)
    try{sessionStorage.setItem(draftKey(active.id),JSON.stringify(next))}catch{/* The server copy remains. */}
  }
  async function test(kind){
    const key=q.key
    const data=await call('/'+active.id+'/'+kind,box({problem:key,source}))
    if(!data||data.result)return
    setSaved(old=>({...old,[key]:source}))
    setSaving('')
    setOutputs(old=>({...old,[key]:{...(kind==='run'?{examples:data.examples}:{graded:data.graded}),source}}))
  }
  if(!left)return <section className={card}><h2 className="text-lg font-semibold">Coding round</h2><p role="status">Time is up. Your saved code is being marked.</p>
    <button className={primary} disabled={busy} onClick={finish}>Get your marks</button></section>
  const out=outputs[q.key]
  const line=out?.source===source?out.graded?.line??out.examples?.find(r=>!r.ok)?.line:undefined
  return <section className={card}>
    <div className="sticky top-0 z-10 -mx-5 -mt-5 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-stone-200 bg-white px-5 py-3">
      <h2 className="text-lg font-semibold">Coding round</h2>
      <strong role="timer" aria-label="Time left" className={'font-mono text-2xl '+(left<=300?'text-red-700':'text-teal-900')}>{time(left)}</strong></div>
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Problems">{active.problems.map((p,i)=><button key={p.key} disabled={busy} aria-pressed={i===index} onClick={()=>setIndex(i)}
      className={'rounded-xl border p-3 text-left '+(i===index?'border-teal-800 bg-teal-50 ring-1 ring-teal-800':'border-stone-300')}>
      <strong className="block">{i+1}. {p.title}</strong><span className="text-xs text-gray-600">{p.level} · {active.best[p.key]?'Best '+active.best[p.key].marks+' of 50':'Not submitted'}</span></button>)}</div>
    <h3 className="text-base font-semibold">{q.title}</h3>
    <p>{q.prompt}</p>
    <ol className="space-y-2">{q.examples.map((e,i)=><li key={i} className="rounded-xl bg-stone-50 p-3"><p className="font-mono text-xs break-words">{e.call}<br/>returns {e.returns}</p><p className="mt-1">{e.note}</p></li>)}</ol>
    <label htmlFor="code" className="block font-semibold">Your Python code</label>
    <CodeEditor id="code" key={q.key} value={source} change={change} limit={limit} wrong={line}/>
    <p id="code-help" className="text-xs text-gray-600">Tab adds spaces. Press Esc and then Tab to leave the editor. {saving||(dirty?'Saves when you stop typing.':'Code saved.')}</p>
    <div className="flex flex-wrap gap-2">
      <button className={secondary} disabled={busy||!source.trim()} onClick={()=>test('run')}>Run examples</button>
      <button className={primary} disabled={busy||!source.trim()} onClick={()=>test('submit')}>Submit for marks · {q.tests} hidden tests</button>
    </div>
    {busy&&<p role="status">Running your code…</p>}
    {!busy&&out&&<Output out={out}/>}
    <Guide/>
    <div className="border-t border-stone-100 pt-3 space-y-3">
      <button className="text-indigo-800 underline" disabled={busy} onClick={()=>setConfirm(!confirm)}>{confirm?'Keep working':'Finish the round'}</button>
      {confirm&&<div className="space-y-2 rounded-xl bg-amber-50 p-4 text-amber-950"><p>Code you have not submitted is marked too. You cannot change it after this.</p>
        <button className={primary} disabled={busy} onClick={finish}>Finish and see marks</button></div>}
    </div>
  </section>
}

function Report({row,close}){
  return <section className="space-y-4">
    <div className={card}>
      <button className="text-indigo-800 underline" onClick={close}>Back to mocks</button>
      <h2 className="text-xl font-semibold">Coding round report</h2>
      <p className="text-4xl font-bold text-teal-800">{row.marks}/{row.total}</p>
      <p>{time(row.elapsed)} used · {formatSavedDateTime(row.completed)}</p>
      <p className="text-xs text-gray-600">Each hidden test that passes earns marks. This is a practice score and cannot predict selection.</p>
    </div>
    {row.problems.map((p,i)=>{
      const best=row.best[p.key]
      const code=row.codes[p.key]
      return <article key={p.key} className={card}>
        <h3 className="text-lg font-semibold">{i+1}. {p.title} · {best?.marks??0} of 50</h3>
        <p className="text-gray-600">{p.level} · {p.topic}</p>
        {best?<><Groups graded={best}/>{best.problem&&<p>First problem found{best.line?' · line '+best.line:''} · {best.problem}</p>}</>:<p>You did not write an answer for this problem.</p>}
        {best&&best.passed<best.total&&<p className="rounded-xl bg-stone-50 p-3">{best.groups.find(g=>g.group==='Basic')?.passed<best.groups.find(g=>g.group==='Basic')?.total?'Start with the basic tests. Work through an example by hand and compare each step with your code.':
          best.groups.find(g=>g.group==='Edge cases')?.passed<best.groups.find(g=>g.group==='Edge cases')?.total?'Your main idea works. Now test the smallest inputs: nothing at all, one item, and values exactly on a limit.':'Your code is correct on small inputs but too slow or wrong on large ones. Look for a loop inside a loop that one pass could replace.'}</p>}
        <p>{p.prompt}</p>
        <p><strong>How to solve it · </strong>{p.approach}</p>
        {best&&code&&<details><summary className="cursor-pointer font-semibold text-indigo-800">Your last code</summary><pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-sm text-teal-50">{code}</pre></details>}
        <details><summary className="cursor-pointer font-semibold text-indigo-800">One full solution</summary><pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-sm text-teal-50">{p.solution}</pre></details>
      </article>
    })}
  </section>
}

// Stays mounted on every mocks view, so a round in progress always opens.
export default function CodingRound({view='coding',show,busy,setBusy,setOpen,setCodeActive}){
  const [code,setCode]=useState(null)
  const [skew,setSkew]=useState(0)
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const [missing,setMissing]=useState(false)
  const lock=useRef(false)
  const take=useCallback(data=>{
    if(data.code){setCode(data.code);setCodeActive?.(!!data.code.active);setSkew(Date.now()-Date.parse(data.code.now))}
    if(data.result)setResult(data.result)
    // Replies about a single run say nothing about the round itself.
    if(data.result||data.code)setOpen(!!(data.result||data.code.active))
  },[setOpen,setCodeActive])
  useEffect(()=>{
    let live=true
    // An older server has no coding round. Everything else still works.
    requestJSON('/core/code').then(data=>{if(!live)return;if(data.code)take(data);else setMissing(true)}).catch(()=>{if(live)setMissing(true)})
    return ()=>{live=false;setOpen(false)}
  },[take,setOpen])
  const call=useCallback(async(path,options)=>{
    if(lock.current)return
    lock.current=true
    setBusy(true)
    setError('')
    try{
      const data=await requestJSON('/core/code'+path,options)
      take({...data,code:data.code||undefined})
      if(data.result||path==='/start')document.getElementById('core-title')?.focus()
      return data
    }catch(e){setError(e.message)}
    finally{lock.current=false;setBusy(false)}
  },[setBusy,take])
  if(!code)return view==='coding'?<p role="status">{missing?'The coding round could not be opened. Reload the page to try again.':'Loading the coding round…'}</p>:null
  return <>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {result?<Report row={result} close={()=>{setResult(null);setOpen(!!code.active)}}/>:
    code.active?<Session key={code.active.id} active={code.active} limit={code.source} {...{skew,call,busy,error}}/>:
    view==='quick'?null:
    view!=='coding'?<button disabled={busy} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left hover:text-indigo-700" onClick={show}>
      <span><strong className="block">Coding round</strong><span className="text-gray-600">{code.problems} Python problems{code.history[0]&&' · Last score '+code.history[0].marks+' of '+code.history[0].total}</span></span><span className="shrink-0">{code.minutes} min ›</span></button>:
    <section className={card}>
      <h2 className="text-xl font-semibold">Coding round</h2>
      <p>{code.problems} Python problems, one easy and one medium, in {code.minutes} minutes. Run the examples as often as you like, then submit to hidden tests. You earn part of the marks when only some tests pass.</p>
      <button className={primary} disabled={busy} onClick={()=>call('/start',{method:'POST'})}>Start coding round · {code.minutes} min</button>
      <p className="text-xs text-gray-600">Two problems in 45 minutes matches recent Accenture reports. Reports for TCS, Infosys and Wipro disagree on the number of problems and the time, so follow the instructions for your own drive. Real tests usually offer C, C++ and Java too. This round checks Python only.</p>
      {!!code.history.length&&<div><h3 className="font-semibold">Your results</h3>{code.history.map(r=><button key={r.id} disabled={busy} className="block w-full border-t border-stone-100 py-3 text-left text-indigo-900" onClick={()=>call('/'+r.id)}>
        <strong className="block">{r.marks}/{r.total} · Review →</strong><span className="text-xs text-gray-600">{r.titles.join(' · ')} · {formatSavedDateTime(r.completed)}</span></button>)}</div>}
    </section>}
  </>
}
