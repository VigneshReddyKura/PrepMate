// Some prompts carry a passage, table, puzzle or program next to the question itself.
export function split({topic,prompt}){
  const blocks=prompt.split('\n\n')
  if(blocks.length<2)return {ask:prompt}
  if(topic==='pseudocode')return {ask:blocks[0],code:blocks.slice(1).join('\n\n')}
  return {ask:blocks.at(-1),context:blocks.slice(0,-1).join('\n\n')}
}

export const ask=question=>split(question).ask
