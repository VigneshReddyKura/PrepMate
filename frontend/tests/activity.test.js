import test from 'node:test'
import assert from 'node:assert/strict'
import {activity} from '../src/activity.js'

test('weekly quiz counts include repeats, across month boundaries and exclude older sessions',()=>{
  const now=new Date(2026,2,1,12)
  const row=(offset,count)=>({completed_at:new Date(2026,2,1-offset,1).toISOString(),questions:Array(count)})
  const stats=activity([row(0,3),row(0,4),row(1,5),row(6,4),row(7,8),row(13,2),row(14,12)],now)
  assert.deepEqual(stats.days.map(day=>day.count),[4,0,0,0,0,5,7])
  assert.equal(stats.total,16)
  assert.equal(stats.delta,6)
  assert.equal(stats.streak,2)
  assert.equal(activity([],now).streak,0)
  assert.equal(activity([row(1,2),row(2,1)],now).streak,2)
})
