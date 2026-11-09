import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { requestJSON } from '../api'
const pages = {dashboard:'dashboard',resume:'resume',roadmap:'roadmap',interview:'interview',communication:'communication',pitch:'pitch','jd-match':'job_match','cover-letter':'cover_letter',jobs:'jobs'}
export default function ActivityObserver() {
  const location = useLocation()
  const events = useRef(new Map())
  useEffect(() => {
    const feature = pages[location.pathname.split('/')[1]]
    if (!feature || !localStorage.getItem('access_token')) return
    const key = location.key || location.pathname
    if (!events.current.has(key)) events.current.set(key, crypto.randomUUID())
    const id = events.current.get(key)
    // Best effort: analytics must never prevent a student from using saved work.
    requestJSON('/activity/view',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,feature})}).catch(() => {})
  }, [location.key,location.pathname])
  return null
}
