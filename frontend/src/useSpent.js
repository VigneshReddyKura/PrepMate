import {useCallback,useEffect,useRef} from 'react'

// Seconds on each question. The clock stops while the tab is hidden.
export function useSpent(key,saved){
  const spent=useRef(null)
  const open=useRef(null)
  const settle=useCallback(()=>{
    spent.current??={...saved}
    if(open.current){
      const now=Date.now()
      const {id,at}=open.current
      spent.current[id]=(Number(spent.current[id])||0)+Math.max(0,now-at)/1000
      open.current={id,at:now}
    }
    return {...spent.current}
  // The saved value only seeds the first reading.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[])
  useEffect(()=>{
    const begin=()=>{open.current={id:key,at:Date.now()}}
    const change=()=>{
      if(document.hidden){settle();open.current=null}
      else if(!open.current)begin()
    }
    if(!document.hidden)begin()
    document.addEventListener('visibilitychange',change)
    return ()=>{settle();open.current=null;document.removeEventListener('visibilitychange',change)}
  },[key,settle])
  return settle
}

export const seconds=(value,limit)=>Math.min(limit,Math.max(0,Math.round(Number(value)||0)))

const spentKey=id=>'mock-spent-'+id
export function savedSpent(id){
  try{const value=JSON.parse(sessionStorage.getItem(spentKey(id)));return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}
}
// Request options with the times so far. Kept in this tab too, so a reload loses little.
export function timedOptions(id,spent,method,body){
  try{sessionStorage.setItem(spentKey(id),JSON.stringify(spent))}catch{/* Times are only used for advice. */}
  const rounded=Object.fromEntries(Object.entries(spent).filter(([i])=>/^\d{1,2}$/.test(i)).map(([i,n])=>[i,seconds(n,7200)]))
  return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,spent:rounded})}
}
