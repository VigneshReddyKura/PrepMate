import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_URL } from '../api'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  const handleSignup = async () => {
    try {
      const response = await fetch(`${API_URL}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (data.success) {
        setMessage('Signup successful! You can now log in.')
      } else {
        setMessage('Signup failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
  }

  const handleLogin = async () => {
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (data.success) {
        localStorage.setItem('access_token', data.access_token)
        navigate('/dashboard')
      } else {
        setMessage('Login failed: ' + data.error)
      }
    } catch (err) {
      setMessage('Could not reach backend')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm bg-white border border-gray-200 rounded-lg p-8">
        <h1 className="text-2xl font-semibold text-gray-900 mb-1">PrepMate</h1>
        <p className="text-sm text-gray-500 mb-6">Sign in to continue your prep</p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              onClick={handleLogin}
              className="flex-1 bg-gray-900 text-white text-sm font-medium py-2 rounded-md hover:bg-gray-800 transition"
            >
              Log In
            </button>
            <button
              onClick={handleSignup}
              className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2 rounded-md hover:bg-gray-50 transition"
            >
              Sign Up
            </button>
          </div>

          {message && (
            <p className="text-sm text-gray-600 text-center pt-2">{message}</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default Login