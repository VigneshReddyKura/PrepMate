import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import CompanyPage from '../src/pages/CompanyPage'
import {requestJSON} from '../src/api'

vi.mock('../src/api',async load=>({...await load(),requestJSON:vi.fn()}))
const empty={key:'verbal',label:'Verbal ability',count:25,minutes:25,attempts:0,latest:null,average:null,previous:null,stale:false,topics:2,untried:['grammar'],weak:[],mistakes:[],pace_advice:[]}
const taken={...empty,key:'numerical',label:'Numerical ability',attempts:2,average:55,latest:{id:'m',completed:'2026-01-01T00:00:00Z',score:12,count:20,answered:18,elapsed:1400,seconds:1500,pace:{average:70,allowed:75}},
  previous:{score:10,count:20},untried:[],weak:[{topic:'profit',right:1,total:4}],mistakes:[{key:'base',label:'Using the wrong base',status:'open'}],pace_advice:['You left 2 easy questions.']}
const page=(track,next)=>({companies:{'general-full':'General placement','tcs-full':'TCS-style','wipro-full':'Wipro-style'},topics:{profit:'Profit and loss',grammar:'Grammar'},
  readiness:{track,name:track==='tcs-full'?'TCS-style':'Wipro-style',note:'Note.',checked:'2026-12-31',sections:[taken,empty],timed:1,full:[],coding:null,next}})
const mount=url=>render(<MemoryRouter initialEntries={[url]}><CompanyPage/></MemoryRouter>)
afterEach(()=>{cleanup();vi.resetAllMocks()})
const link=name=>screen.getByRole('link',{name}).getAttribute('href')

test('shows evidence per section, links to the work and never predicts',async()=>{
  requestJSON.mockImplementation(async path=>page(path.split('/').at(-1),{kind:'section',section:'verbal',title:'Take the Verbal ability section',reason:'No timed result.'}))
  mount('/company')
  await screen.findByText('Take the Verbal ability section')
  expect(link('Open this section')).toBe('/core?tab=mocks&track=general-full&section=verbal')
  expect(screen.getByText('55%')).toBeTruthy()
  expect(link('Using the wrong base')).toBe('/core?tab=mistakes&mistake=base')
  expect(link('Profit and loss')).toBe('/core?topic=profit')
  expect(screen.getByText('1 of 2 sections have a timed result.')).toBeTruthy()
  expect(screen.getByText(/no score here can predict selection/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Wipro-style'}))
  await screen.findByText('Wipro-style sections')
  expect(requestJSON.mock.calls.filter(([p])=>p.startsWith('/core/readiness')).map(c=>c[0])).toEqual(['/core/readiness/general-full','/core/readiness/wipro-full'])
})
test('an unknown company can be left',async()=>{
  requestJSON.mockImplementation(async path=>{if(path.endsWith('nope'))throw new Error('Unknown company style.');return page('general-full',{kind:'mistake',mistake:'base',title:'Fix one repeated mistake',reason:'x'})})
  mount('/company?track=nope')
  await screen.findByText(/Unknown company style/)
  fireEvent.click(screen.getByText('open the general test'))
  await screen.findByText('Fix one repeated mistake')
  expect(link('Open the fix')).toBe('/core?tab=mistakes&mistake=base')
})
test('an older server without the general test still opens',async()=>{
  requestJSON.mockImplementation(async path=>{if(path.endsWith('general-full'))throw new Error('Unknown company style.');return page('tcs-full',{kind:'full',title:'Take a full mock',reason:'x'})})
  mount('/company')
  await screen.findByText('TCS-style sections')
})
