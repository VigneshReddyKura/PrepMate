import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function PitchPage() {
  const [targetRole, setTargetRole] = useState('')
  const [pitchData, setPitchData] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleGeneratePitch = async () => {
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/generate-pitch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_role: targetRole || null }),
      })

      if (response.status === 401) {
        setMessage('Session expired. Please log out and log in again.')
        setLoading(false)
        return
      }

      const data = await response.json()
      if (data.success) {
        setPitchData(data.pitch_data)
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
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">Elevator Pitch</h1>
      <p className="text-sm text-gray-600 mb-6">
        Generate a tailored "tell me about yourself" script based on your resume.
      </p>

      <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
        <input
          type="text"
          placeholder="Target role (optional, e.g. Backend Developer)"
          value={targetRole}
          onChange={(e) => setTargetRole(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={handleGeneratePitch}
          disabled={loading}
          className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition disabled:opacity-50"
        >
          {loading ? 'Generating...' : 'Generate Pitch'}
        </button>
        {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
      </div>

      {pitchData && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl mt-6">
          <h2 className="text-sm font-medium text-gray-700 mb-2">Your Pitch</h2>
          <p className="text-sm text-gray-800 leading-relaxed bg-gray-50 border border-gray-100 rounded-md p-4 mb-4">
            {pitchData.pitch}
          </p>

          <h3 className="text-sm font-medium text-gray-700 mb-2">Delivery Tips</h3>
          <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
            {pitchData.tips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}
    </Layout>
  )
}

export default PitchPage