const day = date => date.toDateString()

// Calendar days follow the device clock, including daylight-saving transitions.
export function activity(history, now = new Date()) {
  const counts = new Map()
  const scores = new Map()
  for (const row of history) {
    const date = day(new Date(row.completed_at))
    const size=row.count ?? row.questions.length
    counts.set(date, (counts.get(date) || 0) + size)
    if(Number.isInteger(row.correct)&&row.correct>=0&&row.correct<=size){
      const score=scores.get(date)||{correct:0,count:0}
      scores.set(date,{correct:score.correct+row.correct,count:score.count+size})
    }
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
  function accuracy(period){
    let right=0,available=0
    for(const item of period){
      const score=scores.get(day(item.date))
      if(score){right+=score.correct;available+=score.count}
    }
    return available && available===sum(period)?Math.round(100*right/available):null
  }
  const previous=week(7)
  return {days,total,delta:total-sum(previous),streak,accuracy:accuracy(days),previousAccuracy:accuracy(previous)}
}
