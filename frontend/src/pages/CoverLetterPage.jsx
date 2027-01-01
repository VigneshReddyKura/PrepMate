import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { requestJSON } from '../api'
import { formatSavedDateTime } from '../dates'
import { useSavedRole } from '../useSavedRole'
import { coverDraftKey, readCoverDraft, workingDraft, sameDraft, coverLetterText, sourceStatus, coverFilename } from '../coverLetters'

const button = 'rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50'
const primary = 'rounded-xl bg-indigo-600 text-white px-4 py-2.5 text-sm font-medium hover:bg-indigo-700 disabled:opacity-50'
const field = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'
const send = (path, body, method = 'POST') => requestJSON(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const blankForm = () => ({ letter_id: crypto.randomUUID(), resume_id: '', target_role: '', company_name: '', job_description: '', company_interest: '', tone: 'natural', length: 'standard' })

export default function CoverLetterPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('letter')
  const setupKey = coverDraftKey(localStorage.getItem('access_token') || '', 'application-form')
  const [form, setForm] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(setupKey)); return saved?.letter_id && typeof saved.company_name === 'string' ? saved : blankForm() } catch { return blankForm() }
  })
  const fillRole = useCallback(update => setForm(current => {
    const target_role = update(current.target_role || '')
    return target_role === current.target_role ? current : { ...current, target_role }
  }), [])
  useSavedRole(fillRole, !selected)
  const [resumes, setResumes] = useState([])
  const [history, setHistory] = useState([])
  const [row, setRow] = useState(null)
  const [working, setWorking] = useState(null)
  const [checks, setChecks] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [localRecoveryAvailable, setLocalRecoveryAvailable] = useState(true)
  const [conflict, setConflict] = useState(false)
  const [structuralRecovery, setStructuralRecovery] = useState(null)
  const [reload, setReload] = useState(0)
  const epoch = useRef(0)
  const lock = useRef(false)
  const rowRef = useRef(null)
  const workRef = useRef(null)
  const dirty = !!row && !!working && !sameDraft(workingDraft(row), working)
  const doc = row?.document
  const keyFor = id => coverDraftKey(localStorage.getItem('access_token') || '', id)

  function install(data, keepLocal = false) {
    rowRef.current = data.letter
    setRow(data.letter); setChecks(data.checks)
    if (!keepLocal) {
      const next = workingDraft(data.letter)
      workRef.current = next; setWorking(next); setConflict(false); setStructuralRecovery(null)
      try { const key = keyFor(data.letter.id); if (key) localStorage.removeItem(key) } catch { /* Optional local recovery. */ }
    }
  }

  useEffect(() => {
    const current = ++epoch.current
    lock.current = false
    Promise.resolve().then(async () => {
      if (current !== epoch.current) return
      setLoading(true); setError(''); setNotice(''); setBusy(''); setConflict(false); setStructuralRecovery(null); setRow(null); setWorking(null)
      rowRef.current = null; workRef.current = null
      try {
        if (selected) {
          const data = await requestJSON(`/cover-letters/${selected}`)
          if (current !== epoch.current) return
          const key = coverDraftKey(localStorage.getItem('access_token') || '', selected)
          const local = key ? readCoverDraft(localStorage, key) : null
          const base = workingDraft(data.letter)
          rowRef.current = data.letter; setRow(data.letter); setChecks(data.checks)
          const valid = local && local.working.paragraphs.map(p => p.id).join() === base.paragraphs.map(p => p.id).join()
          if (valid && !sameDraft(local.working, base)) {
            const restored = { ...base, ...local.working }
            workRef.current = restored; setWorking(restored)
            setConflict(local.base_version !== data.letter.version)
            setNotice('Recovered your local draft. Save it to sync across devices.')
          } else {
            workRef.current = base; setWorking(base)
            if (key && local && valid) { try { localStorage.removeItem(key) } catch { /* Optional storage. */ } }
            if (local && !valid) {
              setStructuralRecovery(local.working); setConflict(true)
              setNotice('An older local draft has a different paragraph structure. It is kept on this device; download it below before replacing it.')
            }
          }
        } else {
          const result = await Promise.all([requestJSON('/resumes'), requestJSON('/cover-letters')])
          if (current !== epoch.current) return
          setResumes(result[0].resumes); setHistory(result[1].letters)
        }
      } catch (failure) { if (current === epoch.current) setError(failure.message) }
      finally { if (current === epoch.current) setLoading(false) }
    })
    return () => { epoch.current += 1 }
  }, [selected, reload])

  function changeForm(name, value) {
    const next = { ...form, [name]: value, letter_id: crypto.randomUUID() }
    setForm(next)
    try { if (setupKey) localStorage.setItem(setupKey, JSON.stringify(next)) } catch { /* Form remains editable. */ }
  }
  function edit(next) {
    workRef.current = next; setWorking(next); setNotice('')
    try {
      const key = keyFor(row.id)
      if (!key) throw new Error('No scoped storage key')
      localStorage.setItem(key, JSON.stringify({ base_version: row.version, working: next }))
      setLocalRecoveryAvailable(true)
    } catch { setLocalRecoveryAvailable(false); setNotice('Local recovery is unavailable. Save your draft before leaving.') }
  }
  function mutation() { return { request_id: crypto.randomUUID(), expected_version: rowRef.current.version } }
  async function saveCurrent(current) {
    if (!rowRef.current || sameDraft(workingDraft(rowRef.current), workRef.current)) return
    const data = await send(`/cover-letters/${selected}`, { ...mutation(), ...workRef.current,
      checkpoint: workRef.current.paragraphs.length ? 'Saved draft' : null }, 'PATCH')
    if (epoch.current === current) install(data)
  }
  async function run(label, action, saveFirst = true) {
    if (lock.current || conflict) return
    lock.current = true; const current = epoch.current
    setBusy(label); setError(''); setNotice('')
    try {
      if (saveFirst) await saveCurrent(current)
      if (epoch.current !== current) return
      const data = await action()
      if (epoch.current === current && data?.letter) install(data)
    } catch (failure) {
      if (epoch.current !== current) return
      setError(failure.message)
      if (selected) {
        const localDirty = rowRef.current && workRef.current && !sameDraft(workingDraft(rowRef.current), workRef.current)
        try {
          const saved = await requestJSON(`/cover-letters/${selected}`)
          if (epoch.current !== current) return
          const matches = workRef.current && sameDraft(workingDraft(saved.letter), workRef.current)
          const differentStructure = localDirty && workRef.current.paragraphs.map(p => p.id).join() !== saved.letter.document.paragraphs.map(p => p.id).join()
          const recovered = workRef.current
          install(saved, localDirty && !matches)
          if (differentStructure) {
            const next = workingDraft(saved.letter)
            workRef.current = next; setWorking(next); setStructuralRecovery(recovered)
          }
          if (localDirty && !matches) setConflict(true)
          else if (matches && localDirty) { setError(''); setNotice('Your draft was saved; the response was interrupted.') }
        } catch { /* Keep local draft and explicit retry controls. */ }
      }
    } finally { if (epoch.current === current) { lock.current = false; setBusy('') } }
  }
  async function create(event) {
    event.preventDefault()
    if (lock.current) return
    lock.current = true; const current = epoch.current; setBusy('Creating application…'); setError('')
    try {
      const data = await send('/cover-letters', form)
      if (current === epoch.current) { try { if (setupKey) localStorage.removeItem(setupKey) } catch { /* Optional storage. */ } setParams({ letter: data.letter.id }) }
    } catch (failure) {
      if (current !== epoch.current) return
      try {
        const saved = await requestJSON(`/cover-letters/${form.letter_id}`)
        if (current === epoch.current) setParams({ letter: saved.letter.id })
      } catch { if (current === epoch.current) setError(`${failure.message} Refresh saved applications before creating another if the response was interrupted.`) }
    } finally { if (current === epoch.current) { lock.current = false; setBusy('') } }
  }
  const ai = (kind, extra = {}) => run(kind === 'mapping' ? 'Matching requirements…' : kind === 'rewrite' ? 'Preparing a suggestion…' : 'Writing your draft…',
    () => send(`/cover-letters/${selected}/ai`, { ...mutation(), kind, ...extra }))
  async function copy() {
    try { await navigator.clipboard.writeText(coverLetterText({ ...doc, signer_name: working.signer_name }, working.paragraphs)); setNotice('Letter copied.'); setError('') }
    catch { setError('Copy was blocked. Download the letter or select the text instead.') }
  }
  function download(text = coverLetterText({ ...doc, signer_name: working.signer_name }, working.paragraphs), name = coverFilename(doc)) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = name; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function downloadLocal() {
    const recovered = structuralRecovery || readCoverDraft(localStorage, keyFor(selected))?.working
    if (recovered) download(recovered.paragraphs.map(p => p.text).join('\n\n'), 'recovered-cover-letter-draft.txt')
  }

  return <Layout><div className="max-w-5xl space-y-6">
    <header className="flex flex-wrap justify-between items-start gap-3"><div><h1 className="text-2xl font-bold">Cover letters</h1><p className="mt-1 text-sm text-gray-500">Make your case with real evidence and your own reasons for applying.</p></div>
      {selected && <button className={button} disabled={!!busy} onClick={() => setParams({})}>All applications</button>}</header>
    {error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">{error} <button className="underline ml-2" disabled={!!busy} onClick={() => setReload(n => n + 1)}>Reload saved work</button></div>}
    {notice && <p role="status" className="text-sm text-indigo-700">{notice}{notice.includes('different paragraph structure') && <button className="ml-2 underline" onClick={downloadLocal}>Download recovered draft</button>}</p>}
    {busy && <p role="status" className="text-sm text-indigo-700">{busy}</p>}
    {loading ? <p role="status">Loading your cover letter workspace…</p> : !selected ? <>
      <form onSubmit={create} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4 max-w-3xl">
        <h2 className="font-semibold">Start an application</h2>
        <div><label htmlFor="letter-resume" className="block mb-2 text-sm font-medium">Resume to use</label><select id="letter-resume" required className={field} value={form.resume_id} disabled={!!busy} onChange={event => changeForm('resume_id', event.target.value)}><option value="">Choose a saved resume</option>
          {resumes.map(resume => <option key={resume.id} value={resume.id}>{resume.parsed_data?.name || 'Resume'} · {formatSavedDateTime(resume.uploaded_at) || 'Date unavailable'}</option>)}</select>
          {!resumes.length && <p className="mt-2 text-sm"><Link to="/resume" className="text-indigo-700 underline">Upload or build a resume</Link> first.</p>}</div>
        <div className="grid sm:grid-cols-2 gap-4">{[['target_role', 'Target role', 'Backend Developer'], ['company_name', 'Company name', 'Example Company']].map(([name, title, placeholder]) => <div key={name}><label htmlFor={`letter-${name}`} className="block mb-2 text-sm font-medium">{title}</label><input id={`letter-${name}`} required maxLength={200} className={field} disabled={!!busy} value={form[name]} placeholder={placeholder} onChange={event => changeForm(name, event.target.value)} /></div>)}</div>
        <div><label htmlFor="letter-jd" className="block mb-2 text-sm font-medium">Job description <span className="font-normal text-gray-500">(optional)</span></label><textarea id="letter-jd" rows={5} maxLength={15000} className={field} disabled={!!busy} value={form.job_description} onChange={event => changeForm('job_description', event.target.value)} placeholder="Paste the job description to connect its requirements to your experience." /></div>
        <div><label htmlFor="letter-interest" className="block mb-2 text-sm font-medium">Why does this company interest you? <span className="font-normal text-gray-500">(optional)</span></label><textarea id="letter-interest" rows={3} maxLength={2000} className={field} disabled={!!busy} value={form.company_interest} onChange={event => changeForm('company_interest', event.target.value)} placeholder="For example: I use your product and want to help make it easier for small teams to collaborate." /><p className="mt-2 text-xs text-gray-500">Use your own reasons. We won’t invent company research or personal experience.</p></div>
        <details><summary className="cursor-pointer text-sm">Tone and length</summary><div className="grid sm:grid-cols-2 gap-4 mt-3"><div><label htmlFor="letter-tone" className="block text-sm mb-2">Tone</label><select id="letter-tone" className={field} disabled={!!busy} value={form.tone} onChange={event => changeForm('tone', event.target.value)}><option value="natural">Natural and professional</option><option value="professional">Formal and professional</option></select></div><div><label htmlFor="letter-length" className="block text-sm mb-2">Length</label><select id="letter-length" className={field} disabled={!!busy} value={form.length} onChange={event => changeForm('length', event.target.value)}><option value="standard">Standard · 250–300 words</option><option value="short">Short · 150–220 words</option></select></div></div></details>
        <button className={primary} disabled={!!busy || !resumes.length}>Create application</button>
      </form>
      <section className="rounded-xl border border-gray-200 bg-white p-5"><div className="flex justify-between gap-3"><h2 className="font-semibold">Saved applications</h2><button className="text-sm text-indigo-700 underline" onClick={() => setReload(n => n + 1)}>Refresh</button></div>
        {!history.length ? <p className="mt-3 text-sm text-gray-500">Your saved letters and versions will appear here.</p> : <ul className="divide-y divide-gray-100 mt-3">{history.map(item => <li key={item.id}><button className="w-full py-4 text-left flex flex-wrap justify-between gap-2 hover:text-indigo-700" onClick={() => setParams({ letter: item.id })}><span><span className="block font-medium">{item.company_name} · {item.target_role}</span><span className="mt-1 block text-xs text-gray-500">{formatSavedDateTime(item.updated_at) || 'Date unavailable'}</span></span><span className="text-sm">{item.has_draft ? 'Open letter →' : 'Continue setup →'}</span></button></li>)}</ul>}
        {history.length === 50 && <p className="text-xs text-gray-500">Showing your latest 50 applications.</p>}
      </section>
    </> : row && working && <>
      <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-2"><h2 className="text-lg font-semibold">{doc.inputs.company_name} · {doc.inputs.target_role}</h2><p className="text-xs text-gray-500">Resume: {doc.resume_name || 'Saved resume'} · {formatSavedDateTime(doc.resume_saved_at) || 'Date unavailable'}</p>
        <details><summary className="text-sm cursor-pointer text-indigo-700">Application details and personalization</summary><div className="mt-3 space-y-3 text-sm"><p className="whitespace-pre-wrap break-words">{doc.inputs.job_description || 'No job description supplied; requirement coverage cannot be checked.'}</p><p className="whitespace-pre-wrap break-words"><strong>Your company interest: </strong>{doc.inputs.company_interest || 'Not supplied. Add your motivation when editing the letter.'}</p><p className="text-xs text-gray-500">This application keeps its original resume and details. Start a new application to use different details.</p></div></details>
      </section>
      {conflict && <section role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3"><p className="text-sm">{structuralRecovery ? 'Your local draft has a different paragraph structure. Download it before continuing with the saved letter; continuing clears the local recovery copy.' : 'The saved letter changed while you had local edits. Your local draft is kept. Choose which draft to continue with.'}</p><div className="flex flex-wrap gap-3">{!structuralRecovery && <button className={button} onClick={() => setConflict(false)}>Keep editing my local draft</button>}<button className={button} onClick={() => install({ letter: row, checks })}>{structuralRecovery ? 'Continue with saved letter' : 'Use saved version'}</button><button className={button} onClick={downloadLocal}>Download local draft</button></div><details><summary className="cursor-pointer text-sm">Compare the saved draft</summary><p className="mt-2 text-sm whitespace-pre-wrap break-words">{coverLetterText(doc)}</p></details></section>}
      {doc.pending && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"><p className="text-sm">An AI action is saved and awaiting completion. Retry it safely, or cancel it to continue editing.</p><div className="flex flex-wrap gap-3"><button className={button} disabled={!!busy} onClick={() => run('Retrying saved action…', () => send(`/cover-letters/${selected}/ai`, doc.pending.request), false)}>Retry saved action</button><button className={button} disabled={!!busy} onClick={() => run('Cancelling action…', () => send(`/cover-letters/${selected}/cancel-ai`, mutation()), false)}>Cancel pending action</button></div></section>}
      <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"><h2 className="font-semibold">Connect the job to your experience</h2>
        <details open={!doc.paragraphs.length}><summary className="cursor-pointer text-sm text-indigo-700">Review requirements and choose examples</summary><div className="mt-4 space-y-4">
        {!doc.mapping_ready ? <><p className="text-sm text-gray-500">Find requirements supported by this resume and see where evidence is missing.</p><button className={primary} disabled={!!busy || !!doc.pending || conflict} onClick={() => ai('mapping')}>Match job requirements</button></> : doc.mapping.length ? <div className="space-y-3">{doc.mapping.map(requirement => <div key={requirement.id} className="rounded-lg border border-gray-200 p-4 text-sm space-y-2"><p className="font-medium">{requirement.requirement_quote}</p><p className="text-gray-600">{requirement.explanation}</p>{requirement.evidence_ids.length ? <ul className="list-disc pl-5 text-gray-600">{requirement.evidence_ids.map(id => <li key={id}>{doc.facts.find(fact => fact.id === id)?.text}</li>)}</ul> : <p className="text-amber-800">No supporting evidence in the saved resume details. We won’t claim you meet this requirement.</p>}</div>)}</div> : <p className="text-sm text-gray-500">No job description supplied. Choose the resume examples you want to highlight; job requirement coverage is unavailable.</p>}
        <details open={!doc.paragraphs.length}><summary className="cursor-pointer text-sm font-medium">Choose your strongest examples · {working.selected_ids.length} selected</summary><div className="mt-3 space-y-2">{doc.facts.map(fact => <label key={fact.id} className="flex gap-3 rounded-lg p-3 hover:bg-gray-50 text-sm"><input type="checkbox" className="mt-1 accent-indigo-600" disabled={!!busy || !!doc.pending || conflict} checked={working.selected_ids.includes(fact.id)} onChange={event => edit({ ...working, selected_ids: event.target.checked ? [...working.selected_ids, fact.id] : working.selected_ids.filter(id => id !== fact.id) })} /><span className="min-w-0 break-words"><span className="text-xs font-medium text-gray-500 block mb-1">{fact.kind}</span>{' '}{fact.text}</span></label>)}</div></details>
        </div></details>
        <button className={primary} disabled={!!busy || !!doc.pending || conflict || !doc.mapping_ready || !working.selected_ids.length} onClick={() => ai('generate')}>{doc.paragraphs.length ? 'Suggest a new draft' : 'Generate letter'}</button><p className="text-xs text-gray-500">Selected examples guide generation. New suggestions never replace an existing draft until you apply them.</p>
      </section>
      {doc.paragraphs.length > 0 && <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap justify-between items-start gap-3"><div><h2 className="font-semibold">Your letter</h2><p role="status" className="text-xs text-gray-500 mt-1">{dirty ? `Unsaved changes · ${localRecoveryAvailable ? 'kept on this device' : 'save before leaving'}` : 'Saved'} · {coverLetterText({ ...doc, signer_name: working.signer_name }, working.paragraphs).split(/\s+/).filter(Boolean).length} words</p></div><div className="flex flex-wrap gap-2"><button className={button} disabled={!!busy || !!doc.pending || conflict || !dirty} onClick={() => run('Saving draft…', async () => { await saveCurrent(epoch.current); setNotice('Draft saved.'); return null })}>Save draft</button><button className={button} onClick={copy}>Copy letter</button><button className={button} onClick={() => download()}>Download letter</button></div></div>
        <p className="text-sm text-gray-600">Dear Hiring Manager,</p>
        {doc.paragraphs.map((paragraph, index) => <article key={paragraph.id} className="space-y-3 border-b border-gray-100 pb-5" aria-label={`Paragraph ${index + 1} editor`}><label htmlFor={`letter-${paragraph.id}`} className="block text-xs font-medium text-gray-500">Paragraph {index + 1}</label><textarea id={`letter-${paragraph.id}`} rows={5} maxLength={6000} className={`${field} leading-relaxed resize-y`} value={working.paragraphs.find(p => p.id === paragraph.id)?.text || ''} disabled={!!busy || !!doc.pending || conflict} onChange={event => edit({ ...working, paragraphs: working.paragraphs.map(p => p.id === paragraph.id ? { ...p, text: event.target.value } : p) })} />
          <p className={`text-xs ${sourceStatus(paragraph, working.paragraphs[index].text).startsWith('Edited') ? 'text-amber-800' : 'text-gray-500'}`}>{sourceStatus(paragraph, working.paragraphs[index].text)}</p>
          <details><summary className="cursor-pointer text-xs text-indigo-700">Why this paragraph belongs</summary><div className="mt-3 text-sm space-y-2"><p>{paragraph.purpose}</p>{paragraph.requirement_ids.map(id => <p key={id}><strong>Job requirement: </strong>{doc.mapping.find(r => r.id === id)?.requirement_quote}</p>)}{paragraph.evidence_ids.map(id => <p key={id}><strong>Resume evidence: </strong>{doc.facts.find(f => f.id === id)?.text}</p>)}{paragraph.uses_personalization && <p><strong>Your motivation: </strong>{doc.inputs.company_interest}</p>}<p className="text-xs text-gray-500">Links explain the generated version. After edits, check that the same evidence still supports your words.</p></div></details>
          <div className="flex flex-wrap gap-2">{[['specific_opening', 'Specific opening'], ['shorten', 'Shorten'], ['use_example', 'Use a project example'], ['natural', 'More natural']].filter(([action]) => action !== 'specific_opening' || index === 0).map(([instruction, title]) => <button key={instruction} className={button} disabled={!!busy || !!doc.pending || conflict} onClick={() => ai('rewrite', { paragraph_id: paragraph.id, instruction })}>{title}</button>)}
            {sourceStatus(paragraph, working.paragraphs[index].text).startsWith('Edited') && <button className={button} disabled={!!busy || !!doc.pending || conflict} onClick={() => run('Saving your review…', () => send(`/cover-letters/${selected}`, { ...mutation(), reviewed_ids: [paragraph.id] }, 'PATCH'))}>I checked the supporting facts</button>}
          </div>
        </article>)}
        <div className="max-w-sm space-y-2"><p className="text-sm text-gray-600">Kind regards,</p><label htmlFor="letter-signer" className="block text-xs font-medium text-gray-500">Your name for the signature</label><input id="letter-signer" maxLength={200} className={field} disabled={!!busy || !!doc.pending || conflict} value={working.signer_name || ''} placeholder="Your name" onChange={event => edit({ ...working, signer_name: event.target.value })} /></div>
        <p className="text-xs text-gray-500">Draft edits stay on this device until you save. Save before switching devices. AI suggestions can be wrong; review the supporting facts before using the letter.</p>
      </section>}
      {doc.proposals.filter(p => !p.applied).length > 0 && <section className="rounded-xl border border-indigo-200 bg-white p-5 space-y-4"><h2 className="font-semibold">Suggestions to review</h2>{doc.proposals.filter(p => !p.applied).slice().reverse().map(proposal => <details key={proposal.id} open={proposal.id === doc.proposals.at(-1)?.id} className="border border-gray-200 rounded-lg p-4"><summary className="text-sm cursor-pointer font-medium">{proposal.kind === 'rewrite' ? 'Paragraph suggestion' : 'Alternative letter'} · {formatSavedDateTime(proposal.created_at) || 'Date unavailable'}</summary><div className="grid md:grid-cols-2 gap-4 mt-4"><div className="min-w-0"><h3 className="text-xs font-semibold text-gray-500">CURRENT</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{proposal.kind === 'rewrite' ? working.paragraphs.find(p => p.id === proposal.paragraphs[0].id)?.text : working.paragraphs.map(p => p.text).join('\n\n')}</p></div><div className="min-w-0"><h3 className="text-xs font-semibold text-indigo-700">SUGGESTED</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{proposal.paragraphs.map(p => p.text).join('\n\n')}</p></div></div><button className={`${primary} mt-4`} disabled={!!busy || !!doc.pending || conflict || dirty} onClick={() => run('Applying suggestion…', () => send(`/cover-letters/${selected}/apply`, { ...mutation(), proposal_id: proposal.id }))}>Apply suggestion</button>{dirty && <p className="text-xs mt-2 text-gray-500">Save edits first. Suggestions based on an older draft may need to be regenerated.</p>}</details>)}</section>}
      {doc.paragraphs.length > 0 && checks && <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3"><h2 className="font-semibold">Before you use this letter</h2>{dirty && <p className="text-xs text-amber-800">Save your edits to refresh these checks.</p>}{!dirty && <><ul className="space-y-2 text-sm">
        <li>{checks.company_present ? '✓' : 'Check'} Company name {checks.company_present ? 'is included.' : 'is missing from the letter.'}</li><li>{checks.role_present ? '✓' : 'Check'} Target role {checks.role_present ? 'is included.' : 'is missing from the letter.'}</li>
        <li>{checks.length_ok ? '✓' : 'Check'} Length: {checks.word_count} words · target {checks.target_min}–{checks.target_max}.</li>
        <li>{checks.placeholders.length ? `Replace placeholders: ${checks.placeholders.join(', ')}` : '✓ No bracketed placeholders detected.'}</li>
        <li>{checks.generic_phrases.length ? `Consider replacing generic phrases: ${checks.generic_phrases.join(', ')}` : '✓ No listed filler phrases detected.'}</li>
        <li>{checks.repeated_sentences.length ? 'Review repeated sentences.' : '✓ No repeated long sentences detected.'}</li>
        <li>{checks.needs_review.length ? `${checks.needs_review.length} edited paragraphs need a supporting-facts check.` : '✓ No edited paragraphs awaiting your source review.'}</li>
      </ul>{checks.uncovered_requirement_ids.length > 0 && <div className="text-sm"><p className="font-medium">Requirements not verified in the current draft</p><ul className="list-disc pl-5 mt-2 space-y-1">{checks.uncovered_requirement_ids.map(id => <li key={id}>{doc.mapping.find(r => r.id === id)?.requirement_quote}</li>)}</ul></div>}</>}<p className="text-xs text-gray-500">These checks help with review; they do not verify every claim or predict hiring outcomes. Edited paragraphs are excluded from automatic requirement coverage.</p></section>}
      {doc.versions.length > 0 && <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"><h2 className="font-semibold">Saved versions</h2>{doc.versions.slice().reverse().map(version => <details key={version.id} className="rounded-lg border border-gray-200 p-3"><summary className="cursor-pointer text-sm">{version.label} · {formatSavedDateTime(version.created_at) || 'Date unavailable'}</summary><p className="mt-3 whitespace-pre-wrap break-words text-sm">{version.paragraphs.map(p => p.text).join('\n\n')}</p><button className={`${button} mt-3`} disabled={!!busy || !!doc.pending || conflict} onClick={() => run('Restoring version…', () => send(`/cover-letters/${selected}/restore`, { ...mutation(), version_id: version.id }))}>Restore this version</button></details>)}</section>}
    </>}
  </div></Layout>
}
