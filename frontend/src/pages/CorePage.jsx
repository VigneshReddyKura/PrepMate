import QuestionReview from '../components/QuestionReview'
import Quiz from '../components/Quiz'
import Prompt from '../components/Prompt'
import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import TimedMocks from '../components/TimedMocks'
import Mistakes, { MistakeRow } from '../components/Mistakes'
import { seconds } from '../useSpent'
import CareerPaths from '../components/CareerPaths'
import LearningPlan, { NextSet } from '../components/LearningPlan'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { accuracy, coreKey, dailyQuestions, readQuiz, sample, topMistake } from '../core'
import { formatSavedDateTime } from '../dates'
import { coreTitles } from '../titles'

const card='bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4'
const primary='bg-indigo-700 text-white font-semibold px-5 py-3 rounded-xl hover:bg-indigo-800 disabled:opacity-50'
const secondary='border border-stone-300 bg-white rounded-xl px-4 py-3 font-medium hover:bg-stone-50 disabled:opacity-50'
const field='block w-full min-w-0 rounded-lg p-2.5 border border-stone-300 bg-white mt-1'
const tabKeys={'Practice':'','Learning plan':'plan','My mistakes':'mistakes','Career paths':'paths','Timed mocks':'mocks','Question bank':'bank','History':'history','All tools':'tools'}
// Four choices stay in view. The rest open from All tools.
const views=[['Practice','Today'],['Timed mocks','Mocks'],['My mistakes','Mistakes'],['All tools','All tools']]
const tools={'Learning plan':'Reviews due and progress by topic','Career paths':'Topics, quizzes and coding exercises for a role','Question bank':'Read any question with its answer','History':'Your finished quizzes and answers'}
const tabs=Object.keys(tabKeys)
const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const percent=row=>Math.round(100*row.correct/row.questions.length)+'%'

function Reference({question,solution,choice}) {
  return <div className="rounded-xl bg-teal-50 text-teal-950 p-4 space-y-2">
    {choice!==undefined && choice!==solution.answer && <p className="text-amber-950">Your answer · {question.options[choice]}</p>}
    <p className="font-semibold">Reference answer · {question.options[solution.answer]}</p>
    <p>{solution.explanation}</p>
    <QuestionReview {...{question,solution,choice}}/>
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
    <Prompt question={question}/>
    <ol className="list-[upper-alpha] pl-6 text-gray-700 space-y-1">{question.options.map(value=><li key={value}>{value}</li>)}</ol>
    <button disabled={busy} className="text-indigo-700 font-semibold underline" onClick={reveal}>{busy?'Loading…':answer?'Hide answer':'Show answer'}</button>
    {error && <p role="alert">{error}</p>}
    {answer && <Reference question={question} solution={answer}/>}
  </article>
}

