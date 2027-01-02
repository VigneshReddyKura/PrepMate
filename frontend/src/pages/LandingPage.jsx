import Brand,{Icon} from '../components/Brand'
import { useState } from 'react'
import { Link } from 'react-router-dom'

function InterviewPreview() {
  const [retry, setRetry] = useState(false)
  return (
    <section id="example" aria-label="Sample interview" className="panel interview-demo">
      <div className="flex items-center gap-3 text-sm font-semibold text-teal-900">
        <svg aria-hidden="true" viewBox="0 0 32 32" className="size-9 rounded-xl bg-[#eff5f1]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M8 14v4m4-8v12m4-16v20m4-14v8m4-6v4"/>
        </svg>
        Sample interview
      </div>
      <h2 className="text-xl font-semibold tracking-tight my-5">How did you handle a disagreement on your team?</h2>
      <div className="flex rounded-xl bg-stone-100 p-1 text-sm font-semibold">
        {['First answer', 'Improved answer'].map((label, index) => (
          <button key={label} type="button" aria-pressed={retry === Boolean(index)}
            onClick={() => setRetry(Boolean(index))}
            className="flex-1 cursor-pointer rounded-lg py-2">
            {label}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="text-sm leading-relaxed">
        <blockquote className="my-5 sm:min-h-16 text-slate-700">
          {retry
            ? '“We disagreed about adding chat before our demo. I asked everyone to rank the features we needed to show. We agreed to finish booking first, and the demo ran from search to confirmation.”'
            : '“We had different ideas about what to build for our project. We talked it through and agreed on a plan.”'}
        </blockquote>
        <div className={retry ? 'rounded-xl p-4 bg-emerald-50 text-emerald-950' : 'rounded-xl p-4 bg-[#eff5f1] text-teal-950'}>
          <h3 className="font-semibold mb-1">{retry ? 'What improved' : 'Practice tip'}</h3>
          <p>{retry ? 'You named the trade-off, explained how you helped the team decide, and showed what you delivered.' : 'What did the team disagree about? Add the action you took and what changed as a result.'}</p>
        </div>
      </div>
    </section>
  )
}

// The numbers match the formats in backend/company_mocks.py, and a backend test checks them.
const mocks = [
  ['TCS-style', 65, 75, 'Numerical, verbal and reasoning'],
  ['Infosys-style', 50, 90, 'Reasoning, maths, verbal and pseudocode'],
  ['Wipro-style', 48, 48, 'Quantitative, logical and verbal'],
  ['Accenture-style', 90, 90, 'Cognitive and technical']
]

export default function LandingPage() {
  const [answer, setAnswer] = useState(null)
  const [signedIn] = useState(() => !!localStorage.getItem('access_token'))
  const start = signedIn ? '/dashboard' : '/login?mode=signup'
  const Arrow = <Icon name="ArrowRight" size={18}/>
  return <main id="landing" className="pm">
    <header className="public"><div className="wrap flex">
      <Brand/>
      <nav className="desktop flex" aria-label="On this page"><a href="#how-it-works">How it works</a><a href="#mocks">Company mocks</a><a href="#example">Interviews</a><a href="#practice">Sample question</a></nav>
      <div className="flex">{!signedIn && <Link className="signin" to="/login">Sign in</Link>}<Link className="primary" to={start}>{signedIn ? 'Open dashboard' : 'Get started'}</Link></div>
    </div></header>

    <section className="hero"><div className="wrap">
      <div className="eyebrow"><Icon name="Compass" size={18}/> CAMPUS PLACEMENT PREP</div>
      <h1>Get placement ready.<br/><em>One day at a time.<svg aria-hidden="true" viewBox="0 0 355 22" preserveAspectRatio="none"><path d="M4 18Q182 -5 349 13" stroke="#f5b94e" strokeWidth="6" fill="none" strokeLinecap="round"/></svg></em></h1>
      <p>Practise aptitude, coding and interviews with a daily plan, and take timed mocks in the style of TCS, Infosys, Wipro and Accenture.</p>
      <div className="actions flex"><Link to={start} className="primary">{signedIn ? 'Continue preparing' : 'Start preparing free'} {Arrow}</Link><a href="#practice" className="plain"><Icon name="CirclePlay" size={20}/> Try a question</a></div>
      <div className="note flex"><Icon name="Check" size={16}/> No resume needed <b>·</b> <Icon name="Check" size={16}/> 5-minute sessions</div>
    </div></section>

    <section id="how-it-works" className="wrap">
      <h2>How PrepMate works</h2>
      <div className="steps">
        <article><div className="tile mint"><Icon name="Route" size={25}/></div><div><h3>Choose your path</h3><p>Pick a role and set a daily goal that fits your schedule.</p></div></article>
        <article><div className="tile sand"><Icon name="Layers" size={25}/></div><div><h3>Practise a little each day</h3><p>Work through short quizzes, coding exercises and mock interviews.</p></div></article>
        <article><div className="tile blue"><Icon name="ChartNoAxesCombined" size={25}/></div><div><h3>See your progress</h3><p>Spot weak topics, revisit mistakes and compare your scores.</p></div></article>
      </div>
    </section>

    <section id="mocks" className="example"><div className="wrap">
      <div><div className="eyebrow"><Icon name="Timer" size={18}/> COMPANY-STYLE MOCKS</div>
        <h2>Know the test before test day.</h2>
        <p>Each section has its own clock. Afterwards, see your score by section and an explanation for every question.</p>
        <Link to="/core?tab=mocks" className="primary">Take a mock {Arrow}</Link></div>
      <div><ul className="formats">{mocks.map(([name, count, minutes, sections]) => <li key={name} className="panel">
          <h3>{name}</h3><strong>{count} questions · {minutes} min</strong><p>{sections}</p></li>)}</ul>
        <p className="fine">Based on reported patterns. Our own questions, not affiliated with these companies.</p></div>
    </div></section>

    <section className="wrap sample">
      <div><div className="eyebrow"><Icon name="Mic" size={18}/> MOCK INTERVIEWS</div>
        <h2>Make your next answer stronger.</h2>
        <p>Practise a question, get feedback and try again.</p>
        <Link to="/interview?mode=quick" className="primary">Start a 3-question interview {Arrow}</Link></div>
      <InterviewPreview/>
    </section>

    <section id="practice" className="example"><div className="wrap">
      <div><div className="eyebrow"><Icon name="Database"/> SQL &amp; DATABASES</div>
        <h2>Try a question now.</h2><p>No account needed.</p>
        <Link className="green flex" to="/practice">More free questions {Arrow}</Link></div>
      <div className="panel"><h3>The score column contains 8, NULL and 10. What does COUNT(score) return?</h3>
        <div className="answers">{[3,18,9,2].map((n,i)=><button key={n} aria-pressed={answer===n} className={answer===n?'chosen':''} onClick={()=>setAnswer(n)}><span>{'ABCD'[i]}</span>{n}<i><Icon name="Check" size={14}/></i></button>)}</div>
        <p role="status">{answer!==null && (answer===2?'Correct! COUNT(score) counts the two non-null values.':'Try again. COUNT(column) skips NULL values and counts the remaining entries.')}</p>
      </div>
    </div></section>

    <section className="closing"><div className="wrap">
      <h2>{signedIn ? 'Ready for today’s practice?' : 'Start with five minutes today.'}</h2>
      <Link to={start} className="primary">{signedIn ? 'Continue preparing' : 'Create a free account'} {Arrow}</Link>
    </div></section>
    <footer className="wrap flex"><span>PrepMate</span><nav className="flex" aria-label="More"><a href="/guides.html">Free guides</a><Link to="/practice">Guest practice</Link><Link to="/help">Help</Link><Link to="/privacy">Privacy</Link></nav></footer>
  </main>
}
