import { useState, useRef, useEffect } from 'react'
import { clearMyDrafts } from '../studentSession'
import { clearSession, sharedKey } from '../api'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import Brand,{Icon} from './Brand'

const groups={
  Learn:['BookOpen',[['/core?tab=plan','Learning plan'],['/core?tab=paths','Career paths & coding'],['/roadmap','Roadmap'],['/intelligence','Core coach']]],
  Practice:['Layers',[['/core','Core practice'],['/core?tab=bank','Question bank'],['/practice','Guest practice'],['/core?tab=mocks','Timed mocks & coding round'],['/company','Company readiness'],['/communication','Speaking practice']]],
  Interview:['Mic',[['/interview?mode=quick','Quick practice'],['/interview','Mock interview'],['/interview?type=project','Project interview'],['/pitch','Elevator pitch']]],
  Career:['BriefcaseBusiness',[['/resume','Resume'],['/resume/build','Resume builder'],['/explore-roles','Explore roles'],['/jobs','Target jobs'],['/jd-match','JD matcher'],['/cover-letter','Cover letter']]],
  Progress:['ChartNoAxesCombined',[['/progress','Weak areas & progress'],['/core?tab=mistakes','My mistakes'],['/core?tab=history','Quiz history']]],
  'Help & feedback':['CircleHelp',[['/help','Access help'],['/feedback','Feedback & support'],['/research','Shape PrepMate'],['/pilot','Core pilot'],['/guides.html','Placement guides']]],
  Settings:['Settings',[['/account','Account & privacy'],['/usage','AI allowance'],['/privacy','Data and privacy']]]
}

// The daily loop stays one tap away. Every other tool lives under More.
const loop=[['/core','Practice','Layers'],['/interview','Interview','Mic'],['/progress','Weak areas','Target']]
const finder='Find a tool'
const aliases={
  '/resume':'cv upload check', '/resume/build':'create cv', '/core':'quiz daily questions aptitude',
  '/core?tab=bank':'study answers concepts explanations', '/core?tab=history':'results mistakes marks scores',
  '/progress':'weekly summary improve','/core?tab=plan':'weak topics mastery review', '/core?tab=paths':'python lab code',
  '/core?tab=mocks':'company tcs infosys wipro accenture coding python test exam','/company':'tcs infosys wipro accenture score section',
  '/core?tab=mistakes':'fix drill repeat wrong','/interview?type=project':'my project claims',
  '/communication':'voice speech english', '/jd-match':'job description skills',
  '/account':'delete password settings','/feedback':'report problem contact','/practice':'without login'
}
const destinations=[['/dashboard','Home'],...Object.values(groups).flatMap(([,links])=>links)]

