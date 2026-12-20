import { afterEach, expect, test, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CareerPaths from '../src/components/CareerPaths'
import { requestJSON } from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
const start=vi.fn()
const ids=['a','b','c','d','e','f']
const bank=Object.fromEntries(ids.map(id=>[id,{topic:'metrics'}]))
const course={
  paths:{data:{title:'Analysis',steps:['metrics']},qa:{title:'Testing',steps:['metrics']}},
  labs:{metrics:{title:'Average',prompt:'Find average',examples:[[[2],2]],hint:'Divide'}},
  passed:[],selected:'data'
}
const learning={items:{a:{stage:1},b:{stage:1},c:{stage:2}},topics:[{topic:'metrics',practice:['f','d']}]}
function Harness({paused=false}){
  const [curriculum,update]=useState(course)
  const [drafts,setDrafts]=useState({})
  const [busy,setBusy]=useState(false)
  return <CareerPaths {...{curriculum,update,learning,bank,drafts,setDrafts,busy,setBusy}} topics={{metrics:'Metrics'}} start={paused?null:start}/>
}
const click=name=>fireEvent.click(screen.getByRole('button',{name}))
afterEach(()=>{cleanup();vi.resetAllMocks()})

test('path quiz prioritises unseen items and protects paused quizzes',()=>{
  const view=render(<Harness/>)
  click('Quiz · Metrics')
  expect(start).toHaveBeenCalledWith(['f','d','e','a','b'])
  view.rerender(<Harness paused/>)
  expect(screen.queryByText('Quiz · Metrics')).toBeNull()
  click('Code · Average')
  expect(screen.getByLabelText('Python solution')).toBeTruthy()
})

test('failed checks keep code and successful checks update milestones',async()=>{
  render(<Harness/>)
  click('Code · Average')
  const editor=screen.getByLabelText('Python solution')
  fireEvent.change(editor,{target:{value:'return 2'}})
  requestJSON.mockRejectedValueOnce(new Error('Try again'))
  click('Run examples')
  await screen.findByText('Try again')
  expect(editor.value).toBe('return 2')
  expect(requestJSON.mock.calls[0][1].body).toBe(JSON.stringify({source:'return 2',submit:false}))
  requestJSON.mockResolvedValueOnce({passed:true,results:[{ok:true,values:[2],expected:2,actual:2}],curriculum:{...course,passed:['metrics']}})
  click('Submit all tests')
  await screen.findByText(/Path complete/)
  expect(requestJSON.mock.calls[1][0]).toBe('/core/labs/metrics')
  expect(screen.getByText(/Progress saved/)).toBeTruthy()
})

test('path change is persisted and keeps drafts in memory',async()=>{
  render(<Harness/>)
  click('Code · Average')
  fireEvent.change(screen.getByLabelText('Python solution'),{target:{value:'return 7'}})
  requestJSON.mockResolvedValueOnce({curriculum:{...course,selected:'qa'}})
  fireEvent.change(screen.getByLabelText('Career path'),{target:{value:'qa'}})
  await screen.findByText('Code · Average')
  expect(requestJSON).toHaveBeenCalledWith('/core/path/qa',{method:'PUT'})
  click('Code · Average')
  expect(screen.getByLabelText('Python solution').value).toBe('return 7')
})
