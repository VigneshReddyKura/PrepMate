import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function ResumePage() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [targetRole, setTargetRole] = useState('')
  const [parsedResume, setParsedResume] = useState(null)
  const [message, setMessage] = useState('')

  const handleResumeUpload = async () => {
    if (!selectedFile) {
      setMessage('Please choose a file first')
      return
    }

    const token = localStorage.getItem('access_token')
    const formData = new FormData()
    formData.append('file', selectedFile)
    if (targetRole) {
      formData.append('target_role', targetRole)
    }

    const maxRetries = 3

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        setMessage(`Parsing resume... (attempt ${attempt}/${maxRetries})`)
        const response = await fetch(`${API_URL}/parse-resume`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        })

        if (response.status === 401) {
          setMessage('Session expired. Please log out and log in again.')
          return
        }

        const data = await response.json()

        if (data.success) {
          setMessage('Resume parsed and saved!')
          setParsedResume(data.parsed_data)
          return
        }

        const isOverloaded = data.error && data.error.includes('503')
        if (isOverloaded && attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          continue
        }

        setMessage('Failed: ' + data.error)
        return
      } catch (err) {
        setMessage('Could not reach backend')
        return
      }
    }
  }

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-gray-900 mb-6">Resume</h1>

      <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Upload your resume (PDF)</h2>

        <input
          type="text"
          placeholder="Target role (optional, e.g. Backend Developer)"
          value={targetRole}
          onChange={(e) => setTargetRole(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setSelectedFile(e.target.files[0])}
            className="text-sm text-gray-600"
          />
          <button
            onClick={handleResumeUpload}
            className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition whitespace-nowrap"
          >
            Upload & Parse
          </button>
        </div>
        {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
      </div>

      {parsedResume && (
        <div className="space-y-6 mt-6">
          <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Resume Details</h2>

            <p className="text-sm text-gray-700 mb-2">
              <span className="font-medium">Name:</span> {parsedResume.name}
            </p>
            <p className="text-sm text-gray-700 mb-2">
              <span className="font-medium">Email:</span> {parsedResume.email || 'Not found'}
            </p>
            <p className="text-sm text-gray-700 mb-4">
              <span className="font-medium">Skills:</span> {parsedResume.skills.join(', ')}
            </p>

            <h3 className="text-sm font-medium text-gray-700 mb-2">Projects</h3>
            <ul className="space-y-2 mb-4">
              {parsedResume.projects.map((proj, i) => (
                <li key={i} className="text-sm text-gray-600">
                  <span className="font-medium text-gray-800">{proj.title}</span>: {proj.description}
                </li>
              ))}
            </ul>

            <h3 className="text-sm font-medium text-gray-700 mb-2">Experience</h3>
            <ul className="space-y-2 mb-4">
              {parsedResume.experience.map((exp, i) => (
                <li key={i} className="text-sm text-gray-600">
                  <span className="font-medium text-gray-800">{exp.role} — {exp.organization}</span>: {exp.description}
                </li>
              ))}
            </ul>

            <h3 className="text-sm font-medium text-gray-700 mb-2">Education</h3>
            <ul className="space-y-1">
              {parsedResume.education.map((edu, i) => (
                <li key={i} className="text-sm text-gray-600">{edu.degree} — {edu.institution}</li>
              ))}
            </ul>
          </div>

          {parsedResume.analysis && (
            <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Resume Feedback</h2>

              <p className="text-sm text-gray-700 mb-4">{parsedResume.analysis.overall_impression}</p>

              {parsedResume.analysis.scores && (
                <div className="mb-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="text-3xl font-bold text-gray-900">
                      {parsedResume.analysis.scores.overall}
                    </div>
                    <div className="text-sm text-gray-500">/ 100 overall</div>
                  </div>

                  <div className="space-y-2">
                    {[
                      { label: 'Clarity', value: parsedResume.analysis.scores.clarity },
                      { label: 'Technical Depth', value: parsedResume.analysis.scores.technical_depth },
                      { label: 'ATS-Friendliness', value: parsedResume.analysis.scores.ats_friendliness },
                      { label: 'Impact', value: parsedResume.analysis.scores.impact },
                    ].map((item, i) => (
                      <div key={i}>
                        <div className="flex justify-between text-xs text-gray-600 mb-1">
                          <span>{item.label}</span>
                          <span>{item.value}/10</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-1.5">
                          <div
                            className="bg-gray-900 h-1.5 rounded-full"
                            style={{ width: `${item.value * 10}%` }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <h3 className="text-sm font-medium text-gray-700 mb-2">Strengths</h3>
              <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
                {parsedResume.analysis.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>

              <h3 className="text-sm font-medium text-gray-700 mb-2">Weaknesses</h3>
              <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
                {parsedResume.analysis.weaknesses.map((w, i) => <li key={i}>{w}</li>)}
              </ul>

              <h3 className="text-sm font-medium text-gray-700 mb-2">ATS Tips</h3>
              <ul className="list-disc list-inside text-sm text-gray-600 mb-4 space-y-1">
                {parsedResume.analysis.ats_tips.map((t, i) => <li key={i}>{t}</li>)}
              </ul>

              <h3 className="text-sm font-medium text-gray-700 mb-2">Recommended Roles</h3>
              <div className="space-y-3 mb-4">
                {parsedResume.analysis.recommended_roles.map((r, i) => (
                  <div key={i} className="bg-gray-50 border border-gray-100 rounded-md p-3">
                    <p className="text-sm font-medium text-gray-800">{r.role}</p>
                    <p className="text-sm text-gray-600 mt-1">{r.what_it_involves}</p>
                    <p className="text-sm text-gray-500 mt-1 italic">Why it fits you: {r.reason}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-100 pt-4 mt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-1">
                  Would an interviewer shortlist this?{' '}
                  <span
                    className={
                      parsedResume.analysis.interviewer_verdict.would_shortlist === 'Yes'
                        ? 'text-green-700'
                        : parsedResume.analysis.interviewer_verdict.would_shortlist === 'No'
                        ? 'text-red-700'
                        : 'text-yellow-700'
                    }
                  >
                    {parsedResume.analysis.interviewer_verdict.would_shortlist}
                  </span>
                </h3>
                <p className="text-sm text-gray-600">
                  {parsedResume.analysis.interviewer_verdict.reason}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}

export default ResumePage