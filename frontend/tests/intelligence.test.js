import {test} from 'node:test'
import assert from 'node:assert/strict'
import {skills, matchJob, resumeChecks, roadmap, interview, evaluate, delivery, documents, roleFor, tracks} from '../src/intelligence.js'

test('skills respect punctuation, aliases and word boundaries',()=>{
  assert.deepEqual(skills('JavaScript and NoSQL'),['JavaScript','NoSQL'])
  assert.deepEqual(skills('C++ C#'),['C++','C#'])
  assert.deepEqual(skills('React.js, reactjs, React, NodeJS, postgres'),['React','Node.js','PostgreSQL'])
  assert.deepEqual(skills('Excellent teamwork and ongoing reviews'),['Teamwork'])
  assert.deepEqual(skills('C and .NET'),['C','.NET'])
})
test('weights repeated requirements once and distinguishes nice-to-haves',()=>{
  const r=matchJob('sql','Preferred: SQL\nMust have SQL and Python\nBonus: Docker')
  assert.equal(r.total,7)
  assert.equal(r.earned,3)
  assert.equal(r.score,43)
  assert.equal(matchJob('Python','An interesting role').score,null)
})
test('checklist gives credit for measured actions, not dates alone',()=>{
  const good=resumeChecks('A Student\na@example.com\nEducation\nProjects\nBuilt Python tool for 40 students')
  assert.equal(good.score,100)
  assert.equal(resumeChecks('Education 2026\nBuilt a tool in 2025').checks[5][1],undefined)
  assert.equal(resumeChecks('').score,0)
})
test('all paths have four tasks with a six-prompt rubric',()=>{
  for(const path in tracks){
    const questions=interview(path)
    assert.equal(questions.length,6)
    for(const q of questions){
      assert.equal(evaluate(q,'').score,0)
      assert.equal(evaluate(q,q.rules.map(([,terms])=>terms.split(',')[0]).join(' ')).score,3,q.prompt)
    }
    const steps=roadmap(path,[],[],15)
    assert.equal(steps.length,4)
    assert.ok(steps.every(x=>x.task && x.sessions===3))
  }
})
test('reviews change session recommendations and role selection',()=>{
  assert.equal(roleFor('QA engineer'),'qa')
  assert.equal(roleFor('Data analyst'),'data')
  assert.equal(roleFor('Cloud architect'),'cloud')
  const plan=roadmap('data',[{topic:'metrics',mastery:80},{topic:'sql',due:2}],[{skill:'Tableau'}],25)
  assert.equal(plan[0].sessions,1)
  assert.equal(plan[0].focus,'Tableau')
  assert.equal(plan[1].sessions,4)
})
test('answer feedback identifies a gap and cannot score repeated words twice',()=>{
  const q=interview('software')[0]
  const review=evaluate(q,'Project project project')
  assert.equal(review.score,1)
  assert.match(review.follow,/action/)
  assert.equal(evaluate(q,'I tested the project and improved the build').score,3)
})
test('pace requires duration and counts common multiword fillers',()=>{
  assert.equal(delivery('A short sentence',0).wpm,null)
  assert.equal(delivery('',30).wpm,null)
  const d=delivery('Um you know I mean hello',3)
  assert.equal(d.wpm,120)
  assert.equal(d.fillers.length,3)
})
test('templates preserve claims without inventing skills or numbers',()=>{
  const r=documents({name:'Jo',title:'Analyst',company:'ABC',story:'I built a dashboard.',interest:''})
  assert.match(r.pitch,/I built a dashboard\. I/)
  assert.ok(r.letter.endsWith('Jo'))
  assert.doesNotMatch(r.letter,/undefined|null|%|AI/)
})
