import { useState } from 'react'
import { preparePitch } from '../rehearsal'
import { useSavedRole } from '../useSavedRole'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { API_URL, apiFetch } from '../api'

function PitchPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [targetRole, setTargetRole] = useState(() => (params.get('role') || '').slice(0, 200))
  useSavedRole(setTargetRole, !params.get('role'))
  const [pitchData, setPitchData] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [script, setScript] = useState('')
  const [copied, setCopied] = useState(false)

  const handleGeneratePitch = async () => {
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')
    setCopied(false)
    try {
      const response = await apiFetch(`${API_URL}/generate-pitch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(targetRole.trim() ? { target_role: targetRole.trim() } : {}),
      })
      if (response.status === 401) { setMessage('Session expired. Please log out and log in again.'); setLoading(false); return }
      const data = await response.json()
      if (data.success) { setPitchData(data.pitch_data); setScript(data.pitch_data.pitch) } else { setMessage('Failed: ' + data.error) }
    } catch { setMessage('Could not reach backend') }
    setLoading(false)
  }

  const handleCopy = async () => {
    if (!script.trim()) return
    try { await navigator.clipboard.writeText(script) }
    catch { setMessage('Copy unavailable. Select your text to copy it manually.'); return }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Elevator Pitch</h1>
        <p className="text-sm text-gray-500 mt-1">Generate a tailored "tell me about yourself" script based on your resume</p>
      </div>

      <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl">
        <div className="space-y-4">
          <input 
            type="text" 
            aria-label="Target role (optional)"
            placeholder="Target role (optional, e.g. Backend Developer)" 
            value={targetRole} 
            onChange={(e) => setTargetRole(e.target.value)} 
            onKeyDown={(e) => e.key === 'Enter' && !loading && handleGeneratePitch()}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200" 
          />
          <button 
            onClick={handleGeneratePitch} 
            disabled={loading} 
            className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? <span className="spinner"></span> : 'Generate Elevator Pitch'}
          </button>
          {message && <p className="text-sm text-red-600 text-center font-medium">{message}</p>}
        </div>
      </div>

      {pitchData && (
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl mt-6 animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-gray-900">Your Script</h2>
            <button
              onClick={handleCopy}
              className="text-xs font-medium flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-indigo-600 transition-all duration-200"
            >
              {copied ? (
                <>
                  <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  <span className="text-emerald-600">Copied!</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 011.927-.184" />
                  </svg>
                  <span>Copy Pitch</span>
                </>
              )}
            </button>
          </div>
          
          <div className="relative bg-gradient-to-br from-indigo-50/40 to-white border border-indigo-100 rounded-xl p-6 mb-8 shadow-xs">
            <svg className="absolute top-4 left-4 w-8 h-8 text-indigo-200 opacity-40" fill="currentColor" viewBox="0 0 32 32">
              <path d="M9.352 4C4.456 7.456 1 13.12 1 19.36c0 5.088 3.072 8.064 6.624 8.064 3.36 0 5.856-2.688 5.856-5.856 0-3.168-2.208-5.472-5.088-5.472-.576 0-1.344.096-1.536.192.48-3.264 3.552-7.104 6.624-9.024L9.352 4zm16.512 0c-4.8 3.456-8.256 9.12-8.256 15.36 0 5.088 3.072 8.064 6.624 8.064 3.264 0 5.856-2.688 5.856-5.856 0-3.168-2.304-5.472-5.184-5.472-.576 0-1.248.096-1.44.192.48-3.264 3.456-7.104 6.528-9.024L25.864 4z" />
            </svg>
            <label className="block relative z-10 text-sm font-medium">Edit your introduction
              <textarea rows={7} maxLength={5000} value={script} onChange={e=>{setScript(e.target.value);setCopied(false)}} className="mt-2 w-full p-3 text-base rounded-lg border border-gray-200 bg-white font-normal" />
            </label>
            <button type="button" disabled={!script.trim()} onClick={()=>navigate('/communication?pitch=' + preparePitch(script.trim()))} className="relative z-10 mt-3 rounded-xl bg-indigo-600 px-4 py-3 text-sm text-white font-semibold disabled:opacity-50">Rehearse aloud →</button>
            <p className="mt-2 text-xs text-gray-600">Your script stays in this tab for rehearsal. Refreshing clears it. Assessment uses your recording.</p>
          </div>
          
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Delivery Tips</h3>
          <ul className="space-y-3">
            {pitchData.tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center mt-0.5">
                  {i + 1}
                </span>
                <span className="text-sm text-gray-600 leading-relaxed">
                  {tip}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Layout>
  )
}

export default PitchPage