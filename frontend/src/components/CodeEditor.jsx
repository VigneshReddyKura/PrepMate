import {useLayoutEffect,useRef} from 'react'
import {editKey} from '../editor'

export default function CodeEditor({id,value,change,limit,wrong,readOnly}){
  const box=useRef(null)
  const gutter=useRef(null)
  const caret=useRef(null)
  const leave=useRef(false)
  const lines=value.split('\n').length
  useLayoutEffect(()=>{
    if(caret.current){box.current.setSelectionRange(...caret.current);caret.current=null}
  },[value])
  function press(e){
    if(e.key==='Escape'){leave.current=true;return}
    const out=leave.current
    leave.current=false
    if(readOnly||e.ctrlKey||e.metaKey||e.altKey||(e.key==='Tab'&&out))return
    const {selectionStart,selectionEnd}=e.target
    const next=editKey(e.key,e.shiftKey,value,selectionStart,selectionEnd)
    if(!next||next.text.length>limit)return
    e.preventDefault()
    caret.current=[next.from,next.to]
    change(next.text)
  }
  return <div className="flex overflow-hidden rounded-xl bg-slate-950 font-mono text-base leading-6 text-teal-50 focus-within:ring-2 focus-within:ring-indigo-500 sm:text-sm sm:leading-6">
    <div ref={gutter} aria-hidden="true" className="max-h-[60vh] shrink-0 select-none overflow-hidden py-3 pl-3 pr-2 text-right text-slate-400">
      {Array.from({length:lines},(_,i)=><div key={i} className={wrong===i+1?'rounded bg-amber-500 px-1 text-slate-950':''}>{i+1}</div>)}</div>
    <textarea ref={box} id={id} value={value} readOnly={readOnly} maxLength={limit} rows={Math.min(22,Math.max(10,lines+1))} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off"
      aria-describedby={id+'-help'} onKeyDown={press} onChange={e=>change(e.target.value)} onScroll={e=>{gutter.current.scrollTop=e.target.scrollTop}}
      /* The whole editor shows the focus ring. */
      style={{outline:'none',boxShadow:'none',border:0}} className="max-h-[60vh] min-w-0 flex-1 resize-none bg-transparent py-3 pr-3"/>
  </div>
}
