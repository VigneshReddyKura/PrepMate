import test from 'node:test'
import assert from 'node:assert/strict'
import {preparationPlan} from '../src/plan.js'
import {practiceLoop} from '../src/loop.js'

const now=new Date(2026,11,21,10)
const ago=days=>new Date(+now-days*86400000).toISOString()
function run(data={},draft=null,practice={}){
  const full={next_action:{to:'/resume'},settings:{daily_minutes:15},interviews:[],continue_work:[],recent_activity:[],...data,
    practice:{history:[],mocks:[],learning:{recommended:['a','b','c'],reason:'Due now',seen:4},...practice}}
  const loop=practiceLoop(full,now,draft,preparationPlan(full,now,draft))
  return {...loop,by:Object.fromEntries(loop.steps.map(s=>[s.kind,s]))}
}
const quiz={history:[{completed_at:ago(0),count:3}]}
const report={id:'one',completed:true,has_feedback:true,created_at:ago(3)}
const weak={to:'/interview?session=one#question-2',description:'Explain the tradeoff.'}

test('the loop moves from practice to interview to a weak answer, then finishes',()=>{
  let loop=run()
  assert.deepEqual(loop.steps.map(s=>s.kind),['quiz','interview','fix'])
  assert.equal(loop.next.to,'/core?daily=1')
  assert.equal(loop.by.fix.waiting,true)
  assert.equal(loop.total,2)
  loop=run({target_role:'QA & Test'},null,quiz)
  assert.equal(loop.next.to,'/interview?mode=quick&role=QA%20%26%20Test')
  loop=run({interviews:[report],weak_answer:weak},null,quiz)
  assert.equal(loop.next.to,weak.to)
  assert.equal(loop.done,2)
  loop=run({interviews:[report],weak_answer:weak,recent_activity:[{kind:'answer_retried',occurred_at:ago(0)}]},null,quiz)
  assert.equal(loop.next,null)
  assert.deepEqual([loop.done,loop.total],[3,3])
})

test('practice resets daily and an interview counts for one week',()=>{
  assert.equal(run({interviews:[report]},null,{history:[{completed_at:ago(1),count:3}]}).next.kind,'quiz')
  assert.equal(run({interviews:[{...report,created_at:ago(6.9)}]}).by.interview.done,true)
  assert.equal(run({interviews:[{...report,created_at:ago(7.1)}]}).by.interview.done,false)
  assert.equal(run({interviews:[{...report,has_feedback:false}]}).by.interview.done,false)
})

test('work in progress comes first, but an abandoned interview cannot block practice',()=>{
  const open=days=>({continue_work:[{kind:'interview',to:'/interview?session=x',saved_at:ago(days)}]})
  assert.equal(run(open(0)).next.to,'/interview?session=x')
  const old=run(open(20))
  assert.equal(old.next.kind,'quiz')
  assert.equal(old.by.interview.to,'/interview?session=x')
  const draft=run({},{choices:[0,null]},quiz)
  assert.equal(draft.next.to,'/core?resume=1')
  assert.equal(draft.by.quiz.done,false)
})

test('reviews due are the fix when no interview answer is waiting',()=>{
  const due={interviews:[report],core_learning:{due:2}}
  assert.equal(run(due,null,quiz).next.to,'/core?tab=plan')
  assert.equal(run(due,null,{history:[...quiz.history,...quiz.history]}).next,null)
})

test('deadlines and near interviews keep priority, and time goals never hide a step',()=>{
  const active={active:{deadline:new Date(+now+600000)}}
  assert.equal(run({},null,active).next.kind,'active')
  assert.equal(run({},null,{mission:{week:1,deadline:ago(-3)}}).next.kind,'pilot')
  const soon=run({settings:{daily_minutes:5,interview_date:'2026-12-22'},interviews:[report]})
  assert.equal(soon.next.kind,'interview')
  assert.equal(soon.beyondBudget,true)
  assert.ok(soon.extras.some(x=>x.kind==='communication_completed'))
})

test('other tools are extras, listed once and never as a loop step',()=>{
  const {extras}=run({roadmap:{id:'p'},settings:{objective:'explore'}},null,{next_lab:{id:'x',title:'Lab'}})
  const kinds=extras.map(x=>x.kind)
  assert.equal(new Set(kinds).size,kinds.length)
  assert.ok(kinds.includes('explore')&&kinds.includes('lab'))
  assert.ok(!kinds.includes('quiz')&&!kinds.includes('interview_completed'))
})

test('older servers and outages still produce a usable loop',()=>{
  const plain={next_action:{to:'/interview?session=1#question-2',description:'Retry'},recent_activity:null}
  const loop=practiceLoop(plain,now,null,preparationPlan(plain,now))
  assert.equal(loop.next.to,'/core?daily=1')
  assert.equal(loop.steps[2].to,plain.next_action.to)
  // A current server can say that no answer is weak, even when one could be retried.
  assert.equal(practiceLoop({...plain,weak_answer:null},now,null,preparationPlan(plain,now)).steps[2].waiting,true)
})

test('a repeated mistake is the fix after a weak interview answer and before due reviews',()=>{
  const mistake={key:'base',label:'Using the wrong base',slips:4,chances:6,status:'open'}
  const data={core_learning:{due:3}}
  let fix=run(data,null,{...quiz,mistake}).by.fix
  assert.equal(fix.to,'/core?tab=mistakes&mistake=base')
  assert.equal(fix.reason,'Using the wrong base. 4 of 6 recent questions.')
  assert.equal(run(data,null,{...quiz,mistake:{...mistake,status:'improving'}}).by.fix.title,'Check a fixed mistake')
  assert.equal(run({...data,interviews:[report],weak_answer:weak},null,{...quiz,mistake}).by.fix.to,weak.to)
  assert.equal(run(data,null,{mistake,history:[...quiz.history,...quiz.history]}).by.fix.done,true)
  assert.equal(run(data,null,quiz).by.fix.to,'/core?tab=plan')
})
