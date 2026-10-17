import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { API_URL, apiFetch, requestJSON } from '../api'
import { displayTimeZone, formatSavedDateTime } from '../dates'

function ResumePage() {
  const [history, setHistory] = useState([])
  const [selectedResume, setSelectedResume] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyRevision, setHistoryRevision] = useState(0)


  const [selectedFile, setSelectedFile] = useState(null)
  const [targetRole, setTargetRole] = useState('')
  const [parsedResume, setParsedResume] = useState(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const [mode, setMode] = useState('view') // 'view', 'upload', or 'build'
  const [buildTranscript, setBuildTranscript] = useState([])
  const [buildAnswer, setBuildAnswer] = useState('')
  const [buildReady, setBuildReady] = useState(false)
  const [buildLoading, setBuildLoading] = useState(false)

  useEffect(() => {
    let active = true
    requestJSON('/resumes').then(data => {
      if (!active) return
      setHistory(data.resumes)
      setSelectedResume(data.resumes[0]?.id || '')
      setParsedResume(data.resumes[0]?.parsed_data || null)
      setMode(current => current === 'build' ? current : data.resumes.length ? 'view' : 'upload')
      setHistoryError(''); setHistoryLoading(false)
    }).catch(err => { if (active) { setHistoryError(err.message); setHistoryLoading(false) } })
    return () => { active = false }
  }, [historyRevision])

  const handleResumeUpload = async () => {
    if (!selectedFile) {
      setMessage('Please choose a PDF file first')
      return
    }

    const token = localStorage.getItem('access_token')
    const formData = new FormData()
    formData.append('file', selectedFile)
    if (targetRole) {
      formData.append('target_role', targetRole)
    }

    setLoading(true)
    setMessage('Analysing your resume…')
    try {
      const response = await apiFetch(`${API_URL}/parse-resume`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData,
      })
      const data = await response.json()
      if (data.success) {
        setMessage('Resume analysed and saved!')
        setParsedResume(data.parsed_data)
        setSelectedResume(data.resume_id)
        setMode('view'); setSelectedFile(null); setTargetRole('')
        setHistoryRevision(r => r + 1)
      } else { setMessage(data.error || 'Could not analyse this resume.') }
    } catch { setMessage('Could not reach backend. Check saved history before trying the upload again.') }
    finally { setLoading(false) }
  }

  const startBuildMode = async () => {
    setMode('build')
    setMessage(''); setBuildTranscript([]); setBuildAnswer(''); setBuildReady(false)
    setBuildLoading(true)
    const token = localStorage.getItem('access_token')

    try {
      const response = await apiFetch(`${API_URL}/build-resume-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ transcript: [] }),
      })
      const data = await response.json()
      if (data.success) {
        setBuildTranscript([{ role: 'assistant', content: data.message }])
        setBuildReady(data.ready_to_generate)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setBuildLoading(false)
  }

  const sendBuildAnswer = async () => {
    if (!buildAnswer.trim()) return
    const token = localStorage.getItem('access_token')
    const updatedTranscript = [...buildTranscript, { role: 'user', content: buildAnswer }]
    setBuildTranscript(updatedTranscript)
    setBuildAnswer('')
    setBuildLoading(true)

    try {
      const response = await apiFetch(`${API_URL}/build-resume-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ transcript: updatedTranscript }),
      })
      const data = await response.json()
      if (data.success) {
        setBuildTranscript([...updatedTranscript, { role: 'assistant', content: data.message }])
        setBuildReady(data.ready_to_generate)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setBuildLoading(false)
  }

  const generateBuiltResume = async () => {
    const token = localStorage.getItem('access_token')
    setBuildLoading(true)

    try {
      const response = await apiFetch(`${API_URL}/generate-built-resume`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ transcript: buildTranscript }),
      })
      const data = await response.json()
      if (data.success) {
        setParsedResume(data.built_data)
        setSelectedResume(data.resume_id)
        setMode('view'); setMessage('Resume built and saved!')
        setHistoryRevision(r => r + 1)
      } else {
        setMessage('Failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setBuildLoading(false)
  }

  const backToUploadMode = () => {
    setMode('upload')
    setBuildTranscript([])
    setBuildAnswer('')
    setBuildReady(false)
    setMessage('')
  }

  const getScoreColor = (val) => val >= 8 ? 'bg-emerald-500' : val >= 5 ? 'bg-amber-500' : 'bg-red-500'
  const getOverallScoreColor = (val) => val >= 80 ? 'text-emerald-700 bg-emerald-50' : val >= 50 ? 'text-amber-700 bg-amber-50' : 'text-red-700 bg-red-50'
  const getVerdictBgColor = (verdict) => verdict === 'Yes' ? 'bg-emerald-50 border-emerald-200' : verdict === 'No' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
  const getVerdictTextColor = (verdict) => verdict === 'Yes' ? 'text-emerald-700' : verdict === 'No' ? 'text-red-700' : 'text-amber-700'

  const displayResume = mode === 'view' ? parsedResume : null
  const selectedSavedResume = history.find(resume => resume.id === selectedResume)
  const busy = loading || buildLoading
  const resumeLabel = resume => {
    const name = resume.parsed_data.name?.trim() || 'Untitled resume'
    const saved = formatSavedDateTime(resume.uploaded_at)
    return saved ? `${name} · ${saved}` : name
  }
  const viewSavedResume = () => {
    setMode('view'); setMessage(''); setSelectedFile(null)
  }

  return (
    <Layout>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 max-w-3xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Your resumes</h1>
          <p className="text-sm text-gray-500 mt-1">Review a saved resume or add a new one.</p>
        </div>
        {mode === 'view' && history.length > 0 && <div className="flex gap-2 shrink-0">
          <button disabled={busy || historyLoading} onClick={() => { setMode('upload'); setMessage('') }} className="border border-gray-200 bg-white text-gray-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50">Upload new</button>
          <button disabled={busy || historyLoading} onClick={startBuildMode} className="bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">Build resume</button>
        </div>}
      </div>

      <section className="mb-6 max-w-3xl rounded-xl border border-gray-200 bg-white p-5">
        <label htmlFor="resume-history" className="text-sm font-semibold block mb-2">Saved resumes</label>
        {historyLoading ? <p role="status" className="text-sm text-gray-500">Loading resume history…</p> : historyError ?
          <p role="alert" className="text-sm text-red-600">{historyError} <button className="underline" onClick={() => setHistoryRevision(r => r + 1)}>Retry</button></p> : history.length ?
          <select id="resume-history" value={selectedResume} disabled={loading || buildLoading} onChange={e => {
            setSelectedResume(e.target.value)
            setParsedResume(history.find(r => r.id === e.target.value)?.parsed_data || null)
            setMode('view'); setMessage(''); setSelectedFile(null)
          }} className="w-full border border-gray-200 rounded-lg p-3 text-sm">
            {history.map(resume => <option key={resume.id} value={resume.id}>
              {resumeLabel(resume)}
            </option>)}
          </select> : <p className="text-sm text-gray-500">No saved resume yet. Upload a PDF or build your first resume below.</p>}
        {selectedSavedResume && formatSavedDateTime(selectedSavedResume.uploaded_at) && <p className="sm:hidden text-xs text-gray-600 mt-2">{formatSavedDateTime(selectedSavedResume.uploaded_at)}</p>}
        <p className="text-xs text-gray-400 mt-2">Times shown in {displayTimeZone}. New preparation uses your latest saved resume.</p>
      </section>

      {mode === 'upload' && (
        <div className="bg-white border border-gray-200/80 shadow-sm rounded-xl p-6 max-w-3xl">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-gray-900">Upload your resume (PDF)</h2>
            {history.length > 0 && <button disabled={busy} onClick={viewSavedResume} className="text-sm text-indigo-600 hover:underline disabled:opacity-50">Back to saved resume</button>}
          </div>

          <div className="space-y-4">
            <input
              type="text"
              placeholder="Target role (optional, e.g. Backend Developer)"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200"
            />

            <div className="border-2 border-dashed border-gray-300 hover:border-indigo-400 rounded-xl p-6 text-center transition-colors flex flex-col items-center justify-center bg-gray-50/50">
              <svg className="w-10 h-10 text-gray-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>

              {selectedFile ? (
                <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-sm mb-2 font-medium">
                  <span>📄 {selectedFile.name}</span>
                  <button type="button" onClick={() => setSelectedFile(null)} className="text-indigo-400 hover:text-indigo-600 font-bold ml-1">✕</button>
                </div>
              ) : (
                <label className="cursor-pointer bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-all duration-200 mb-2 shadow-xs">
                  Browse PDF File
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setSelectedFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>
              )}

              <p className="text-xs text-gray-400">PDF up to 5MB supported</p>
            </div>

            <button
              onClick={handleResumeUpload}
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <span className="spinner"></span> : 'Upload & Analyze Resume'}
            </button>

            {message && (
              <p className={`text-sm text-center font-medium ${message.includes('saved') ? 'text-emerald-600' : 'text-gray-600'}`}>
                {message}
              </p>
            )}

            <div className="text-center pt-2 border-t border-gray-100">
              <button
                onClick={startBuildMode}
                className="text-sm text-indigo-600 hover:text-indigo-700 font-medium hover:underline mt-3"
              >
                Don't have a resume yet? Build one with AI →
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'build' && (
        <div className="bg-white border border-gray-200/80 shadow-sm rounded-xl max-w-3xl flex flex-col h-[520px] animate-fade-in">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <h2 className="text-base font-semibold text-gray-900">Build Your Resume</h2>
            <button disabled={busy} onClick={history.length ? viewSavedResume : backToUploadMode} className="text-sm text-indigo-600 hover:underline disabled:opacity-50">
              {history.length ? 'Back to saved resume' : 'Back to upload'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {buildTranscript.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'bg-gray-100 text-gray-800 rounded-tl-sm'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {buildLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 text-gray-500 text-sm rounded-2xl rounded-tl-sm px-4 py-2.5">
                  Thinking...
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-gray-100 p-4">
            {buildReady ? (
              <button
                onClick={generateBuiltResume}
                disabled={buildLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-60"
              >
                {buildLoading ? 'Generating your resume...' : 'Generate My Resume'}
              </button>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type your answer..."
                  value={buildAnswer}
                  onChange={(e) => setBuildAnswer(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !buildLoading && sendBuildAnswer()}
                  className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200"
                />
                <button
                  onClick={sendBuildAnswer}
                  disabled={buildLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-60"
                >
                  Send
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'build' && message && <p role="status" className="text-sm text-gray-600 mt-3 max-w-3xl">{message}</p>}
      {mode === 'view' && message && <p role="status" className="text-sm text-emerald-700 mb-4">{message}</p>}

      {displayResume && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white border border-gray-200/80 shadow-sm rounded-xl p-6 max-w-3xl">
            <h2 className="text-base font-semibold text-gray-900 mb-4 border-b border-gray-100 pb-2">
              Resume details
            </h2>

            {displayResume.summary && (
              <p className="text-sm text-gray-600 mb-6 bg-indigo-50/50 border border-indigo-100 p-4 rounded-xl leading-relaxed">
                {displayResume.summary}
              </p>
            )}

            {(
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-xs text-gray-500 mb-1">Name</p>
                  <p className="text-sm font-medium text-gray-900">{displayResume.name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Email</p>
                  <p className="text-sm font-medium text-gray-900">{displayResume.email || 'Not found'}</p>
                </div>
              </div>
            )}

            <div className="mb-6">
              <p className="text-xs text-gray-500 mb-2">Skills</p>
              <div className="flex flex-wrap gap-2">
                {displayResume.skills.map((skill, i) => (
                  <span key={i} className="inline-flex bg-indigo-50 text-indigo-700 text-xs px-2.5 py-1 rounded-full font-medium border border-indigo-100/60">
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <h3 className="text-sm font-semibold text-gray-900 mb-3">Projects</h3>
            <ul className="space-y-3 mb-6">
              {displayResume.projects.map((proj, i) => (
                <li key={i} className="text-sm text-gray-600 bg-gray-50/80 p-3.5 rounded-xl border border-gray-100">
                  <span className="font-semibold text-gray-900 block mb-1">{proj.title}</span>
                  {proj.description}
                </li>
              ))}
            </ul>

            {displayResume.experience && displayResume.experience.length > 0 && (
              <>
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Experience</h3>
                <ul className="space-y-3 mb-6">
                  {displayResume.experience.map((exp, i) => (
                    <li key={i} className="text-sm text-gray-600 bg-gray-50/80 p-3.5 rounded-xl border border-gray-100">
                      <span className="font-semibold text-gray-900 block mb-1">{exp.role} <span className="text-gray-400 font-normal">at</span> {exp.organization}</span>
                      {exp.description}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h3 className="text-sm font-semibold text-gray-900 mb-3">Education</h3>
            <ul className="space-y-2">
              {displayResume.education.map((edu, i) => (
                <li key={i} className="text-sm text-gray-600 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500"></div>
                  <span className="font-semibold text-gray-900">{edu.degree}</span>
                  <span className="text-gray-400">—</span>
                  {edu.institution}
                </li>
              ))}
            </ul>

            {mode === 'build' && (
              <p className="text-xs text-gray-400 mt-6 pt-4 border-t border-gray-100">
                This resume has been saved — visit Roadmap, Elevator Pitch, or JD Matcher to use it right away.
              </p>
            )}
          </div>

          {displayResume.analysis && (
            <div className="bg-white border border-gray-200/80 shadow-sm rounded-xl p-6 max-w-3xl">
              <h2 className="text-base font-semibold text-gray-900 mb-4 border-b border-gray-100 pb-2">Resume Feedback</h2>

              <p className="text-sm text-gray-600 mb-6 bg-gray-50/80 p-4 rounded-xl border border-gray-100 leading-relaxed">
                {displayResume.analysis.overall_impression}
              </p>

              {displayResume.analysis.scores && (
                <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                  <div className={`col-span-1 rounded-xl p-6 flex flex-col items-center justify-center border ${displayResume.analysis.scores.overall >= 80 ? 'border-emerald-200' : displayResume.analysis.scores.overall >= 50 ? 'border-amber-200' : 'border-red-200'} ${getOverallScoreColor(displayResume.analysis.scores.overall)}`}>
                    <div className="text-4xl font-bold mb-1">
                      {displayResume.analysis.scores.overall}
                    </div>
                    <div className="text-xs font-medium uppercase tracking-wider opacity-80">Overall Score</div>
                  </div>

                  <div className="col-span-1 md:col-span-2 space-y-4">
                    {[
                      { label: 'Clarity', value: displayResume.analysis.scores.clarity },
                      { label: 'Technical Depth', value: displayResume.analysis.scores.technical_depth },
                      { label: 'ATS-Friendliness', value: displayResume.analysis.scores.ats_friendliness },
                      { label: 'Impact', value: displayResume.analysis.scores.impact },
                    ].map((item, i) => (
                      <div key={i}>
                        <div className="flex justify-between text-xs font-medium text-gray-700 mb-1.5">
                          <span>{item.label}</span>
                          <span>{item.value}/10</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${getScoreColor(item.value)}`}
                            style={{ width: `${item.value * 10}%` }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    Strengths
                  </h3>
                  <ul className="space-y-2">
                    {displayResume.analysis.strengths.map((s, i) => (
                      <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                        <svg className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    Areas for Improvement
                  </h3>
                  <ul className="space-y-2">
                    {displayResume.analysis.weaknesses.map((w, i) => (
                      <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                        <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mb-8 bg-blue-50/50 border border-blue-100 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-blue-900 mb-3 flex items-center gap-2">
                  <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.82 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.496 1.509 1.333 1.509 2.316V18" />
                  </svg>
                  ATS Tips
                </h3>
                <ul className="space-y-2">
                  {displayResume.analysis.ats_tips.map((t, i) => (
                    <li key={i} className="text-sm text-blue-800 flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 shrink-0"></div>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mb-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">Recommended Roles</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {displayResume.analysis.recommended_roles.map((r, i) => (
                    <div key={i} className="bg-white border border-gray-200/80 hover:border-indigo-300 hover:shadow-md transition-all duration-200 rounded-xl p-4">
                      <p className="text-sm font-semibold text-gray-900 mb-1">{r.role}</p>
                      <p className="text-xs text-gray-600 mb-3 line-clamp-2">{r.what_it_involves}</p>
                      <div className="bg-indigo-50/50 p-2.5 rounded-lg border border-indigo-100/50">
                        <p className="text-xs text-indigo-800"><span className="font-semibold">Why it fits:</span> {r.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`mt-8 border rounded-xl p-5 ${getVerdictBgColor(displayResume.analysis.interviewer_verdict.would_shortlist)}`}>
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 ${getVerdictTextColor(displayResume.analysis.interviewer_verdict.would_shortlist)}`}>
                    {displayResume.analysis.interviewer_verdict.would_shortlist === 'Yes' ? (
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    ) : displayResume.analysis.interviewer_verdict.would_shortlist === 'No' ? (
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <h3 className={`text-sm font-semibold mb-1 ${getVerdictTextColor(displayResume.analysis.interviewer_verdict.would_shortlist)}`}>
                      Would an interviewer shortlist this?{' '}
                      <span className="uppercase tracking-wider ml-1">{displayResume.analysis.interviewer_verdict.would_shortlist}</span>
                    </h3>
                    <p className={`text-sm opacity-90 ${getVerdictTextColor(displayResume.analysis.interviewer_verdict.would_shortlist)}`}>
                      {displayResume.analysis.interviewer_verdict.reason}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}

export default ResumePage
