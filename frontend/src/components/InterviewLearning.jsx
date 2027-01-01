import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { requestJSON } from '../api'
import { draftKey, readDraft } from '../interview'
import { formatSavedDateTime } from '../dates'

const button = 'rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50'
const rubric = [['relevance', 'Relevance & correctness', 40], ['reasoning', 'Reasoning & depth', 30], ['examples', 'Concrete examples', 20], ['structure', 'Answer structure', 10]]

function Points({ assessment, previous }) {
  return <div className="overflow-x-auto"><table className="w-full text-left text-xs">
    <caption className="sr-only">Answer score breakdown</caption>
    <thead><tr><th className="py-2 pr-3">Criterion</th>{previous && <th className="p-2">Before</th>}<th className="p-2">{previous ? 'Now' : 'Points'}</th><th className="p-2">Out of</th></tr></thead>
    <tbody>{rubric.map(([key, name, max]) => <tr key={key} className="border-t border-gray-100"><th className="py-2 pr-3 font-normal">{name}</th>{previous && <td className="p-2">{previous[key]}</td>}<td className="p-2">{assessment.rubric[key]}</td><td className="p-2">{max}</td></tr>)}</tbody>
  </table></div>
}

function Claims({ items }) {
  return <ul className="space-y-2">{items.map(claim => <li key={claim.kind} className="text-sm"><span className="break-words">You said “{claim.words}”.</span> <strong>{claim.ask}</strong></li>)}</ul>
}

