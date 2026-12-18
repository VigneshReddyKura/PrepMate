import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyPlan } from '../src/daily.js'

const base = {resume:{},target_role:'C++ & API',next_action:{to:'/interview'},settings:{daily_minutes:15}}
const now = new Date(2027,0,1,23,55)

test('calendar dates use local days across a year boundary',()=>{
  const plan = dailyPlan({...base,settings:{interview_date:'2027-01-02'}},now)
  assert.equal(plan.days,1)
  assert.equal(plan.items[0].kind,'communication_completed')
  assert.equal(plan.minutes,15)
  assert.equal(new URL(plan.items[1].to,'https://example.org').searchParams.get('role'),base.target_role)
})

test('five minutes without a resume never sends a student to a full interview',()=>{
  const plan = dailyPlan({...base,resume:null,settings:{daily_minutes:5}},now)
  assert.equal(plan.minutes,5)
  assert.equal(plan.items[0].kind,'communication_completed')
})

test('retry is prioritized and yesterday does not count',()=>{
  const plan = dailyPlan({...base,next_action:{to:'/interview?session=id#question-3'},recent_activity:[
    {kind:'answer_retried',occurred_at:now.toISOString()},
    {kind:'interview_completed',occurred_at:new Date(2026,11,31).toISOString()},
  ]},now)
  assert.deepEqual(plan.items.map(i=>i.done),[true,false])
  assert.equal(plan.items[0].to,'/interview?session=id#question-3')
})
