import Layout from '../components/Layout'

function Dashboard() {
  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">Dashboard</h1>
      <p className="text-gray-600">
        Welcome back. Use the sidebar to upload your resume or generate a prep roadmap.
      </p>
    </Layout>
  )
}

export default Dashboard