function Sidebar({name,initials,children}) {
  const navigate = useNavigate()
  const {pathname,search}=useLocation()
  const dialog=useRef(null)
  const [menu,setMenu]=useState('')
  const [query,setQuery]=useState('')
  const searching=menu===finder
  const words=query.trim().toLowerCase().split(/\s+/)
  const results=destinations.filter(([url,label])=>words.every(word=>
    (label+' '+(aliases[url]||'')).toLowerCase().includes(word)))
  const params=new URLSearchParams(search)
  const current=pathname==='/core' && params.has('tab')?pathname+'?tab='+params.get('tab'):
    pathname==='/interview' && params.get('mode')==='quick'?'/interview?mode=quick':
    pathname==='/interview' && params.get('type')==='project'?'/interview?type=project':pathname
  const active=Object.keys(groups).find(key=>groups[key][1].some(([to])=>to===current)) ||
    Object.keys(groups).find(key=>groups[key][1].some(([to])=>to===pathname))
  function open(key) {
    setQuery('')
    setMenu(key)
    dialog.current.showModal()
  }

  useEffect(()=>{
    function shortcut(e){
      if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||e.altKey||e.shiftKey||e.repeat||
         document.querySelector('dialog[open],.focus-quiz')||e.target.closest?.('input,select,textarea,[contenteditable]'))return
      e.preventDefault()
      open(finder)
    }
    document.addEventListener('keydown',shortcut)
    return ()=>document.removeEventListener('keydown',shortcut)
  },[])
  useEffect(()=>{
    if(searching)dialog.current.querySelector('input')?.focus()
  },[searching])
  function move(e){
    const links=[...dialog.current.querySelectorAll('a')]
    if(!links.length)return
    if(e.key==='Enter'&&e.target.type==='search'){
      e.preventDefault()
      links[0].click()
    }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      const index=links.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
      const target=index<0?dialog.current.querySelector('input'):links[index]||links.at(-1)
      target.focus()
    }
  }
  const shared=!!localStorage.getItem(sharedKey)
  const [erase,setErase] = useState(false)
  const [draftWarning,setDraftWarning] = useState('')
  const handleLogout = () => {
    if (erase) {
      try {
        if (!clearMyDrafts(localStorage.getItem('access_token'),[localStorage,sessionStorage])) throw new Error()
      } catch {
        setDraftWarning('Could not clear all drafts. Uncheck to log out and clear browser data manually.')
        return
      }
    }
    clearSession()
    navigate('/login')
  }

  const home=<Link aria-current={pathname==='/dashboard'?'page':undefined} className={pathname==='/dashboard'?'active green':''} to="/dashboard"><Icon name="House"/>Home</Link>
  const steps=loop.map(([to,label,icon])=><Link key={to} to={to} className={pathname===to?'active green':''} aria-current={pathname===to?'page':undefined}><Icon name={icon}/>{label}</Link>)
  const inMore=!!active&&!loop.some(([to])=>to===pathname)
  const trigger=key=><button key={key} className={active===key?'active green':''} onClick={()=>open(key)} aria-haspopup="dialog"><Icon name={groups[key][0]}/>{key}</button>
  const sections=menu==='More'?Object.keys(groups):menu&&!searching?[menu]:[]
  return <>
    <aside className="rail desktop">
      <Brand to="/dashboard"/>
      <nav aria-label="Student workspace">{home}{steps}<button className={inMore&&!['Help & feedback','Settings'].includes(active)?'active green':''} onClick={()=>open('More')} aria-haspopup="dialog"><Icon name="Menu"/>More tools</button><button onClick={()=>open(finder)} aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"><Icon name="Compass"/>Find a tool</button></nav>
      <div className="extras">
        {trigger('Help & feedback')}{trigger('Settings')}
        <button className="profile flex" onClick={()=>open('Settings')} aria-label="Profile and logout">
          <span className="avatar">{initials}</span><span><strong>{name || 'Account'}</strong><small>Student</small></span><Icon name="ChevronsUpDown" size={16}/>
        </button>
      </div>
    </aside>
    <nav className="mobile dock" aria-label="Student navigation">{home}{steps}
      <button aria-haspopup="dialog" className={inMore?'active green':''} onClick={()=>open('More')}><Icon name="Menu"/>More</button>
    </nav>
    <dialog className="navigator" aria-labelledby="nav-title" ref={dialog} onClose={()=>setMenu('')} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div>
        <div className="flex between"><h2 id="nav-title">{menu}</h2><button aria-label="Close menu" onClick={()=>dialog.current.close()}><Icon name="X"/></button></div>
        {menu==='More' && <button className="green" onClick={()=>open(finder)}>Find a tool</button>}
        {searching && <div className="tool-search" onKeyDown={move}>
          <input type="search" aria-label="Search tools" value={query} placeholder="Try CV, quiz or speaking" onChange={e=>setQuery(e.target.value)}/>
          <p role="status">{results.length?results.length+' tools · ↑ ↓ to move, Enter to open':'No tools found. Try a shorter search.'}</p>
          {results.map(([to,label])=>to.endsWith('.html')?<a href={to} key={to}>{label}</a>:
            <Link key={to} to={to} aria-current={to===current?'page':undefined} onClick={()=>dialog.current.close()}>{label}<Icon name="ChevronRight" size={16}/></Link>)}
        </div>}
        {sections.map(key=><section key={key}>
          {menu==='More' && <h3>{key}</h3>}
          {groups[key][1].map(([to,label])=>to.endsWith('.html') || (pathname==='/core' && to===pathname+search)?<a key={to} href={to}>{label}</a>:
            <Link key={to} aria-current={to===current?'page':undefined} to={to} onClick={()=>dialog.current.close()}>{label}<Icon name="ChevronRight" size={16}/></Link>)}
        </section>)}
        {sections.includes('Settings') && <>
          {shared?<p className="py-3">Shared computer mode · Signing out clears unsaved drafts.</p>:<label><input type="checkbox" role="switch" checked={erase} onChange={e=>{setErase(e.target.checked);setDraftWarning('')}}/> Clear my unsaved drafts on this device when I log out</label>}
          {draftWarning && <p role="alert">{draftWarning}</p>}
          <button className="plain" onClick={handleLogout}><Icon name="LogOut"/>Log out</button>
        </>}
      </div>
    </dialog>
    <header className="mobile mobilebar"><Brand to="/dashboard"/>{children}<button aria-label="Find a tool" aria-haspopup="dialog" className="finder" onClick={()=>open(finder)}><Icon name="Compass" size={23}/></button><button className="avatar" aria-label="Account settings" onClick={()=>open('Settings')}>{initials}</button></header>
  </>
}

export default Sidebar