function Review({row,bank,topics,start,close,reserved,learning,open,tab,mistakes,openMistake}){
  const [onlyMissed,setOnlyMissed]=useState(false)
  const missed=row.questions.filter((id,i)=>row.choices[i]!==row.solutions[i].answer)
  const names=row.questions.flatMap((id,i)=>row.choices[i]!==row.solutions[i].answer&&row.solutions[i].traps?.[row.choices[i]]||[])
  // The repeated mistake made most often in this set.
  const times=m=>names.filter(name=>name===m.label).length
  const repeated=mistakes?.items.filter(m=>m.status!=='fixed'&&times(m)).sort((a,b)=>times(b)-times(a))[0]
  const total=row.seconds?.reduce((n,s)=>n+s,0)
  const longest=total?row.seconds.indexOf(Math.max(...row.seconds)):-1
  return <section className="space-y-4">
    <div className={card}>
      <div className="flex flex-wrap justify-between gap-4"><h2 className="text-xl font-semibold">Quiz review</h2><button className="text-indigo-700 underline" onClick={close}>{tab==='Career paths'?'Back to career path':tab==='History'?'Back to history':tab==='Question bank'?'Back to question bank':tab==='My mistakes'?'Back to my mistakes':'Back to practice'}</button></div>
      <p className="text-4xl font-bold text-teal-800">{percent(row)}</p>
      <p>{row.correct} of {row.questions.length} correct · {formatSavedDateTime(row.completed_at)}</p>
      {total>0&&<p>{clock(total)} in total · {clock(Math.round(total/row.questions.length))} a question on average{row.questions.length>1&&' · Longest was question '+(longest+1)+', at '+clock(row.seconds[longest])}</p>}
      {repeated&&<div className="rounded-xl bg-amber-50 p-4 text-amber-950 space-y-2">
        <h3 className="font-semibold">A mistake that repeats</h3>
        <p>{repeated.label}. You did this in {repeated.slips} of the last {repeated.chances} questions where it was an option.</p>
        <button className="font-semibold text-indigo-800 underline" onClick={()=>openMistake(repeated.key)}>See the 5-minute fix</button>
      </div>}
      {row.diagnostic && <div className="rounded-xl bg-teal-50 p-4">
        <h3 className="font-semibold">Your starting point</h3>
        <p>{missed.length?'Practise next · '+[...new Set(missed.map(id=>topics[bank[id].topic]))].join(', '):'All correct. Your next set will introduce new concepts.'}</p>
        <p>These answers guide practice. A short sample cannot measure your full skill level.</p>
      </div>}
      {!!missed.length && <div className="rounded-xl bg-stone-50 p-4 space-y-2">
        <h3 className="font-semibold">Review before retrying</h3>
        {[...new Set(missed.map(id=>bank[id].topic))].map(topic=><Link key={topic} onClick={tab==='Question bank'?close:undefined} className="block text-indigo-700 underline" to={'/core?tab=bank&topic='+encodeURIComponent(topic)}>
          {topics[topic]} · {missed.filter(id=>bank[id].topic===topic).length} missed → Study topic
        </Link>)}
      </div>}
      <Link className="block font-semibold text-indigo-700" to="/dashboard">Continue today’s plan →</Link>
      {learning && <button className="font-semibold text-indigo-700 underline text-left" onClick={open}>Open learning plan · {learning.due.length} due now</button>}
      {reserved ? <p>Finish or discard your paused quiz before starting another.</p> :
        <div className="flex flex-wrap gap-2">
          {!!missed.length && <button className={primary} onClick={()=>start(missed)}>Retry mistakes ({missed.length})</button>}
          <button className={secondary} onClick={()=>start(row.questions)}>Repeat set</button>
        </div>}
    </div>
    {!!missed.length && missed.length<row.questions.length && <div className="flex gap-2 flex-wrap" role="group" aria-label="Filter explanations">
      <button className={onlyMissed?secondary:primary} aria-pressed={!onlyMissed} onClick={()=>setOnlyMissed(false)}>All answers ({row.questions.length})</button>
      <button className={onlyMissed?primary:secondary} aria-pressed={onlyMissed} onClick={()=>setOnlyMissed(true)}>Missed only ({missed.length})</button>
    </div>}
    {row.questions.map((key,i)=>{
      if(onlyMissed&&!missed.includes(key))return null
      const question=bank[key]
      const correct=row.choices[i]===row.solutions[i].answer
      return <article key={key} className={card}>
        <p className={'font-semibold '+(correct?'text-teal-800':'text-amber-800')}>{correct?'Correct':'Review'} · {topics[question.topic]} · {question.concept}{row.seconds?.[i]>0&&' · '+clock(row.seconds[i])}</p>
        <Prompt question={question} number={i+1}/>
        <Reference question={question} solution={row.solutions[i]} choice={row.choices[i]}/>
        {learning?.items[key] && <p className="text-xs text-gray-600">Current review schedule · {learning.due.includes(key)?'Due now':formatSavedDateTime(learning.items[key].due)}</p>}
      </article>
    })}
  </section>
}

