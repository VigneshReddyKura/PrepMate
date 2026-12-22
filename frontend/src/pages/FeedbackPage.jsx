import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
const features = {dashboard:'Dashboard',resume:'Resume',roadmap:'Preparation plan',interview:'Mock interview',communication:'Speaking practice',pitch:'Elevator pitch',job_match:'Job matching',cover_letter:'Cover letters',jobs:'Target jobs',core:'Core practice',account:'Account or recovery',other:'Something else'}
const field='w-full border border-gray-300 rounded-xl px-3 py-2.5 mt-2 text-sm bg-white'
export default function FeedbackPage() {
  const [params]=useSearchParams()
  const corePilot = params.get('pilot') === 'core'
  const pilot = corePilot || params.get('pilot') === '1'
  const [feature,setFeature]=useState(features[params.get('feature')] ? params.get('feature') : 'other')
  const [category,setCategory]=useState(pilot ? 'suggestion' : 'problem')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [reports,setReports]=useState([])
  const [reload,setReload]=useState(0)
  const request=useRef(null)
  useEffect(()=>{let active=true;requestJSON('/feedback').then(r=>{if(active)setReports(r.reports)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[reload])
  async function submit(e) {
    e.preventDefault();if(busy)return
    setBusy(true);setError('');setNotice('')
    if (pilot && !message.trim()) { setBusy(false); setError('Add a comment before sending your pilot feedback.'); return }
    const content={feature,category,message:(corePilot ? '[Core pilot] ' : pilot ? '[Student pilot] ' : '') + message.trim()}
    if(!request.current || request.current.content!==JSON.stringify(content))request.current={content:JSON.stringify(content),body:{id:crypto.randomUUID(),...content}}
    try {await requestJSON('/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request.current.body)});setNotice('Feedback saved. Thank you for helping improve PrepMate.');setMessage('');request.current=null;setReload(v=>v+1)}catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <Layout><div className="max-w-2xl mx-auto space-y-6"><header><h1 className="text-2xl font-semibold">Feedback & support</h1><p className="text-sm text-gray-500 mt-2">Tell us what worked, what did not, or where you got stuck.</p></header><form onSubmit={submit} className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4"><fieldset disabled={busy} className="space-y-4"><label className="block text-sm">Feature<select className={field} value={feature} onChange={e=>setFeature(e.target.value)}>{Object.entries(features).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label><label className="block text-sm">What would you like to share?<select className={field} value={category} onChange={e=>setCategory(e.target.value)}><option value="problem">Report a problem</option><option value="useful">The feedback was useful</option><option value="not_useful">The feedback was not useful</option><option value="suggestion">Suggest an improvement</option></select></label><label className="block text-sm">{params.get('pilot') === '1' ? 'What did you try? Where did you get stuck? What would bring you back tomorrow?' : 'Details (optional)'}<textarea rows={5} required={pilot} maxLength={pilot ? 1980 : 2000} className={field} value={message} onChange={e=>setMessage(e.target.value)} placeholder="What were you trying to do? What would have helped?" /></label><p className="text-xs text-gray-500">Your account ID is attached for support. No recording, resume or transcript is attached automatically. Please leave out passwords and personal documents.</p><button className="bg-indigo-600 text-white rounded-xl px-5 py-3 text-sm font-medium">{busy?'Saving…':'Send feedback'}</button></fieldset></form>{error&&<p role="alert" className="text-red-700 bg-red-50 p-3 rounded-xl text-sm">{error}</p>}{notice&&<p role="status" className="bg-indigo-50 text-indigo-800 p-3 rounded-xl text-sm">{notice}</p>}<section><h2 className="font-semibold">Your recent reports</h2>{reports.length ? <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl bg-white mt-3">{reports.map(r=><li key={r.id} className="p-4 text-sm flex justify-between gap-3"><div>{features[r.feature]||r.feature}<p className="text-xs text-gray-400 mt-1">{formatSavedDateTime(r.created_at)}</p></div><span className="text-gray-500 capitalize">{r.status}</span></li>)}</ul>:<p className="text-sm text-gray-500 mt-3">Submitted reports will appear here.</p>}</section></div></Layout>
}
