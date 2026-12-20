// Explicit vocabulary and evidence rules. No model, network or storage dependency.
const aliases = [
  'Python|python3','Java|jdk','JavaScript|js|ecmascript','TypeScript|ts','C++|cpp','C#|c sharp','C',
  'Go|golang','Kotlin','Swift','Rust','PHP','Ruby','Dart','Scala','MATLAB','Bash|shell scripting',
  'HTML|html5','CSS|css3','React|reactjs|react.js','Next.js|nextjs','Angular|angularjs','Vue|vue.js|vuejs',
  'Node.js|nodejs|node js','Express|express.js|expressjs','Django','Flask','FastAPI','Spring Boot|springboot',
  '.NET|dotnet','GraphQL','REST|restful|rest api|rest apis','API|apis','Microservices','Tailwind CSS|tailwind',
  'SQL|structured query language','MySQL','PostgreSQL|postgres','SQLite','MongoDB','NoSQL','Redis',
  'Git','GitHub','Linux','Docker','Kubernetes|k8s','CI/CD|ci cd|continuous integration','Jenkins',
  'AWS|amazon web services','Azure','GCP|google cloud|google cloud platform','Terraform','Ansible',
  'Excel|ms excel','Power BI|powerbi','Tableau','Pandas','NumPy','Statistics|statistical analysis','ETL',
  'Machine learning|ml','Scikit-learn|sklearn','TensorFlow','PyTorch','Spark|pyspark','Data analysis|data analytics',
  'Selenium','Playwright','Cypress','Postman','JUnit','pytest','Jest','Unit testing|unit tests',
  'Test automation|automation testing|automated testing','Manual testing','Regression testing','API testing',
  'Figma','Accessibility|wcag','Agile','Scrum','Jira','Data structures|dsa','Algorithms','OOP|object oriented programming',
  'Debugging','Networking','Communication','Teamwork|collaboration','Problem solving'
]
const normalize = s=>s.toLowerCase().replace(/[‐‑–—-]/g,' ').replace(/\s+/g,' ').trim()
const vocabulary=aliases.map(entry=>{
  const terms=entry.split('|')
  const pattern=terms.map(t=>normalize(t).replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('|')
  return [terms[0],new RegExp('(?:^|[^a-z0-9_+#.])('+pattern+')(?![a-z0-9_+#])')]
})

export function skills(text){
  const s=normalize(text)
  return vocabulary.filter(([label,pattern])=>pattern.test(s) &&
    (label!=='C'||/(?:^|[\s,;:(/])C(?=$|[\s,;:)/.])/.test(text)) &&
    (label!=='Go'||/\b(?:Go|Golang|golang)\b/.test(text))).map(([label])=>label)
}

const lines=text=>text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
export function resumeChecks(text){
  const rows=lines(text)
  const detected=skills(text)
  const action=/\b(built|led|tested|implemented|designed|developed|automated|reduced|created|improved|deployed|delivered|analysed|analyzed|increased|optimized|maintained|managed|debugged|migrated)\b/i
  const strong=rows.filter(row=>action.test(row))
  const evidence=strong.find(row=>/\b\d+(\.\d+)?(%|\s+(ms|s|seconds?|hours?|days?|people|students?|users?|requests?|tests?|rows?|customers?|teams?|records?|minutes?|projects?|clients?)\b)/i.test(row))
  const email=text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]
  const education=rows.find(row=>/^(education|academic (background|qualifications)|qualifications|degree|b\.?tech|bachelor|master)\b/i.test(row))
  const work=rows.find(row=>/^((work|professional|technical|personal|relevant|selected)\s+)?(experience|projects?|internships?|employment)\b/i.test(row))
  const checks=[
    ['Contact',email,'Add an email address you check regularly.'],
    ['Education',education,'Use an Education heading and include your degree and graduation year.'],
    ['Experience or projects',work,'Add a Projects or Experience heading and describe a concrete contribution.'],
    ['Skills',detected.length?detected.join(', '):null,'Name tools you have used and connect them to work samples.'],
    ['Ownership',strong[0],'Start a bullet with an action verb and say what you personally built or changed.'],
    ['Measured impact',evidence,'Add a real quantity to an action bullet, such as tests written or time saved. Never invent results.'],
    ['Readable text',rows.length>=4 && rows.every(r=>r.length<=350)?'Multiple short lines detected.':null,'Break long paragraphs into focused bullets. Check the extracted PDF for lost line breaks.']
  ]
  return {detected,checks,score:Math.round(100*checks.filter(c=>c[1]).length/checks.length)}
}

