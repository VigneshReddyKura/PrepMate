// Serve only the built files to Chrome. This check cannot reach live accounts.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const site='https://prepmate-ruddy.vercel.app'
const config=JSON.parse(readFileSync('vercel.json','utf8'))
const headers=Object.fromEntries(config.headers[0].headers.map(({key,value})=>[key,value]))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const context=await browser.newContext({viewport:{width:360,height:800}})
  const errors=[]
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
  let ready=false,apiCalls=0,wakes=0
  const token='x.'+btoa(JSON.stringify({sub:'practice-student'}))+'.test'
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===site && url.pathname.startsWith('/status/')){
      apiCalls++
      if(url.pathname==='/status/health')wakes++
      assert.equal(route.request().method(),'GET')
      assert.equal(route.request().headers().authorization,undefined)
      return route.fulfill({status:ready?200:429,json:{ready,success:ready}})
    }
    if(url.origin===site){
      const file=/^\/(assets\/[\w.-]+|mark.svg|ridge.jpg|dm-sans.woff2|guides.html)$/.test(url.pathname)?url.pathname:'/index.html'
      return route.fulfill({path:'dist'+file,headers})
    }
    apiCalls++
    const path=url.pathname
    if(path==='/health'&&!ready)return route.fulfill({status:503,json:{success:false}})
    const result={
      '/login':{access_token:token,refresh_token:'fake'},
      '/ready':{ready:true},
      '/dashboard-summary':{settings:{status:'new'},interviews:[],next_action:{title:'Practise',to:'/interview'}},
      '/core':{topics:{},history:[],questions:[],version:1},
    }
    return route.fulfill({json:{success:true,...result[path]}})
  })
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  const check=async target=>{
    assert.equal(await target.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.deepEqual(errors,[])
    assert.equal(await target.getByText('This page couldn’t load').count(),0)
  }
  await page.goto(site+'/')
  await page.locator('#practice button').last().click()
  await page.getByText(/Correct!/).waitFor()
  await check(page)
  await page.goto(site+'/practice')
  await page.getByRole('button',{name:'Stack'}).click()
  await page.getByRole('button',{name:'Next question'}).click()
  await page.getByText('Question 2 of 5').waitFor()
  await check(page)
  for(const [topic,answers] of Object.entries({
    Fundamentals:[1,2,0,3,1],Aptitude:[0,3,1,2,1],SQL:[2,1,3,0,2],Python:[1,0,3,2,1]
  })){
    await page.reload()
    await page.getByRole('button',{name:topic,exact:true}).click()
    for(const [i,answer] of answers.entries()){
      await page.locator('section button').nth(answer).click()
      await page.getByText('Correct.',{exact:true}).waitFor()
      await page.getByRole('button',{name:i===4?'See results':'Next question'}).click()
    }
    await page.getByText('5 of 5 correct').waitFor()
    assert.equal(await page.getByRole('link',{name:/Study .* in Core/}).getAttribute('href'),
      '/core?tab=bank&topic='+(topic==='Fundamentals'?'structures':topic.toLowerCase()))
    await check(page)
  }
  assert.equal(apiCalls,0,'Public practice must work without waking the backend')
  ready=true
  await page.goto(site+'/help')
  await page.getByRole('button',{name:'Check connection'}).click()
  await page.getByText(/can reach saved work/).waitFor()
  await check(page)
  await page.goto(site+'/login?mode=signup')
  assert.equal(await page.getByRole('checkbox').count(),0)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  const other=await context.newPage()
  await other.goto(site+'/login')
  await Promise.all([page,other].map(tab=>tab.getByLabel('Email',{exact:true}).focus()))
  await page.getByLabel('Email',{exact:true}).fill('student@example.org')
  await page.getByLabel('Password',{exact:true}).fill('local-test-only')
  await page.getByRole('checkbox').check()
  await page.getByRole('button',{name:'Log In'}).click()
  await page.getByText('Start daily quiz').waitFor()
  await check(page)
  for(const width of [320,390,768,360]){
    await page.setViewportSize({width,height:800})
    await check(page)
  }
  assert.equal(await page.getByLabel('Target role').count(),0)
  await page.getByRole('button',{name:'Choose my goal'}).click()
  await page.getByLabel('Target role').fill('Developer')
  await page.getByRole('button',{name:'Close goal setup'}).click()
  await page.getByRole('button',{name:'Find a tool',exact:true}).click()
  const search=page.getByRole('searchbox',{name:'Search tools'})
  await search.fill('nonexistent')
  await page.getByText(/No tools found/).waitFor()
  await search.fill('cv')
  await search.press('ArrowDown')
  assert.equal(await page.evaluate(()=>document.activeElement.pathname),'/resume')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await other.close()
  assert.equal(wakes,1,'Two tabs must share one wake before login')
  const second=await context.newPage()
  await second.setViewportSize({width:1440,height:950})
  await second.goto(site+'/dashboard')
  await second.getByText('Start daily quiz').waitFor()
  await check(second)
  await second.keyboard.press('Control+k')
  const find=second.getByRole('searchbox')
  await find.fill('mistakes')
  assert.equal(await second.getByRole('dialog').getByRole('link').first().getAttribute('href'),'/core?tab=mistakes')
  await second.keyboard.press('Escape')
  await second.evaluate(()=>sessionStorage.setItem('prepmate:intelligence','private'))
  await page.locator('.dock').getByText('More').click()
  await page.getByRole('button',{name:'Log out'}).click()
  await Promise.all([page.waitForURL('**/login'),second.waitForURL('**/login',{timeout:8000})])
  assert.equal(await second.evaluate(()=>sessionStorage.getItem('prepmate:intelligence')),null)
  assert.equal(await page.evaluate(()=>localStorage.getItem('refresh_token')),null)
  await check(page)
  console.log('Browser checks passed for offline sample, public help, signup, shared login and multi-tab logout.')
}finally{await browser.close()}
