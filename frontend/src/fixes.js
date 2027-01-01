// The few things worth fixing now, most useful first. Each one opens exactly where the work is.
export function fixList({fixes,suggestions=[],skills=[]}){
  const list=[]
  const mistake=fixes?.mistake
  if(mistake){
    const check=mistake.status==='improving'
    list.push({key:'mistake',tag:check?'Check it lasts':'Keeps happening',name:mistake.label,title:check?'Check a mistake you fixed':'Fix a repeated mistake',
      detail:check?'You have avoided this lately. Try it on new questions.':mistake.slips+' of the last '+mistake.chances+' questions with this trap',
      to:'/core?tab=mistakes&mistake='+mistake.key,cta:check?'Start the check':'Start the fix',short:check?'Check':'Fix'})
  }
  const answer=suggestions[0]
  const skill=skills.find(s=>s.below>=2)
  if(answer)list.push({key:'answer',tag:'Interview answer',title:'Retry an interview answer',detail:answer.focus+' · '+answer.percent+'%',
    to:'/interview?session='+answer.session_id+'#question-'+answer.number,cta:'Retry this answer',short:'Retry'})
  else if(skill)list.push({key:'skill',tag:skill.source,title:skill.name,detail:'Average '+skill.average+'% · below 70% in '+skill.below+' sessions',
    to:skill.source==='Speaking'?'/communication':'/interview?mode=quick',cta:'Practise this skill',short:'Practise'})
  const topic=fixes?.topic
  if(topic)list.push({key:'topic',tag:'Weakest topic',title:topic.label,detail:topic.accuracy+'% correct · '+topic.seen+' questions seen',
    to:'/core?topic='+encodeURIComponent(topic.topic),cta:'Practise this topic',short:'Practise'})
  return list
}
