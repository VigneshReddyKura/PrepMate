import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function RoadmapPage() {
  const [targetRole, setTargetRole] = useState('')
  const [roadmap, setRoadmap] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleGenerateRoadmap = async () => {
    if (!targetRole) {
      setMessage('Please enter a target role first')
      return
    }
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')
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
        setLoading(false)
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
    setLoading(false)
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Career Roadmap</h1>
        <p className="text-sm text-gray-500 mt-1">Generate a personalized step-by-step prep plan for your target role</p>
      </div>

      <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl">
        <div className="flex items-center gap-3">
          <input 
            type="text" 
            placeholder="Target role (e.g. Backend Developer)" 
            value={targetRole} 
            onChange={(e) => setTargetRole(e.target.value)} 
            onKeyDown={(e) => e.key === 'Enter' && !loading && handleGenerateRoadmap()}
            className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200" 
          />
          <button 
            onClick={handleGenerateRoadmap} 
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-all duration-200 whitespace-nowrap disabled:opacity-60 flex items-center gap-2"
          >
            {loading ? <span className="spinner"></span> : 'Generate Roadmap'}
          </button>
        </div>
        {message && <p className="text-sm text-gray-500 mt-3 font-medium">{message}</p>}
      </div>

      {roadmap && (
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl mt-6 animate-fade-in">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Roadmap: {roadmap.target_role}</h2>
          
          <div className="mb-8">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 block mb-2">Identified skill gaps</span>
            <div className="flex flex-wrap gap-2">
              {roadmap.identified_gaps.map((gap, index) => (
                <span key={index} className="bg-amber-50 text-amber-700 border border-amber-100 text-xs px-3 py-1 rounded-full font-medium">
                  {gap}
                </span>
              ))}
            </div>
          </div>

          <div className="relative border-l-2 border-indigo-100 ml-4 space-y-8 pl-8">
            {roadmap.weeks.map((week) => (
              <div key={week.week_number} className="relative group">
                {/* Step indicator */}
                <div className="absolute -left-[41px] top-0 w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shadow-xs">
                  {week.week_number}
                </div>
                
                <h3 className="text-base font-semibold text-gray-900 mb-2">
                  Week {week.week_number}: {week.focus_area}
                </h3>
                
                <div className="mb-3">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide block mb-1.5">Topics to cover</span>
                  <div className="flex flex-wrap gap-2">
                    {week.topics.map((topic, i) => (
                      <span key={i} className="bg-gray-100 text-gray-700 text-xs px-2.5 py-1 rounded-md font-medium">
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
                
                <div className="bg-indigo-50/70 border-l-4 border-indigo-500 text-sm text-indigo-900 px-4 py-3 rounded-r-xl">
                  <span className="font-semibold">Goal:</span> {week.goal}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  )
}

export default RoadmapPage