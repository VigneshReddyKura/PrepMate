import { useState, useRef } from 'react'
import { clearMyDrafts } from '../studentSession'
import { clearSession, sharedKey } from '../api'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import Brand,{Icon} from './Brand'

const groups={
  Learn:['BookOpen',[['/core?tab=plan','Learning plan'],['/core?tab=paths','Career paths & coding'],['/roadmap','Roadmap'],['/intelligence','Core coach']]],
  Practice:['Layers',[['/core','Core practice'],['/core?tab=mocks','Timed mocks'],['/communication','Speaking practice']]],
  Interview:['Mic',[['/interview?mode=quick','Quick practice'],['/interview','Mock interview'],['/pitch','Elevator pitch']]],
  Career:['BriefcaseBusiness',[['/resume','Resume'],['/resume/build','Resume builder'],['/explore-roles','Explore roles'],['/jobs','Target jobs'],['/jd-match','JD matcher'],['/cover-letter','Cover letter']]],
  Progress:['ChartNoAxesCombined',[['/progress','Weekly progress'],['/core?tab=history','Quiz history']]],
  'Help & feedback':['CircleHelp',[['/help','Access help'],['/feedback','Feedback & support'],['/research','Shape PrepMate'],['/guides.html','Placement guides']]],
  Settings:['Settings',[['/account','Account & privacy'],['/usage','AI allowance'],['/privacy','Data and privacy']]]
}

function Sidebar({name,initials,children}) {
  const navigate = useNavigate()
  const {pathname,search}=useLocation()
  const dialog=useRef(null)
  const [menu,setMenu]=useState('')
  const active=Object.keys(groups).find(key=>groups[key][1].some(([to])=>to===pathname+search)) ||
    Object.keys(groups).find(key=>groups[key][1].some(([to])=>to===pathname))
  function open(key) {
    setMenu(key)
    dialog.current.showModal()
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

  const home=<Link className={pathname==='/dashboard'?'active green':''} to="/dashboard"><Icon name="House"/>Home</Link>
  const trigger=key=><button key={key} className={active===key?'active green':''} onClick={()=>open(key)} aria-haspopup="dialog"><Icon name={groups[key][0]}/>{key}</button>
  const sections=menu==='More'?['Interview','Progress','Help & feedback','Settings']:menu?[menu]:[]
  return <>
    <aside className="rail desktop">
      <Brand to="/dashboard"/>
      <nav aria-label="Student workspace">{home}{Object.keys(groups).slice(0,5).map(trigger)}</nav>
      <div className="extras">
        {trigger('Help & feedback')}{trigger('Settings')}
        <button className="profile flex" onClick={()=>open('Settings')} aria-label="Profile and logout">
          <span className="avatar">{initials}</span><span><strong>{name || 'Account'}</strong><small>Student</small></span><Icon name="ChevronsUpDown" size={16}/>
        </button>
      </div>
    </aside>
    <nav className="mobile dock" aria-label="Student navigation">{home}{['Learn','Practice','Career'].map(trigger)}
      <button onClick={()=>open('More')}><Icon name="Menu"/>More</button>
    </nav>
    <dialog className="navigator" aria-labelledby="nav-title" ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div>
        <div className="flex between"><h2 id="nav-title">{menu}</h2><button aria-label="Close menu" onClick={()=>dialog.current.close()}><Icon name="X"/></button></div>
        {sections.map(key=><section key={key}>
          {menu==='More' && <h3>{key}</h3>}
          {groups[key][1].map(([to,label])=>to.endsWith('.html') || (pathname==='/core' && to===pathname+search)?<a key={to} href={to}>{label}</a>:
            <Link key={to} to={to} onClick={()=>dialog.current.close()}>{label}<Icon name="ChevronRight" size={16}/></Link>)}
        </section>)}
        {sections.includes('Settings') && <>
          {shared?<p className="py-3">Shared computer mode · Signing out clears unsaved drafts.</p>:<label><input type="checkbox" role="switch" checked={erase} onChange={e=>{setErase(e.target.checked);setDraftWarning('')}}/> Clear my unsaved drafts on this device when I log out</label>}
          {draftWarning && <p role="alert">{draftWarning}</p>}
          <button className="plain" onClick={handleLogout}><Icon name="LogOut"/>Log out</button>
        </>}
      </div>
    </dialog>
    <header className="mobile mobilebar"><Brand to="/dashboard"/>{children}<button className="avatar" aria-label="Account settings" onClick={()=>open('Settings')}>{initials}</button></header>
  </>
}

export default Sidebar
