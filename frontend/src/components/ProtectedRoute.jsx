import { Navigate, useLocation } from 'react-router-dom'

function ProtectedRoute({ children }) {
  const { pathname, search, hash } = useLocation()
  const token = localStorage.getItem('access_token')

  if (!token) {
    return <Navigate to="/login" state={{from:{pathname,search,hash}}} replace />
  }

  return children
}

export default ProtectedRoute