import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import TimedMocks from '../components/TimedMocks'
import CareerPaths from '../components/CareerPaths'
import LearningPlan, { Recommendation } from '../components/LearningPlan'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { accuracy, coreKey, dailyQuestions, readQuiz, sample } from '../core'
import { formatSavedDateTime } from '../dates'

const card='bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4'
const primary='bg-indigo-700 text-white font-semibold px-5 py-3 rounded-xl hover:bg-indigo-800 disabled:opacity-50'
const secondary='border border-stone-300 bg-white rounded-xl px-4 py-3 font-medium hover:bg-stone-50 disabled:opacity-50'
const field='block w-full min-w-0 rounded-lg p-2.5 border border-stone-300 bg-white mt-1'
const tabs=['Practice','Learning plan','Career paths','Timed mocks','Question bank','History']
const percent=row=>Math.round(100*row.correct/row.questions.length)+'%'

function Reference({question,solution,choice}) {
  return <div className="rounded-xl bg-teal-50 text-teal-950 p-4 space-y-2">
    {choice!==undefined && choice!==solution.answer && <p className="text-amber-950">Your answer · {question.options[choice]}</p>}
    <p className="font-semibold">Reference answer · {question.options[solution.answer]}</p>
    <p>{solution.explanation}</p>
  </div>
}

