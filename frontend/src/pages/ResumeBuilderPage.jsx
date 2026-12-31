import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ResumeComparison from '../components/ResumeComparison'
import Layout from '../components/Layout'
import ResumeDocument from '../components/ResumeDocument'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
import { builderKey, sameContent, newEntry, readBuilderDraft, resumePlainText, downloadText } from '../resumeBuilder'
import '../resumeBuilder.css'

const field = 'w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50'
const send = (path, body, method = 'POST') => requestJSON(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const clone = value => JSON.parse(JSON.stringify(value))
const entryTitle = (section, index) => `${section === 'projects' ? 'Project' : section === 'experience' ? 'Experience' : 'Education'} ${index + 1}`

function Input({ label, value, onChange, multiline = false, max = 250, ...rest }) {
  const id = `resume-${label.replace(/\W+/g, '-').toLowerCase()}`
  return <label htmlFor={id} className="block text-sm text-gray-700">{label}
    {multiline ? <textarea id={id} className={`${field} mt-1`} rows={4} maxLength={max} value={value} onChange={e => onChange(e.target.value)} {...rest} /> :
      <input id={id} className={`${field} mt-1`} maxLength={max} value={value} onChange={e => onChange(e.target.value)} {...rest} />}
  </label>
}

export default function ResumeBuilderPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('draft')
  const from = params.get('from')
  const [history, setHistory] = useState([])
  const [row, setRow] = useState(null)
  const [content, setContent] = useState(null)
  const [checks, setChecks] = useState(null)
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)
  const [localSafe, setLocalSafe] = useState(true)
  const [confirmed, setConfirmed] = useState(false)
  const [revision, setRevision] = useState(0)
  const epoch = useRef(0)
  const lock = useRef(false)
  const createId = useRef(crypto.randomUUID())
  const lastRequest = useRef(null)
  const dirty = !!row && !!content && !sameContent(row.document.content, content)
  const key = id => builderKey(localStorage.getItem('access_token') || '', id)

  function install(data) {
    setRow(data.builder); setContent(clone(data.builder.document.content)); setChecks(data.checks)
    setConfirmed(false); setConflict(false); lastRequest.current = null
    try { localStorage.removeItem(key(data.builder.id)) } catch { /* Optional recovery. */ }
  }
  useEffect(() => {
    const current = ++epoch.current
    lock.current = false
    Promise.resolve().then(async () => {
      setLoading(true); setError(''); setNotice(''); setBusy(''); setRow(null); setContent(null); setConfirmed(false)
      try {
        if (selected) {
          const data = await requestJSON(`/resume-builders/${selected}`)
          if (current !== epoch.current) return
          const local = readBuilderDraft(localStorage, key(selected))
          setRow(data.builder); setChecks(data.checks); setContent(clone(data.builder.document.content)); setConflict(false)
          if (local && !sameContent(local.content, data.builder.document.content)) {
            setContent(local.content); setConfirmed(false)
            setConflict(local.base_version !== data.builder.version)
            setNotice(local.base_version === data.builder.version ? 'Recovered your unfinished edits from this device. Save draft to sync them.' : 'Your local edits and the saved version differ. Download a backup, then choose which version to keep.')
          }
        } else {
          const data = await requestJSON('/resume-builders')
          if (current !== epoch.current) return
          setHistory(data.builders)
        }
      } catch (e) { if (current === epoch.current) setError(e.message) }
      finally { if (current === epoch.current) setLoading(false) }
    })
    return () => { epoch.current = current + 1 }
  }, [selected, revision])

  useEffect(() => {
    const warn = e => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function edit(next) {
    setContent(next); setConfirmed(false); setNotice(''); lastRequest.current = null
    try {
      const draftKey = key(row.id)
      if (!draftKey) throw new Error('No account key')
      localStorage.setItem(draftKey, JSON.stringify({ base_version: row.version, content: next })); setLocalSafe(true)
    } catch { setLocalSafe(false) }
  }
  function change(name, value) { edit({ ...content, [name]: value }) }
  function changeEntry(section, id, name, value) { change(section, content[section].map(e => e.id === id ? { ...e, [name]: value } : e)) }
  function mutation(extra = {}) { return { request_id: crypto.randomUUID(), expected_version: row.version, ...extra } }
  async function action(label, operation) {
    if (lock.current) return
    lock.current = true; setBusy(label); setError(''); setNotice('')
    const current = epoch.current
    try { await operation(current) }
    catch (e) { if (current === epoch.current) setError(e.message) }
    finally { if (current === epoch.current) { lock.current = false; setBusy('') } }
  }
  function create() {
    action('Creating draft', async current => {
      const data = await send('/resume-builders', { builder_id: createId.current, ...(from ? { resume_id: from } : {}) })
      if (current === epoch.current) { createId.current = crypto.randomUUID(); setParams({ draft: data.builder.id }) }
    })
  }
  function save() {
    action('Saving', async current => {
      const signature = JSON.stringify({ content, version: row.version })
      if (lastRequest.current?.signature !== signature) lastRequest.current = { signature, body: mutation({ content }) }
      const data = await send(`/resume-builders/${row.id}`, lastRequest.current.body, 'PATCH')
      if (current === epoch.current) { install(data); setNotice('Draft saved. Your preparation resume has not changed.') }
    })
  }
  function improve(section, entry) {
    action('Improving wording', async current => {
      const data = await send(`/resume-builders/${row.id}/improve`, mutation({ section, entry_id: entry.id }))
      if (current === epoch.current) { install(data); setNotice('Suggestion ready. Compare it with your notes before applying.') }
    })
  }
  function applySuggestion() {
    const s = row.document.suggestion
    changeEntry(s.section, s.entry_id, 'bullets', s.bullets.map(b => b.text).join('\n'))
    setNotice('Suggestion applied to your local draft. Verify the claims, then save.')
  }
  function publish() {
    action('Preparing resume', async current => {
      await send(`/resume-builders/${row.id}/publish`, mutation({ confirmed: true }))
      if (current === epoch.current) setNotice('Resume saved and selected for new preparation. Existing plans and interviews keep their original context.')
    })
  }
  function restore(id) {
    action('Restoring version', async current => {
      const data = await send(`/resume-builders/${row.id}/restore`, mutation({ version_id: id }))
      if (current === epoch.current) { install(data); setNotice('Version restored. Your preparation resume has not changed.') }
    })
  }
  const suggestion = row?.document.suggestion
  const suggestionFresh = suggestion && !dirty && row.document.versions.at(-1)?.content && sameContent(content, row.document.versions.at(-1).content)
  // A suggestion belongs to a particular content snapshot; the server supplies its source content hash.
  const suggestionMatches = suggestionFresh && suggestion.content_snapshot && sameContent(content, suggestion.content_snapshot)

  return <><Layout><div className="resume-builder-screen max-w-7xl mx-auto">
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div><Link to="/resume" className="text-sm text-indigo-600">← Your resumes</Link><h1 className="text-2xl font-bold mt-2">Build your resume</h1><p className="text-sm text-gray-500 mt-1">Your facts, clearly written. Save your progress and review every claim.</p></div>
      {selected && <Link to="/resume/build" className={button}>All drafts</Link>}
    </div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 p-4 mb-4">{error} <button className="underline" disabled={!!busy} onClick={() => setRevision(r => r + 1)}>Reload saved data</button></p>}
    {notice && <p role="status" className="rounded-xl bg-indigo-50 text-indigo-800 p-4 mb-4 text-sm">{notice}</p>}
    {loading ? <p role="status">Loading your drafts…</p> : !selected ? <section className="rounded-xl border border-gray-200 bg-white p-6 max-w-3xl">
      <h2 className="font-semibold">{from ? 'Make an editable copy' : 'Start with your real experience'}</h2>
      <p className="text-sm text-gray-500 my-3">{from ? 'Your saved resume stays intact. Review imported details and fill in dates, links, and contributions.' : 'Add details section by section. Experience is optional; personal and college projects count.'}</p>
      <button className={primary} disabled={!!busy} onClick={create}>{busy || (from ? 'Create editable copy' : 'Create new draft')}</button>
      {history.length > 0 && <div className="mt-6 border-t pt-4"><h2 className="font-semibold mb-3">Continue a saved draft</h2><ul className="divide-y">{history.map(d => <li key={d.id}><Link className="block py-3 text-sm" to={`/resume/build?draft=${d.id}`}><span className="font-medium text-indigo-700">{d.title || 'Untitled resume'}</span><span className="block text-gray-500 mt-1">{d.target_role} · {formatSavedDateTime(d.updated_at)}</span></Link></li>)}</ul></div>}
    </section> : row && content && <>
      <div className="rounded-xl border border-gray-200 bg-white p-4 mb-5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10 shadow-sm">
        <div className="text-sm"><strong>{dirty ? 'Unsaved edits' : 'Saved draft'}</strong>{busy && <p role="status" className="text-indigo-700 mt-1">{busy}…</p>}<p className="text-gray-500 mt-1">{dirty ? localSafe ? 'Stored on this device. Save draft to sync.' : 'Device recovery is unavailable. Save before leaving.' : formatSavedDateTime(row.updated_at)}</p></div>
        <div className="flex flex-wrap gap-2"><button className={primary} disabled={!!busy || !dirty || conflict} onClick={save}>{busy === 'Saving' ? 'Saving…' : 'Save draft'}</button>
          <button aria-label="Download text" className={button} disabled={!!busy} onClick={() => downloadText(resumePlainText(content), 'resume.txt')}><span className="resume-wide-label">Download text</span><span className="resume-short-label">Text</span></button>
          <button aria-label="Print / Save as PDF" className={button} disabled={!!busy} onClick={() => window.print()}><span className="resume-wide-label">Print / Save as PDF</span><span className="resume-short-label">Print / PDF</span></button></div>
      </div>
      {conflict && <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 text-sm"><p>Your local draft was based on an older version. Compare it before replacing saved work.</p><div className="flex flex-wrap gap-2 mt-3">
        <button className={button} onClick={() => downloadText(JSON.stringify(content, null, 2), 'resume-recovery.json', 'application/json')}>Download local backup</button>
        <button className={button} onClick={() => { setConflict(false); setNotice('Local edits kept. Save draft to replace the current saved version.') }}>Keep my local edits</button>
        <button className={button} onClick={() => install({ builder: row, checks })}>Use saved version</button>
      </div></div>}
      {row.version === 0 && row.document.import_shortened && <p role="status" className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 text-sm">Some long details did not fit and were shortened in this copy. Your original resume is unchanged. Check each section before saving.</p>}
      <nav aria-label="Builder sections" className="flex flex-wrap gap-4 text-sm text-indigo-700 mb-4"><a href="#resume-details">Edit details</a>{suggestion && <a href="#resume-suggestions">AI suggestions</a>}<a href="#resume-preview">Preview</a><a href="#resume-review">Review and use</a></nav>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-5 min-w-0"><fieldset disabled={!!busy} className="space-y-5 min-w-0">
          <section id="resume-details" className="rounded-xl border border-gray-200 bg-white p-5 space-y-4 scroll-mt-32"><h2 className="font-semibold">1. Role and contact</h2>
            <Input label="Draft name" value={content.title} onChange={v => change('title', v)} max={150} />
            <Input label="Target role" value={content.target_role} onChange={v => change('target_role', v)} max={200} placeholder="e.g. Backend Developer" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{['name', 'email', 'phone', 'location', 'linkedin', 'github', 'portfolio'].map(k => <Input key={k} label={k === 'name' ? 'Full name' : k === 'email' ? 'Email' : k === 'linkedin' ? 'LinkedIn URL' : k === 'github' ? 'GitHub URL' : k === 'portfolio' ? 'Portfolio URL' : k === 'phone' ? 'Phone' : 'Location'} max={['linkedin', 'github', 'portfolio'].includes(k) ? 500 : k === 'name' || k === 'location' ? 200 : k === 'phone' ? 80 : 250} value={content.contact[k]} onChange={v => change('contact', { ...content.contact, [k]: v })} />)}</div>
          </section>
          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"><h2 className="font-semibold">2. Profile and skills</h2><Input label="Profile summary (optional)" multiline max={2000} value={content.summary} onChange={v => change('summary', v)} placeholder="A short, factual introduction. Leave blank if it adds no useful detail." /><Input label="Skills (separate with commas)" multiline max={2000} value={content.skills} onChange={v => change('skills', v)} /></section>
          {['projects', 'experience', 'education'].map((section, i) => <section key={section} className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
            <h2 className="font-semibold">{i + 3}. {section === 'projects' ? 'Projects' : section === 'experience' ? 'Experience (optional)' : 'Education'}</h2>
            {content[section].map((entry, index) => <div key={entry.id} className="border border-gray-200 rounded-lg p-4 space-y-3">
              <div className="flex justify-between gap-2"><h3 className="text-sm font-semibold">{section === 'education' ? 'Education' : section === 'projects' ? 'Project' : 'Experience'} {index + 1}</h3><button className="text-sm text-red-600" onClick={() => change(section, content[section].filter(e => e.id !== entry.id))}>Remove {entryTitle(section, index).toLowerCase()}</button></div>
              {['title', ...(section === 'projects' ? [] : ['organization']), 'dates', ...(section === 'education' ? [] : ['technology', 'link'])].map(k => <Input key={k} label={`${entryTitle(section, index)}: ${k === 'title' ? section === 'education' ? 'Qualification' : section === 'experience' ? 'Role' : 'Title' : k === 'organization' ? section === 'education' ? 'Institution' : 'Organization' : k === 'technology' ? 'Technologies' : k === 'dates' ? 'Dates' : 'Link'}`} value={entry[k]} max={k === 'dates' ? 100 : k === 'technology' || k === 'link' ? 500 : 250} onChange={v => changeEntry(section, entry.id, k, v)} />)}
              {section !== 'education' && <><Input label={`${entryTitle(section, index)}: Factual notes (not printed)`} multiline max={5000} value={entry.notes} onChange={v => changeEntry(section, entry.id, 'notes', v)} placeholder="What problem did you solve? What did YOU build? Which tools did you use? How did you test it? Include outcomes only if you measured them." />
                <button className={button} disabled={dirty || conflict || entry.notes.trim().length < 30} onClick={() => improve(section, entry)}>Suggest better bullets</button><p className="text-xs text-gray-500">Save your notes first. AI suggestions use this entry's facts; review their meaning before accepting.</p></>}
              <Input label={`${entryTitle(section, index)}: ${section === 'education' ? 'Additional details (optional)' : 'Bullet points (one per line)'}`} multiline max={5000} value={entry.bullets} onChange={v => changeEntry(section, entry.id, 'bullets', v)} />
            </div>)}
            <button className={button} disabled={content[section].length >= 10} onClick={() => change(section, [...content[section], newEntry()])}>Add {section === 'projects' ? 'project' : section === 'experience' ? 'experience' : 'education'}</button>
          </section>)}
        </fieldset>
        {suggestion && <section id="resume-suggestions" className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 space-y-3 scroll-mt-36"><h2 className="font-semibold">Suggested wording</h2><p className="text-sm">Check each claim against the quoted notes. Source quotes and number checks cannot prove every claim.</p>
          <div className="rounded-lg bg-white p-4 text-sm"><h3 className="font-semibold mb-2">Current wording when requested</h3><p className="whitespace-pre-line">{suggestion.content_snapshot?.[suggestion.section]?.find(e => e.id === suggestion.entry_id)?.bullets || 'No bullets yet.'}</p></div>
          {suggestion.bullets.map((b, i) => <div key={i} className="rounded-lg bg-white p-4 text-sm space-y-2"><p className="font-medium">{b.text}</p><div className="text-gray-600">Your notes: {(b.evidence_quotes || [b.evidence_quote]).map((quote, q) => <p key={q}>“{quote}”</p>)}</div><p className="text-gray-600">Why: {b.reason}</p></div>)}
          {suggestion.follow_up && <p className="text-sm font-medium">Add more detail: {suggestion.follow_up}</p>}
          <button className={primary} disabled={!!busy || !suggestionMatches} onClick={applySuggestion}>Apply suggested bullets</button>{!suggestionMatches && <p className="text-xs">This suggestion belongs to a different draft state or has already been applied. Save and request a fresh suggestion.</p>}
        </section>}
        <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3"><h2 className="font-semibold">Saved versions</h2><p className="text-xs text-gray-500">The latest 30 saved versions are kept. Restoring changes this draft only.</p><ResumeComparison rows={[...row.document.versions].reverse()}/>{[...row.document.versions].reverse().map(v => <div key={v.id} className="flex justify-between items-center gap-3 text-sm"><span>{v.label}<span className="block text-xs text-gray-500">{formatSavedDateTime(v.created_at)}</span></span><button className={button} disabled={!!busy || dirty || conflict} onClick={() => restore(v.id)}>Restore</button></div>)}</section>
        </div>
        <div className="min-w-0 space-y-5 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto"><section id="resume-preview" className="rounded-xl border border-gray-200 bg-white p-5 scroll-mt-36"><h2 className="font-semibold mb-2">Live preview</h2><p className="text-xs text-gray-500 mb-4">Private notes stay in the editor. Check page breaks in the print dialog.</p><ResumeDocument content={content} /></section>
          <section id="resume-review" className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 scroll-mt-36"><h2 className="font-semibold">6. Review and use</h2>
            {dirty ? <p className="text-sm text-amber-700">Save your edits to update the checklist and use this version for preparation.</p> : <><ul className="text-sm space-y-2">{checks.required.map((s, i) => <li key={i} className="text-red-700">{s}</li>)}{checks.suggestions.map((s, i) => <li key={i} className="text-amber-800">{s}</li>)}</ul>{checks.ready && <p className="text-sm text-emerald-700">Required details are complete. Review accuracy before continuing.</p>}</>}
            <label className="flex gap-2 text-sm items-start"><input className="mt-1" type="checkbox" disabled={dirty || !!busy || conflict} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I reviewed the dates, links, contributions, and claims. They accurately represent my work.</label>
            <button className={primary} disabled={!!busy || dirty || conflict || !checks.ready || !confirmed} onClick={publish}>Use for preparation</button><p className="text-xs text-gray-500">Saves a usable resume and selects it for new roadmaps, pitches, job matching, and interviews. Draft edits stay separate until you choose this again. Cover letters let you choose their resume separately.</p>
          </section>
        </div>
      </div>
    </>}
  </div></Layout>{content && <div className="resume-print-only"><ResumeDocument content={content} /></div>}</>
}