function Review({ review, sessionId, busy, run }) {
  const { hash } = useLocation()
  const article = useRef(null)
  useEffect(() => {
    if (hash === `#question-${review.question_number}`) {
      article.current?.scrollIntoView?.({ block: 'start' })
      article.current?.focus({ preventScroll: true })
    }
  }, [hash, review.question_number])
  const baseKey = draftKey(localStorage.getItem('access_token') || '', sessionId)
  const key = baseKey ? `${baseKey}:retry:${review.question_number}` : null
  const [draft, setDraft] = useState(() => (key ? readDraft(sessionStorage, key) : null) || { text: '', requestId: '' })
  const pending = review.retries?.find(attempt => attempt.status === 'pending')
  const acknowledged = review.retries?.some(attempt => attempt.id === draft.requestId)
  const freshDraft = acknowledged ? { text: '', requestId: '' } : draft
  const [open, setOpen] = useState(() => Boolean(freshDraft.text))
  const field = useRef(null)
  const path = `/interviews/${sessionId}/questions/${review.question_number}`
  function updateDraft(next) {
    setDraft(next)
    if (!key) return
    try { if (next.text) sessionStorage.setItem(key, JSON.stringify(next)); else sessionStorage.removeItem(key) } catch { /* Optional local draft storage. */ }
  }
  async function submit(event) {
    event.preventDefault()
    const body = pending ? { request_id: pending.id, answer: pending.answer } : { request_id: freshDraft.requestId, answer: freshDraft.text.trim() }
    await run(`${path}/retries`, body, 'POST', () => {
      const separateDraft = freshDraft.text && freshDraft.requestId !== body.request_id
      if (!separateDraft) updateDraft({ text: '', requestId: '' })
      setOpen(Boolean(separateDraft))
    })
  }
  const attempts = (review.retries || []).filter(attempt => attempt.status === 'completed')
  return <article ref={article} tabIndex={-1} id={`question-${review.question_number}`} className="rounded-xl border border-gray-200 p-4 sm:p-5 space-y-4" aria-label={`Question ${review.question_number} review`}>
    <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">Question {review.question_number}</h3><p className="font-semibold text-indigo-700">{review.score}/100</p></div>
    <p className="text-sm font-medium whitespace-pre-wrap break-words">{review.question}</p>
    <details><summary className="cursor-pointer text-sm text-indigo-700">Your original answer</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm">{review.answer}</p></details>
    <Points assessment={review} />
    <p className="text-sm leading-relaxed">{review.rubric.explanation}</p>
    <blockquote className="border-l-2 border-indigo-300 pl-3 text-sm text-gray-600"><p className="text-xs mb-1">Evidence from your answer</p>“{review.evidence_quote}”</blockquote>
    <div className="grid sm:grid-cols-2 gap-4">{[['What worked', review.strengths], ['What was missing', review.gaps]].map(([title, notes]) => <div key={title}><h4 className="text-sm font-semibold">{title}</h4><ul className="list-disc pl-5 mt-2 space-y-2 text-sm">{notes.length ? notes.map((note, i) => <li key={i}>{note}</li>) : <li>{title === 'What worked' ? 'No specific strength demonstrated yet.' : 'No major gap identified in this answer.'}</li>}</ul></div>)}</div>
    {review.claims?.length > 0 && <div className="rounded-lg bg-amber-50 p-4 space-y-2 text-amber-950"><h4 className="text-sm font-semibold">Claims that need support</h4>
      <Claims items={review.claims} /><p className="text-xs">An interviewer is likely to ask these. Answer them with a number, a test or your own part in the work. If you did not measure it, say so and explain how you would.</p></div>}
    <details><summary className="cursor-pointer text-sm font-medium">A stronger answer outline</summary><ol className="list-decimal pl-5 mt-3 text-sm space-y-2">{review.improved_outline.map((step, i) => <li key={i}>{step}</li>)}</ol><p className="text-xs text-gray-500 mt-2">Use your own experience and evidence when practising.</p></details>
    <div className="rounded-lg bg-indigo-50 p-4 space-y-2">
      <h4 className="text-sm font-semibold">Practice: {review.practice_task.title}</h4>
      <p className="text-sm">{review.practice_task.instructions}</p>
      <p className="text-xs text-gray-600">Done when: {review.practice_task.success_criteria}</p>
      <div className="flex flex-wrap gap-3 items-center"><button disabled={busy} className={button} onClick={() => run(`${path}/practice`, { selected: !review.practice_task.selected }, 'PATCH')}>
        {review.practice_task.selected ? 'Remove from preparation plan' : 'Add to preparation plan'}</button>
        {review.practice_task.selected && <><Link className="text-sm text-indigo-700 underline" to="/roadmap">View preparation plan</Link><span className="text-xs text-gray-600">{review.practice_task.completed ? 'Completed' : 'Ready to practise'}</span></>}
      </div>
    </div>
    <div className="space-y-3">
      {!pending && <button disabled={busy || (review.retries?.length || 0) >= 10} className={button} onClick={() => { setOpen(value => !value); setTimeout(() => field.current?.focus(), 0) }}>{open ? 'Close retry form' : 'Practise this question'}</button>}
      {(pending || open) && <form onSubmit={submit} className="space-y-3">
        {pending ? <><p className="text-sm text-amber-800">Your retry answer is saved and awaiting assessment. You can safely try again.</p>{freshDraft.text && <p className="text-xs text-gray-500">Your separate unsent draft is kept for your next attempt.</p>}<p className="text-sm whitespace-pre-wrap break-words">{pending.answer}</p></> : <>
          <label htmlFor={`retry-${review.question_number}`} className="block text-sm font-medium">Improved answer for question {review.question_number}</label>
          <textarea id={`retry-${review.question_number}`} ref={field} rows={5} maxLength={15000} required disabled={busy} className="w-full rounded-lg border border-gray-300 p-3 text-sm" value={freshDraft.text}
            onChange={event => updateDraft({ text: event.target.value, requestId: crypto.randomUUID() })} />
        </>}
        <button className={button} disabled={busy || (!pending && !freshDraft.text.trim())}>{busy ? 'Saving and assessing…' : pending ? 'Assess saved retry' : 'Assess improved answer'}</button>
        <p className="text-xs text-gray-500">The same question and rubric are used. Your original interview score stays unchanged. Up to 10 retries per question.</p>
      </form>}
    </div>
    {attempts.length > 0 && <div className="space-y-3"><h4 className="font-semibold text-sm">Your retry progress</h4>{attempts.map((attempt, i) => {
      const result = attempt.assessment
      const comparison = result.comparison
      return <details key={attempt.id} className="rounded-lg border border-gray-200 p-3" open={i === attempts.length - 1}>
        <summary className="cursor-pointer text-sm font-medium">Attempt {i + 1} · {result.score}/100 · {comparison.score_delta > 0 ? '+' : ''}{comparison.score_delta} points {i ? 'since last retry' : 'from original'}</summary>
        <p className="text-xs text-gray-500 mt-2">{formatSavedDateTime(attempt.created_at) || 'Date unavailable'}</p>
        <Points assessment={result} previous={comparison.previous_rubric} />
        <p className="mt-3 text-sm">{result.rubric.explanation}</p>
        <div className="mt-3 grid sm:grid-cols-2 gap-4">{[['Previous answer', comparison.previous_answer, comparison.previous_evidence], ['Retry answer', result.answer, result.evidence_quote]].map(([title, answer, quote]) => <div key={title} className="min-w-0"><h5 className="font-semibold text-xs">{title}</h5><p className="mt-2 text-sm whitespace-pre-wrap break-words">{answer}</p><blockquote className="mt-2 text-xs text-gray-500 border-l-2 pl-2">Evidence: “{quote}”</blockquote></div>)}</div>
        {comparison.previous_claims && <div className="mt-3 rounded-lg bg-stone-50 p-3 space-y-2"><h5 className="text-sm font-semibold">Claims without support · {comparison.previous_claims.length} before, {(result.claims || []).length} now</h5>
          {result.claims?.length ? <Claims items={result.claims} /> : <p className="text-sm">{comparison.previous_claims.length ? 'We found no unsupported claims in this answer.' : 'We found none in either answer.'}</p>}</div>}
        <p className="mt-3 text-sm font-medium">Practise next</p><ul className="list-disc pl-5 mt-2 text-sm space-y-1">{result.gaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul>
        <p className="text-xs text-gray-500 mt-3">Scores can vary between AI assessments. Compare the reasoning and evidence as well as the points.</p>
      </details>
    })}</div>}
  </article>
}

export default function InterviewLearning({ session, onSession }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const epoch = useRef(0)
  useEffect(() => { epoch.current += 1; return () => { epoch.current += 1 } }, [session.id])
  async function run(path, body = {}, method = 'POST', done) {
    if (lock.current) return
    const current = epoch.current
    lock.current = true; setBusy(true); setError('')
    try {
      const data = await requestJSON(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (epoch.current === current) { onSession(data.interview); done?.() }
    } catch (failure) {
      if (epoch.current !== current) return
      setError(failure.message)
      try {
        const data = await requestJSON(`/interviews/${session.id}`)
        if (epoch.current === current) {
          onSession(data.interview)
          const number = Number(path.match(/questions\/(\d+)/)?.[1])
          const review = data.interview.feedback?.reviews?.find(item => item.question_number === number)
          const recovered = path.endsWith('/retries')
            ? review?.retries?.some(attempt => attempt.id === body.request_id && attempt.status === 'completed')
            : path.endsWith('/practice')
              ? review && Object.entries(body).every(([key, value]) => review.practice_task[key] === value)
              : path.endsWith('/answer-reviews') && data.interview.feedback?.reviews?.length
          if (recovered) { setError(''); done?.() }
        }
      } catch { /* Saved state can be reloaded when the connection returns. */ }
    } finally { if (epoch.current === current) { lock.current = false; setBusy(false) } }
  }
  const reviews = session.feedback?.reviews
  return <section className="space-y-4" aria-label="Answer feedback and practice">
    <h2 className="text-lg font-semibold">Learn from each answer</h2>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error} Your saved work is kept. Retry the action or reopen this report.</p>}
    {busy && <p role="status" className="text-sm text-indigo-700">Saving your practice and preparing feedback…</p>}
    {!reviews ? <div className="rounded-lg border border-gray-200 p-4 space-y-3"><p className="text-sm">This older report has overall feedback. Add a breakdown for each answer, suggested tasks, and question retries. The new score uses the displayed rubric; your original report is kept below.</p>
      <button className={button} disabled={busy} onClick={() => run(`/interviews/${session.id}/answer-reviews`)}>{busy ? 'Reviewing answers…' : 'Add answer breakdown'}</button></div>
      : <><p className="text-sm text-gray-500">Each answer is scored out of 100. Your overall score is the rounded average. Practice completion is self-reported; retry scores show performance on the same question.</p>
        {reviews.map(review => <Review key={`${session.id}:${review.question_number}`} review={review} sessionId={session.id} busy={busy} run={run} />)}</>}
    {session.feedback?.original_report && <details className="rounded-lg border border-gray-200 p-4"><summary className="text-sm cursor-pointer">Original report before answer breakdown · {session.feedback.original_report.score}/100</summary><p className="mt-3 text-sm">{session.feedback.original_report.overall_feedback}</p></details>}
  </section>
}
