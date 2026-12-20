import {Link,useLocation} from 'react-router-dom'
import Sidebar from './Sidebar'
import ActivityObserver from './ActivityObserver'

const coach={
  '/resume':['resume','Check resume text'], '/resume/build':['resume','Review resume structure'],
  '/jd-match':['match','Compare skills'], '/jobs':['match','Check skill gaps'],
  '/roadmap':['plan','Build a practice plan'], '/interview':['interview','Practise with guided questions'],
  '/pitch':['pitch','Draft a pitch'], '/cover-letter':['letter','Draft a letter'],
  '/communication':['delivery','Check pace and pauses'], '/dashboard':['resume','Open Core coach']
}
function Layout({ children }) {
  const item=coach[useLocation().pathname]
  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-stone-50 text-gray-900 selection:bg-indigo-100 selection:text-indigo-900">
      <ActivityObserver /><Sidebar />
      <main className="flex-1 min-w-0 w-full p-6 md:p-8 overflow-y-auto max-w-7xl animate-fade-in">
        {item && <div className="mb-5 flex flex-wrap justify-between items-center gap-2 bg-teal-50 text-teal-950 rounded-xl px-4 py-3 text-sm">
          <span>Core coach · No AI credits needed</span>
          <Link className="font-semibold underline" to={'/intelligence?tool='+item[0]}>{item[1]}</Link>
        </div>}
        {children}
      </main>
    </div>
  )
}

export default Layout