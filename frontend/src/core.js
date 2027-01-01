import { draftKey } from './interview.js'

export function coreKey(token) {
  return draftKey(token,'v1')?.replace(':interview:',':core:') || null
}

export function readQuiz(storage,key,bank,version) {
  try {
    const draft=JSON.parse(storage.getItem(key))
    if (!key || draft?.version!==version || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(draft.id)) return null
    const {questions,choices,index}=draft
    if (!Array.isArray(questions) || !questions.length || questions.length>10 ||
        new Set(questions).size!==questions.length || !questions.every(q=>Object.hasOwn(bank,q)) ||
        !Number.isInteger(index) || index<0 || index>=questions.length ||
        !Array.isArray(choices) || choices.length!==questions.length ||
        !choices.every(i=>i===null || (Number.isInteger(i) && i>=0 && i<4))) return null
    const {spent,...rest}=draft
    return spent&&typeof spent==='object'&&!Array.isArray(spent)?draft:rest
  } catch {return null}
}

export function sample(rows, count, random=Math.random) {
  const ids=rows.map(row=>row.id)
  for(let i=ids.length-1;i>0;i--){
    const other=Math.floor(random()*(i+1))
    const tmp=ids[i]
    ids[i]=ids[other]
    ids[other]=tmp
  }
  return ids.slice(0,count)
}

export function dailyQuestions(rows,now=new Date()){
  let seed=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000)
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647}
  const topics=[...new Set(rows.map(q=>q.topic))]
  return sample(topics.map(id=>({id})),5,random).map(topic=>sample(rows.filter(q=>q.topic===topic),1,random)[0])
}

// The mistake worth fixing now: one still happening, or an improving one that can be checked today.
export const topMistake=found=>found?.items.find(m=>m.status==='open'||(m.status==='improving'&&m.checking))

export function accuracy(history){
  const total=history.reduce((n,row)=>n+row.questions.length,0)
  const correct=history.reduce((n,row)=>n+row.correct,0)
  return total ? Math.round(correct*100/total)+'%' : '—'
}
