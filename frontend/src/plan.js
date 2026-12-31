import {dailyPlan} from './daily.js'
import {coreKey,readQuiz} from './core.js'

export function draftFor(core){
  if(!core)return null
  const bank=core.index || Object.fromEntries((core.questions||[]).map(q=>[q.id,q.topic]))
  const saved=readQuiz(localStorage,coreKey(localStorage.getItem('access_token')),bank,core.version)
  return saved && !core.history.some(row=>row.id===saved.id)?saved:null
}

const label={
  resume_saved:'Resume',job_saved:'Target job',task_completed:'Roadmap',
  communication_completed:'Speaking',interview_completed:'Interview',answer_retried:'Interview retry'
}

export function preparationPlan(data,now,draft=null){
  const settings=data.settings||{}
  const budget=settings.daily_minutes||15
  const career=dailyPlan({...data,settings:{...settings,daily_minutes:60}},now)
  const core=data.practice
  const today=value=>new Date(value).toDateString()===now.toDateString()
  const candidates=[]
  const add=(kind,title,to,cost,reason,cta,done=false)=>candidates.push({kind,title,to,cost,reason,cta,done})
  const mission=core?.mission
  const pilotMock=mission && ((mission.week===1&&!mission.baseline)||(mission.week===4&&!mission.followup))
  const urgent=career.days!=null&&career.days>=0&&career.days<=2
  const active=core?.active
  const savedInterview=data.continue_work?.find(item=>item.kind==='interview')
  const link=savedInterview?.to || data.next_action.to
  const interviewLink=link.startsWith('/interview?session=')&&!link.includes('#question-')?link:null
  const recent=new Set((data.recent_activity||[]).filter(x=>today(x.occurred_at)).map(x=>x.kind))
  const quizzes=(core?.history||[]).filter(q=>today(q.completed_at))
  const mocks=(core?.mocks||[]).filter(m=>m.answered>0&&today(m.completed))
  const labs=Object.values(core?.labs||{}).filter(today)
  const count=core?.learning.recommended.length??5
  const careerItems=career.items.map(item=>({...item,reason:label[item.kind]||'Career practice',cta:'Continue'}))
  if(active){
    const expired=new Date(active.deadline)<=now
    add('active',expired?'Review timed mock':'Resume timed mock','/core?tab=mocks',expired?1:Math.ceil((new Date(active.deadline)-now)/60000),
      expired?'Your timer ended. Open the mock for your result.':'Your server timer is running.','Open mock')
  }
  if(draft)add('draft','Continue your quiz','/core?resume=1',Math.max(1,draft.choices.filter(c=>c===null).length),
    'Your answers are saved on this device.','Resume quiz')
  if(interviewLink)add('ongoing','Continue interview',interviewLink,10,'Return to your saved interview.','Open interview')
  if(pilotMock&&!active)add('pilot','General placement mock','/core?tab=mocks&track=general',10,
    'Pilot week '+mission.week+' · Answer all 10 by '+new Date(mission.deadline).toLocaleDateString()+'.','View mock')
  if(urgent||settings.objective==='interview')candidates.push(...careerItems.filter(i=>['communication_completed','interview_completed','answer_retried'].includes(i.kind)))
  const lab=core?.next_lab
  const addLab=()=>{if(lab&&!labs.length)add('lab',lab.title,'/core?tab=paths&lab='+encodeURIComponent(lab.id),10,
    mission?.week===3?'Week 3 · Try a new path exercise.':'Next Python exercise in your career path.','Try exercise')}
  if(mission?.week===3&&!mission.counts?.labs)addLab()
  if(!draft&&count&&!quizzes.length)add('quiz',core?.learning.seen?'Personalized practice':'Your first practice set',
    '/core?daily=1',count,core?.learning.reason||'Build your starting point across topics.','Start daily quiz')
  if(settings.objective==='explore')add('explore','Explore career options','/explore-roles',5,'Compare roles before choosing a path.','Explore roles')
  if(['first-job','internship'].includes(settings.objective)&&!recent.has('job_saved'))
    add('job_saved',settings.objective==='internship'?'Save an internship':'Save a target job','/jobs',5,'Use a real opening to guide your preparation.','Open jobs')
  if(mission?.week===2&&!quizzes.length&&!count)add('review','Check your learning plan','/core?tab=plan',5,'Week 2 · Find your next review.','View plan')
  if(!count||settings.stage==='practising')addLab()
  candidates.push(...careerItems)
  addLab()

  // Reserve time for activities already completed today. Other credit stays
  // visible even if actual work exceeded the student's chosen target.
  const credit=[]
  if(quizzes.length)credit.push({kind:'quiz',title:'Core practice',cost:quizzes.reduce((n,q)=>n+q.count,0),to:'/core?tab=history',reason:quizzes.length+' saved sets'})
  if(mocks.length)credit.push({kind:'mock',title:'Timed mock',cost:mocks.reduce((n,m)=>n+(m.minutes??10),0),to:'/core?tab=mocks',reason:'Saved mock results'})
  if(labs.length)credit.push({kind:'lab',title:'Coding practice',cost:labs.length*10,to:'/core?tab=paths',reason:labs.length+' new exercises passed'})
  const destinations={resume_saved:'/resume',job_saved:'/jobs',task_completed:'/roadmap',answer_retried:'/progress',interview_completed:'/interview',communication_completed:'/communication'}
  for(const kind of recent){
    if(!Object.hasOwn(destinations,kind))continue
    credit.push({kind,title:label[kind],to:destinations[kind],cost:['job_saved','answer_retried','communication_completed'].includes(kind)?5:10,reason:'Saved today'})
  }
  const items=[]
  let minutes=0
  function include(item){
    if(items.some(i=>i.kind===item.kind||(!i.done&&i.to===item.to)))return
    if(item.cost+minutes>budget)return
    minutes+=item.cost
    items.push(item)
  }
  const completed=credit.map(i=>({...i,done:true}))
  for(const item of completed){
    if(minutes<budget)include({...item,cost:Math.min(item.cost,budget-minutes)})
  }
  const priority=candidates.find(i=>!i.done)
  const extra=priority && ['active','draft','ongoing','pilot'].includes(priority.kind)&&minutes+priority.cost>budget?priority:null
  for(const item of candidates)if(!item.done && item!==extra && (!interviewLink||item.kind!=='interview_completed'))include(item)
  const next=extra||items.find(item=>!item.done)
  return {items,minutes,budget,days:career.days,next,extra,more:candidates.filter(i=>!i.done),
    additional:completed.filter(i=>!items.some(x=>x.kind===i.kind)),mission}
}
