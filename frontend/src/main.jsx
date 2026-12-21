import './design.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { enableColdStartProtection } from './api'

if (import.meta.env.PROD) {
  const status = document.createElement('div')
  status.setAttribute('role', 'status')
  status.className = 'bg-indigo-50 text-indigo-900 text-sm text-center py-2 px-4'
  status.hidden = true
  document.body.prepend(status)
  enableColdStartProtection(waiting => {
    status.hidden = !waiting
    status.textContent = waiting ? 'Connecting to PrepMate… This can take a minute after inactivity.' : ''
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)