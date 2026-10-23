import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ResumePage from './pages/ResumePage'
import ResumeBuilderPage from './pages/ResumeBuilderPage'
import RoadmapPage from './pages/RoadmapPage'
import ProtectedRoute from './components/ProtectedRoute'
import ExploreRolesPage from './pages/ExploreRolesPage'
import PitchPage from './pages/PitchPage'
import JDMatchPage from './pages/JDMatchPage'
import InterviewPage from './pages/InterviewPage'
import CoverLetterPage from './pages/CoverLetterPage'
import CommunicationPage from './pages/CommunicationPage'

function App() {
  return (
    <Routes>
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
      <JDMatchPage />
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
    </Routes>
  )
}

export default App
