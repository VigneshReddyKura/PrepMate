import { safeLink } from '../resumeBuilder'

export default function ResumeDocument({ content: c }) {
  return <article className="resume-document" aria-label="Resume preview">
    <h1>{c.contact.name || 'Your name'}</h1>
    {c.target_role && <p className="resume-role">{c.target_role}</p>}
    <p className="resume-contact">{[c.contact.email, c.contact.phone, c.contact.location].filter(Boolean).join(' · ')}</p>
    <p className="resume-contact">{['linkedin', 'github', 'portfolio'].filter(k => c.contact[k]).map(k => <span key={k}>{safeLink(c.contact[k]) ? <a href={c.contact[k]} target="_blank" rel="noreferrer">{c.contact[k]}</a> : c.contact[k]}{' '}</span>)}</p>
    {c.summary.trim() && <section><h2>Profile</h2><p>{c.summary}</p></section>}
    {c.skills.trim() && <section><h2>Skills</h2><p>{c.skills}</p></section>}
    {['projects', 'experience', 'education'].map(key => c[key].length > 0 && <section key={key}>
      <h2>{key === 'projects' ? 'Projects' : key === 'experience' ? 'Experience' : 'Education'}</h2>
      {c[key].map(e => <div className="resume-entry" key={e.id}>
        <h3>{e.title || 'Untitled'}{e.organization && ` — ${e.organization}`}</h3>
        {e.dates && <p className="resume-dates">{e.dates}</p>}
        {e.technology && <p>{e.technology}</p>}
        {e.link && <p>{safeLink(e.link) ? <a href={e.link} target="_blank" rel="noreferrer">{e.link}</a> : e.link}</p>}
        {e.bullets.trim() && <ul>{e.bullets.split('\n').filter(s => s.trim()).map((s, i) => <li key={i}>{s.replace(/^[-•]\s*/, '')}</li>)}</ul>}
      </div>)}
    </section>)}
  </article>
}
