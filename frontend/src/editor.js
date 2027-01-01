// What a key press does to code in a plain text box. Returns null to leave the key alone.
export function editKey(key,shift,text,from,to){
  const line=text.lastIndexOf('\n',from-1)+1
  if(key==='Tab'){
    if(from===to&&!shift)return {text:text.slice(0,from)+'    '+text.slice(from),from:from+4,to:from+4}
    const before=text.slice(0,line)
    const block=text.slice(line,to).split('\n')
    const moved=block.map(row=>shift?row.replace(/^ {1,4}/,''):row&&'    '+row)
    const first=moved[0].length-block[0].length
    const total=moved.join('\n').length-block.join('\n').length
    return {text:before+moved.join('\n')+text.slice(to),from:Math.max(line,from+first),to:Math.max(line,to+total)}
  }
  if(key==='Enter'){
    const row=text.slice(line,from)
    const indent=row.match(/^ */)[0]
    const ends=/^\s*(return|break|continue|pass)\b/.test(row)
    const next=/:\s*(#.*)?$/.test(row)?indent+'    ':ends?indent.slice(4):indent
    return next?{text:text.slice(0,from)+'\n'+next+text.slice(to),from:from+1+next.length,to:from+1+next.length}:null
  }
  if(key==='Backspace'&&from===to){
    const row=text.slice(line,from)
    if(row&&/^ +$/.test(row)){
      const cut=(row.length-1)%4+1
      return {text:text.slice(0,from-cut)+text.slice(from),from:from-cut,to:from-cut}
    }
  }
  return null
}
