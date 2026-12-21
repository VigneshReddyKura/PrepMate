import { useState } from 'react'
import { requestJSON } from '../api'

const action = 'rounded-xl px-4 py-3 font-semibold disabled:opacity-50 '
const starter = '# Write the body of solve(values)\nresult = 0\nfor x in values:\n    result += x\nreturn result'

function Exercise({ lab, value, change, busy, run, report }) {
  return <div className="space-y-3 mt-4 border-t border-stone-200 pt-4">
    <h4 className="font-semibold text-base">{lab.title}</h4>
    <p>{lab.prompt}</p>
    <ul className="font-mono bg-stone-50 rounded-xl p-3">
      {lab.examples.map(([input, output], i) => <li key={i}>solve({JSON.stringify(input)}) → {output}</li>)}
    </ul>
    <details>
      <summary className="cursor-pointer text-indigo-800 font-semibold">Python guide</summary>
      <p className="mt-2">Write just the function body. The input values is a list of integers. Return one integer, even for an empty list. The starter adds every item.</p>
      <p>This practice subset supports integer variables, +, −, *, //, %, comparisons, if/elif/else, for x in values and len(values). Use spaces to indent. No imports, indexing or other functions.</p>
      <p>Use plain ASCII, fewer than 80 lines and up to 1,500 characters. Each test allows 2,500 steps.</p>
    </details>
    <details><summary className="cursor-pointer text-indigo-800 font-semibold">Show hint</summary>{lab.hint}</details>
    <label className="block font-medium">Python solution
      <textarea value={value} disabled={busy} onChange={e => change(e.target.value)}
        spellCheck={false} autoCapitalize="off" autoCorrect="off" maxLength={1500} rows={8}
        className="block w-full font-mono text-base rounded-xl bg-slate-950 text-teal-50 p-4 mt-2 leading-6"/>
    </label>
    <p className="text-xs text-gray-600">Code goes to PrepMate for checking. Only completed exercise IDs are saved. Drafts disappear on reload or leaving Core.</p>
    <div className="flex flex-wrap gap-2">
      <button className={action+'bg-indigo-50 text-indigo-900'} disabled={busy || !value.trim()} onClick={()=>run(false)}>Run examples</button>
      <button className={action+'bg-indigo-700 text-white'} disabled={busy || !value.trim()} onClick={()=>run(true)}>Submit all tests</button>
    </div>
    {report && <div role="status" className="space-y-2">
      <p className="font-semibold">{report.passed ? 'All tests passed · Progress saved' :
        report.results.filter(r=>r.ok).length+' of '+report.results.length+' checks passed'}</p>
      {report.results.map((r,i)=><p key={i} className={'p-2 rounded-lg font-mono text-xs '+(r.ok?'bg-teal-50 text-teal-900':'bg-amber-50 text-amber-950')}>
        {r.ok?'Pass':'Retry'} · {JSON.stringify(r.values)} · Expected {r.expected}, returned {r.actual}
      </p>)}
    </div>}
  </div>
}

export default function CareerPaths({initialLab, curriculum, update, learning, topics, bank, start, drafts, setDrafts, busy, setBusy}) {
  const [active,setActive] = useState(()=>[...curriculum.paths[curriculum.selected].steps,
    ...(curriculum.extra?.[curriculum.selected]||[])].includes(initialLab)?initialLab:'')
  const [report,setReport] = useState(null)
  const [error,setError] = useState('')
  const {paths, labs, selected, passed} = curriculum
  const steps = paths[selected].steps.map(key=>{
    const ids = Object.keys(bank).filter(id=>bank[id].topic===key)
    const correct = ids.filter(id=>learning.items[id]?.stage>0)
    const practice = learning.topics.find(t=>t.topic===key).practice
    const remaining = ids.filter(id=>!correct.includes(id))
    const quiz = [...new Set([...practice.filter(id=>remaining.includes(id)), ...remaining, ...practice, ...ids])].slice(0,5)
    return {key, quiz, correct:correct.length, done:correct.length>=3 && passed.includes(key)}
  })
  const completed = steps.filter(s=>s.done).length
  const next = steps.find(s=>!s.done)
  function open(key) {
    setActive(key)
    setReport(null)
    setError('')
  }
  async function send(path, options) {
    setBusy(true)
    setError('')
    setReport(null)
    try {
      const data = await requestJSON(path, options)
      if(data.curriculum) update(data.curriculum)
      if(data.results) setReport(data)
      else open('')
    } catch(e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <section className="space-y-4">
    <div className="bg-teal-950 text-teal-50 p-5 sm:p-6 rounded-2xl space-y-3">
      <label className="block text-sm font-medium">Career path
        <select disabled={busy} className="block mt-2 p-3 w-full bg-white text-teal-950 font-semibold text-lg rounded-xl" value={selected}
          onChange={e=>send('/core/path/'+e.target.value,{method:'PUT'})}>
          {Object.entries(paths).map(([key,path])=><option value={key} key={key}>{path.title}</option>)}
        </select>
      </label>
      <p>Keep three different questions correct in each topic and pass its Python exercise. A later miss can reopen a step. Switching paths keeps your progress.</p>
      <progress className="w-full h-2 accent-teal-300" aria-label="Steps completed" max={steps.length} value={completed}/>
      <p className="font-semibold">{completed} of {steps.length} steps complete · {next?'Next up · '+topics[next.key]:'Path complete'}</p>
    </div>
    {!start && <p>Resume or discard your paused quiz in Practice before starting a new quiz. Coding exercises are still available.</p>}
    {!active && error && <p role="alert">{error}</p>}
    {[...steps,...(curriculum.extra?.[selected]||[]).map(key=>({key}))].map(({key,quiz,correct,done},i)=><article key={key} className={'bg-white p-5 rounded-2xl border '+(next?.key===key?'border-teal-500':'border-stone-200')}>
      <h3 className="text-lg font-semibold">{quiz ? (i+1)+'. '+topics[key] : 'Bonus exercise'} {done && '✓'}</h3>
      <p className="mt-1 text-gray-600">{quiz ? correct+' correct' : 'Optional'} · {labs[key].title} {passed.includes(key)?'· Passed':''}</p>
      <div className="flex flex-wrap gap-2 mt-4">
        {start && quiz && <button disabled={busy} className={action+'bg-teal-800 text-white'} onClick={()=>start(quiz)}>Quiz · {topics[key]}</button>}
        <button disabled={busy} aria-expanded={active===key} className={action+'text-indigo-800 bg-indigo-50'} onClick={()=>open(active===key?'':key)}>
          {active===key?'Close exercise':'Code · '+labs[key].title}
        </button>
      </div>
      {active===key && <>
        <Exercise lab={labs[key]} value={drafts[key]??starter} busy={busy} report={report}
          change={value=>{setDrafts(old=>({...old,[key]:value}));setReport(null);setError('')}}
          run={submit=>send('/core/labs/'+key,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({source:drafts[key]??starter,submit})})}/>
        {error && <p role="alert" className="text-red-800 mt-3">{error}</p>}
      </>}
    </article>)}
  </section>
}
