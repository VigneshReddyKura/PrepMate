import {afterEach,expect,test,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {useState} from 'react'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import App from '../src/App'
import {pageTitle} from '../src/titles'
import {useSavedRole} from '../src/useSavedRole'
import {requestJSON} from '../src/api'

vi.mock('../src/api',async original=>({...await original(),requestJSON:vi.fn()}))
afterEach(()=>{cleanup();vi.resetAllMocks()})

test('every route has its own title',()=>{
  const routes=[...readFileSync('src/App.jsx','utf8').matchAll(/path="(\/[^"]*)"/g)].map(m=>m[1])
  expect(routes.length).toBeGreaterThan(20)
  const names=routes.map(path=>pageTitle(path))
  expect(names).not.toContain('Page not found | PrepMate')
  expect(new Set(names).size).toBe(names.length)
  expect(pageTitle('/core','?tab=mocks&track=tcs-full')).toBe('Mocks | PrepMate')
  expect(pageTitle('/core','?tab=constructor')).toBe('Practice | PrepMate')
})

test('an unknown address says so and offers a way back',async()=>{
  render(<MemoryRouter initialEntries={['/mokcs']}><App/></MemoryRouter>)
  await screen.findByText(/couldn’t find that page/)
  expect(document.title).toBe('Page not found | PrepMate')
  expect(screen.getByText('Go to Home').getAttribute('href')).toBe('/dashboard')
})

function Role({first='',wanted=true}){
  const [role,setRole]=useState(first)
  useSavedRole(setRole,wanted)
  return <input aria-label="Role" value={role} onChange={e=>setRole(e.target.value)}/>
}
test('the saved goal fills an empty role but never replaces typing',async()=>{
  let reply
  requestJSON.mockImplementation(()=>new Promise(resolve=>{reply=resolve}))
  const settings={settings:{target_role:'Data Analyst'}}
  render(<Role/>)
  reply(settings)
  await screen.findByDisplayValue('Data Analyst')
  cleanup()
  render(<Role/>)
  fireEvent.change(screen.getByLabelText('Role'),{target:{value:'Tester'}})
  reply(settings)
  await new Promise(resolve=>setTimeout(resolve))
  expect(screen.getByLabelText('Role').value).toBe('Tester')
  cleanup()
  requestJSON.mockClear()
  render(<Role wanted={false}/>)
  expect(requestJSON).not.toHaveBeenCalled()
})
