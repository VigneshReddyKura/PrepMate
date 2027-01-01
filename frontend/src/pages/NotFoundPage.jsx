import {Link} from 'react-router-dom'

export default function NotFoundPage(){
  return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-semibold">We couldn’t find that page</h1>
    <p>The address may be mistyped, or the page may have moved. Your saved work is not affected.</p>
    <div className="flex flex-wrap gap-3"><Link className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white" to="/dashboard">Go to Home</Link>
      <Link className="rounded-xl border border-stone-300 px-5 py-3 font-semibold" to="/practice">Practise without signing in</Link></div>
  </main>
}
