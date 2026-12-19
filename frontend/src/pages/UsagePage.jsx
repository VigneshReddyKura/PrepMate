import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
export default function UsagePage() {
  const [data,setData]=useState(null);const [error,setError]=useState('');const [reload,setReload]=useState(0)
  useEffect(()=>{let active=true;requestJSON('/account/usage').then(r=>{if(active){setData(r);setError('')}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[reload])
  return <Layout><div className="max-w-2xl mx-auto space-y-5"><h1 className="text-2xl font-semibold">Your AI usage allowance</h1><p className="text-sm text-gray-500">The pilot has usage limits so practice stays manageable.</p>{error?<p role="alert" className="bg-red-50 text-red-700 rounded-xl p-4 text-sm">{error} <button onClick={()=>setReload(v=>v+1)} className="underline">Retry</button></p>:!data?<p role="status">Loading usage…</p>:<section className="rounded-2xl border border-gray-200 bg-white p-6 space-y-4"><p className="text-3xl font-semibold">{data.remaining} <span className="text-base font-normal text-gray-500">AI calls remaining today</span></p><progress aria-label="AI calls used today" className="w-full accent-indigo-600" value={data.calls_today} max={data.daily_limit||1} /><p className="text-sm text-gray-600">{data.calls_today} used of {data.daily_limit}. Resets {formatSavedDateTime(data.resets_at)}.</p><p className="text-sm text-gray-500">{data.note}</p><p className="text-xs text-gray-500">These are provider calls, not interview or speaking-session counts. Global capacity limits may also apply.</p></section>}<Link className="block text-sm font-semibold text-indigo-700" to="/research">Would a placement pass help you? Take the optional survey →</Link></div></Layout>
}
