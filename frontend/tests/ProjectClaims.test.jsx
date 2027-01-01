import {afterEach,expect,test} from 'vitest'
import {cleanup,render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import InterviewLearning from '../src/components/InterviewLearning'
import {interviewReport} from '../src/interview'

const rubric={relevance:20,reasoning:10,examples:5,structure:5,explanation:'Short.'}
const claims=[{kind:'result',words:'improved',quote:'It improved performance a lot.',ask:'How did you measure it?'},{kind:'scale',words:'scalable',quote:'It is scalable.',ask:'For how many users?'}]
const session=(now,previous=claims)=>({id:'s',transcript:[{role:'interviewer',content:'What?',context:{target_role:'Developer',interview_type:'project'}}],feedback:{score:40,overall_feedback:'Ok',strengths:[],areas_to_improve:[],reviews:[{
  question_number:1,question:'What?',answer:claims[0].quote,score:40,rubric,evidence_quote:'improved',strengths:[],gaps:['Measure it'],improved_outline:['Say the number'],claims,
  practice_task:{title:'t',instructions:'i',success_criteria:'c',selected:false,completed:false},
  retries:[{id:'r',status:'completed',answer:'900 ms to 200 ms',created_at:'2026-01-01T00:00:00Z',assessment:{score:70,rubric,answer:'900 ms to 200 ms',evidence_quote:'900 ms',gaps:[],claims:now,
    comparison:{score_delta:30,previous_rubric:rubric,previous_answer:claims[0].quote,previous_evidence:'improved',previous_claims:previous}}}]}]}})
afterEach(cleanup)

test('shows claims to support and compares them after a retry',()=>{
  render(<MemoryRouter><InterviewLearning session={session([])} onSession={()=>{}}/></MemoryRouter>)
  expect(screen.getByText('Claims that need support')).toBeTruthy()
  expect(screen.getByText('How did you measure it?')).toBeTruthy()
  expect(screen.getByText('Claims without support · 2 before, 0 now')).toBeTruthy()
  expect(screen.getByText('We found no unsupported claims in this answer.')).toBeTruthy()
  const report=interviewReport(session([claims[1]]))
  expect(report).toContain('“It improved performance a lot.” How did you measure it?')
  expect(report).toContain('Claims without support: 2 before, 1 now')
  expect(report).toContain('your project')
})
