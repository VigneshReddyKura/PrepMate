// Browser tab titles, so open tabs, history and screen readers can tell the pages apart.
const pages={'/practice':'Guest practice','/help':'Help','/privacy':'Privacy','/reset-password':'Reset password','/feedback':'Feedback','/progress':'Weak areas',
  '/research':'Student survey','/intelligence':'Core coach','/pilot':'Core pilot','/company':'Placement readiness','/core':'Practice','/account':'Account','/usage':'AI usage',
  '/jobs':'Target jobs','/jd-match':'Job match','/admin':'Admin','/resume':'Resumes','/resume/build':'Resume builder','/login':'Sign in','/communication':'Communication practice',
  '/dashboard':'Home','/cover-letter':'Cover letters','/roadmap':'Preparation plan','/explore-roles':'Explore roles','/pitch':'Elevator pitch','/interview':'Mock interview'}
export const coreTitles={plan:'Learning plan',mistakes:'Mistakes',paths:'Career paths',mocks:'Mocks',bank:'Question bank',history:'History',tools:'All tools'}

export function pageTitle(pathname,search=''){
  const path=pathname.replace(/\/+$/,'')||'/'
  if(path==='/')return 'PrepMate | Placement practice'
  const tab=new URLSearchParams(search).get('tab')
  const name=(path==='/core'&&Object.hasOwn(coreTitles,tab)&&coreTitles[tab])||pages[path]||'Page not found'
  return name+' | PrepMate'
}
