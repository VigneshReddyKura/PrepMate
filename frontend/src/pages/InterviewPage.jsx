import { useState, useRef, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { API_URL, apiFetch, requestJSON } from '../api'

function InterviewPage() {
  const [params, setParams] = useSearchParams()
  const savedSession = params.get('session')
  const [stage, setStage] = useState(savedSession ? 'loading' : 'setup')
  const [targetRole, setTargetRole] = useState('')
  const [interviewType, setInterviewType] = useState('technical')
  const [sessionId, setSessionId] = useState(null)
  const [transcript, setTranscript] = useState([])
  const [answer, setAnswer] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState(null)
  const bottomRef = useRef(null)

  useEffect(() => {
    if (!savedSession) return
    let active = true
    requestJSON(`/interviews/${savedSession}`).then(data => {
      if (!active) return
      const session = data.interview
      setSessionId(session.id); setTranscript(session.transcript); setFeedback(session.feedback)
      setStage(session.feedback ? 'feedback' : session.completed ? 'ending' : 'interview')
      setMessage('')
    }).catch(err => { if (active) { setMessage(err.message); setStage('load-error') } })
    return () => { active = false }
  }, [savedSession])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript, loading])

  const handleStart = async () => {
    if (!targetRole) { setMessage('Please enter a target role'); return }
    const token = localStorage.getItem('access_token')
    setLoading(true); setMessage('')
    try {
      const response = await apiFetch(`${API_URL}/start-interview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ target_role: targetRole, interview_type: interviewType }),
      })
      const data = await response.json()
      if (data.success) { setSessionId(data.session_id); setTranscript(data.transcript); setStage('interview'); setParams({ session: data.session_id }) }
      else { setMessage('Failed: ' + data.error) }
    } catch { setMessage('Could not reach backend') }
    setLoading(false)
  }

  const handleSendAnswer = async () => {
    if (!answer.trim()) return
    const token = localStorage.getItem('access_token')
    setLoading(true)
    try {
      const response = await apiFetch(`${API_URL}/interview-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ session_id: sessionId, answer }),
      })
      const data = await response.json()
      if (data.success) { setTranscript(data.transcript); setAnswer(''); if (data.is_complete) { setStage('ending') } }
      else { setMessage('Failed: ' + data.error) }
    } catch { setMessage('Could not reach backend') }
    setLoading(false)
  }

  const handleEndInterview = async () => {
    const token = localStorage.getItem('access_token')
    setLoading(true)
    try {
      const response = await apiFetch(`${API_URL}/end-interview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ session_id: sessionId }),
      })
      const data = await response.json()
      if (data.success) { setFeedback(data.feedback); setStage('feedback') }
      else { setMessage('Failed: ' + data.error) }
    } catch { setMessage('Could not reach backend') }
    setLoading(false)
  }

  const resetInterview = () => {
    setParams({})
    setStage('setup'); setSessionId(null); setTranscript([]); setFeedback(null); setAnswer(''); setTargetRole('')
  }

  if (stage === 'loading' || stage === 'load-error') {
    return <Layout><p role={stage === 'load-error' ? 'alert' : 'status'}>{stage === 'load-error' ? message : 'Loading your interview…'}</p>
      {stage === 'load-error' && <button onClick={resetInterview} className="mt-4 text-indigo-700 underline">Start another interview</button>}
    </Layout>
  }

  if (stage === 'setup') {
    return (
      <Layout>
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Mock Interview</h1>
          <p className="text-sm text-gray-500 mt-1">Practice with an AI interviewer tailored to your resume and target role</p>
        </div>

        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-xl animate-fade-in">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Target role</label>
            <input 
              type="text" 
              placeholder="e.g. Backend Developer" 
              value={targetRole} 
              onChange={(e) => setTargetRole(e.target.value)} 
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200" 
            />
          </div>
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Interview type</label>
            <select 
              value={interviewType} 
              onChange={(e) => setInterviewType(e.target.value)} 
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200 bg-white"
            >
              <option value="technical">Technical</option>
              <option value="behavioral">Behavioral</option>
              <option value="mixed">Mixed (Technical + Behavioral)</option>
            </select>
          </div>
          <button 
            onClick={handleStart} 
            disabled={loading} 
            className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? <span className="spinner"></span> : 'Start Interview'}
          </button>
          {message && <p className="text-sm text-red-600 mt-4 text-center font-medium">{message}</p>}
        </div>
      </Layout>
    )
  }

  if (stage === 'interview' || stage === 'ending') {
    return (
      <Layout>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Mock Interview</h1>
            <p className="text-xs text-gray-400 mt-0.5">{targetRole ? `Role: ${targetRole} (${interviewType})` : 'Saved interview'}</p>
          </div>
          <button onClick={resetInterview} className="text-xs text-gray-400 hover:text-gray-600 underline">
            Cancel
          </button>
        </div>

        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm max-w-3xl flex flex-col h-[580px] animate-fade-in">
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {transcript.map((msg, i) => (
              <div key={i} className={`flex flex-col animate-fade-in ${msg.role === 'candidate' ? 'items-end' : 'items-start'}`}>
                <span className="text-[11px] font-medium text-gray-400 mb-1 px-1">
                  {msg.role === 'candidate' ? 'You' : 'Interviewer'}
                </span>
                <div 
                  className={`max-w-[85%] px-4 py-3 text-sm shadow-xs leading-relaxed ${
                    msg.role === 'candidate' 
                      ? 'bg-indigo-600 text-white rounded-2xl rounded-tr-xs' 
                      : 'bg-gray-100/90 text-gray-800 rounded-2xl rounded-tl-xs border border-gray-200/50'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex flex-col items-start animate-fade-in">
                <span className="text-[11px] font-medium text-gray-400 mb-1 px-1">Interviewer</span>
                <div className="bg-gray-100/90 text-gray-500 rounded-2xl rounded-tl-xs px-4 py-3 text-sm flex items-center gap-2 border border-gray-200/50">
                  <span className="spinner w-4 h-4"></span>
                  <span>Interviewer is thinking...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-100 p-4 bg-gray-50/50 rounded-b-xl">
            {stage === 'interview' ? (
              <div className="flex gap-3">
                <input 
                  type="text" 
                  placeholder="Type your answer..." 
                  value={answer} 
                  onChange={(e) => setAnswer(e.target.value)} 
                  onKeyDown={(e) => e.key === 'Enter' && !loading && handleSendAnswer()} 
                  className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200" 
                />
                <button 
                  onClick={handleSendAnswer} 
                  disabled={loading || !answer.trim()} 
                  className="bg-indigo-600 text-white p-2.5 rounded-xl hover:bg-indigo-700 active:scale-95 transition-all duration-200 disabled:opacity-50 flex items-center justify-center"
                  aria-label="Send answer"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                </button>
              </div>
            ) : (
              <button 
                onClick={handleEndInterview} 
                disabled={loading} 
                className="w-full bg-indigo-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-indigo-700 active:scale-[0.99] transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <span className="spinner"></span> : 'Get My Interview Feedback'}
              </button>
            )}
          </div>
        </div>
      </Layout>
    )
  }

  if (stage === 'feedback' && feedback) {
    return (
      <Layout>
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Interview Feedback</h1>
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-3xl animate-fade-in">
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
                  strokeDashoffset={251.3 - (feedback.score / 100) * 251.3}
                  className={`transition-all duration-1000 ease-out ${
                    feedback.score >= 80 ? 'text-emerald-500' : 
                    feedback.score >= 50 ? 'text-amber-500' : 'text-red-500'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-gray-900">{feedback.score}</span>
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">Overall Score</div>
              <p className="text-sm text-gray-700 leading-relaxed">{feedback.overall_feedback}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-emerald-900 mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Strengths
              </h3>
              <ul className="space-y-3">
                {feedback.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-emerald-800">
                    <span className="text-emerald-500 mt-0.5">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-amber-900 mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18" />
                </svg>
                Areas to Improve
              </h3>
              <ul className="space-y-3">
                {feedback.areas_to_improve.map((a, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-amber-800">
                    <span className="text-amber-500 mt-0.5">•</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <details className="mb-6 rounded-xl border border-gray-200 p-4">
            <summary className="cursor-pointer text-sm font-semibold">Review interview transcript</summary>
            <div className="mt-4 space-y-3">{transcript.map((turn, index) => <div key={index}>
              <p className="text-xs font-semibold text-indigo-600">{turn.role === 'candidate' ? 'You' : 'Interviewer'}</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap mt-1">{turn.content}</p>
            </div>)}</div>
          </details>
          <button
            onClick={resetInterview} 
            className="border border-gray-200 text-gray-700 text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-gray-50 active:scale-[0.99] transition-all duration-200"
          >
            Start Another Interview
          </button>
        </div>
      </Layout>
    )
  }

  return null
}

export default InterviewPage
