import {clearMyDrafts} from './studentSession'
import {invalidateTab, clearSession, onSessionEnd, sharedKey} from './api'
import {draftKey} from './interview'
import {recoveryKey} from './authRecovery'

export const idleLimit=15*60*1000

function clearTab(token){
  try{
    sessionStorage.removeItem('prepmate:intelligence')
    sessionStorage.removeItem(recoveryKey)
    if(token)clearMyDrafts(token,[sessionStorage])
  }catch{ /* Sign-out must still proceed if browser storage is blocked. */ }
}

export function installSessionGuard(redirect=path=>window.location.replace(path)){
  let token=localStorage.getItem('access_token')
  let ended=false
  onSessionEnd(()=>{
    const current=localStorage.getItem('access_token')
    if(localStorage.getItem(sharedKey)){
      try{clearMyDrafts(current,[localStorage,sessionStorage])}catch{ /* storage disabled */ }
    }
    clearTab(current)
    token=null
  })
  function check(event){
    if(ended)return
    const current=localStorage.getItem('access_token')
    if(token && current!==token && (!current || !draftKey(token,'owner') ||
      draftKey(token,'owner')!==draftKey(current,'owner'))){
      ended=true
      invalidateTab()
      clearTab(token)
      redirect(current?'/dashboard':'/login')
      return
    }
    token=current
    const stamp=localStorage.getItem(sharedKey)
    if(!current||!stamp)return
    const now=Date.now()
    const age=now-Number(stamp)
    if(!Number.isFinite(age)||age>=idleLimit){
      ended=true
      clearSession()
      redirect('/login?expired=1')
    }else if((event?.type==='pointerdown'||event?.type==='keydown'||event?.type==='input')&&age>1000){
      localStorage.setItem(sharedKey,String(now))
    }
  }
  function storage(event){
    if(event.key===null||event.key==='access_token')check()
  }
  const events=['pointerdown','keydown','input','pageshow','focus']
  for(const event of events)window.addEventListener(event,check,true)
  window.addEventListener('storage',storage)
  document.addEventListener('visibilitychange',check)
  const timer=setInterval(check,5000)
  check()
  return ()=>{
    clearInterval(timer)
    events.forEach(event=>window.removeEventListener(event,check,true))
    window.removeEventListener('storage',storage)
    document.removeEventListener('visibilitychange',check)
    onSessionEnd(()=>{})
  }
}
