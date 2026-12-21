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

export default function LandingPage() {
  const [answer,setAnswer]=useState(null)
  return <main>
<section id="landing" className="pm">
<header className="public"><div className="wrap flex">
<Brand/>
<nav className="desktop flex"><a href="#how-it-works">How it works</a><a href="#practice">Practice</a><a href="#example">Interviews</a><a href="/dashboard">Dashboard</a></nav>
<div className="flex"><a className="desktop" href="/login">Sign in</a><a className="primary" href="/login?mode=signup">Get started <Icon name="ArrowUpRight" size={17}/></a></div>
</div></header>
<div className="hero">
<div className="wrap">
<div className="eyebrow"><Icon name="Compass" size={18}/> CAMPUS PLACEMENT PREP</div>
<h1>Get placement ready.<br/><em>One day at a time.<svg viewBox="0 0 355 22" preserveAspectRatio="none"><path d="M4 18Q182 -5 349 13" stroke="#f5b94e" strokeWidth="6" fill="none" strokeLinecap="round"/></svg></em></h1>
<p>Build your skills, practise interviews and track your progress with a daily plan tailored to your goals.</p>
<div className="actions flex"><a href="/login?mode=signup" className="primary">Start preparing free <Icon name="ArrowRight" size={18}/></a><a href="#practice" className="plain"><Icon name="CirclePlay" size={20}/> Try a question</a></div>
<div className="note flex"><Icon name="Check" size={16}/> No resume needed <b>·</b> <Icon name="Check" size={16}/> 5-minute sessions</div>
</div>
</div>
<div id="how-it-works" className="wrap">
<div className="intro flex"><h2>How PrepMate works</h2><a href="#practice" className="green flex">Explore practice <Icon name="ArrowRight" size={18}/></a></div>
<div className="steps">
<article><div className="tile mint"><Icon name="Route" size={25}/></div><div><small>01</small><h3>Choose your path</h3><p>Pick a role and set a daily goal that fits your schedule.</p></div></article>
<article><div className="tile sand"><Icon name="Layers" size={25}/></div><div><small>02</small><h3>Practise a little each day</h3><p>Work through short quizzes, coding exercises and mock interviews.</p></div></article>
<article><div className="tile blue"><Icon name="ChartNoAxesCombined" size={25}/></div><div><small>03</small><h3>See your progress</h3><p>Spot weak topics, revisit mistakes and compare your scores.</p></div></article>
</div></div>
<section className="example" ><div className="wrap">
<div><div className="eyebrow"><Icon name="Mic" size={18}/> MOCK INTERVIEWS</div><h2>Make your next<br/>answer stronger.</h2><p>Practise one question, get feedback and try again.</p><a href="/interview?mode=quick" className="primary">Try 3 questions <Icon name="ArrowRight" size={18}/></a></div>
<InterviewPreview/>
</div></section>
<section id="practice" className="wrap sample">
  <div><div className="eyebrow"><Icon name="Database"/> SAMPLE QUESTION</div>
    <h2>Try a question</h2><p>SQL &amp; databases · No sign-in needed</p>
    <Link className="green flex" to="/practice">Try guest practice <Icon name="ArrowRight"/></Link>
    <Link className="green flex" to="/core">Practise with free quizzes <Icon name="ArrowRight"/></Link>
  </div>
  <div className="panel"><h3>The score column contains 8, NULL and 10. What does COUNT(score) return?</h3>
    <div className="answers">{[3,18,9,2].map((n,i)=><button key={n} aria-pressed={answer===n} className={answer===n?'chosen':''} onClick={()=>setAnswer(n)}><span>{'ABCD'[i]}</span>{n}<i><Icon name="Check" size={14}/></i></button>)}</div>
    <p role="status">{answer!==null && (answer===2?'Correct! COUNT(score) counts the two non-null values.':'Try again. COUNT(column) skips NULL values and counts the remaining entries.')}</p>
  </div>
</section></section>
    <section className="max-w-6xl mx-auto px-5 pb-12"><a className="block bg-teal-50 rounded-2xl p-6 text-teal-950" href="/guides.html"><strong className="text-xl">Free placement practice guides →</strong><p className="mt-2 text-sm">Rehearse a project answer, prepare a self-introduction or build a seven-day plan. No account needed.</p></a></section>
    <footer className="border-t border-gray-200 max-w-6xl mx-auto px-5 py-6 flex flex-wrap justify-between gap-3 text-xs text-gray-500"><span>PrepMate</span><div className="flex flex-wrap gap-5"><Link to="/practice">Quick practice</Link><Link to="/help">Help &amp; support</Link><Link to="/privacy">Data and privacy</Link><Link to="/login">Open your workspace →</Link></div></footer>
  </main>
}