export function matchJob(resume,description){
  const known=new Set(skills(resume))
  const found=new Map()
  let weight=2
  for(const row of lines(description)){
    if(/^(requirements|must.have|required|minimum|essential|mandatory)\b/i.test(row))weight=3
    if(/^(preferred|nice.to.have|desired|bonus|optional)\b/i.test(row))weight=1
    if(/^(responsibilities|about|benefits|description)\b/i.test(row))weight=2
    for(const part of row.split(/(?:[.;]\s+|\s+but\s+|,\s*(?=preferred|required|optional|must\b))/i)){
      const points=/\b(optional|bonus|preferred|nice.to.have|a plus|not required)\b/i.test(part)?1:
        /\b(required|must|essential|mandatory|minimum)\b/i.test(part)?3:weight
      for(const skill of skills(part)){
        if((found.get(skill)?.points||0)<points)found.set(skill,{skill,points,source:part,match:known.has(skill)})
      }
    }
  }
  const items=[...found.values()].sort((a,b)=>b.points-a.points)
  const total=items.reduce((n,r)=>n+r.points,0)
  const earned=items.reduce((n,r)=>n+(r.match?r.points:0),0)
  return {items,total,earned,score:total?Math.round(earned*100/total):null}
}

export const tracks={
  software:['Software engineering','tracing','arrays','sql','systems'],
  frontend:['Frontend development','web','tracing','testing','network'],
  backend:['Backend development','structures','sql','network','capacity'],
  data:['Data analysis','metrics','sql','python','charts'],
  qa:['QA automation','testing','tracing','practice','systems'],
  cloud:['Cloud and operations','network','systems','capacity','testing']
}
export function roleFor(title){
  const t=title.toLowerCase()
  if(/\b(qa|sdet|tester|testing|quality|automation)\b/.test(t))return 'qa'
  if(/data|analyst|machine learning/.test(t))return 'data'
  if(/front.end|frontend|react|ui developer/.test(t))return 'frontend'
  if(/cloud|devops|platform|sre/.test(t))return 'cloud'
  if(/back.end|backend|api developer/.test(t))return 'backend'
  return 'software'
}

const assignments={
  tracing:'Trace a loop on paper, then write it and test an empty input.',
  arrays:'Implement a one-pass search. Show why it works on duplicate values.',
  sql:'Build two small tables and explain what a left join returns for unmatched rows.',
  systems:'Draw a request lifecycle and identify two ways it could fail.',
  web:'Build a responsive form with labels, keyboard navigation and inline errors.',
  testing:'Write boundary tests, one failure case and one regression case.',
  network:'Sketch the path of a browser request from DNS lookup to the response.',
  structures:'Compare a map and a list using a small lookup benchmark.',
  capacity:'Estimate peak throughput and measure how a queue grows under load.',
  metrics:'Summarize a sample dataset and explain how missing values affect the result.',
  python:'Write a function to clean invalid readings and test edge cases.',
  charts:'Visualize a trend and explain what the data cannot establish.',
  practice:'Write a reproducible bug report and review a fix with a teammate.'
}

export function roadmap(track,topics,missing,minutes){
  const [title,...keys]=tracks[track]
  const steps=keys.map((key,i)=>{
    const t=topics.find(row=>row.topic===key)
    const sessions=t?.missed||t?.due?4:t?.mastery>=75?1:3
    return {key,task:assignments[key],title,focus:missing[i]?.skill,minutes,sessions,
      mastered:t?.mastery,reason:t?.due?t.due+(t.due===1?' review due':' reviews due'):t?.missed?'Revisit mistakes':sessions===1?'Consolidate strong recall':'Build a foundation'}
  })
  return steps
}

