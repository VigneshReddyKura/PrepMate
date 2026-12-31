import {ask,split} from '../prompt'

export function Context({question,id}){
  const {code,context}=split(question)
  if(code)return <pre id={id} tabIndex={0} aria-label="Program" className="my-4 overflow-x-auto rounded-xl bg-teal-950 p-4 font-mono text-sm leading-6 text-teal-50 [overflow-wrap:normal]">{code}</pre>
  if(!context)return null
  const lines=context.split('\n')
  const start=lines.findIndex(line=>line.includes(' | '))
  if(start<0)return <div id={id} className="my-4 whitespace-pre-wrap rounded-xl bg-stone-50 p-4 text-base font-normal leading-7 text-gray-800">{context}</div>
  const [head,...rows]=lines.slice(start).map(line=>line.split(' | '))
  return <div id={id} className="my-4 overflow-x-auto [overflow-wrap:normal]"><table className="w-full border-collapse text-left text-sm font-normal">
    <caption className="pb-2 text-left font-semibold">{lines.slice(0,start).join(' ')}</caption>
    <thead><tr>{head.map(cell=><th key={cell} scope="col" className="border border-stone-200 bg-stone-50 px-3 py-2">{cell}</th>)}</tr></thead>
    <tbody>{rows.map(([name,...cells])=><tr key={name}><th scope="row" className="border border-stone-200 px-3 py-2 font-medium">{name}</th>
      {cells.map((cell,i)=><td key={i} className="border border-stone-200 px-3 py-2 tabular-nums">{cell}</td>)}</tr>)}</tbody>
  </table></div>
}

export default function Prompt({question,number,as:Tag='h3',className='font-semibold text-base'}){
  return <><Context question={question}/><Tag className={'whitespace-pre-wrap '+className}>{number?number+'. ':''}{ask(question)}</Tag></>
}
