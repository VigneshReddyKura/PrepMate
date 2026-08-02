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
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">Explore Roles</h1>
      <p className="text-sm text-gray-600 mb-6">
        Not sure what role to prepare for? Browse common tech roles to see what they actually involve.
      </p>

      <input
        type="text"
        placeholder="Search by role name or skill (e.g. Python, design, testing)"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-2xl border border-gray-300 rounded-md px-3 py-2 text-sm mb-6 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      <div className="space-y-3 max-w-2xl">
        {filteredRoles.map((role) => {
          const isExpanded = expandedId === role.id
          return (
            <div
              key={role.id}
              className="bg-white border border-gray-200 rounded-lg overflow-hidden"
            >
              <button
                onClick={() => toggleExpand(role.id)}
                className="w-full text-left px-5 py-4 hover:bg-gray-50 transition"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-gray-900">{role.title}</h2>
                  <span className="text-gray-400 text-sm">{isExpanded ? '−' : '+'}</span>
                </div>
                <p className="text-sm text-gray-600 mt-1">{role.summary}</p>
              </button>

              {isExpanded && (
                <div className="px-5 pb-5 border-t border-gray-100 pt-4">
                  <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                    What you'd actually do
                  </h3>
                  <p className="text-sm text-gray-700 mb-4">{role.dayToDay}</p>

                  <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                    Good fit if...
                  </h3>
                  <p className="text-sm text-gray-700 mb-4">{role.goodFitIf}</p>

                  <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                    Core skills to start with
                  </h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {role.coreSkills.map((skill, i) => (
                      <span
                        key={i}
                        className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded-md"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                    Skills to grow into
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {role.growthSkills.map((skill, i) => (
                      <span
                        key={i}
                        className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-md"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}

        {filteredRoles.length === 0 && (
          <p className="text-sm text-gray-500">No roles match your search.</p>
        )}
      </div>
    </Layout>
  )
}

export default ExploreRolesPage