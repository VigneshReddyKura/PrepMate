import { NavLink, useNavigate } from 'react-router-dom'

function Sidebar() {
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    navigate('/login')
  }

  const linkClass = ({ isActive }) =>
    `block px-3 py-2 rounded-md text-sm font-medium ${
      isActive
        ? 'bg-gray-900 text-white'
        : 'text-gray-600 hover:bg-gray-100'
    }`

  return (
    <div className="w-56 min-h-screen border-r border-gray-200 bg-white flex flex-col">
      <div className="px-4 py-5 border-b border-gray-200">
        <h1 className="text-lg font-semibold text-gray-900">PrepMate</h1>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
        <NavLink to="/resume" className={linkClass}>Resume</NavLink>
        <NavLink to="/roadmap" className={linkClass}>Roadmap</NavLink>
        <NavLink to="/explore-roles" className={linkClass}>Explore Roles</NavLink>
        <NavLink to="/pitch" className={linkClass}>Elevator Pitch</NavLink>
        <NavLink to="/jd-match" className={linkClass}>JD Matcher</NavLink>
        <NavLink to="/interview" className={linkClass}>Mock Interview</NavLink>
      </nav>

      <div className="px-3 py-4 border-t border-gray-200">
        <button
          onClick={handleLogout}
          className="w-full text-left px-3 py-2 rounded-md text-sm font-medium text-gray-600 hover:bg-gray-100"
        >
          Log Out
        </button>
      </div>
    </div>
  )
}

export default Sidebar