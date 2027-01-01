import {useRef,useState} from 'react'
import {requestJSON} from '../api'
import {MistakeNote} from './Mistakes'

const issues=['Incorrect answer key','Unclear wording','Explanation needs work','Another issue']

export default function QuestionReview({question,solution,choice}){
  const [kind,setKind]=useState(issues[0])
  const [details,setDetails]=useState('')
  const [busy,setBusy]=useState(false)
  const [sent,setSent]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(null)
  const lock=useRef(false)
  const reasons=solution.reasons
  async function report(event){
    event.preventDefault()
    if(lock.current||sent)return
    lock.current=true
    setBusy(true)
    setError('')
    try{
      const message='[Core v1 · '+question.id+'] '+kind+(details.trim()?' — '+details.trim():'')
      if(pending.current?.message!==message){
        pending.current={id:crypto.randomUUID(),feature:'core',category:'problem',message}
      }
      await requestJSON('/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending.current)})
      setSent(true)
      setDetails('')
    }catch(e){setError(e.message)}
    finally{lock.current=false;setBusy(false)}
  }
  return <div className="space-y-3 text-sm">
    {reasons?.[choice] && <p className="rounded-xl p-3 text-amber-950 bg-amber-50"><strong>Why your choice missed</strong> · {reasons[choice]}</p>}
    {choice!==solution.answer && <MistakeNote names={solution.traps?.[choice]}/>}
    {reasons && <details>
      <summary className="cursor-pointer font-semibold text-indigo-800">Compare all options</summary>
      <ul className="mt-2 space-y-2">{question.options.map((option,i)=><li key={i}>
        <strong>{'ABCD'[i]}. {option}</strong> · {i===solution.answer?'Correct. '+solution.explanation:reasons[i]}
      </li>)}</ul>
    </details>}
    {sent?<p role="status" className="text-teal-800">Report saved for {question.id}. Your score is unchanged.</p>:<details>
      <summary className="text-gray-600 cursor-pointer underline">Report a question · {question.id}</summary>
      <form className="mt-3 space-y-3" onSubmit={report}>
        <fieldset className="space-y-3 min-w-0" disabled={busy}>
          <label className="block">Issue<select value={kind} onChange={e=>setKind(e.target.value)} className="mt-1 p-2 w-full rounded-lg border bg-white">{issues.map(issue=><option key={issue}>{issue}</option>)}</select></label>
          <label className="block">What should we check? (optional)<textarea value={details} onChange={e=>setDetails(e.target.value)} maxLength={500} className="block mt-1 p-2 w-full rounded-lg border bg-white"/></label>
          <p>Support receives your account ID, question ID and report. Your choice and score are not attached. Leave out personal details.</p>
          <button className="bg-indigo-700 rounded-lg px-4 py-2 font-semibold text-white">{busy?'Sending…':'Send question report'}</button>
        </fieldset>
        {error&&<p role="alert" className="text-red-700">{error}</p>}
      </form>
    </details>}
  </div>
}
