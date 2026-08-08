import { useState, useRef, useEffect } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function InterviewPage() {
  const [stage, setStage] = useState('setup')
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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript])

  const handleStart = async () => {
    if (!targetRole) {
      setMessage('Please enter a target role')
      return
    }
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/start-interview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_role: targetRole, interview_type: interviewType }),
      })
      const data = await response.json()
      if (data.success) {
        setSessionId(data.session_id)
        setTranscript(data.transcript)
        setStage('interview')
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const handleSendAnswer = async () => {
    if (!answer.trim()) return
    const token = localStorage.getItem('access_token')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/interview-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ session_id: sessionId, answer }),
      })
      const data = await response.json()
      if (data.success) {
        setTranscript(data.transcript)
        setAnswer('')
        if (data.is_complete) {
          setStage('ending')
        }
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const handleEndInterview = async () => {
    const token = localStorage.getItem('access_token')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/end-interview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ session_id: sessionId }),
      })
      const data = await response.json()
      if (data.success) {
        setFeedback(data.feedback)
        setStage('feedback')
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const resetInterview = () => {
    setStage('setup')
    setSessionId(null)
    setTranscript([])
    setFeedback(null)
    setAnswer('')
    setTargetRole('')
  }

  if (stage === 'setup') {
    return (
      <Layout>
        <h1 className="text-2xl font-semibold text-gray-900 mb-1">Mock Interview</h1>
        <p className="text-sm text-gray-600 mb-6">
          Practice with an AI interviewer tailored to your resume and target role.
        </p>

        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-xl">
          <label className="block text-sm font-medium text-gray-700 mb-1">Target role</label>
          <input
            type="text"
            placeholder="e.g. Backend Developer"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <label className="block text-sm font-medium text-gray-700 mb-1">Interview type</label>
          <select
            value={interviewType}
            onChange={(e) => setInterviewType(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="technical">Technical</option>
            <option value="behavioral">Behavioral</option>
            <option value="mixed">Mixed (Technical + Behavioral)</option>
          </select>

          <button
            onClick={handleStart}
            disabled={loading}
            className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition disabled:opacity-50"
          >
            {loading ? 'Starting...' : 'Start Interview'}
          </button>
          {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
        </div>
      </Layout>
    )
  }

  if (stage === 'interview' || stage === 'ending') {
    return (
      <Layout>
        <h1 className="text-2xl font-semibold text-gray-900 mb-4">Mock Interview</h1>

        <div className="bg-white border border-gray-200 rounded-lg max-w-2xl flex flex-col h-[500px]">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcript.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'candidate' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] rounded-lg px-4 py-2 text-sm ${
                    msg.role === 'candidate'
                      ? 'bg-gray-900 text-white'
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-200 p-3">
            {stage === 'interview' ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type your answer..."
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !loading && handleSendAnswer()}
                  className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={handleSendAnswer}
                  disabled={loading}
                  className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            ) : (
              <button
                onClick={handleEndInterview}
                disabled={loading}
                className="w-full bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition disabled:opacity-50"
              >
                {loading ? 'Generating feedback...' : 'Get My Feedback'}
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
        <h1 className="text-2xl font-semibold text-gray-900 mb-6">Interview Feedback</h1>

        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-3xl font-bold text-gray-900">{feedback.score}</div>
            <div className="text-sm text-gray-500">/ 100</div>
          </div>

          <p className="text-sm text-gray-700 mb-6">{feedback.overall_feedback}</p>

          <h3 className="text-sm font-medium text-green-700 mb-2">Strengths</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
            {feedback.strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>

          <h3 className="text-sm font-medium text-red-700 mb-2">Areas to Improve</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
            {feedback.areas_to_improve.map((a, i) => <li key={i}>{a}</li>)}
          </ul>

          <button
            onClick={resetInterview}
            className="mt-6 border border-gray-300 text-gray-700 text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-50 transition"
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