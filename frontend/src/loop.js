const DAY = 86400000
const inLoop = new Set(['active', 'draft', 'ongoing', 'quiz', 'mock', 'interview_completed', 'answer_retried'])

// One repeating loop: practise daily, interview weekly, then fix what was weak.
// Steps are ticked only from saved work. Everything else is an optional extra.
export function practiceLoop(data, now, draft, plan) {
  const core = data.practice
  const today = value => new Date(value).toDateString() === now.toDateString()
  const recent = (value, days) => { const age = now - new Date(value); return age >= 0 && age < days * DAY }
  const doneToday = kind => (data.recent_activity || []).some(x => x.kind === kind && today(x.occurred_at))
  const sets = (core?.history || []).filter(row => today(row.completed_at)).length
  const mocks = (core?.mocks || []).filter(row => row.answered > 0 && today(row.completed)).length
  const work = data.continue_work || []
  const interviews = data.interviews || []
  const urgent = plan.days != null && plan.days >= 0 && plan.days <= 2

  const count = core?.learning.recommended.length ?? 5
  const practice = { kind: 'quiz', label: 'Practise', done: !draft && sets + mocks > 0 }
  if (draft) Object.assign(practice, { title: 'Continue your quiz', to: '/core?resume=1', started: true,
    cost: Math.max(1, draft.choices.filter(c => c === null).length), questions: draft.choices.filter(c => c === null).length, reason: 'Your answers are saved on this device.', cta: 'Resume quiz' })
  else if (practice.done) Object.assign(practice, { title: 'Daily practice', to: '/core?tab=history', cost: 0, reason: 'Done today · Review your answers' })
  else if (count) Object.assign(practice, { title: core?.learning.seen ? 'Personalized practice' : 'Your first practice set', to: '/core?daily=1',
    cost: count, questions: count, reason: core?.learning.reason || 'Build your starting point across topics.', cta: 'Start daily quiz' })
  else Object.assign(practice, { title: 'Choose a practice set', to: '/core', cost: 5, reason: core.learning.reason, cta: 'Choose a topic' })

  // An interview left open weeks ago stays available, but no longer jumps the queue.
  const open = work.find(item => item.kind === 'interview')
  const openNow = !!open && recent(open.saved_at, 2)
  const report = work.find(item => item.kind === 'report' && recent(item.saved_at, 7))
  const finished = interviews.find(item => item.completed && item.has_feedback && (urgent ? today(item.created_at) : recent(item.created_at, 7)))
  const interview = { kind: 'interview', label: 'Interview', cost: 10, done: false }
  if (openNow) Object.assign(interview, { title: 'Continue interview', to: open.to, started: true, reason: 'Return to your saved interview.', cta: 'Open interview' })
  else if (report) Object.assign(interview, { title: 'Finish your interview report', to: report.to, cost: 5, started: true, reason: 'Your answers are saved. Get your feedback.', cta: 'Get feedback' })
  else if (finished || doneToday('interview_completed')) Object.assign(interview, { title: 'Mock interview', cost: 0, done: true,
    to: finished ? '/interview?session=' + finished.id : '/interview', reason: (urgent ? 'Done today' : 'Done this week') + ' · Review your report' })
  else if (open) Object.assign(interview, { title: 'Continue interview', to: open.to, reason: 'Return to your saved interview.', cta: 'Open interview' })
  else Object.assign(interview, { title: 'Three-question interview', to: '/interview?mode=quick&role=' + encodeURIComponent(data.target_role || ''),
    reason: 'Answer out loud or in writing, then get feedback.', cta: 'Start interview' })

  // Older servers only expose a retry through next_action.
  const answer = data.weak_answer !== undefined ? data.weak_answer : data.next_action?.to.includes('#question-') ? data.next_action : null
  const due = data.core_learning?.due || 0
  const mistake = core?.mistake
  const fix = { kind: 'fix', label: 'Fix weak areas', cost: 5, done: false }
  if (doneToday('answer_retried')) Object.assign(fix, { title: 'Interview answer retried', to: answer?.to || '/progress', cost: 0, done: true, reason: 'Done today' })
  else if (answer) Object.assign(fix, { title: 'Retry a weak interview answer', to: answer.to, reason: answer.description, cta: 'Review and retry' })
  else if ((due || mistake) && sets > 1) Object.assign(fix, { title: 'Extra practice set', to: '/core?tab=plan', cost: 0, done: true, reason: 'Done today' })
  else if (mistake) Object.assign(fix, { title: mistake.status === 'improving' ? 'Check a fixed mistake' : 'Fix a repeated mistake', to: '/core?tab=mistakes&mistake=' + mistake.key,
    reason: mistake.label + (mistake.status === 'improving' ? '. New questions will show whether it lasts.' : '. ' + mistake.slips + ' of ' + mistake.chances + ' recent questions.'), cta: 'Open the fix' })
  else if (due) Object.assign(fix, { title: 'Review ' + due + (due === 1 ? ' question' : ' questions') + ' due', to: '/core?tab=plan',
    reason: 'Missed answers and scheduled reviews.', cta: 'Open reviews' })
  else Object.assign(fix, { title: 'Nothing to fix right now', cost: 0, waiting: true, reason: 'Your next quiz or interview will show what needs work.' })

  const steps = urgent ? [interview, practice, fix] : [practice, interview, fix]
  const counted = steps.filter(step => !step.waiting)
  // Running timers and pilot deadlines cannot wait for the loop.
  const kind = plan.next?.kind
  const deadline = kind === 'active' || kind === 'pilot' || (plan.mission && (kind === 'lab' || kind === 'review')) ? plan.next : null
  const next = deadline || counted.find(step => step.started && !step.done) || counted.find(step => !step.done) || null
  const spent = plan.items.reduce((sum, item) => sum + (item.done ? item.cost : 0), 0)
  const seen = new Set()
  const extras = plan.more.filter(item => {
    if (item === deadline || inLoop.has(item.kind) || seen.has(item.kind)) return false
    seen.add(item.kind)
    return true
  })
  const credit = [...plan.items.filter(item => item.done), ...plan.additional].filter(item => !inLoop.has(item.kind))
  return { steps, next, extras, credit, done: counted.filter(step => step.done).length, total: counted.length,
    beyondBudget: !!next && spent + next.cost > plan.budget }
}
