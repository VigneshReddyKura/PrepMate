import { useState } from 'react'
import Layout from '../components/Layout'
import roles from '../data/roles'

function ExploreRolesPage() {
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState(null)

  const filteredRoles = roles.filter((role) => {
    const query = search.toLowerCase()
    return (
      role.title.toLowerCase().includes(query) ||
      role.summary.toLowerCase().includes(query) ||
      role.coreSkills.some((skill) => skill.toLowerCase().includes(query))
    )
  })

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id)
  }

  return (
    <Layout>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Explore Roles</h1>
          <p className="text-sm text-gray-500 mt-1">Browse common tech roles to discover responsibilities and required skills</p>
        </div>
        <span className="text-xs font-semibold bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-full border border-indigo-100">
          {filteredRoles.length} {filteredRoles.length === 1 ? 'Role' : 'Roles'}
        </span>
      </div>

      <div className="relative w-full max-w-2xl mb-6">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
          <svg className="h-4 w-4 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
          </svg>
        </div>
        <input 
          type="text" 
          aria-label="Search roles"
          placeholder="Search by role title or skill (e.g. Python, React, testing)..." 
          value={search} 
          onChange={(e) => setSearch(e.target.value)} 
          className="w-full border border-gray-200 rounded-xl py-2.5 pl-10 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all duration-200 placeholder:text-gray-300" 
        />
        {search && (
          <button 
            onClick={() => setSearch('')} 
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-gray-400 hover:text-gray-600"
          >
            Clear
          </button>
        )}
      </div>

      <div className="space-y-4 max-w-2xl stagger-children">
        {filteredRoles.map((role) => {
          const isExpanded = expandedId === role.id
          return (
            <div key={role.id} className="bg-white border border-gray-200/80 rounded-xl shadow-xs hover:shadow-md hover:border-gray-300/80 transition-all duration-200 overflow-hidden">
              <button 
                onClick={() => toggleExpand(role.id)} 
                className="w-full text-left px-6 py-5 hover:bg-gray-50/70 transition flex items-start justify-between gap-4 cursor-pointer"
              >
                <div>
                  <h2 className="text-base font-semibold text-gray-900">{role.title}</h2>
                  <p className="text-sm text-gray-500 mt-1 leading-relaxed">{role.summary}</p>
                </div>
                <div className="w-8 h-8 rounded-lg bg-gray-100/80 flex items-center justify-center shrink-0 mt-0.5">
                  <svg 
                    className={`w-4 h-4 text-gray-500 transform transition-transform duration-300 ${isExpanded ? 'rotate-180 text-indigo-600' : ''}`} 
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>

              {isExpanded && (
                <div className="px-6 pb-6 border-t border-gray-100 pt-5 bg-stone-50/40 animate-fade-in">
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">What you'd actually do</h3>
                  <p className="text-sm text-gray-700 mb-5 leading-relaxed bg-white p-3.5 rounded-xl border border-gray-100">{role.dayToDay}</p>
                  
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Good fit if...</h3>
                  <p className="text-sm text-gray-700 mb-5 leading-relaxed bg-white p-3.5 rounded-xl border border-gray-100">{role.goodFitIf}</p>
                  
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Core skills to start with</h3>
                  <div className="flex flex-wrap gap-2 mb-5">
                    {role.coreSkills.map((skill, i) => (
                      <span key={i} className="text-xs bg-gray-100 text-gray-700 px-3 py-1 rounded-full font-medium border border-gray-200/50">{skill}</span>
                    ))}
                  </div>
                  
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Skills to grow into</h3>
                  <div className="flex flex-wrap gap-2">
                    {role.growthSkills.map((skill, i) => (
                      <span key={i} className="text-xs bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full font-medium border border-indigo-100/60">{skill}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {filteredRoles.length === 0 && (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200/80">
            <p className="text-sm text-gray-500 font-medium">No roles match your search filter "{search}".</p>
            <button onClick={() => setSearch('')} className="text-xs text-indigo-600 font-medium underline mt-2">Clear search filter</button>
          </div>
        )}
      </div>
    </Layout>
  )
}

export default ExploreRolesPage