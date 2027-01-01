import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Login from '../src/pages/Login'
import ResetPasswordPage from '../src/pages/ResetPasswordPage'
import AdminPage from '../src/pages/AdminPage'
import TargetJobsPage from '../src/pages/TargetJobsPage'
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
const mount=(element,path='/')=>render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
beforeEach(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('access_token','x.'+btoa(JSON.stringify({sub:'synthetic-user'}))+'.x');window.history.replaceState({},'','/');vi.stubGlobal('fetch',vi.fn())})
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals()})

test('forgot password submits only email and shows the generic acknowledgement',async()=>{
 fetch.mockImplementation(async()=>response({success:true,message:'If that account exists, check your email.'}))
 mount(<Login />,'/login?mode=forgot')
 expect(screen.queryByLabelText('Password')).toBeNull()
 fireEvent.change(screen.getByLabelText('Email'),{target:{value:'student@example.com'}})
 fireEvent.submit(screen.getByRole('button',{name:'Send recovery link'}).closest('form'))
 await screen.findByRole('status');const posts=fetch.mock.calls.filter(([,options])=>options?.method==='POST')
 expect(posts.map(([url,options])=>[new URL(url).pathname,JSON.parse(options.body)])).toEqual([['/forgot-password',{email:'student@example.com'}]])
})
test('reset never consumes a link on mount and rejects mismatched passwords locally',async()=>{
 window.history.replaceState({},'','/reset-password#type=recovery&token_hash='+'x'.repeat(30))
 mount(<ResetPasswordPage />)
 expect(fetch).not.toHaveBeenCalled();expect(window.location.hash).toBe('')
 fireEvent.change(screen.getByLabelText('New password'),{target:{value:'Long-password-123!'}})
 fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'Different-password-123!'}})
 fireEvent.submit(screen.getByRole('button',{name:'Update password'}).closest('form'))
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','The passwords do not match.');expect(fetch).not.toHaveBeenCalled()
})
test('reset success clears the tab grant and current login session',async()=>{
 window.history.replaceState({},'','/reset-password#type=recovery&token_hash='+'x'.repeat(30));localStorage.setItem('access_token','normal-session')
 fetch.mockResolvedValue(response({success:true}));mount(<ResetPasswordPage />)
 for(const name of ['New password','Confirm new password'])fireEvent.change(screen.getByLabelText(name),{target:{value:'Long-password-123!'}})
 fireEvent.submit(screen.getByRole('button',{name:'Update password'}).closest('form'))
 await screen.findByRole('heading',{name:'Password updated'})
 expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({token_hash:'x'.repeat(30),password:'Long-password-123!'})
 expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();expect(localStorage.getItem('access_token')).toBeNull();expect(sessionStorage.getItem('prepmate:recovery-grant')).toBeNull()
})
test('a normal login token alone never opens the reset form',()=>{
 localStorage.setItem('access_token','normal-session');mount(<ResetPasswordPage />)
 expect(screen.getByRole('alert').textContent).toMatch(/missing, invalid or expired/);expect(screen.queryByRole('button',{name:'Update password'})).toBeNull();expect(fetch).not.toHaveBeenCalled()
})
test('student owner-console rejection shows no analytics or invented zeros',async()=>{
 fetch.mockImplementation(async()=>response({success:false,error:'This console is available only to the project owner.'},403));mount(<AdminPage />)
 expect((await screen.findByRole('alert')).textContent).toMatch(/project owner/)
 expect(screen.queryByText('Verified registrations')).toBeNull()
})
test('owner console represents missing cost as unknown',async()=>{
 fetch.mockImplementation(async url=>String(url).includes('/admin/analytics')?response({analytics:{window_days:30,verified_registrations:0,known_estimated_usd:null,ai_unknown_cost_calls:2,retention_eligible:0,feature_usage:[],page_views:[]},limits:{daily_calls:40,global_daily_calls:1000}}):response({reports:[]}))
 mount(<AdminPage />);await screen.findByText('Not priced');expect(screen.getByText('Not enough history')).toBeTruthy();expect(screen.queryByText('$0.0000')).toBeNull()
})
const job={id:'11111111-1111-4111-8111-111111111111',title:'Backend Developer',company:'Example',description:'Build Python APIs with owner checks.',version:0,document:{excerpts:[{id:'j1',text:'Build Python APIs.'}],excerpt_total:1,mapping:[]}}
function jobFetch(compare){return vi.fn(async (url,options={})=>{
 const path=new URL(url).pathname
 if(path==='/activity/view')return response({success:true})
 if(path==='/resumes')return response({resumes:[{id:'resume-1',uploaded_at:'2026-11-09T12:00:00Z',parsed_data:{name:'Synthetic'}}]})
 if(path==='/preparation-resume')return response({resume_id:'resume-1'})
 if(path==='/target-jobs')return response({jobs:[job]})
 if(path.endsWith('/compare'))return compare(options)
 if(path==='/target-jobs/'+job.id)return response({job})
 throw Error('Unexpected '+path)
})}
test('opening a saved job never calls AI; interrupted comparison retries keep their request ID',async()=>{
 let first=true;const bodies=[]
 fetch.mockImplementation(jobFetch(options=>{bodies.push(JSON.parse(options.body));if(first){first=false;throw new TypeError('Connection interrupted')}return response({job:{...job,version:1,document:{...job.document,mapping:[]}}})}))
 mount(<TargetJobsPage />,'/jobs?job='+job.id)
 const button=await screen.findByRole('button',{name:'Compare with my resume'})
 expect(bodies).toHaveLength(0);fireEvent.click(button);await screen.findByRole('alert');fireEvent.click(button)
 await screen.findByText(/Comparison saved/);expect(bodies).toHaveLength(2);expect(bodies[1]).toEqual(bodies[0])
 expect(fetch.mock.calls.some(([url,options])=>String(url).endsWith('/preparation-resume')&&options?.method==='PUT')).toBe(false)
})
test('new target-job details recover after leaving without saving',async()=>{
 fetch.mockImplementation(jobFetch(()=>{throw Error('Unexpected AI call')}))
 let view=mount(<TargetJobsPage />,'/jobs');await screen.findByRole('button',{name:'Save target job'})
 fireEvent.change(screen.getByLabelText('Job title'),{target:{value:'Data Engineer'}})
 fireEvent.change(screen.getByLabelText('Job description'),{target:{value:'Build data pipelines with Python and SQL.'}})
 view.unmount();view=mount(<TargetJobsPage />,'/jobs')
 await waitFor(()=>expect(screen.getByLabelText('Job title').value).toBe('Data Engineer'))
 expect(screen.getByLabelText('Job description').value).toBe('Build data pipelines with Python and SQL.');view.unmount()
})

