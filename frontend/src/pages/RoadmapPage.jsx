import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function RoadmapPage() {
  const [targetRole, setTargetRole] = useState('')
  const [roadmap, setRoadmap] = useState(null)
  const [message, setMessage] = useState('')

  const handleGenerateRoadmap = async () => {
    if (!targetRole) {
      setMessage('Please enter a target role first')
      return
    }

    const token = localStorage.getItem('access_token')

    try {
      setMessage('Generating your roadmap...')
      const response = await fetch(`${API_URL}/generate-roadmap`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_role: targetRole }),
      })

      if (response.status === 401) {
        setMessage('Session expired. Please log out and log in again.')
        return
      }

      const data = await response.json()
      if (data.success) {
        setMessage('Roadmap generated!')
        setRoadmap(data.roadmap_data)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
  }

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Roadmap</h1>

      <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Generate a prep roadmap</h2>
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Target role (e.g. Backend Developer)"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={handleGenerateRoadmap}
            className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition whitespace-nowrap"
          >
            Generate Roadmap
          </button>
        </div>
        {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
      </div>

      {roadmap && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl mt-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">
            Roadmap: {roadmap.target_role}
          </h2>
          <p className="text-sm text-gray-700 mb-6">
            <span className="font-medium">Identified gaps:</span>{' '}
            {roadmap.identified_gaps.join(', ')}
          </p>

          <div className="space-y-5">
            {roadmap.weeks.map((week) => (
              <div key={week.week_number} className="border-t border-gray-100 pt-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-1">
                  Week {week.week_number}: {week.focus_area}
                </h3>
                <p className="text-sm text-gray-600 mb-1">
                  <span className="font-medium">Topics:</span> {week.topics.join(', ')}
                </p>
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Goal:</span> {week.goal}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  )
}

export default RoadmapPage