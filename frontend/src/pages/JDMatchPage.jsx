import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function JDMatchPage() {
  const [jobDescription, setJobDescription] = useState('')
  const [matchData, setMatchData] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleMatch = async () => {
    if (!jobDescription.trim()) {
      setMessage('Please paste a job description first')
      return
    }

    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/match-jd`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ job_description: jobDescription }),
      })

      if (response.status === 401) {
        setMessage('Session expired. Please log out and log in again.')
        setLoading(false)
        return
      }

      const data = await response.json()
      if (data.success) {
        setMatchData(data.match_data)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">Job Description Matcher</h1>
      <p className="text-sm text-gray-600 mb-6">
        Paste a real job posting to see how well your resume matches it.
      </p>

      <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
        <textarea
          placeholder="Paste the full job description here..."
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          rows={8}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={handleMatch}
          disabled={loading}
          className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition disabled:opacity-50"
        >
          {loading ? 'Analyzing...' : 'Check Match'}
        </button>
        {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
      </div>

      {matchData && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl mt-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-3xl font-bold text-gray-900">{matchData.match_score}</div>
            <div className="text-sm text-gray-500">/ 100 match</div>
          </div>

          <p className="text-sm text-gray-700 mb-6">{matchData.summary}</p>

          <h3 className="text-sm font-medium text-green-700 mb-2">✓ Matched Requirements</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
            {matchData.matched_requirements.map((r, i) => <li key={i}>{r}</li>)}
          </ul>

          <h3 className="text-sm font-medium text-red-700 mb-2">✗ Missing Requirements</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
            {matchData.missing_requirements.map((r, i) => <li key={i}>{r}</li>)}
          </ul>

          <h3 className="text-sm font-medium text-gray-700 mb-2">Suggestions</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
            {matchData.suggestions.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}
    </Layout>
  )
}

export default JDMatchPage