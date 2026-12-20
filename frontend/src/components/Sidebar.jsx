import { useState } from 'react'
import { clearMyDrafts } from '../studentSession'
import { clearSession } from '../api'
import { NavLink, useNavigate } from 'react-router-dom'

function Sidebar() {
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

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

  const linkClass = ({ isActive }) => {
    const base = 'flex items-center gap-3 px-3 py-2.5 text-sm transition-all duration-200 relative'
    return isActive
      ? `${base} bg-indigo-50 text-indigo-700 font-medium rounded-lg`
      : `${base} text-gray-500 hover:bg-gray-100/80 hover:text-gray-900 rounded-lg`
  }

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25a2.25 2.25 0 0 1-2.25-2.25v-2.25Z" /></svg> },
    { to: '/resume', label: 'Resume', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg> },
    { to: '/roadmap', label: 'Roadmap', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" /></svg> },
    { to: '/explore-roles', label: 'Explore Roles', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5a17.92 17.92 0 0 1-8.716-2.247m0 0A8.966 8.966 0 0 1 3 12c0-1.264.26-2.466.733-3.559" /></svg> },
    { to: '/pitch', label: 'Elevator Pitch', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" /></svg> },
    { to: '/jd-match', label: 'JD Matcher', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg> },
    { to: '/interview', label: 'Mock Interview', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 0 1-.825-.242m9.345-8.334a2.126 2.126 0 0 0-.476-.095 48.64 48.64 0 0 0-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0 0 11.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" /></svg> },
    { to: '/communication', label: 'Communication', icon: <svg className="w-[18px] h-[18px] shrink-0" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18M8 7v10M4 10v4m12-7v10m4-7v4" /></svg> },
    { to: '/cover-letter', label: 'Cover Letter', icon: <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" /></svg> },
  ]

  navItems.push({to:'/core',label:'Core practice',icon:<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="m7 9 2 2 4-4M7 16h10"/></svg>})
  navItems.push({to:'/intelligence',label:'Core coach',icon:navItems.find(item=>item.to==='/explore-roles').icon})
  navItems.push({to:'/jobs',label:'Target jobs',icon:navItems.find(item=>item.to==='/jd-match').icon})
  return (
    <div className="w-full md:w-60 md:shrink-0 md:min-h-screen md:sticky md:top-0 md:h-screen md:self-start md:overflow-y-auto border-r border-gray-200/60 bg-white flex flex-col">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-gray-100 flex justify-between items-center gap-3">
        <div className="flex items-center gap-2.5">
          <img src="/logo.jpg" alt="PrepMate" className="w-8 h-8 rounded-lg object-cover" />
          <div>
            <h1 className="text-base font-bold text-gray-900 leading-tight">PrepMate</h1>
            <p className="text-[10px] text-gray-400 font-medium tracking-wide uppercase">AI Career Prep</p>
          </div>
        </div>
        <button className="md:hidden rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} aria-controls="app-navigation" onClick={() => setMobileOpen(value => !value)}>{mobileOpen ? 'Close' : 'Menu'}</button>
      </div>

      <div id="app-navigation" className={`${mobileOpen ? 'block' : 'hidden'} md:flex md:flex-col md:flex-1`}>
      {/* Nav */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-5">
        <NavLink to="/dashboard" onClick={() => setMobileOpen(false)} className={linkClass}>{navItems[0].icon}<span>Dashboard</span></NavLink>
        <NavLink to="/progress" onClick={()=>setMobileOpen(false)} className={linkClass}><svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M2 16h14M4 13V9m5 4V5m5 8V2"/></svg>My progress</NavLink>
        {[['Prepare', ['/intelligence','/resume', '/roadmap', '/explore-roles']], ['Practise', ['/core', '/interview', '/communication']], ['Apply', ['/jobs', '/cover-letter']]].map(([name, paths]) => <section key={name} aria-label={name}>
          <h2 className="px-3 mb-2 text-[10px] uppercase tracking-widest font-semibold text-gray-400">{name}</h2>
          <div className="space-y-0.5">{paths.map(path => { const item = navItems.find(link => link.to === path); return <NavLink key={path} to={path} onClick={() => setMobileOpen(false)} className={linkClass}>{item.icon}<span>{item.to === '/roadmap' ? 'Preparation plan' : item.to === '/jd-match' ? 'Job match' : item.label}</span></NavLink> })}</div>
        </section>)}
        <details>
          <summary className="cursor-pointer px-3 py-2 text-sm text-gray-600">More tools</summary>
          {navItems.filter(item => item.to === '/pitch').map(item =>
            <NavLink key={item.to} to={item.to} onClick={() => setMobileOpen(false)} className={linkClass}>{item.icon}{item.label}</NavLink>)}
        </details>
      </nav>

      <div className="px-6 py-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500"><NavLink to="/account" onClick={() => setMobileOpen(false)}>Account &amp; privacy</NavLink><NavLink to="/feedback" onClick={() => setMobileOpen(false)}>Feedback & support</NavLink><NavLink to="/research" onClick={() => setMobileOpen(false)}>Shape PrepMate</NavLink><NavLink to="/usage" onClick={() => setMobileOpen(false)}>AI allowance</NavLink></div>
      {/* Logout */}
      <div className="px-3 py-3 border-t border-gray-100">
        <label className="flex items-start gap-2 text-xs text-gray-600 px-3 py-2 cursor-pointer">
          <input type="checkbox" role="switch" checked={erase} onChange={e=>{setErase(e.target.checked);setDraftWarning('')}}/>
          Clear my unsaved drafts on this device when I log out
        </label>
        {draftWarning && <p role="alert" className="text-xs text-red-700">{draftWarning}</p>}
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all duration-200"
        >
          <svg className="w-[18px] h-[18px]" strokeWidth="1.5" stroke="currentColor" fill="none" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
          </svg>
          Log Out
        </button>
      </div>
      </div>
    </div>
  )
}

export default Sidebar
