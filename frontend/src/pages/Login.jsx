import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_URL, saveSession } from '../api'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSignup = async () => {
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (data.success) {
        setMessage('Signup successful! Check your email if confirmation is required, then log in.')
      } else {
        setMessage('Signup failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const handleLogin = async () => {
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (data.success) {
        saveSession(data)
        navigate('/dashboard')
      } else {
        setMessage('Login failed: ' + data.error)
      }
    } catch {
      setMessage('Could not reach backend')
    }
    setLoading(false)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleLogin()
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 p-4">
      <div className="animate-scale-in bg-white shadow-xl shadow-gray-200/50 rounded-2xl p-8 max-w-sm w-full border border-gray-100/80">
        {/* Logo + Brand */}
        <div className="flex flex-col items-center mb-8">
          <img src="/logo.jpg" alt="PrepMate" className="w-16 h-16 rounded-2xl object-cover mb-3 shadow-sm" />
          <h1 className="text-2xl font-bold text-gray-900">PrepMate</h1>
          <p className="text-sm text-gray-400 mt-0.5">Sign in to continue your prep</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="you@example.com"
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200 placeholder:text-gray-300"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="••••••••"
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200 placeholder:text-gray-300"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              onClick={handleLogin}
              disabled={loading}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-medium rounded-xl py-2.5 transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <span className="spinner" /> : 'Log In'}
            </button>
            <button
              onClick={handleSignup}
              disabled={loading}
              className="flex-1 border border-gray-200 text-gray-600 font-medium hover:bg-gray-50 active:scale-[0.98] rounded-xl py-2.5 transition-all duration-200 disabled:opacity-60"
            >
              Sign Up
            </button>
          </div>

          {message && (
            <div className={`animate-fade-in px-4 py-2.5 rounded-xl text-sm text-center ${
              message.includes('successful') || message.includes('Signup successful')
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                : 'bg-red-50 text-red-600 border border-red-100'
            }`}>
              {message}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Login