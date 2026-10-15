import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL, apiFetch } from '../api'

function CoverLetterPage() {
  const [targetRole, setTargetRole] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [coverLetter, setCoverLetter] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleGenerate = async () => {
    const token = localStorage.getItem('access_token')
    setLoading(true)
    setMessage('')

    try {
      const response = await apiFetch(`${API_URL}/generate-cover-letter`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_role: targetRole || null,
          company_name: companyName || null,
          job_description: jobDescription || null,
        }),
      })

      if (response.status === 401) {
        setMessage('Session expired. Please log out and log in again.')
        setLoading(false)
        return
      }

      const data = await response.json()
      if (data.success) {
        setCoverLetter(data.cover_letter)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(coverLetter)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Cover Letter Generator</h1>
        <p className="text-sm text-gray-500 mt-1">
          Generate a tailored cover letter based on your resume, ready to personalize and send
        </p>
      </div>

      <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">
                Target role (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Backend Developer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">
                Company name (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Acme Corp"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">
              Job description (optional, improves relevance)
            </label>
            <textarea
              placeholder="Paste the job description here for a more targeted letter..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              rows={5}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none transition-all duration-200 placeholder:text-gray-300"
            />
          </div>

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <span className="spinner"></span> : 'Generate Cover Letter'}
          </button>

          {message && (
            <p className="text-sm text-red-600 text-center font-medium">{message}</p>
          )}
        </div>
      </div>

      {coverLetter && (
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm p-6 max-w-2xl mt-6 animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-gray-900">Your Cover Letter</h2>
            <button
              onClick={handleCopy}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 border border-indigo-100 px-3 py-1.5 rounded-lg transition-all duration-150"
            >
              {copied ? 'Copied!' : 'Copy Letter'}
            </button>
          </div>
          <div className="bg-gray-50/80 border border-gray-100 rounded-xl p-5">
            <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">
              {coverLetter}
            </p>
          </div>
        </div>
      )}
    </Layout>
  )
}

export default CoverLetterPage