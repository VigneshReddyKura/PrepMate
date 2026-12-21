const day = date => date.toDateString()

// Calendar days follow the device clock, including daylight-saving transitions.
export function activity(history, now = new Date()) {
  const counts = new Map()
  for (const row of history) {
    const date = day(new Date(row.completed_at))
    counts.set(date, (counts.get(date) || 0) + (row.count ?? row.questions.length))
  }
  function at(offset) {
    const date = new Date(now)
    date.setDate(now.getDate() - offset)
    return {date, count:counts.get(day(date)) || 0}
  }
  const week = offset => Array.from({length:7}, (_,i)=>at(offset + 6 - i))
  const sum = days => days.reduce((total,item)=>total+item.count,0)
  const days = week(0)
  const total = sum(days)
  let streak = 0
  const start = at(0).count ? 0 : 1
  while (at(start+streak).count) streak++
  return {days,total,delta:total-sum(week(7)),streak}
}
