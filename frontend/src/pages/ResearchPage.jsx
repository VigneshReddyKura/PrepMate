import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { plans, employers, sources } from '../research'

const button = 'rounded-xl bg-indigo-700 text-white font-semibold px-4 py-3 disabled:opacity-50'
const field = 'block w-full bg-white border border-gray-300 rounded-lg p-3 mt-2'
const card = 'bg-white border border-gray-200 rounded-2xl p-5 sm:p-7 space-y-5'
const empty = {plan:'', company:'', source:'skip'}

export default function ResearchPage() {
  const [data,setData] = useState(null)
  const [form,setForm] = useState(empty)
  const [code,setCode] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [revision,reload] = useState(0)

  useEffect(()=>{
    let active = true
    requestJSON('/placement-research').then(result=>{
      if (active) {
        setData(result)
        setForm(result.response || empty)
        setError('')
      }
    }).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[revision])

  async function save(action) {
    if (busy) return
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const body = {action, expected_version:data.version}
      if (action==='respond') body.response=form
      if (action==='join') body.code=code
      const result=await requestJSON('/placement-research',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      setData(result)
      if (action==='remove') setForm(empty)
      setCode('')
      setNotice({respond:'Response saved.',remove:'Response removed.',join:'You joined the college pilot.',leave:'You left the college pilot.'}[action])
    } catch(e) { setError(e.message) }
    finally { setBusy(false) }
  }

  function select(key,title,options) {
    return <label className="block font-medium">{title}
      <select className={field} required value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}>
        {key==='company' && <option value="">Choose a preference</option>}
        {Object.entries(options).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  }

  return <Layout><div className="max-w-3xl mx-auto space-y-5 text-sm leading-relaxed">
    <header><p className="text-indigo-700 font-semibold mb-2">Optional student survey</p>
      <h1 className="text-3xl font-semibold tracking-tight">Shape PrepMate</h1>
      <p className="mt-3 text-gray-600">These are possible future passes for extra mock interviews and speaking practice. No purchase, payment details or changes to your current allowance.</p>
    </header>
    {!data && !error && <p role="status">Loading your choices…</p>}
    {data && <form onSubmit={e=>{e.preventDefault();save('respond')}}>
      <fieldset className={card+' min-w-0'} disabled={busy}>
        <legend className="sr-only">Placement pass survey</legend>
        <h2 className="text-lg font-semibold">Which would you choose at these prices?</h2>
        <div className="grid gap-2">{Object.entries(plans).map(([id,label])=>
          <label key={id} className={'rounded-xl border p-4 flex items-center gap-3 cursor-pointer '+(form.plan===id?'bg-indigo-50 border-indigo-500':'border-gray-200')}>
            <input required name="plan" type="radio" className="accent-indigo-700" checked={form.plan===id} onChange={()=>setForm({...form,plan:id})}/>{label}
          </label>)}</div>
        {select('company','Which interview practice would you use most?',employers)}
        {select('source','How did you discover PrepMate? (optional)',sources)}
        <p className="text-gray-600">We save one response with your account and show the owner group totals. You can edit or remove your response here.</p>
        <div className="flex gap-4 flex-wrap"><button className={button}>{data.response?'Update response':'Save response'}</button>
          {data.response && <button type="button" className="underline" onClick={()=>save('remove')}>Remove response</button>}</div>
      </fieldset>
    </form>}
    {error && <p role="alert">{error} <button className="underline" onClick={()=>reload(v=>v+1)}>Reload saved choices</button></p>}
    {notice && <p role="status" className="font-semibold text-teal-800">{notice}</p>}
    {data && (data.enrolled || data.available) && <section className={card}>
      <h2 className="text-lg font-semibold">College pilot · {data.enrolled || data.available}</h2>
      <p>Joining is separate from the survey. For four weeks your practice participation contributes to an owner-only group report available for up to 90 days. The coordinator has no access to your answers or resume. Leave here to stop inclusion in future reports.</p>
      {data.enrolled ? <button disabled={busy} className="underline" onClick={()=>save('leave')}>Leave college pilot</button> :
        <form className="space-y-4" onSubmit={e=>{e.preventDefault();save('join')}}>
          <label>Invitation code<input className={field} required autoComplete="off" maxLength={100} value={code} onChange={e=>setCode(e.target.value)}/></label>
          <label className="flex gap-2"><input required type="checkbox"/>I agree to include my participation in this pilot.</label>
          <button className={button} disabled={busy}>Join college pilot</button>
        </form>}
    </section>}
  </div></Layout>
}