function Workspace({data}){
  const [params,setParams]=useSearchParams()
  const diagnostic=params.get('diagnostic')==='1'
  function clearLaunch(){
    if(params.has('daily')||params.has('diagnostic')||params.has('resume')){
      const next=new URLSearchParams(params)
      for(const key of ['daily','diagnostic','resume'])next.delete(key)
      setParams(next,{replace:true})
    }
  }
  const [curriculum,setCurriculum]=useState(data.curriculum)
  const [drafts,setDrafts]=useState({})
  const [mockActive,setMockActive]=useState(data.mocks?.active)
  const [codeActive,setCodeActive]=useState(!!data.code_active)
  const available=tabs.filter(label=>(data.learning||label!=='Learning plan')&&(data.mistakes||label!=='My mistakes')&&(data.curriculum||label!=='Career paths')&&(data.mocks||label!=='Timed mocks'))
  const tab=available.find(label=>tabKeys[label]===params.get('tab'))||'Practice'
  function setTab(label,replace=false){
    const next=new URLSearchParams(params)
    for(const key of ['daily','diagnostic','resume','round'])next.delete(key)
    if(tabKeys[label])next.set('tab',tabKeys[label])
    else next.delete('tab')
    if(next.toString()!==params.toString())setParams(next,{replace})
  }
  // Each kind of test has its own page, so the browser's Back button works between them.
  function setRound(round){
    const next=new URLSearchParams(params)
    for(const key of ['round','track','section'])next.delete(key)
    if(round)next.set('round',round)
    setParams(next)
  }
  const [topic,setTopic]=useState(Object.hasOwn(data.topics,params.get('topic'))?params.get('topic'):'')
  const [difficulty,setDifficulty]=useState('')
  const [building,setBuilding]=useState(!!topic||!data.learning)
  const [count,setCount]=useState(5)
  const [search,setSearch]=useState('')
  const [visible,setVisible]=useState(10)
  const [learning,setLearning]=useState(data.learning)
  const [mistakeTypes,setMistakeTypes]=useState(data.mistakes)
  const [chosen,setChosen]=useState(params.get('mistake'))
  const [refreshing,setRefreshing]=useState(false)
  const revision=useRef(0)
  const [history,setHistory]=useState(data.history)
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [localError,setLocalError]=useState(false)
  const [discard,setDiscard]=useState(false)
  const tokenKey=coreKey(localStorage.getItem('access_token')||'')
  const bank=Object.fromEntries(data.questions.map(q=>[q.id,q]))
  const [draft,setDraft]=useState(()=>{
    const saved=readQuiz(localStorage,tokenKey,bank,data.version)
    if(saved && !data.history.some(row=>row.id===saved.id))return saved
    if((!diagnostic && params.get('daily')!=='1')||!data.questions.length)return null
    const questions=(diagnostic?learning?.diagnostic:learning?.recommended)??dailyQuestions(data.questions)
    if(!questions.length)return null
    return {id:crypto.randomUUID(),version:data.version,questions,choices:questions.map(()=>null),index:0,daily:!diagnostic,diagnostic}
  })
  const [playing,setPlaying]=useState(()=>!!draft && (diagnostic||params.get('daily')==='1'||params.get('resume')==='1'))
  const topics=data.topics
  const pool=data.questions.filter(q=>(!topic||q.topic===topic)&&(!difficulty||q.difficulty===difficulty))
  const filtered=pool.filter(q=>[q.prompt,q.concept,topics[q.topic]].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const length=Math.min(count,pool.length)
  const daily=dailyQuestions(data.questions)
  // Only retry questions whose most recent recorded answer was wrong.
  const mistakes=Object.entries(learning?.items||{})
    .filter(([id,item])=>bank[id]&&item.stage===0)
    .sort((a,b)=>Date.parse(a[1].due)-Date.parse(b[1].due)).map(([id])=>id)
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
        setMistakeTypes(next.mistakes)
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
  function start(questions,isDaily=false){
    if(draft || !questions.length) return
    save({daily:isDaily===true,id:crypto.randomUUID(),version:data.version,questions,choices:questions.map(()=>null),index:0})
    setPlaying(true)
    setResult(null)
    jump()
  }
  function openMistake(key){
    setChosen(key)
    setResult(null)
    setTab('My mistakes')
    jump()
  }
  async function send(id,spent){
    if(busy) return
    setBusy(true)
    setError('')
    try{
      const {result:row,learning:updated,mistakes:found}=id ? await requestJSON('/core/attempts/'+id) : await requestJSON('/core/attempts',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:draft.id,version:draft.version,questions:draft.questions,choices:draft.choices,
          ...(data.timing&&spent?{seconds:draft.questions.map(q=>seconds(spent[q],3600))}:{})})
      })
      if(updated){
        revision.current++
        setRefreshing(false)
        setLearning(updated)
        if(found)setMistakeTypes(found)
      }
      if(!id){
        setHistory(old=>[row,...old.filter(entry=>entry.id!==row.id)].slice(0,data.limit))
        save(null)
      }
      setPlaying(false)
      setResult({...row,tab,diagnostic:!id&&draft?.diagnostic})
      clearLaunch()
    }catch(e){setError(e.message)}
    finally{setBusy(false);jump()}
  }
  const next=topMistake(mistakeTypes)
  const filters=<div className="grid sm:grid-cols-2 gap-3">
    <label className="min-w-0 font-medium">Topic<select className={field} value={topic} onChange={e=>{setTopic(e.target.value);setVisible(10)}}>
      <option value="">All topics</option>
      {data.areas ? [...new Set(Object.values(data.areas))].map(area=><optgroup key={area} label={area}>
        {Object.entries(topics).filter(([key])=>data.areas[key]===area).map(([key,name])=><option value={key} key={key}>{name}</option>)}
      </optgroup>) : Object.entries(topics).map(([key,name])=><option value={key} key={key}>{name}</option>)}
    </select></label>
    <label className="min-w-0 font-medium">Difficulty<select className={field} value={difficulty} onChange={e=>{setDifficulty(e.target.value);setVisible(10)}}>
      <option value="">All levels</option>
      {['Foundation','Intermediate','Challenge'].map(level=><option key={level}>{level}</option>)}
    </select></label>
  </div>
  return <>
    {error && <p role="alert" className="rounded-lg bg-red-50 text-red-800 p-4">{error} {playing && 'Your answers are still here. Try submitting again.'}</p>}
    {localError && <p role="alert">Device storage is unavailable. Keep this page open until you submit.</p>}
    {playing ? <Quiz {...{draft,bank,topics,save,busy,localError}} submit={spent=>send(undefined,spent)} pause={next=>{save(next);setPlaying(false);setTab('Practice',true);jump()}}/> :
    result?.tab===tab ? <Review {...{bank,topics,start,learning,open,openMistake}} mistakes={mistakeTypes} reserved={!!draft} row={result} close={()=>{if(tab==='Learning plan'||tab==='Timed mocks')setTab('Practice');setResult(null);jump()}} tab={tab}/> :
    <>
      <div role="group" aria-label="Practice views" className="flex gap-1 rounded-xl bg-stone-200/70 p-1">
        {views.filter(([label])=>available.includes(label)).map(([label,name])=>{
          const on=label===tab||(label==='All tools'&&Object.hasOwn(tools,tab))
          return <button key={label} disabled={busy||refreshing} aria-pressed={on} onClick={()=>{setTab(label);setDiscard(false);setError('')}}
            className={'min-w-0 flex-1 whitespace-nowrap rounded-lg px-1 py-2.5 font-semibold '+(on?'bg-white text-teal-900 shadow-sm':'text-gray-700 hover:bg-white/60')}>{name}</button>})}
      </div>
      {Object.hasOwn(tools,tab) && <button disabled={busy||refreshing} className="text-indigo-800 font-semibold underline" onClick={()=>setTab('All tools')}>‹ Back to all tools</button>}
      {tab==='All tools' && <section className={card}>
        <ul className="divide-y divide-stone-200">{Object.entries(tools).filter(([label])=>available.includes(label)).map(([label,text])=><li key={label}>
          <button className="flex w-full items-center justify-between gap-3 py-4 text-left hover:text-indigo-700" onClick={()=>setTab(label)}><span><strong className="block text-base">{label}</strong><span className="text-gray-600">{text}</span></span><span aria-hidden="true">›</span></button></li>)}
          {data.timing && <li><Link className="flex items-center justify-between gap-3 py-4 hover:text-indigo-700" to="/company"><span><strong className="block text-base">Placement readiness</strong><span className="text-gray-600">Your timed scores by section, and what to do next</span></span><span aria-hidden="true">›</span></Link></li>}
        </ul>
        <p className="text-gray-600">{data.questions.length} questions across {Object.keys(topics).length} topics. No resume or AI allowance needed.</p>
      </section>}
      {tab==='Timed mocks' && data.mocks && <TimedMocks preferred={params.get('track')} part={params.get('section')} round={params.get('round')||''} setRound={setRound} setCodeActive={setCodeActive} {...{topics,bank,busy,setBusy,setMockActive,refresh}} start={draft?null:start}/>}
      {mockActive && tab!=='Timed mocks' && <button disabled={busy} className={secondary} onClick={()=>setTab('Timed mocks')}>Resume timed mock or view result</button>}
      {codeActive && tab!=='Timed mocks' && <button disabled={busy} className={secondary} onClick={()=>setTab('Timed mocks')}>Resume coding round or view result</button>}
      {tab==='Career paths' && curriculum && <CareerPaths initialLab={params.get('lab')} {...{curriculum,learning,topics,bank,drafts,setDrafts,busy,setBusy}}
        update={setCurriculum} start={draft?null:start}/>}
      {tab==='Learning plan' && learning && <LearningPlan areas={data.areas} {...{learning,bank,topics,refresh,refreshing}} start={draft?null:start} resume={()=>{setPlaying(true);jump()}}/>}
      {tab==='My mistakes' && mistakeTypes && <Mistakes mistakes={mistakeTypes} {...{bank,topics,chosen}} start={draft?null:start}/>}
      {tab==='Practice' && learning && !draft && !topic && <NextSet {...{learning,bank,topics,start}}/>}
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
        !topic && (next||!!mistakes.length) && <section className={card+' divide-y divide-stone-200 !space-y-0'}>
          {next && <MistakeRow item={next} open={openMistake}/>}
          {!!mistakes.length && <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0"><h3 className="font-semibold">Retry missed questions</h3><p className="text-gray-600">{mistakes.length} waiting · oldest first</p></div>
            <button className="shrink-0 rounded-xl bg-indigo-50 px-4 py-2.5 font-semibold text-indigo-900 hover:bg-indigo-100" onClick={()=>start(mistakes.slice(0,5))}>Retry {Math.min(5,mistakes.length)}</button>
          </div>}
        </section>)}
      {tab==='Practice' && !draft && <details className={card} open={building} onToggle={e=>setBuilding(e.currentTarget.open)}>
        <summary className="cursor-pointer"><strong className="text-base">Choose your own topic</strong><span className="block text-gray-600">{Object.keys(topics).length} topics, any level, 3 to 10 questions</span></summary>
        <div className="space-y-4 pt-4">
          {filters}
          <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Quiz length">
            <span className="mr-2">Questions</span>
            {[3,5,10].map(n=><button key={n} aria-pressed={n===count} onClick={()=>setCount(n)} className={'size-11 border rounded-lg '+(count===n?'bg-indigo-50 border-indigo-600 text-indigo-800':'border-gray-300')}>{n}</button>)}
          </div>
          <p className="text-gray-600">{pool.length} available. {length<count?'This set uses every match. ':''}You can pause and return on this device.</p>
          <button className={primary} disabled={!length} onClick={()=>start(sample(pool,length))}>Start quiz · {length} questions</button>
          <div className="border-t border-stone-200 pt-4"><p className="font-semibold">Shared daily five</p><p className="text-gray-600">Everyone gets the same five questions today.</p>
            <button className={secondary+' mt-2'} disabled={!daily.length} onClick={()=>start(daily,true)}>{learning?'Try shared daily five':'Start daily quiz'}</button></div>
        </div>
      </details>}
      {tab==='Practice' && !draft && !!history.length && <p className="text-center text-gray-600">{history.length} {history.length===1?'set':'sets'} done · {accuracy(history)} correct so far</p>}
      {tab==='Question bank' && <section className={card}>
        <h2 className="text-lg font-semibold">Study at your pace</h2>
        {filters}
        <label className="block">Search questions or concepts<input type="search" className={field} value={search} onChange={e=>{setSearch(e.target.value);setVisible(10)}} placeholder="Try binary search or joins"/></label>
        <p role="status">{filtered.length} matches · Studying does not affect quiz scores.</p>
        {!filtered.length && <button className={secondary} onClick={()=>{setSearch('');setTopic('');setDifficulty('');setVisible(10)}}>Clear all filters</button>}
        {topic && !!pool.length && !draft && <button className={primary} onClick={()=>start(sample(pool,length))}>Practise {topics[topic]} · {length} questions</button>}
        {draft && <button className={secondary} onClick={()=>{setPlaying(true);jump()}}>Resume quiz</button>}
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
      {tab==='History' && <section className={card}>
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
  const [query]=useSearchParams()
  const view=new URLSearchParams(query)
  for(const key of ['daily','diagnostic','resume','tab','mistake','round','track','section'])view.delete(key)
  return <CoreScreen key={view.toString()} title={Object.hasOwn(coreTitles,query.get('tab'))?coreTitles[query.get('tab')]:'Practice'}/>
}

function CoreScreen({title}){
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let active=true
    requestJSON('/core').then(result=>{if(active)setData(result)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[reload])
  return <Layout><div className="max-w-3xl mx-auto space-y-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
    <header><h1 className="font-bold text-3xl tracking-tight outline-none" id="core-title" tabIndex={-1}>{title}</h1></header>
    {error ? <p role="alert">{error} <button className="underline" onClick={()=>{setError('');setReload(n=>n+1)}}>Try again</button> · <Link className="underline" to="/practice">Practise without the server</Link></p> :
      data ? <Workspace data={data}/> : <p role="status">Loading questions…</p>}
  </div></Layout>
}
