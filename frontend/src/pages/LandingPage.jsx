import { useState } from 'react'
import { Link } from 'react-router-dom'

function InterviewPreview() {
  const [retry, setRetry] = useState(false)
  return (
    <section id="example" aria-label="Sample interview" className="relative rounded-xl border border-stone-200 bg-white shadow-sm p-5 sm:p-7">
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
            className="flex-1 cursor-pointer rounded-lg py-2 text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-900 aria-pressed:shadow-sm">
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
  return <div className="bg-white text-[#172c27] min-h-screen">
    <header className="max-w-6xl mx-auto px-5 py-4 flex items-center justify-between gap-3">
      <Link to="/" className="flex items-center gap-2 font-bold text-xl tracking-tight"><img src="/logo.jpg" alt="" className="size-9" />PrepMate</Link>
      <nav className="flex items-center gap-6 text-sm font-medium">
        <a href="#how-it-works" className="hidden sm:inline text-slate-600 hover:text-teal-900">How it works</a>
        <Link to="/login" className="rounded-lg border border-slate-200 px-4 py-2 hover:bg-[#eff5f1]">Sign in</Link>
      </nav>
    </header>
    <main>
      <div className="border-t border-slate-100 bg-[#f8f8f3]">
        <section className="max-w-6xl mx-auto px-5 py-10 sm:py-16 grid lg:grid-cols-[1.1fr_1fr] items-center gap-10 lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-800">Your personal AI placement coach</p>
            <h1 className="text-[clamp(1.9rem,9.5vw,3.75rem)] sm:text-6xl lg:text-[clamp(2.7rem,4.4vw,3.6rem)] font-bold tracking-[-0.05em] leading-[1.09] mt-4">Get placement ready.<br /><span className="font-serif italic font-normal tracking-tight text-teal-800">One answer at a time.</span></h1>
            <p className="text-slate-600 leading-relaxed mt-5 sm:text-lg max-w-lg">Practise three questions based on your resume and target role. See what worked, improve an answer and compare your attempts.</p>
            <div className="flex flex-wrap items-center gap-5 mt-7 text-sm font-semibold">
              <Link to="/login?mode=signup" className="bg-teal-800 text-white rounded-lg px-5 py-3.5 hover:bg-teal-900">Start preparing →</Link>
              <Link to="/interview?mode=quick" className="text-teal-900 underline">Try 3 questions without a resume</Link>
              <Link to="/core" className="text-teal-900 underline">Practise with free quizzes</Link>
              <a href="#example" className="text-teal-900 hover:underline">Explore a sample interview ↓</a>
            </div>
          </div>
          <InterviewPreview />
        </section>
      </div>
    <section id="how-it-works" className="border-y border-gray-200 bg-white"><div className="max-w-6xl mx-auto px-5 py-14"><h2 className="text-2xl font-semibold">How PrepMate works</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-7 mt-8">{[['01','Add your resume','Upload or build a resume using your real projects, skills and education.'],['02','Pick a role','Save a job description and see which requirements your resume supports.'],['03','Practise with feedback','Work on interview answers or speak on a topic for a short session.'],['04','Try again','Use specific suggestions, compare your practice, and continue saved work.']].map(([n,t,d]) => <article key={n} className="border-t border-stone-200 pt-4 grid grid-cols-[2rem_1fr] sm:block"><p className="text-sm font-semibold text-teal-800">{n}</p><h3 className="font-semibold sm:mt-3">{t}</h3><p className="col-start-2 text-sm text-gray-600 leading-relaxed mt-2">{d}</p></article>)}</div></div></section>
    <section className="max-w-6xl mx-auto px-5 py-14 grid md:grid-cols-2 gap-10"><div><h2 className="text-2xl font-semibold">About the feedback</h2><p className="text-sm text-gray-600 leading-relaxed mt-4">AI feedback can miss context. Review suggestions against your own experience. Practice scores cannot predict hiring decisions.</p></div><div><h2 className="text-2xl font-semibold">Your privacy</h2><p className="text-sm text-gray-600 leading-relaxed mt-4">Your saved work is private. We process recordings only when you request feedback and discard the audio afterwards.</p><Link to="/privacy" className="inline-block text-sm text-teal-800 mt-4">Read how data is handled →</Link></div></section></main>
    <section className="max-w-6xl mx-auto px-5 pb-12"><a className="block bg-teal-50 rounded-2xl p-6 text-teal-950" href="/guides.html"><strong className="text-xl">Free placement practice guides →</strong><p className="mt-2 text-sm">Rehearse a project answer, prepare a self-introduction or build a seven-day plan. No account needed.</p></a></section>
    <footer className="border-t border-gray-200 max-w-6xl mx-auto px-5 py-6 flex flex-wrap justify-between gap-3 text-xs text-gray-500"><span>PrepMate</span><div className="flex gap-5"><Link to="/privacy">Data and privacy</Link><Link to="/login">Open your workspace →</Link></div></footer>
  </div>
}


