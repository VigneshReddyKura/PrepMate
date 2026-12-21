import test from 'node:test'
import assert from 'node:assert/strict'
import {preparationPlan} from '../src/plan.js'

const now=new Date(2026,11,21,10)
const today=now.toISOString()
const base={next_action:{to:'/resume'},settings:{daily_minutes:15}}
const run=(practice={},options={},draft)=>preparationPlan({...base,...options,practice:{
  learning:{recommended:['a','b','c'],reason:'Due now'},...practice}},now,draft)

test('budget, local midnight, credit and duplicate prevention',()=>{
  for(const daily_minutes of [5,15,25,30,60]){
    const p=run({history:[{count:10,completed_at:today}],labs:{one:today}},
      {settings:{daily_minutes},recent_activity:[{kind:'resume_saved',occurred_at:today}]})
    assert.ok(p.minutes<=daily_minutes)
    const all=[...p.items,...p.additional]
    assert.deepEqual(all.filter(x=>x.done).map(x=>x.kind),['quiz','lab','resume_saved'])
    assert.equal(new Set(all.map(x=>x.kind)).size,all.length)
    if(daily_minutes<=25)assert.equal(p.next,undefined)
  }
  assert.equal(run({history:[{completed_at:new Date(2026,11,20,23,59).toISOString(),count:8}]}).next.kind,'quiz')
})

test('active mock, draft, interview deadline and retry',()=>{
  const draft={choices:[null,0]}
  const urgent={settings:{daily_minutes:5,interview_date:'2026-12-22'}}
  assert.equal(run({},urgent).next.kind,'communication_completed')
  assert.equal(run({},urgent,draft).next.kind,'draft')
  assert.equal(run({active:{deadline:new Date(+now+600000)}},urgent,draft).extra.kind,'active')
  assert.equal(run({}, {next_action:{to:'/interview?session=1#question-2'}}).items.some(x=>x.kind==='ongoing'),false)
  assert.equal(run({}, {next_action:{to:'/interview?session=1'}}).next.kind,'ongoing')
})

test('pilot deadlines, lab links, optional exploration and older API',()=>{
  for(const week of [1,4]){
    const mission={week,deadline:today}
    assert.equal(run({mission}).next.kind,'pilot')
    assert.equal(run({mission},{settings:{daily_minutes:5}}).extra.kind,'pilot')
    assert.equal(run({mission:{...mission,baseline:true,followup:true}}).next.kind,'quiz')
  }
  assert.equal(run({mission:{week:3},next_lab:{id:'a b'}}).next.to,'/core?tab=paths&lab=a%20b')
  assert.ok(run({}, {settings:{objective:'explore'}}).items.some(x=>x.kind==='explore'))
  assert.equal(preparationPlan(base,now).next.to,'/core?daily=1')
})
