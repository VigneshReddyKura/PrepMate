import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import ResearchPage from './pages/ResearchPage'
import Login from './pages/Login'
import ProgressPage from './pages/ProgressPage'
import Dashboard from './pages/Dashboard'
import ResumePage from './pages/ResumePage'
import ResumeBuilderPage from './pages/ResumeBuilderPage'
import RoadmapPage from './pages/RoadmapPage'
import ProtectedRoute from './components/ProtectedRoute'
import ExploreRolesPage from './pages/ExploreRolesPage'
import PitchPage from './pages/PitchPage'
import InterviewPage from './pages/InterviewPage'
import CoverLetterPage from './pages/CoverLetterPage'
import CommunicationPage from './pages/CommunicationPage'
import LandingPage from './pages/LandingPage'
import PrivacyPage from './pages/PrivacyPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import FeedbackPage from './pages/FeedbackPage'
import UsagePage from './pages/UsagePage'
import AdminPage from './pages/AdminPage'
import TargetJobsPage from './pages/TargetJobsPage'

function RecoveryEntry() {
  const location = useLocation()
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''))
  if (location.pathname !== '/reset-password' && hash.get('type') === 'recovery') return <Navigate replace to={'/reset-password' + location.hash} />
  return null
}
function App() {
  return (
    <><RecoveryEntry /><Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/feedback" element={<ProtectedRoute><FeedbackPage /></ProtectedRoute>} />
      <Route path="/progress" element={<ProtectedRoute><ProgressPage /></ProtectedRoute>} />
      <Route path="/research" element={<ProtectedRoute><ResearchPage /></ProtectedRoute>} />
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

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes></>
  )
}

export default App