// Each criterion carries its own vocabulary and a targeted follow-up.
const questions={
  project:['Walk me through a project you worked on. What changed because of your contribution?',
    'Context|project,team,client,problem,goal,challenge|What problem did the team face?',
    'Your action|i built,i implemented,i designed,i wrote,i created,i tested,i developed,i led,i used,i fixed,i measured,i analyzed|Which action was yours?',
    'Outcome|result,improved,reduced,saved,increased,learned,delivered,decreased|What changed and how did you know?'],
  conflict:['Tell me about a disagreement on a team and how you resolved it.',
    'Difference|disagree,disagreement,different,conflict,opinion,tradeoff|What were the competing views?',
    'Resolution|listened,asked,compared,discussed,proposed,agreed|How did you make a decision together?',
    'Reflection|learned,lesson,next time,result|What would you do differently?'],
  tracing:['How would you debug a loop that skips the last record?',
    'Bounds|index,bound,limit,off by one,length|Which index is the final valid one?',
    'Inspection|trace,log,print,debugger,breakpoint|How would you observe each iteration?',
    'Test|empty,single,last item,test|Which small input would catch the error?'],
  arrays:['How would you find duplicate values in a large list?',
    'Approach|set,map,hash,sort,sorting|What data structure would you choose?',
    'Complexity|linear,time,complexity,o(n),n log n|How does runtime scale?',
    'Tradeoff|memory,space,order,tradeoff|What if memory is limited?'],
  sql:['How would you list all customers including those with no orders?',
    'Join|left join,left outer join|Which join keeps every customer?',
    'Keys|key,id,customer_id,on|Which fields connect the tables?',
    'Missing rows|null,coalesce,missing,unmatched|What appears for a missing order?'],
  systems:['How would you investigate a slow service?',
    'Signal|latency,metric,logs,trace,percentile|Which measurement would confirm the issue?',
    'Isolation|database,network,cpu,memory,queue|What component would you isolate first?',
    'Verification|benchmark,compare,load test,measure|How would you verify the fix?'],
  web:['How would you make a signup form accessible?',
    'Names|label,labels,accessible name|How would users identify each field?',
    'Navigation|keyboard,focus,tab|How would you test keyboard navigation?',
    'Feedback|errors,error,validation,aria-live|How would you announce an invalid entry?'],
  testing:['Design tests for a field accepting values from 1 through 100.',
    'Limits|boundary,boundaries,1,100|Which limits must pass?',
    'Invalid inputs|0,101,negative,outside,invalid|What should happen just outside the range?',
    'Check|assert,expect,expected,verify|How would you verify each outcome?'],
  network:['Describe a browser request to a secure website.',
    'Lookup|dns,resolve,domain|How is the address found?',
    'Connection|tls,https,connection|What protects the connection?',
    'Exchange|response,http,status,headers|What does the server send back?'],
  structures:['When would you prefer a map over a list?',
    'Access|key,keys,lookup|How do you identify an item?',
    'Cost|time,constant,linear,o(1)|What is the expected lookup time?',
    'Limit|collision,collisions,memory,order|When might a list work better?'],
  capacity:['How would you handle a traffic spike?',
    'Demand|traffic,rate,peak,throughput|How would you estimate demand?',
    'Response|queue,cache,scale,workers,backpressure|What absorbs the extra work?',
    'Evidence|latency,errors,monitor,load test|Which signal would tell you the change worked?'],
  metrics:['How would you choose between mean and median for salaries?',
    'Distribution|skew,outlier,outliers,extreme|How would extreme salaries affect the result?',
    'Mean|mean,average,sum|How would you calculate the average?',
    'Median|median,middle,sorted|What would a typical salary look like?'],
  python:['How would you clean a Python dataset before analysis?',
    'Audit|missing,null,duplicates,types|What would you inspect first?',
    'Transform|drop,replace,convert,fill,impute|How would you handle missing entries?',
    'Validate|check,verify,count,test,compare|How would you detect lost data?'],
  charts:['How would you explain a sudden change in a dashboard chart?',
    'Baseline|baseline,previous,trend,compare|What is the comparison period?',
    'Quality|data,source,missing,filter|How would you rule out a data issue?',
    'Uncertainty|cause,causation,hypothesis,uncertainty|What evidence would establish a cause?'],
  practice:['How would you report a bug so a teammate can reproduce it?',
    'Setup|environment,version,browser|What environment was used?',
    'Reproduction|steps,input,reproduce|Which steps trigger the issue?',
    'Comparison|expected,actual,observed|What did you expect and what happened?']
}

export function interview(track){
  return ['project',...tracks[track].slice(1),'conflict'].map(key=>{
    const [prompt,...rules]=questions[key]
    return {key,prompt,rules:rules.map(r=>r.split('|'))}
  })
}

export function evaluate(q,answer){
  const text=normalize(answer)
  const checks=q.rules.map(([name,words,probe])=>{
    const hit=words.split(',').find(w=>new RegExp('(?:^|[^a-z0-9])'+w.replace(/[()]/g,'\\$&')+'(?![a-z0-9])').test(text))
    return {name,probe,hit}
  })
  const score=checks.filter(c=>c.hit).length
  return {checks,score,follow:checks.find(c=>!c.hit)?.probe||'What alternative did you consider and why did you reject it?'}
}

export function delivery(text,seconds){
  const count=text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length||0
  const fillers=text.match(/\b(?:u+m+|u+h+|erm+|you know|i mean)\b/gi)||[]
  return {count,fillers,wpm:count&&seconds>0?Math.round(count*60/seconds):null}
}

export function bullet({actionText,method,outcome}){
  const phrase=s=>s.trim().replace(/[.!?]+$/,'')
  return [phrase(actionText),method.trim()?'using '+phrase(method):'',outcome.trim()?'resulting in '+phrase(outcome):''].filter(Boolean).join(' ')+'.'
}

export function documents({name,title,company,story,interest}){
  const fullName=name.trim(), role=title.trim(), org=company.trim()
  const sentence=s=>s.trim().replace(/([^.?!])$/,'$1.')
  const where=org?' at '+org:''
  const evidence=sentence(story)
  const why=sentence(interest)
  const pitch=['Hi'+(fullName?', I’m '+fullName:'')+'.','I’m interested in the '+role+' role'+where+'.',evidence,why,
    'I’d love to hear about the team’s priorities.'].filter(Boolean).join(' ')
  const letter=['Dear '+(org?org+' ':'')+'Hiring Team,','I’m applying for the '+role+' position'+where+'.',
    evidence,why,'I’d welcome the opportunity to discuss how this experience could support your team. Thank you for considering my application.',
    'Best regards,\n'+fullName].filter(Boolean).join('\n\n')
  return {pitch,letter}
}
