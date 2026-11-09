import Sidebar from './Sidebar'
import ActivityObserver from './ActivityObserver'

function Layout({ children }) {
  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-stone-50 text-gray-900 selection:bg-indigo-100 selection:text-indigo-900">
      <ActivityObserver /><Sidebar />
      <main className="flex-1 min-w-0 w-full p-6 md:p-8 overflow-y-auto max-w-7xl animate-fade-in">
        {children}
      </main>
    </div>
  )
}

export default Layout