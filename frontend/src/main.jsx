import './design.css'
import { installSessionGuard } from './sessionGuard'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { enableColdStartProtection } from './api'

installSessionGuard()
if (import.meta.env.PROD) {
  const status = document.createElement('div')
  status.setAttribute('role', 'status')
  status.className = 'bg-indigo-50 text-indigo-900 text-sm text-center py-2 px-4'
  status.hidden = true
  document.body.prepend(status)
  enableColdStartProtection(waiting => {
    status.hidden = !waiting
    status.textContent = waiting ? 'Connecting to PrepMate… Saved work may take a minute after inactivity. ' : ''
    if(waiting){
      const guide=document.createElement('a')
      guide.href='/practice'
      guide.target='_blank'
      guide.rel='noopener'
      guide.className='underline font-semibold'
      guide.textContent='Practise while you wait ↗'
      status.append(guide)
    }
  },false)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)