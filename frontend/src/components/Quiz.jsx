import {useEffect,useRef,useState} from 'react'
import Brand,{Icon} from './Brand'
import {Context} from './Prompt'
import {ask} from '../prompt'
import {useSpent} from '../useSpent'

function Clock(){
  const [seconds,setSeconds]=useState(0)
  useEffect(()=>{
    const start=Date.now()
    const timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000)
    return ()=>clearInterval(timer)
  },[])
  return <div className="flex time" aria-label="Time since opening quiz"><Icon name="Clock" size={17}/>
    {[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')}</div>
}

export function Answers({question,value,choose,busy,name='choice'}){
  return <div className={'answers '+(question.options.some(v=>v.length>42)?'long':'')}>
    {question.options.map((option,i)=><label key={question.id+i} className={i===value?'chosen':''}>
      <input className="sr-only" type="radio" name={name} aria-label={option} disabled={busy} checked={value===i} onChange={()=>choose(i)}/>
      <span aria-hidden="true">{'ABCD'[i]}</span>{option}<i aria-hidden="true"><Icon name="Check" size={14}/></i>
    </label>)}
  </div>
}

export default function Quiz({draft,bank,topics,save,submit,busy,pause,localError}){
  const {questions,choices,index}=draft
  const marked=Array.isArray(draft.marked)?draft.marked.filter(id=>questions.includes(id)):[]
  const current=bank[questions[index]]
  const flagged=marked.includes(current.id)
  const answered=choices.filter(value=>value!==null).length
  const done=answered===questions.length
  const last=index===questions.length-1
  const title=useRef(null)
  const label=draft.diagnostic?'Starting diagnostic':draft.daily?'Daily practice':'Core practice'
  const settle=useSpent(current.id,draft.spent)
  const goto=i=>save({...draft,spent:settle(),index:i})
  const choose=i=>save({...draft,spent:settle(),choices:choices.map((c,n)=>n===index?i:c)})
  function next(){
    if(!last) goto(index+1)
    else if(!done) goto(choices.indexOf(null))
    else submit(settle())
  }
  useEffect(()=>{title.current?.focus({preventScroll:true});window.scrollTo(0,0)},[index])
  useEffect(()=>{
    function keys(e){
      if(busy||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest?.('a,textarea,[contenteditable]'))return
      const i='abcd'.indexOf(e.key.toLowerCase())
      if(i>=0 && e.key.length===1){e.preventDefault();choose(i)}
      if(e.key==='Enter' && !e.target.closest?.('button') && !last && choices[index]!==null){e.preventDefault();goto(index+1)}
    }
    document.addEventListener('keydown',keys)
    return ()=>document.removeEventListener('keydown',keys)
  })
  return <div className="pm focus-quiz">
    <header className="session"><div className="flex wrap"><Brand to="/dashboard"/><div className="sep desktop"/>
      <strong className="desktop">{label}</strong>
      <button className="plain" disabled={busy} onClick={()=>pause({...draft,spent:settle()})}><Icon name="LogOut" size={17}/>{localError?'Pause quiz':'Save & exit'}</button>
    </div></header>
    <section className="quiz">
      <div className="flex between lead"><div className="flex"><span className="tile mint"><Icon name="Database" size={23}/></span>
        <div><h2>{topics[current.topic]}</h2><p>{label} · {current.difficulty}</p></div></div><Clock/></div>
      <div className="qgrid">
        <div className="question panel">
          <div className="flex between"><div className="eyebrow">Question {index+1} of {questions.length}</div>
            <button id="flag" aria-pressed={flagged} disabled={busy} onClick={()=>save({...draft,marked:flagged?marked.filter(q=>q!==current.id):[...marked,current.id]})}>
              <Icon name="Bookmark" size={18}/>{flagged?'Marked':'Mark for review'}</button></div>
          <div className="mobile qmeter">{questions.map((q,i)=><i key={q} className={index===i?'current':choices[i]!==null?'filled':''}/>)}</div>
          <Context question={current} id="prompt-context"/>
          <h1 tabIndex={-1} ref={title} id="prompt" className="whitespace-pre-wrap" aria-describedby={ask(current)===current.prompt?undefined:'prompt-context'}>{ask(current)}</h1>
          {current.id==='SQL-5' && <div className="snippet">
            <div className="flex between"><span className="flex"><i/><i/><i/></span>SQL</div>
            <pre><span>1</span>  <b>SELECT</b> <em>COUNT</em>(score){'\n'}<span>2</span>  <b>FROM</b> results;</pre>
          </div>}
          <fieldset aria-labelledby="prompt"><Answers question={current} value={choices[index]} {...{choose,busy}}/></fieldset>
          <div className="flex between qactions">
            <button disabled={busy||!index} className="plain" onClick={()=>goto(index-1)}><Icon name="ArrowLeft" size={17}/>Previous</button>
            <button disabled={busy} className="primary" onClick={next}>{!last?'Next question':!done?'Go to unanswered':busy?'Saving…':'Submit quiz'}<Icon name="ArrowRight" size={17}/></button>
          </div>
        </div>
        <div className="rightcol">
          <article className="panel map">
            <h3>Session progress</h3>
            <div className="flex nums">{questions.map((id,i)=><button key={id} aria-label={'Question '+(i+1)+(choices[i]===null?', unanswered':', answered')+(marked.includes(id)?', marked':'')} aria-current={i===index?'step':undefined}
              disabled={busy} onClick={()=>goto(i)}><i className={(i===index?'current':choices[i]!==null?'filled':'')+(marked.includes(id)?' flagged':'')}>{i+1}</i></button>)}</div>
            <p>{answered} complete · {questions.length-answered} remaining</p>
            {!!marked.length && <p>Marked for review · {marked.map(id=>questions.indexOf(id)+1).join(', ')}</p>}
            <div className="legend desktop"><span className="flex"><i/>Answered</span><span className="flex"><i/>Current</span><span className="flex"><i/>Upcoming</span></div>
          </article>
          <article className="tip desktop"><h3 className="flex"><Icon name="Lightbulb"/>Study tip</h3><p>Unsure about a question? Mark it for review and come back before you submit.</p></article>
        </div>
      </div>
      <p className="desktop shortcuts">A – D &nbsp; Select an answer &nbsp; · &nbsp; Enter &nbsp; Next question</p>
    </section>
  </div>
}
