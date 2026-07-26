import { useState } from 'react'
import Layout from '../components/Layout'
import { API_URL } from '../api'

function ResumePage() {
  const [selectedFile, setSelectedFile] = useState(null)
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
        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setSelectedFile(e.target.files[0])}
            className="text-sm text-gray-600"
          />
          <button
            onClick={handleResumeUpload}
            className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-gray-800 transition"
          >
            Upload & Parse
          </button>
        </div>
        {message && <p className="text-sm text-gray-600 mt-3">{message}</p>}
      </div>

      {parsedResume && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl mt-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Parsed Resume Data</h2>
          <p className="text-sm text-gray-700 mb-2">
            <span className="font-medium">Name:</span> {parsedResume.name}
          </p>
          <p className="text-sm text-gray-700 mb-4">
            <span className="font-medium">Skills:</span> {parsedResume.skills.join(', ')}
          </p>
          <h3 className="text-sm font-medium text-gray-700 mb-2">Projects</h3>
          <ul className="space-y-2">
            {parsedResume.projects.map((proj, index) => (
              <li key={index} className="text-sm text-gray-600">
                <span className="font-medium text-gray-800">{proj.title}</span>: {proj.description}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Layout>
  )
}

export default ResumePage