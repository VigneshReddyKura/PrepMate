import {useState} from 'react'
import {requestJSON} from '../api'
import {formatSavedDateTime} from '../dates'

const button='rounded-xl px-4 py-3 font-semibold bg-teal-800 text-white disabled:opacity-50'
const secondary='text-indigo-800 underline py-2 font-semibold'
const actions={
  prepare:['Prepare private invitations','Create one fixed batch. Enrollment stays closed. Save the codes now. Each is shown only once.'],
  open:['Open enrollment','Allow students with unused codes to join. The first opening starts a seven-day window. Pausing does not extend it.'],
  pause:['Pause enrollment','New claims will stop. Existing participants can continue.'],
  replace:['Replace unused codes','All previously unused codes will stop working. Existing members keep their progress.']
}

function Results({data}){
  const rows=[
    ['Active in first 24 hours',data.activation],
    ...data.weeks.map((entry,i)=>['Practised in week '+(i+1),entry]),
    ['Baseline completed',data.baseline],['Both mocks completed',data.paired],['Rated useful',data.helpful]
  ]
  return <div className="space-y-3">
    <h3 className="font-semibold text-lg">Group results · {data.enrolled} enrolled</h3>
    <dl className="grid gap-2 sm:grid-cols-2">{rows.map(([label,r])=><div key={label} className="rounded-xl bg-stone-50 p-3">
      <dt>{label}</dt><dd className="font-semibold">{r?Math.round(100*r.count/r.total)+'% ('+r.count+'/'+r.total+')':'—'}</dd></div>)}</dl>
    <p>Mean change among matched scores · <strong>{data.change==null?'—':data.change+' percentage points'}</strong></p>
    <p>Only students who reached the end of each window enter its rate. Useful ratings use respondents. The mean includes all available pairs from weeks 1 and 4. Small or immature groups show a dash.</p>
    <p>Activity means a quiz, a new exercise pass or a mock with answers. Test accounts, withdrawals and enrollments 90 days or older are excluded. Score changes are descriptive and can reflect practice or question difficulty.</p>
  </div>
}

export default function CorePilotAdmin(){
  const [status,setStatus]=useState(null)
  const [codes,setCodes]=useState([])
  const [capacity,setCapacity]=useState(40)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [pending,setPending]=useState('')
  const [results,setResults]=useState(null)
  async function run(action){
    setBusy(true)
    setError('')
    try{
      if(action==='results'){
        setResults((await requestJSON('/admin/core-pilot/results')).results)
      }else{
        const response=await requestJSON('/admin/core-pilot',action?{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action,revision:status.revision||'',capacity})
        }:undefined)
        setStatus(response.status)
        setResults(null)
        if(response.codes?.length)setCodes(response.codes)
      }
    }catch(e){setError(e.message)}
    finally{setPending('');setBusy(false)}
  }
  const offer=name=><button type="button" disabled={busy} className={button} onClick={()=>setPending(name)}>{actions[name][0]}</button>
  return <section className="bg-white rounded-2xl border border-teal-200 p-5 space-y-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Invite-only Core pilot</h2>
      <button disabled={busy} className={secondary} onClick={()=>run('')}>{status?'Refresh enrollment':'Load pilot controls'}</button>
    </div>
    <p>30–50 students · Four weeks each · One code per person. No automated invitations.</p>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {status && !status.prepared && (status.configured?<div className="flex flex-wrap items-end gap-3">
      <label>Seats<input type="number" min={30} max={50} disabled={busy||!!pending} value={capacity} onChange={e=>setCapacity(Number(e.target.value))} className="block border rounded-lg p-2 mt-1"/></label>
      {Number.isInteger(capacity)&&capacity>=30&&capacity<=50?offer('prepare'):<p>Choose a whole number from 30 to 50.</p>}
    </div>:<p>Configure the primary owner account before creating invitations.</p>)}
    {status?.prepared && <>
      <p className="text-base font-semibold">{status.expired?'Enrollment ended':!status.remaining?'All codes used':status.open?'Enrollment open':'Enrollment paused'} · {status.remaining} of {status.capacity} codes unused</p>
      {status.closes && <p>Enrollment deadline · {formatSavedDateTime(status.closes)}</p>}
      {!!codes.length && <div className="space-y-3 p-4 bg-amber-50 rounded-xl">
        <p>Save these codes privately before leaving. Send one per student alongside {window.location.origin}/pilot after opening enrollment. Keep codes out of URLs and group chats.</p>
        <a className={secondary} download="prepmate-private-invitations.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(codes.join('\n'))}>Download {codes.length} private codes</a>
        <button className={secondary+' block'} onClick={()=>setCodes([])}>I saved them · Clear from page</button>
      </div>}
      <div className="flex gap-4 flex-wrap">
        {status.open && offer('pause')}
        {!status.open && !status.expired && status.remaining>0 && !codes.length && <>{offer('open')}{offer('replace')}</>}
        <button disabled={busy} className={secondary} onClick={()=>run('results')}>Load group results</button>
      </div>
      {results && <Results data={results}/>}
    </>}
    {pending && <div className="space-y-2 bg-indigo-50 p-4 rounded-xl">
      <p>{actions[pending][1]}</p>
      <div className="flex gap-4 flex-wrap"><button className={button} disabled={busy} onClick={()=>run(pending)}>Confirm · {actions[pending][0]}</button>
        <button className={secondary} disabled={busy} onClick={()=>setPending('')}>Cancel</button></div>
    </div>}
  </section>
}
