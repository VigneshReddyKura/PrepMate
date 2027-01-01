import {useState} from 'react'
import {Link} from 'react-router-dom'
import Brand from '../components/Brand'
import {checkService} from '../api'

const contact='kvigneshreddy963@gmail.com'
const topics=[
  ['I haven’t received my email', 'Check the spelling of your address, spam and college quarantine folders. On the sign-in page, choose Resend confirmation email once. If you signed up with the wrong address, sign up again with the right one. If your college blocks the message, ask its mail team or contact us below.'],
  ['My confirmation link doesn’t work', 'Some college mail systems open links before you do, which uses them up. Try signing in first, because your email may already be confirmed. If the email shows a code, sign in with your password and enter the code.'],
  ['My password link expired', 'Request a fresh recovery link. Open only the latest message, and complete the reset in the same tab. If you already submitted a password, try signing in with it first.'],
  ['I’m seeing too many requests', 'Wait for the time shown before trying again. On campus Wi-Fi, classmates can share an access limit. Ask your coordinator to stagger sign-ins if this continues.'],
  ['I’m joining a college pilot', 'Sign in, open the Core pilot page and enter your private invitation there. The optional interview and speaking program on the dashboard is separate. You can withdraw from Core through Account & privacy.'],
  ['I’m using a shared computer', 'Use shared computer mode when you sign in. Save work to your account before leaving. Log out from Settings, close all tabs and remove downloaded files from the computer.']
]

export default function HelpPage(){
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [diagnostic,setDiagnostic]=useState('')
  async function check(){
    const start=performance.now()
    setDiagnostic('')
    setBusy(true)
    setStatus('Checking access to saved work. The first connection can take a minute.')
    try{
      const response=await checkService(true)
      const id=response.headers.get('x-request-id')||''
      const timing=((performance.now()-start)/1000).toFixed(1)
      const ref=/^[0-9a-f-]{36}$/i.test(id)?' · Support ID '+id:''
      setDiagnostic(new Date().toISOString()+' · HTTP '+response.status+' · '+timing+' s'+ref)
      if(response.status===429){setStatus('The host is limiting connections. Wait before retrying or start guest practice.');return}
      setStatus(response.ok && (await response.json()).ready
        ? 'PrepMate can reach saved work. Email delivery and AI services are checked separately.'
        : 'Saved work is temporarily unavailable. Wait a few minutes before retrying.')
    }catch(error){
      setDiagnostic(new Date().toISOString()+' · '+(navigator.onLine===false?'Device offline':error.name==='TimeoutError'?'Timed out':error.message?.startsWith('Saved work')?'Waiting before retry':'No response'))
      setStatus(error.message?.startsWith('Saved work')?error.message:'Could not connect. Check your network or try again in a few minutes.')
    }
    finally{setBusy(false)}
  }
  return <main className="max-w-3xl mx-auto space-y-6 p-6 sm:p-10">
    <div className="pm"><Brand/></div>
    <header><h1 className="text-3xl font-bold">Help with PrepMate</h1>
      <p className="mt-2 text-gray-600">You can get help without signing in.</p></header>
    <section className="bg-white p-5 border border-gray-200 rounded-2xl space-y-3">
      <h2 className="text-xl font-semibold">Having trouble connecting?</h2>
      <button className="bg-indigo-600 text-white px-4 py-3 rounded-xl font-semibold" disabled={busy} onClick={check}>{busy?'Checking…':'Check connection'}</button>
      <p role="status">{status}</p>
      {diagnostic && <div className="rounded-xl bg-stone-50 p-3 text-sm">
        <strong>Connection details</strong>
        <p className="break-words font-mono text-xs my-2">{diagnostic}</p>
        <p>If campus Wi-Fi fails, compare with mobile data and share these details with support. No account details are included.</p>
      </div>}
      <Link to="/practice" className="block text-indigo-700 underline">Practise without the server</Link>
      <a className="text-indigo-700 underline" href="/guides.html">Open free practice guides while you wait</a>
    </section>
    <section className="bg-white px-5 border border-gray-200 rounded-2xl divide-y divide-gray-200">
      {topics.map(([title,answer])=><details className="py-4" key={title}>
        <summary className="font-semibold cursor-pointer">{title}</summary>
        <p className="mt-3 text-gray-600">{answer}</p>
      </details>)}
    </section>
    <div className="flex flex-wrap gap-4 font-semibold text-indigo-700">
      <Link to="/login">Sign in</Link><Link to="/login?mode=forgot">Reset password</Link>
      <Link to="/pilot">Open Core pilot</Link><Link to="/privacy">Data and privacy</Link>
    </div>
    <section className="bg-teal-50 text-teal-950 rounded-2xl p-5 space-y-3">
      <h2 className="text-xl font-semibold">Contact PrepMate support</h2>
      <a className="underline font-semibold break-all" href={'mailto:'+contact+'?subject=PrepMate%20access%20help'}>{contact}</a>
      <p>Describe the issue, when it happened and any support ID shown. Never send passwords, sign-in links, codes, resumes or recordings. Email opens your mail app and includes your sender address.</p>
    </section>
  </main>
}
