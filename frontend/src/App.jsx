import { lazy, Suspense, Component, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { pageTitle } from './titles'
import Login from './pages/Login'
import ProtectedRoute from './components/ProtectedRoute'
import LandingPage from './pages/LandingPage'
import PrivacyPage from './pages/PrivacyPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import NotFoundPage from './pages/NotFoundPage'

const IntelligencePage = lazy(() => import('./pages/IntelligencePage'))
const CorePilotPage = lazy(() => import('./pages/CorePilotPage'))
const CompanyPage = lazy(() => import('./pages/CompanyPage'))
const CorePage = lazy(() => import('./pages/CorePage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))
const ResearchPage = lazy(() => import('./pages/ResearchPage'))
const ProgressPage = lazy(() => import('./pages/ProgressPage'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ResumePage = lazy(() => import('./pages/ResumePage'))
const ResumeBuilderPage = lazy(() => import('./pages/ResumeBuilderPage'))
const RoadmapPage = lazy(() => import('./pages/RoadmapPage'))
const ExploreRolesPage = lazy(() => import('./pages/ExploreRolesPage'))
const PitchPage = lazy(() => import('./pages/PitchPage'))
const InterviewPage = lazy(() => import('./pages/InterviewPage'))
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'))
const CommunicationPage = lazy(() => import('./pages/CommunicationPage'))
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'))
const UsagePage = lazy(() => import('./pages/UsagePage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const TargetJobsPage = lazy(() => import('./pages/TargetJobsPage'))

class PageBoundary extends Component {
  state = {failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if (!this.state.failed) return this.props.children
    return <main className="p-8 max-w-xl mx-auto space-y-4">
      <h1 className="text-xl font-semibold">This page couldn’t load</h1>
      <p>Check your connection and reload PrepMate. Your saved work is still in your account.</p>
      <button className="rounded-lg bg-indigo-700 px-4 py-3 text-white" onClick={()=>window.location.reload()}>Reload this page</button>
    </main>
  }
}

function RecoveryEntry() {
  const location = useLocation()
  useEffect(() => { document.title = pageTitle(location.pathname, location.search) }, [location.pathname, location.search])
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''))
  if (location.pathname !== '/reset-password' && hash.get('type') === 'recovery') return <Navigate replace to={'/reset-password' + location.hash} />
  // Supabase falls back to the home page if it does not accept the exact link address.
  if (location.pathname === '/' && (['signup', 'email'].includes(hash.get('type')) || hash.has('error_code'))) return <Navigate replace to={'/login' + location.hash} />
  return null
}
const PracticePage = lazy(() => import('./pages/PracticePage'))
const HelpPage = lazy(() => import('./pages/HelpPage'))

function App() {
  return (
    <PageBoundary><RecoveryEntry />
      <Suspense fallback={<p role="status" className="p-8 text-sm text-gray-600">Loading your workspace…</p>}><Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/practice" element={<PracticePage />} />
      <Route path="/help" element={<HelpPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/feedback" element={<ProtectedRoute><FeedbackPage /></ProtectedRoute>} />
      <Route path="/progress" element={<ProtectedRoute><ProgressPage /></ProtectedRoute>} />
      <Route path="/research" element={<ProtectedRoute><ResearchPage /></ProtectedRoute>} />
      <Route path="/intelligence" element={<ProtectedRoute><IntelligencePage /></ProtectedRoute>} />
      <Route path="/pilot" element={<ProtectedRoute><CorePilotPage /></ProtectedRoute>} />
      <Route path="/company" element={<ProtectedRoute><CompanyPage /></ProtectedRoute>} />
      <Route path="/core" element={<ProtectedRoute><CorePage /></ProtectedRoute>} />
      <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
      <Route path="/usage" element={<ProtectedRoute><UsagePage /></ProtectedRoute>} />
      <Route path="/jobs" element={<ProtectedRoute><TargetJobsPage /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
      <Route path="/resume/build" element={<ProtectedRoute><ResumeBuilderPage /></ProtectedRoute>} />
      <Route path="/login" element={<Login />} />
      <Route path="/communication" element={<ProtectedRoute><CommunicationPage /></ProtectedRoute>} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/cover-letter"
        element={
          <ProtectedRoute>
            <CoverLetterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/resume"
        element={
          <ProtectedRoute>
            <ResumePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/roadmap"
        element={
          <ProtectedRoute>
            <RoadmapPage />
          </ProtectedRoute>
        }
      />
      <Route
      path="/explore-roles"
      element={
        <ProtectedRoute>
          <ExploreRolesPage />
        </ProtectedRoute>
      }
      />
      <Route
      path="/pitch"
      element={
      <ProtectedRoute>
        <PitchPage />
      </ProtectedRoute>
    }
    />
    <Route
    path="/jd-match"
    element={
    <ProtectedRoute>
      <TargetJobsPage quick />
    </ProtectedRoute>
  }
  />
  <Route
  path="/interview"
  element={
    <ProtectedRoute>
      <InterviewPage />
    </ProtectedRoute>
  }/>

      <Route path="*" element={<NotFoundPage />} />
    </Routes></Suspense></PageBoundary>
  )
}

export default App
