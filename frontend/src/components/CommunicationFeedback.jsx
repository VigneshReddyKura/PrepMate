import { formatDuration } from '../communication'

const change = value => value > 0 ? `+${value}` : String(value)

export default function CommunicationFeedback({ attempt, onSeek }) {
  const result = attempt.assessment
  if (attempt.status === 'failed') return <div role="alert" className="mt-6 rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">{attempt.error}</div>
  if (!result) return <p role="status" className="mt-6 text-sm text-gray-600">This attempt is still being assessed. Check its status again shortly.</p>
  return <div className="mt-7 space-y-6">
    <section className="rounded-2xl bg-indigo-50 border border-indigo-100 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h3 className="font-semibold text-indigo-950">Communication Practice Score</h3><p className="mt-1 text-xs text-indigo-700">{result.score_label}</p></div>
        <p className="text-4xl font-bold text-indigo-800">{result.score}<span className="text-lg font-medium text-indigo-500">/100</span></p>
      </div>
      <p role="status" className="sr-only">Assessment saved. Your practice score is {result.score} out of 100.</p>
      <p className="mt-4 text-sm leading-relaxed text-gray-700">{result.summary}</p>
      <div className="mt-5 border-t border-indigo-200 pt-4"><h4 className="text-sm font-semibold text-indigo-950">Focus on this next</h4><p className="text-sm text-gray-700 mt-1">{result.next_action}</p></div>
    </section>
    <section><h3 className="font-semibold mb-3">What worked well</h3><ul className="list-disc pl-5 space-y-2 text-sm text-gray-600">{result.strengths.map((text, index) => <li key={index}>{text}</li>)}</ul></section>
    <section aria-labelledby="score-breakdown"><h3 id="score-breakdown" className="font-semibold mb-3">Why you received this score</h3>
      <div className="space-y-3">{result.categories.map(category => <article key={category.key} className="rounded-xl border border-gray-200 p-4">
        <div className="flex items-center justify-between gap-3"><h4 className="font-semibold text-sm">{category.label}</h4><span className="text-sm font-semibold text-indigo-700">{category.points}/{category.maximum}</span></div>
        <progress aria-label={`${category.label} points`} value={category.points} max={category.maximum} className="w-full h-2 mt-3 accent-indigo-600" />
        <p className="mt-3 text-sm leading-relaxed text-gray-600">{category.explanation}</p>
        {category.evidence.map((item, index) => <blockquote key={index} className="border-l-2 border-indigo-200 pl-3 mt-3 text-sm text-gray-700">
          <p>“{item.quote}”</p>{onSeek ? <button onClick={() => onSeek(item.start_seconds)} className="mt-1 text-xs text-indigo-600 underline">Listen around {formatDuration(Math.floor(item.start_seconds))}</button> : <p className="mt-1 text-xs text-gray-400">Around {formatDuration(Math.floor(item.start_seconds))}</p>}
        </blockquote>)}
        <p className="text-sm mt-3"><span className="font-medium">Try next: </span>{category.improvement}</p>
      </article>)}</div>
    </section>
    <section className="rounded-xl bg-stone-50 p-4"><h3 className="font-semibold text-sm">Recording measurements</h3>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-3 text-sm">
        {[[formatDuration(Math.floor(result.metrics.duration_seconds)), 'Recorded time'], [result.metrics.words_per_minute, 'Words per minute'], [result.metrics.long_pauses.length, 'Long quiet intervals'], [result.metrics.transcribed_filler_count, 'Transcribed fillers']].map(([value,label]) => <div key={label}><p className="font-semibold text-lg">{value}</p><p className="text-xs text-gray-500">{label}</p></div>)}
      </div><p className="mt-3 text-xs text-gray-500">Pauses and transcript timestamps are approximate. Noise and transcription errors can affect measurements. Fillers are shown for review and do not reduce your score.</p>
      <details className="mt-3 text-sm"><summary className="cursor-pointer text-indigo-700">How delivery points are calculated</summary><p className="mt-2 text-xs text-gray-600 leading-relaxed">{result.delivery_rules}</p></details>
    </section>
    {result.comparison && <section className="rounded-xl border border-gray-200 p-4">
      <h3 className="font-semibold">Compared with your previous attempt</h3><p className="text-sm text-gray-600 mt-2">{result.comparison.score_before}/100 → {result.comparison.score_after}/100 ({change(result.comparison.score_change)} points)</p>
      <p className="text-sm mt-3"><span className="font-medium">Your previous focus: </span>{result.comparison.previous_focus}</p>
      <table className="w-full text-sm mt-4">
        <caption className="sr-only">Category comparison for the same practice topic</caption>
        <thead><tr className="text-left text-xs text-gray-500"><th scope="col" className="py-2 pr-2">Area</th><th scope="col" className="p-2 text-right">Before</th><th scope="col" className="p-2 text-right">Now</th><th scope="col" className="p-2 text-right">Change</th></tr></thead>
        <tbody>{result.comparison.categories.map(item => <tr className="border-t border-gray-100" key={item.key}><td className="py-2 pr-2">{item.label}</td><td className="p-2 text-right tabular-nums">{item.before}</td><td className="p-2 text-right tabular-nums">{item.after}</td><td className="p-2 text-right tabular-nums">{change(item.change)}</td></tr>)}</tbody>
      </table>
      <p className="mt-3 text-xs text-gray-500 leading-relaxed">{result.comparison.note}</p>
    </section>}
    <details className="rounded-xl border border-gray-200 p-4"><summary className="cursor-pointer font-semibold text-sm">Review your transcript</summary><p className="text-xs text-gray-500 mt-2">Automatically transcribed; check the recording if a word seems wrong. Times are approximate.</p><div className="mt-4 space-y-3">{result.segments.map((segment,index) => <div key={index} className="text-sm leading-relaxed"><span className="text-xs text-indigo-600 mr-2">{formatDuration(Math.floor(segment.start_seconds))}</span>{segment.text}</div>)}</div></details>
  </div>
}