function Study({question,topic}) {
  const [answer,setAnswer]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function reveal(){
    if (answer) {setAnswer(null);return}
    setBusy(true)
    setError('')
    try{setAnswer(await requestJSON('/core/reference/'+question.id))}
    catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  return <article className={card}>
    <p className="text-xs font-medium text-teal-800">{topic} · {question.concept} · {question.difficulty}</p>
    <h3 className="font-semibold text-base">{question.prompt}</h3>
    <ol className="list-[upper-alpha] pl-6 text-gray-700 space-y-1">{question.options.map(value=><li key={value}>{value}</li>)}</ol>
    <button disabled={busy} className="text-indigo-700 font-semibold underline" onClick={reveal}>{busy?'Loading…':answer?'Hide answer':'Show answer'}</button>
    {error && <p role="alert">{error}</p>}
    {answer && <Reference question={question} solution={answer}/>}
  </article>
}

function Quiz({draft,bank,topics,save,submit,busy,pause}){
  const {questions,choices,index}=draft
  const current=bank[questions[index]]
  const answered=choices.filter(value=>value!==null).length
  const done=answered===questions.length
  const title=useRef(null)
  useEffect(()=>{title.current?.focus()},[index])
  return <section className={card}>
    <div className="flex justify-between items-center flex-wrap gap-2">
      <span className="font-medium">Question {index+1} of {questions.length} · {answered} answered</span>
      <button className="underline text-indigo-700" disabled={busy} onClick={pause}>Pause quiz</button>
    </div>
    <progress className="block accent-teal-700 w-full h-2" max={questions.length} value={answered} aria-label="Answered questions"/>
    <p className="text-teal-800 font-medium">{topics[current.topic]} · {current.difficulty}</p>
    <fieldset className="min-w-0" disabled={busy}>
      <legend className="font-semibold text-lg leading-relaxed mb-4 outline-none" tabIndex={-1} ref={title}>{current.prompt}</legend>
      <div className="grid gap-3">{current.options.map((item,i)=><label key={current.id+i} className={'flex gap-3 items-center border rounded-xl p-4 cursor-pointer '+(choices[index]===i?'border-indigo-600 bg-indigo-50':'border-gray-200 hover:border-indigo-300')}>
        <input className="accent-indigo-700 size-4 shrink-0" type="radio" name="choice" checked={choices[index]===i} onChange={()=>save({...draft,choices:choices.map((c,n)=>n===index?i:c)})}/>
        <span>{item}</span>
      </label>)}</div>
    </fieldset>
    <div className="flex flex-wrap gap-2">{questions.map((id,i)=>
      <button key={id} aria-label={'Question '+(i+1)+(choices[i]===null?', unanswered':', answered')} aria-current={i===index?'step':undefined}
        className={'size-10 rounded-lg border '+(i===index?'bg-indigo-700 text-white':choices[i]!==null?'bg-teal-100':'border-stone-300')}
        disabled={busy} onClick={()=>save({...draft,index:i})}>{i+1}</button>)}</div>
    <div className="flex flex-wrap gap-3 justify-between pt-2">
      <button disabled={busy||!index} className={secondary} onClick={()=>save({...draft,index:index-1})}>Previous</button>
      {index<questions.length-1 ? <button disabled={busy} className={primary} onClick={()=>save({...draft,index:index+1})}>Next question</button> :
        done ? <button disabled={busy} className={primary} onClick={submit}>{busy?'Saving…':'Submit quiz'}</button> :
        <button className={primary} onClick={()=>save({...draft,index:choices.indexOf(null)})}>Go to unanswered</button>}
    </div>
  </section>
}

function Review({row,bank,topics,start,close,reserved,learning,open,fromPath}){
  const missed=row.questions.filter((id,i)=>row.choices[i]!==row.solutions[i].answer)
  return <section className="space-y-4">
    <div className={card}>
      <div className="flex flex-wrap justify-between gap-4"><h2 className="text-xl font-semibold">Quiz review</h2><button className="text-indigo-700 underline" onClick={close}>{fromPath?'Back to career path':'Back to practice'}</button></div>
      <p className="text-4xl font-bold text-teal-800">{percent(row)}</p>
      <p>{row.correct} of {row.questions.length} correct · {formatSavedDateTime(row.completed_at)}</p>
      {learning && <button className="font-semibold text-indigo-700 underline text-left" onClick={open}>Open learning plan · {learning.due.length} due now</button>}
      {reserved ? <p>Finish or discard your paused quiz before starting another.</p> :
        <div className="flex flex-wrap gap-2">
          {!!missed.length && <button className={primary} onClick={()=>start(missed)}>Retry mistakes ({missed.length})</button>}
          <button className={secondary} onClick={()=>start(row.questions)}>Repeat set</button>
        </div>}
    </div>
    {row.questions.map((key,i)=>{
      const question=bank[key]
      const correct=row.choices[i]===row.solutions[i].answer
      return <article key={key} className={card}>
        <p className={'font-semibold '+(correct?'text-teal-800':'text-amber-800')}>{correct?'Correct':'Review'} · {topics[question.topic]} · {question.concept}</p>
        <h3 className="font-semibold text-base">{i+1}. {question.prompt}</h3>
        <Reference question={question} solution={row.solutions[i]} choice={row.choices[i]}/>
        {learning?.items[key] && <p className="text-xs text-gray-600">Current review schedule · {learning.due.includes(key)?'Due now':formatSavedDateTime(learning.items[key].due)}</p>}
      </article>
    })}
  </section>
}

function Workspace({data}){
  const [params]=useSearchParams()
  const [curriculum,setCurriculum]=useState(data.curriculum)
  const [drafts,setDrafts]=useState({})
  const [mockActive,setMockActive]=useState(data.mocks?.active)
  const [tab,setTab]=useState(params.get('tab')==='mocks' && data.mocks?'Timed mocks':params.get('tab')==='paths' && data.curriculum?'Career paths':params.get('tab')==='history'?'History':params.get('tab')==='plan'&&data.learning?'Learning plan':'Practice')
  const [topic,setTopic]=useState(Object.hasOwn(data.topics,params.get('topic'))?params.get('topic'):'')
  const [difficulty,setDifficulty]=useState('')
  const [count,setCount]=useState(5)
  const [search,setSearch]=useState('')
  const [visible,setVisible]=useState(10)
  const [learning,setLearning]=useState(data.learning)
  const [refreshing,setRefreshing]=useState(false)
  const revision=useRef(0)
  const [history,setHistory]=useState(data.history)
  const [result,setResult]=useState(null)
  const [playing,setPlaying]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [localError,setLocalError]=useState(false)
  const [discard,setDiscard]=useState(false)
  const tokenKey=coreKey(localStorage.getItem('access_token')||'')
  const bank=Object.fromEntries(data.questions.map(q=>[q.id,q]))
  const [draft,setDraft]=useState(()=>{
    const saved=readQuiz(localStorage,tokenKey,bank,data.version)
    return saved && !data.history.some(row=>row.id===saved.id) ? saved : null
  })
  const topics=data.topics
  const pool=data.questions.filter(q=>(!topic||q.topic===topic)&&(!difficulty||q.difficulty===difficulty))
  const filtered=pool.filter(q=>[q.prompt,q.concept,topics[q.topic]].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const length=Math.min(count,pool.length)
  const daily=dailyQuestions(data.questions)
  const attempted=new Set(history.flatMap(row=>row.questions))
  const jump=()=>document.getElementById('core-title')?.focus()
  function open(){
    setResult(null)
    setDiscard(false)
    setTab('Learning plan')
    jump()
  }
  async function refresh(){
    const current=++revision.current
    setRefreshing(true)
    setError('')
    try {
      const next=await requestJSON('/core')
      if(current===revision.current){
        setLearning(next.learning)
        setHistory(next.history)
        setCurriculum(next.curriculum)
      }
    }catch(e){if(current===revision.current)setError(e.message)}
    finally{if(current===revision.current)setRefreshing(false)}
  }
  function save(next){
    setDraft(next)
    setError('')
    try {
      if (!tokenKey) throw new Error()
      if (next) localStorage.setItem(tokenKey,JSON.stringify(next))
      else if (JSON.parse(localStorage.getItem(tokenKey))?.id===draft?.id) localStorage.removeItem(tokenKey)
      setLocalError(false)
    } catch {setLocalError(true)}
  }
  function start(questions){
    if(draft || !questions.length) return
    save({id:crypto.randomUUID(),version:data.version,questions,choices:questions.map(()=>null),index:0})
    setPlaying(true)
    setResult(null)
    jump()
  }
  async function send(id){
    if(busy) return
    setBusy(true)
    setError('')
    try{
      const {result:row,learning:updated}=id ? await requestJSON('/core/attempts/'+id) : await requestJSON('/core/attempts',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:draft.id,version:draft.version,questions:draft.questions,choices:draft.choices})
      })
      if(updated){
        revision.current++
        setRefreshing(false)
        setLearning(updated)
      }
      if(!id){
        setHistory(old=>[row,...old.filter(entry=>entry.id!==row.id)].slice(0,data.limit))
        save(null)
      }
      setPlaying(false)
      setResult(row)
    }catch(e){setError(e.message)}
    finally{setBusy(false);jump()}
  }
  return <>
    {error && <p role="alert" className="rounded-lg bg-red-50 text-red-800 p-4">{error} {playing && 'Your answers are still here. Try submitting again.'}</p>}
    {localError && <p role="alert">Device storage is unavailable. Keep this page open until you submit.</p>}
    {playing ? <Quiz {...{draft,bank,topics,save,busy}} submit={()=>send()} pause={()=>{setPlaying(false);setTab('Practice');jump()}}/> :
    result ? <Review {...{bank,topics,start,learning,open}} reserved={!!draft} row={result} close={()=>{if(tab!=='Career paths')setTab('Practice');setResult(null);jump()}} fromPath={tab==='Career paths'}/> :
    <>
      <div role="group" aria-label="Core tools" className="flex flex-wrap gap-2">
        {tabs.filter(label=>(learning||label!=='Learning plan')&&(curriculum||label!=='Career paths')&&(data.mocks||label!=='Timed mocks')).map(label=><button key={label} disabled={busy||refreshing} aria-pressed={label===tab} onClick={()=>{setTab(label);setDiscard(false);setError('')}} className={'px-3 py-2 rounded-lg font-semibold '+(label===tab?'bg-teal-900 text-white':'text-gray-700 hover:bg-gray-200')}>{label}</button>)}
      </div>
      {tab==='Timed mocks' && data.mocks && <TimedMocks preferred={params.get('track')} {...{topics,bank,busy,setBusy,setMockActive}} start={draft?null:start}/>}
      {mockActive && tab!=='Timed mocks' && <button disabled={busy} className={secondary} onClick={()=>setTab('Timed mocks')}>Resume timed mock or view result</button>}
      {tab==='Career paths' && curriculum && <CareerPaths {...{curriculum,learning,topics,bank,drafts,setDrafts,busy,setBusy}}
        update={setCurriculum} start={draft?null:start}/>}
      {tab==='Learning plan' && learning && <LearningPlan {...{learning,bank,topics,refresh,refreshing}} start={draft?null:start} resume={()=>{setPlaying(true);jump()}}/>}
      {tab==='Practice' && learning && !draft && <Recommendation {...{learning,bank,topics,start,open}}/>}
      {tab==='Practice' && (draft ?
        <section className={card}>
          <h2 className="text-lg font-semibold">Continue your quiz</h2>
          <p>{draft.choices.filter(i=>i!==null).length} of {draft.questions.length} answered · In progress on this device</p>
          <div className="flex flex-wrap gap-4">
            <button className={primary} onClick={()=>{setPlaying(true);setDiscard(false);jump()}}>Resume quiz</button>
            <button className="text-red-700 underline" onClick={()=>setDiscard(!discard)}>{discard?'Keep quiz':'Discard quiz'}</button>
          </div>
          {discard && <button className={secondary} onClick={()=>{save(null);setDiscard(false)}}>Confirm discard of unsent answers</button>}
        </section> :
        <section className="bg-teal-950 rounded-2xl p-6 text-white space-y-3">
          <p className="text-xs font-semibold tracking-widest uppercase text-teal-200">Daily five</p>
          <h2 className="font-semibold text-2xl">Five questions, five topics</h2>
          <p className="text-teal-100">A fresh mix each day. Review the reasoning after submitting and retry anything you missed.</p>
          <button className="px-4 py-3 bg-white text-teal-950 rounded-xl font-semibold" onClick={()=>start(daily)}>Start daily quiz →</button>
        </section>)}
      {(tab==='Practice'||tab==='Question bank') && !(tab==='Practice' && draft) && <section className={card}>
        <h2 className="text-lg font-semibold">{tab==='Practice'?'Build a quiz':'Study at your pace'}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="min-w-0 font-medium">Topic<select className={field} value={topic} onChange={e=>{setTopic(e.target.value);setVisible(10)}}>
            <option value="">All topics</option>
            {Object.entries(topics).map(([key,name])=><option value={key} key={key}>{name}</option>)}
          </select></label>
          <label className="min-w-0 font-medium">Difficulty<select className={field} value={difficulty} onChange={e=>{setDifficulty(e.target.value);setVisible(10)}}>
            <option value="">All levels</option>
            {['Foundation','Intermediate','Challenge'].map(level=><option key={level}>{level}</option>)}
          </select></label>
        </div>
        {tab==='Practice' ? <>
          <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Quiz length">
            <span className="mr-2">Questions</span>
            {[3,5,10].map(n=><button key={n} aria-pressed={n===count} onClick={()=>setCount(n)} className={'size-10 border rounded-lg '+(count===n?'bg-indigo-50 border-indigo-600 text-indigo-800':'border-gray-300')}>{n}</button>)}
          </div>
          <p className="text-gray-600">{pool.length} available. {length<count?'This set uses every match. ':''}One point per correct answer. You can pause on this device.</p>
          <button className={primary} disabled={!length} onClick={()=>start(sample(pool,length))}>Start quiz · {length} questions</button>
        </> : <>
          <label className="block">Search questions or concepts<input type="search" className={field} value={search} onChange={e=>{setSearch(e.target.value);setVisible(10)}} placeholder="Try binary search or joins"/></label>
          <p role="status">{filtered.length} matches · Studying does not affect quiz scores.</p>
        </>}
      </section>}
      {tab==='Question bank' && <>
        {filtered.slice(0,visible).map(q=><Study key={q.id} question={q} topic={topics[q.topic]}/>)}
        {visible<filtered.length && <button className={secondary} onClick={()=>setVisible(visible+10)}>Show more questions</button>}
      </>}
      {tab==='History' && <section className={card}>
        <h2 className="text-xl font-semibold">Quiz history</h2>
        <p>Showing your latest {data.limit} completed sets. Repeats count toward accuracy.</p>
        {!history.length ? <p>Finish your first quiz to see results here.</p> :
          history.map(row=>{
            const names=[...new Set(row.questions.map(id=>topics[bank[id].topic]))]
            return <button key={row.id} disabled={busy} className="border-t border-stone-200 py-4 w-full text-left flex flex-wrap items-center gap-3 justify-between hover:text-indigo-700" onClick={()=>send(row.id)}>
              <span><strong>{names.length>1?'Mixed topics':names[0]}</strong><span className="block text-xs text-gray-600">{formatSavedDateTime(row.completed_at)}</span></span>
              <span>{row.correct}/{row.questions.length} · {percent(row)} · Review →</span>
            </button>
          })}
        {busy && <p role="status">Opening review…</p>}
      </section>}
      {(tab==='Practice'||tab==='History') && <section className={card}>
        <h2 className="font-semibold text-lg">Your practice so far</h2>
        <div className="grid grid-cols-3 gap-3">{[['Sets',history.length],['Accuracy',accuracy(history)],['Seen',attempted.size+'/'+data.questions.length]].map(([label,value])=>
          <p key={label}><span className="block text-gray-600 text-xs">{label}</span><strong className="text-lg">{value}</strong></p>)}</div>
        <progress value={attempted.size} max={data.questions.length} className="w-full accent-teal-700 h-2" aria-label="Unique questions attempted"/>
        <p className="text-xs text-gray-600">Based on saved quiz history. Interview ratings are separate.</p>
      </section>}
    </>}
  </>
}

export default function CorePage(){
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let active=true
    requestJSON('/core').then(result=>{if(active)setData(result)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[reload])
  return <Layout><div className="max-w-3xl mx-auto space-y-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
    <header><h1 className="font-bold text-3xl tracking-tight outline-none" id="core-title" tabIndex={-1}>Core practice</h1>
      <p className="text-gray-600 mt-2">{data && data.questions.length+' questions across '+Object.keys(data.topics).length+' topics. '}No resume or AI allowance needed.</p></header>
    {error ? <p role="alert">{error} <button className="underline" onClick={()=>{setError('');setReload(n=>n+1)}}>Try again</button></p> :
      data ? <Workspace data={data}/> : <p role="status">Loading questions…</p>}
  </div></Layout>
}
