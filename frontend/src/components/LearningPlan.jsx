import { formatSavedDateTime } from '../dates'

const card='rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4'
const action='rounded-xl bg-indigo-700 text-white px-4 py-3 font-semibold hover:bg-indigo-800'
const countLabel=n=>n+' question'+(n===1?'':'s')

// The Practice tab's one main action.
export function NextSet({learning,bank,topics,start}){
  const {recommended,due,seen,next_due}=learning
  const review=recommended.filter(key=>due.includes(key)).length
  const fresh=recommended.length-review
  return <section className="rounded-2xl border border-indigo-200 bg-linear-to-br from-indigo-100 to-indigo-50 p-5 sm:p-6 space-y-3">
    {!!recommended.length&&<p className="text-gray-600">{seen?'Your next set':'Your first set'} · about {recommended.length} min</p>}
    <h2 className="text-2xl font-semibold tracking-tight">{!recommended.length?'You’re caught up':!seen?'Find your starting point':[review&&review+' to review',fresh&&fresh+' new'].filter(Boolean).join(', ')}</h2>
    {recommended.length?<button className={action+' w-full text-base sm:w-auto sm:px-10'} onClick={()=>start(recommended)}>Start {countLabel(recommended.length)}</button>:
      <p>Your next review is {formatSavedDateTime(next_due)}. You can still choose a topic below.</p>}
    {!!recommended.length&&<Reasons {...{learning,bank,topics}}/>}
  </section>
}

function Reasons({learning,bank,topics}){
  return <details>
    <summary className="cursor-pointer font-medium text-indigo-900">Why these questions?</summary>
    {learning.reason&&<p className="mt-2">{learning.reason}</p>}
    <ul className="divide-y divide-indigo-100 mt-2">
      {learning.recommended.map(key=>{
        const q=bank[key]
        const item=learning.items[key]
        return <li key={key} className="py-2 flex gap-1 justify-between flex-wrap">
          <span>{topics[q.topic]} · {q.concept}</span>
          <span className="text-xs font-semibold text-indigo-800">{item ? item.stage===0 ? 'Missed last time' : 'Spaced review' : 'New · '+q.difficulty}</span>
        </li>
      })}
    </ul>
    <p className="text-xs text-gray-600">Your daily time budget sets the length. Earlier reviews come first, with space for new topics when available.</p>
  </details>
}

function Recommendation({learning,bank,topics,start}){
  const {recommended,due,seen,next_due}=learning
  const reviewCount=recommended.filter(key=>due.includes(key)).length
  const newCount=recommended.length-reviewCount
  return <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 sm:p-6 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-xl tracking-tight">{!seen?'Find your starting point':recommended.length?'Your next set':'You’re caught up'}</h2>
      <span className="bg-white rounded-full px-3 py-1 font-semibold text-indigo-900">{due.length} due now</span>
    </div>
    <p className="text-gray-700">{!seen?'Start with questions from different topics. Your answers will shape the next set.':
      recommended.length ? [reviewCount && countLabel(reviewCount)+' to review',newCount && countLabel(newCount)+' to explore'].filter(Boolean).join(' · ') :
      'Your next scheduled review is '+formatSavedDateTime(next_due)+'. Daily and custom quizzes are still available.'}</p>
    {learning.reason && <p>{learning.reason}</p>}
    {!!recommended.length && <Reasons {...{learning,bank,topics}}/>}
    <div className="flex flex-wrap items-center gap-4">
      {!!recommended.length && <button className={action} onClick={()=>start(recommended)}>Start adaptive set · {recommended.length}</button>}
    </div>
  </section>
}

function Queue({ids,learning,bank,topics,start,upcoming=false}){
  if(!ids.length)return null
  const row=key=>{
    const q=bank[key]
    const item=learning.items[key]
    return <li key={key} className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0"><p className="font-semibold">{q.concept}</p>
        <p className="text-xs text-gray-600">{topics[q.topic]} · {q.difficulty}</p>
        <p className="text-xs">{upcoming?formatSavedDateTime(item.due):item.stage?'Scheduled recall':'Last answer incorrect'} · {item.misses} missed in {item.attempts} {item.attempts===1?'attempt':'attempts'}</p>
      </div>
      {!upcoming && start && <button className="shrink-0 rounded-xl bg-indigo-50 px-4 py-2.5 font-semibold text-indigo-900 hover:bg-indigo-100" aria-label={'Review '+q.concept} onClick={()=>start([key])}>Review</button>}
    </li>
  }
  return <details className={card} open={!upcoming}>
    <summary className="cursor-pointer text-base font-semibold">{upcoming?'Upcoming reviews':'Due for review'} ({ids.length})</summary>
    {!upcoming && start && <button className={action} onClick={()=>start(ids.slice(0,10))}>Review {countLabel(Math.min(ids.length,10))}</button>}
    <ul className="divide-y divide-stone-200">{ids.slice(0,5).map(row)}</ul>
    {ids.length>5 && <details><summary className="cursor-pointer font-semibold text-indigo-800">Show {ids.length-5} more</summary><ul className="divide-y divide-stone-200">{ids.slice(5).map(row)}</ul></details>}
  </details>
}

