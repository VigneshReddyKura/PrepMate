import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL, apiFetch } from '../api'

function JDMatchPage() {
  const [jobDescription, setJobDescription] = useState('')
  const [matchData, setMatchData] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [copiedIndex, setCopiedIndex] = useState(null)

  const handleMatch = async () => {
    if (!jobDescription.trim()) { setMessage('Please paste a job description first'); return }
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')
    try {
      const response = await apiFetch(`${API_URL}/match-jd`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ job_description: jobDescription }),
      })
      if (response.status === 401) { setMessage('Session expired. Please log out and log in again.'); setLoading(false); return }
      const data = await response.json()
      if (data.success) { setMatchData(data.match_data) } else { setMessage('Failed: ' + data.error) }
    } catch { setMessage('Could not reach backend') }
    setLoading(false)
  }

  const handleCopy = (text, index) => {
    navigator.clipboard.writeText(text)
    setCopiedIndex(index)
    setTimeout(() => setCopiedIndex(null), 1500)
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Job Description Matcher</h1>
        <p className="text-sm text-gray-500 mt-1">Paste a real job posting to see how well your resume matches it</p>
      </div>

      <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl">
        <textarea
          placeholder="Paste the full job description here..."
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          rows={8}
          className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none transition-all duration-200 placeholder:text-gray-300"
        />
        <button
          onClick={handleMatch}
          disabled={loading || !jobDescription.trim()}
          className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <span className="spinner"></span> : 'Check Match Score'}
        </button>
        {message && <p className="text-sm text-red-600 mt-3 text-center font-medium">{message}</p>}
      </div>

      {matchData && (
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl mt-6 animate-fade-in">
          <div className="flex items-center gap-6 mb-8">
            <div className="relative w-24 h-24 flex items-center justify-center flex-shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50" cy="50" r="40"
                  stroke="currentColor" strokeWidth="8" fill="transparent"
                  className="text-gray-200"
                />
                <circle
                  cx="50" cy="50" r="40"
                  stroke="currentColor" strokeWidth="8" fill="transparent"
                  strokeDasharray="251.3"
                  strokeDashoffset={251.3 - (matchData.match_score / 100) * 251.3}
                  className={`transition-all duration-1000 ease-out ${
                    matchData.match_score >= 80 ? 'text-emerald-500' :
                    matchData.match_score >= 50 ? 'text-amber-500' : 'text-red-500'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-gray-900">{matchData.match_score}</span>
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">Match Score</div>
              <p className="text-sm text-gray-700 leading-relaxed">{matchData.summary}</p>
            </div>
          </div>

          <h3 className="text-sm font-semibold text-gray-900 mb-3">Matched Requirements</h3>
          <ul className="space-y-2 mb-6">
            {matchData.matched_requirements.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                <svg className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{r}</span>
              </li>
            ))}
          </ul>

          <h3 className="text-sm font-semibold text-gray-900 mb-3">Missing Requirements</h3>
          <ul className="space-y-2 mb-8">
            {matchData.missing_requirements.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{r}</span>
              </li>
            ))}
          </ul>

          {matchData.tailored_bullets && matchData.tailored_bullets.length > 0 && (
            <div className="mb-8">
              <h3 className="text-sm font-semibold text-gray-900 mb-1">Tailored Bullets for This Role</h3>
              <p className="text-xs text-gray-500 mb-4">
                Rewrites of your existing resume lines to better match this job — using only what you've actually done.
              </p>

              <div className="space-y-4">
                {matchData.tailored_bullets.map((b, i) => (
                  <div key={i} className="border border-gray-200/80 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-gray-50/80 border-b border-gray-100">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Original</span>
                      <p className="text-sm text-gray-500 mt-1 line-through decoration-gray-300">{b.original}</p>
                    </div>
                    <div className="px-4 py-3 bg-indigo-50/40">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500">Tailored</span>
                          <p className="text-sm text-gray-900 mt-1">{b.tailored}</p>
                        </div>
                        <button
                          onClick={() => handleCopy(b.tailored, i)}
                          className="flex-shrink-0 text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg transition-all duration-150"
                        >
                          {copiedIndex === i ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-xs text-indigo-700/80 mt-2">{b.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3 text-amber-900">
              <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.82 1.508-2.316a7.5 7.5 0 10-7.516 0c.85.496 1.508 1.333 1.508 2.316V18" />
              </svg>
              <h3 className="text-sm font-semibold">Suggestions to Improve</h3>
            </div>
            <ul className="space-y-2">
              {matchData.suggestions.map((s, i) => (
                <li key={i} className="text-sm text-amber-900 flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Layout>
  )
}

export default JDMatchPage