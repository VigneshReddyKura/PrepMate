import {useState} from 'react'
import {requestJSON} from '../api'
import {delivery} from '../intelligence'

export default function DeliveryCheck({blob,api=requestJSON}){
  const [audio,setAudio]=useState(null)
  const [text,setText]=useState('')
  const [seconds,setSeconds]=useState('')
  const [metrics,setMetrics]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const duration=metrics?.duration_seconds||Number(seconds)
  const {count,wpm,fillers}=delivery(text,duration)
  async function measure(){
    const form=new FormData()
    form.append('audio',blob||audio,'practice.audio')
    setBusy(true)
    setError('')
    try{
      const data=await api('/intelligence/delivery',{method:'POST',body:form})
      setMetrics(data.metrics)
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  return <section className="rounded-2xl border border-teal-200 bg-teal-50 text-teal-950 space-y-3 p-4 mt-4 text-sm">
    <h2 className="font-semibold text-lg">Speaking check · No AI</h2>
    <p>Measure timing on PrepMate’s server without storing the recording or sending it to Gemini. Use 8–130 seconds of WAV, WebM, Ogg or M4A up to 10 MB.</p>
    {!blob && <label className="block font-semibold">Optional recording<input type="file" accept="audio/*" className="block w-full mt-2 font-normal" disabled={busy}
      onChange={e=>{setAudio(e.target.files?.[0]);setMetrics(null);setError('')}}/></label>}
    {(blob||audio) && <button disabled={busy} type="button" className="rounded-xl bg-teal-800 text-white px-4 py-3 font-semibold" onClick={measure}>{busy?'Measuring…':'Measure duration and pauses'}</button>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {metrics?<div role="status">
      <p className="font-semibold">{duration} seconds · {metrics.long_pauses.length} long {metrics.long_pauses.length===1?'pause':'pauses'}</p>
      <p>{metrics.pause_measurement}</p>
      {metrics.long_pauses.map(p=><p key={p.start_seconds}>At {p.start_seconds}s · {p.duration_seconds}s quiet</p>)}
    </div>:<label className="block">Or enter speaking time in seconds
      <input className="block p-2 rounded-lg border mt-1 bg-white w-36" type="number" min="1" max="3600" value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>}
    <label className="block">Your transcript, including any fillers
      <textarea rows={4} maxLength={12000} value={text} className="block w-full rounded-xl bg-white border p-3 mt-1" onChange={e=>setText(e.target.value)}/></label>
    <p>Text stays on this screen. No automatic transcription. A script gives only an estimated pace.</p>
    {count>0 && <div className="bg-white rounded-xl p-3 space-y-2">
      <p className="font-semibold">{count} {count===1?'word':'words'} · {fillers.length} possible {fillers.length===1?'filler':'fillers'}</p>
      {fillers.length>0 && <p>Check these in context · {fillers.slice(0,15).join(', ')}. Try a brief pause instead of a filler.</p>}
      {wpm && duration>=1 && duration<=3600?<p>{wpm} words per minute · {wpm>165?'Try slowing down at key points.':wpm<95?'Listen for long gaps and try a shorter pause.':'Check that important details are easy to follow.'}</p>:<p>Enter a valid duration to see your pace.</p>}
    </div>}
  </section>
}