// Topics the student has started come first. The rest stay one tap away.
function TopicGroup({rows,...rest}){
  const started=rows.filter(row=>row.seen)
  const fresh=rows.filter(row=>!row.seen)
  if(!started.length||!fresh.length)return <TopicGrid rows={rows} {...rest}/>
  return <><TopicGrid rows={started} {...rest}/>
    <details className="mt-3"><summary className="cursor-pointer py-2 font-semibold text-indigo-800">{fresh.length} {fresh.length===1?'topic':'topics'} not started</summary><TopicGrid rows={fresh} {...rest}/></details></>
}

function TopicGrid({rows,topics,start}){
  return <div className="grid gap-3 sm:grid-cols-2">
    {rows.map(row=><article key={row.topic} className="rounded-xl border border-stone-200 p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{topics[row.topic]}</h3>
        <strong className="text-teal-800">{row.mastery===null?'—':row.mastery+'%'}</strong></div>
      <progress aria-label={topics[row.topic]+' mastery'} value={row.mastery??0} max="100" className="w-full h-2 accent-teal-700"/>
      <p className="text-xs text-gray-600">{row.seen}/{row.total} seen · {row.accuracy!=null && row.accuracy+'% accuracy · '} {row.retained} retained · {row.due} due</p>
      <p>Suggested level · {row.level}</p>
      {start && !!row.practice.length && <button className="text-left mt-auto pt-2 text-indigo-700 font-semibold" aria-label={'Practise '+topics[row.topic]} onClick={()=>start(row.practice)}>Practise {countLabel(row.practice.length)} →</button>}
      {!row.practice.length && <p className="text-teal-800">Caught up</p>}
    </article>)}
  </div>
}

export default function LearningPlan({learning,bank,topics,areas,start,resume,refresh,refreshing}){
  const {repeated,due,upcoming}=learning
  return <>
    {start?<Recommendation {...{learning,bank,topics,start}}/>:
      <section className={card}><p>Finish or discard your paused quiz before starting another set.</p>
        <button className={action} onClick={resume}>Resume quiz</button></section>}
    <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-gray-600">
      <p>Times are shown in your local time zone.</p>
      <button className="underline text-indigo-700 font-semibold p-2" disabled={refreshing} onClick={refresh}>{refreshing?'Refreshing…':'Refresh plan'}</button>
    </div>
    {!!repeated.length && <section className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-3">
      <h2 className="font-semibold text-lg">Questions missed more than once</h2>
      <p>You missed these at least twice and haven’t corrected your latest answer.</p>
      <p className="font-medium">{repeated.map(key=>bank[key].concept).join(' · ')}</p>
      {start && <button className="underline font-semibold text-amber-950" onClick={()=>start(repeated.slice(0,10))}>Retry {countLabel(Math.min(10,repeated.length))}</button>}
    </section>}
    <Queue {...{learning,bank,topics,start}} ids={due}/>
    <Queue {...{learning,bank,topics,start}} ids={upcoming} upcoming/>
    <section className={card}>
      <h2 className="text-xl font-semibold">Topic mastery</h2>
      <p className="text-gray-600">These estimates combine how much you’ve covered with how well you recall answers over time. Unseen topics are unscored.</p>
      <details className="text-sm text-gray-700">
        <summary className="cursor-pointer underline font-medium">How mastery and difficulty work</summary>
        <p className="mt-3">Each question earns 50% credit for a first correct answer, then 75%, 90% and 100% on successful scheduled reviews. The topic average includes unseen questions at zero. Early repeats don’t increase credit. A miss resets that question and makes it due now.</p>
        <p className="mt-2">Review gaps grow from 1 to 3, 7, 14, 30 and 60 days. Retained means you answered correctly on at least one scheduled review.</p>
        <p className="mt-2">Get three different questions right at each level to move up. Two outstanding misses lower the suggested level by one. When that level runs out, nearby levels fill your set. These are practice estimates, not test grades.</p>
      </details>
      {areas ? [...new Set(Object.values(areas))].map(area=>{
        const rows=learning.topics.filter(row=>areas[row.topic]===area)
        const seen=rows.reduce((n,row)=>n+row.seen,0)
        return <details key={area} open={!!seen}>
          <summary className="cursor-pointer py-2 font-semibold">{area} · {seen}/{rows.reduce((n,row)=>n+row.total,0)} seen</summary>
          <TopicGroup {...{rows,topics,start}}/>
        </details>
      }) : <TopicGrid rows={learning.topics} {...{topics,start}}/>}
    </section>
  </>
}
