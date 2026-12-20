import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import Layout from '../components/Layout'
import {requestJSON} from '../api'
import {formatSavedDateTime} from '../dates'

const card='rounded-2xl bg-white border border-stone-200 p-5 space-y-4'
const primary='inline-block rounded-xl bg-teal-800 px-4 py-3 text-white font-semibold disabled:opacity-50'
const link='font-semibold text-indigo-800 underline'
const weeks=[
  ['Set your starting score','Answer all 10 questions in a General placement mock. Your first fully answered attempt this week sets your baseline.','Take the baseline mock','/core?tab=mocks&track=general'],
  ['Review difficult topics','Finish one adaptive quiz. Come back on another day for a spaced review.','Open learning plan','/core?tab=plan'],
  ['Apply a skill','Choose a career path and pass a new Python exercise. Already passed them all? Try a path quiz.','Explore career paths','/core?tab=paths'],
  ['Check your progress','Answer all 10 questions in a new General placement mock. Your first complete attempt this week counts.','Take the follow-up mock','/core?tab=mocks&track=general']
]

export default function CorePilotPage(){
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [agree,setAgree]=useState(false)
  const [code,setCode]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let live=true
    requestJSON('/core-pilot').then(r=>{if(live)setData(r)}).catch(e=>{if(live)setError(e.message)})
    return ()=>{live=false}
  },[reload])
  async function change(path,method,body,message){
    setBusy(true)
    setNotice('')
    setError('')
    try{
      const result=await requestJSON('/core-pilot'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      setData(result)
      setConfirm(false)
      setAgree(false)
      setCode('')
      setNotice(message)
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  const m=data?.member
  const finished=m?.week>4
  const rate=value=>change('/rating','PUT',{useful:value},value===null?'Rating removed.':'Rating saved.')
  return <Layout><div className="max-w-2xl mx-auto space-y-5 text-sm leading-relaxed">
    <header className="rounded-2xl bg-teal-950 text-teal-50 p-6 space-y-3">
      <p className="text-teal-200 font-semibold">PrepMate Core · Four weeks</p>
      <h1 className="text-3xl font-bold">{m?finished?'Pilot complete':'Week '+m.week+' of 4':'Student pilot'}</h1>
      <p>{m?'Joined '+formatSavedDateTime(m.joined)+' · '+(finished?'Ended ':'Ends ')+formatSavedDateTime(m.ends):
        'Try two short mocks, spaced practice and coding exercises. Allow about 15 minutes twice a week. No resume or AI credits needed.'}</p>
      {m && <p>Baseline · {m.baseline==null?'—':m.baseline+'/10'} · Follow-up · {m.followup==null?'—':m.followup+'/10'}</p>}
      {m?.baseline!=null && m?.followup!=null && <p>Change · {(m.followup-m.baseline)*10} percentage points. Different questions can affect scores.</p>}
    </header>
    {!data && !error && <p role="status">Checking enrollment…</p>}
    {notice && <p role="status" className="text-teal-900 font-semibold">{notice}</p>}
    {error && <p role="alert" className="text-red-800">{error} <button className="underline" onClick={()=>{setError('');setReload(n=>n+1)}}>Check status again</button></p>}
    {data && !m && !data.withdrawn && <section className={card}>
      {data.open?<form className="space-y-4" onSubmit={e=>{e.preventDefault();change('/join','POST',{code:code.trim(),agree,consent:data.consent},'You joined the Core pilot.')}}>
        <h2 className="text-xl font-semibold">Join with your invitation</h2>
        <p>Enrollment closes by {formatSavedDateTime(data.closes)}. Only use your own single-use code.</p>
        <p>Joining is voluntary and has no effect on grades, placement eligibility or ordinary PrepMate access. You can leave at any time.</p>
        <p>For 28 days we count your quizzes, newly passed exercises and answered mocks. We save two General mock scores and your optional usefulness rating. The owner sees group statistics for up to 90 days after joining. No individual answers, names or resumes appear in that report.</p>
        <p>Leaving removes your pilot record and rating from future reports. Your ordinary work and standard activity tracking are separate. <Link className={link} to="/privacy">Read the privacy details</Link></p>
        <label className="block">Invitation code<input className="block w-full p-3 mt-1 rounded-xl border" autoComplete="off" spellCheck={false} required maxLength={80} value={code} onChange={e=>setCode(e.target.value)}/></label>
        <label className="flex gap-3 items-start"><input type="checkbox" className="size-5 shrink-0" checked={agree} onChange={e=>setAgree(e.target.checked)}/>I agree to join this pilot and to the group reporting described above.</label>
        <button className={primary} disabled={busy||!agree||!code.trim()}>Join Core pilot</button>
      </form>:<>
        <h2 className="font-semibold text-xl">Enrollment is closed</h2>
        <p>Core practice is available without an invitation. If you received a code, check the enrollment dates with your coordinator.</p>
        <Link to="/core" className={primary}>Practise independently</Link>
      </>}
    </section>}
    <section className={card}>
      <h2 className="font-semibold text-xl">Your four-week plan</h2>
      {weeks.map(([title,description,label,to],i)=>{
        const w=m?.weeks[i]
        const current=m?.week===i+1
        return <article key={title} className={'p-4 rounded-xl space-y-2 '+(current?'bg-teal-50 border border-teal-600':'bg-stone-50')}>
          <h3 className="font-semibold">Week {i+1} · {title}</h3>
          <p>{description}</p>
          {w && i<m.week && <p className="text-gray-600">{w.quizzes} {w.quizzes===1?'quiz':'quizzes'} · {w.labs} new exercise {w.labs===1?'pass':'passes'} · {w.mocks} {w.mocks===1?'mock':'mocks'}</p>}
          {current && <Link to={to} className={primary}>{label}</Link>}
        </article>
      })}
      {m && <p>Each week lasts seven days from joining. Finish any earlier mock before starting a new General mock. Mocks started before joining cannot set your baseline.</p>}
    </section>
    {m && <section className={card}>
      <h2 className="text-lg font-semibold">Has Core been useful so far?</h2>
      <p>Optional · {m.useful==null?'No rating saved':m.useful?'You chose yes':'You chose no'}</p>
      <div className="flex gap-5 flex-wrap">
        {!finished && [true,false].map(v=><button key={String(v)} aria-pressed={m.useful===v} disabled={busy} className={link} onClick={()=>rate(v)}>{v?'Yes':'No'}</button>)}
        {m.useful!=null && <button className={link} disabled={busy} onClick={()=>rate(null)}>Remove rating</button>}
      </div>
      <p><Link className={link} to="/feedback?pilot=core">Send written feedback</Link> separately. The owner can see your message and account reference. Avoid private information.</p>
      <button className="underline text-red-800" disabled={busy} onClick={()=>setConfirm(!confirm)}>{confirm?'Cancel':'Leave Core pilot'}</button>
      {confirm && <div className="space-y-3"><p>This removes your pilot counts, scores and rating from future reports. Ordinary saved work stays. Your invitation cannot be reused.</p>
        <button className={primary} disabled={busy} onClick={()=>change('','DELETE',undefined,'You left the pilot. Your regular practice is saved.')}>Confirm withdrawal</button></div>}
    </section>}
    <Link className={link} to="/feedback">Report a problem</Link>
  </div></Layout>
}
