import {Icon} from './Brand'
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
function Layout({ children, dashboard, name, initials="PM", status }) {
  const item=coach[useLocation().pathname]
  return (
    <div className="workspace">
      <a className="skip-main" href="#student-main">Skip to content</a>
      <ActivityObserver />
      <div className="pm navigation"><Sidebar {...{name,initials}}>{status}</Sidebar></div>
      <main id="student-main" tabIndex={-1} className={dashboard?'homeboard':'workspace-page min-w-0 w-full p-5 md:p-8 max-w-7xl mx-auto animate-fade-in'}>
        {item && !dashboard && <div className="coach-link">
          <span><Icon name="Compass"/>Core coach · No AI credits needed</span>
          <Link to={'/intelligence?tool='+item[0]}>{item[1]}<Icon name="ArrowRight" size={16}/></Link>
        </div>}
        {children}
      </main>
    </div>
  )
}

export default Layout