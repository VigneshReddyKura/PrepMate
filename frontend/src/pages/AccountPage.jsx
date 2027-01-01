import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON, clearSession } from '../api'
import { clearMyDrafts } from '../studentSession'

const card='bg-white rounded-2xl border border-gray-200 p-5 space-y-4'
const field='block border border-gray-300 w-full mt-1 p-3 rounded-lg'

export default function AccountPage(){
  const navigate=useNavigate()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [password,setPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [open,setOpen]=useState(false)

  async function download(){
    setBusy(true)
    setError('')
    try {
      const data=await requestJSON('/account/export')
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      link.download='prepmate-work.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    } catch(e){setError(e.message)}
    finally {setBusy(false)}
  }

  async function remove(event){
    event.preventDefault()
    if(busy || confirmation!=='DELETE' || !password) return
    setBusy(true)
    setError('')
    const token=localStorage.getItem('access_token')
    try {
      await requestJSON('/account/delete',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({password,confirmation})})
      try {clearMyDrafts(token,[localStorage,sessionStorage])} catch { /* browser storage may be restricted */ }
      clearSession()
      navigate('/login',{replace:true,state:{deleted:true}})
    } catch(e){setError(e.message)}
    finally {setBusy(false);setPassword('')}
  }

  return <Layout><div className="max-w-2xl mx-auto space-y-5 text-sm leading-relaxed">
    <h1 className="text-2xl font-semibold">Account & privacy</h1>
    <section className={card}>
      <h2 className="text-lg font-semibold">Your saved work</h2>
      <p>Download a JSON copy of your profile, preferences, resumes, plans, Core quiz history, timed mocks, pilot participation, learning records, career path and passed coding exercises, practice sessions, jobs, cover letters and feedback reports. This includes private text. Save it on a device you trust.</p>
      <button disabled={busy} className="bg-indigo-700 text-white font-semibold px-4 py-3 rounded-lg" onClick={download}>Download my work</button>
      <p>On shared computers, choose Shared computer at sign-in or clear drafts when logging out. Close all PrepMate tabs and remove any downloaded files.</p>
      <div className="flex gap-4 flex-wrap text-indigo-700 underline"><Link to="/privacy">Data and privacy</Link><Link to="/pilot">Core pilot invitations and withdrawal</Link><Link to="/research">Survey and college pilot</Link><Link to="/feedback?feature=account">Account support</Link></div>
    </section>
    <section className={card}>
      <h2 className="text-lg font-semibold">Delete my account</h2>
      <p>This permanently removes your account and saved preparation, including interview history and resumes. Download your work first if you want a copy. You cannot undo this.</p>
      {!open ? <button className="text-red-700 underline" disabled={busy} onClick={()=>setOpen(true)}>Review account deletion</button> :
        <form onSubmit={remove} className="space-y-4">
          <p>Joined with Google? <Link className="text-indigo-700 underline" to="/login?mode=forgot">Set a password</Link> first, then come back here with it.</p>
          <label className="block">Current password<input required type="password" autoComplete="current-password" className={field} value={password} maxLength={128} onChange={e=>setPassword(e.target.value)}/></label>
          <label className="block">Type DELETE to confirm<input required autoComplete="off" className={field} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
          <div className="flex gap-4 flex-wrap">
            <button disabled={busy} type="button" className="underline" onClick={()=>{setOpen(false);setPassword('');setConfirmation('');setError('')}}>Cancel</button>
            <button disabled={busy||!password||confirmation!=='DELETE'} className="rounded-xl bg-red-700 text-white px-4 py-3 disabled:opacity-50">Permanently delete my account</button>
          </div>
        </form>}
    </section>
    {busy && <p role="status">Working…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div></Layout>
}
