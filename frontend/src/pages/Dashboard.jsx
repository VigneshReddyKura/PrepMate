import Layout from '../components/Layout'
import { Link } from 'react-router-dom'

function Dashboard() {
  const cards = [
    {
      title: 'Resume Analyzer',
      to: '/resume',
      icon: (
        <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
        </svg>
      ),
      color: 'bg-indigo-50',
      desc: 'Upload and analyze your resume with AI feedback'
    },
    {
      title: 'Career Roadmap',
      to: '/roadmap',
      icon: (
        <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" />
        </svg>
      ),
      color: 'bg-emerald-50',
      desc: 'Generate a personalized prep plan for your target role'
    },
    {
      title: 'Mock Interview',
      to: '/interview',
      icon: (
        <svg className="w-5 h-5 text-violet-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
        </svg>
      ),
      color: 'bg-violet-50',
      desc: 'Practice with an AI interviewer tailored to your profile'
    },
    {
      title: 'JD Matcher',
      to: '/jd-match',
      icon: (
        <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 15h2.25m8.024-9.75c.011.05.028.1.052.148.591 1.2.924 2.55.924 3.977a8.96 8.96 0 0 1-.999 4.125m.023-8.25c-.076-.365.183-.75.575-.75h.908c.889 0 1.713.518 1.972 1.368.339 1.11.521 2.287.521 3.507 0 1.553-.295 3.036-.831 4.398C20.613 14.547 19.833 15 19 15h-1.053c-.473 0-.74-.508-.55-.954a7.332 7.332 0 0 0 .58-2.896c0-1.455-.28-2.836-.786-4.075-.19-.465.105-.975.596-.975h.589ZM8.25 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM15.75 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        </svg>
      ),
      color: 'bg-amber-50',
      desc: 'Check how well your resume matches a job posting'
    },
    {
      title: 'Elevator Pitch',
      to: '/pitch',
      icon: (
        <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
        </svg>
      ),
      color: 'bg-rose-50',
      desc: 'Generate a "tell me about yourself" script'
    },
    {
      title: 'Explore Roles',
      to: '/explore-roles',
      icon: (
        <svg className="w-5 h-5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
        </svg>
      ),
      color: 'bg-sky-50',
      desc: 'Browse tech roles to find the right fit'
    }
  ]

  return (
    <Layout>
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
          <span className="text-2xl animate-pulse-soft">👋</span>
        </div>
        <p className="text-sm text-gray-500">Pick up where you left off, or start something new.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl stagger-children">
        {cards.map((card, index) => (
          <Link
            key={index}
            to={card.to}
            className="bg-white border border-gray-200/80 rounded-xl p-5 hover:shadow-md hover:border-gray-300/80 transition-all duration-200 group block relative overflow-hidden active:scale-[0.99]"
          >
            <div className="flex items-start justify-between">
              <div className={`w-10 h-10 rounded-xl ${card.color} flex items-center justify-center mb-3 transition-transform duration-200 group-hover:scale-105`}>
                {card.icon}
              </div>
              <svg className="w-4 h-4 text-gray-300 group-hover:text-indigo-600 transition-all duration-200 group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors">
              {card.title}
            </h3>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              {card.desc}
            </p>
          </Link>
        ))}
      </div>
    </Layout>
  )
}

export default Dashboard