test('rating retries use the same ID and send no preparation content', async () => {
  const { default: Usefulness } = await import('../src/components/Usefulness')
  fetch.mockResolvedValueOnce(response({error:'Offline'},503)).mockResolvedValueOnce(response({success:true}))
  mount(<Usefulness feature="communication" />)
  fireEvent.click(screen.getByText('Helpful'))
  fireEvent.click(await screen.findByText('Retry rating'))
  await screen.findByText(/rating was saved/)
  const bodies = fetch.mock.calls.map(([,options]) => JSON.parse(options.body))
  expect(bodies[0]).toEqual({id: expect.any(String), feature:'communication', message:'Helpful', category:'useful'})
  expect(bodies[1]).toEqual(bodies[0])
})

test('quick matching shares the description with the save form and uses the selected resume', async () => {
 const existing = jobFetch(()=>{throw Error('Unexpected comparison')})
 let payload
 fetch.mockImplementation(async (url,options) => {
   if (url.endsWith('/match-jd')) {
     payload = JSON.parse(options.body)
     return response({success:true,match_data:{match_score:71,summary:'Evidence reviewed',matched_requirements:[],missing_requirements:[],suggestions:[]}})
   }
   return existing(url,options)
 })
 mount(<TargetJobsPage quick />,'/jd-match')
 fireEvent.change(await screen.findByLabelText('Job description'),{target:{value:job.description}})
 fireEvent.click(screen.getByText('Check Match Score'))
 await screen.findByText('Evidence reviewed')
 expect(payload).toEqual({job_description:job.description,resume_id:'resume-1'})
 fireEvent.click(screen.getByText(/Use this description/))
 expect(screen.getByLabelText('Job description').value).toBe(job.description)
 expect(screen.getByText('Save target job')).toBeTruthy()
})

test('rehearsal script stays in memory and cannot follow a login change', async () => {
 const {preparePitch,readPitch}=await import('../src/rehearsal')
 const id=preparePitch('Personal draft')
 expect(readPitch(id)).toBe('Personal draft')
 expect(JSON.stringify(localStorage)).not.toContain('Personal draft')
 localStorage.setItem('access_token','x.'+btoa(JSON.stringify({sub:'different'}))+'.x')
 expect(readPitch(id)).toBe('')
})

test('blank role starts a pitch without sending a null role to older APIs', async () => {
  const {default:PitchPage} = await import('../src/pages/PitchPage')
  let payload
  fetch.mockImplementation(async (url,options)=>{
    if (url.endsWith('/generate-pitch')) {
      payload=JSON.parse(options.body)
      return response({success:true,pitch_data:{pitch:'My draft',tips:[]}})
    }
    return response({success:true})
  })
  mount(<PitchPage />,'/pitch')
  fireEvent.click(screen.getByText('Generate Elevator Pitch'))
  expect((await screen.findByLabelText('Edit your introduction')).value).toBe('My draft')
  expect(payload).toEqual({})
})
