const day = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

export function dailyPlan(data, now = new Date()) {
  const { settings = {}, target_role: role, resume, next_action: action } = data
  const budget = settings.daily_minutes || 15
  const days = settings.interview_date ? Math.round((Date.parse(settings.interview_date) - day(now)) / 86400000) : null
  const urgent = days != null && days >= 0 && days <= 2
  const target = role || 'your target role'
  const done = new Set((data.recent_activity || []).filter(item => day(new Date(item.occurred_at)) === day(now)).map(item => item.kind))
  const prompt = [
    'Introduce yourself and explain why you want to work in ' + target + '.',
    'Describe a project relevant to ' + target + '. Explain your own contribution and the result.',
    'Describe a mistake you made and what you changed afterwards.',
    'Explain a difficult idea from your work to a nontechnical teammate.',
  ][urgent ? 0 : Math.floor(day(now) / 86400000) % 4]
  const speaking = ['communication_completed', urgent ? 'Rehearse your introduction' : 'Practise speaking for 60 seconds',
    '/communication?topic=' + encodeURIComponent(prompt), 5]
  const interview = ['interview_completed', 'Three questions for ' + target,
    '/interview?mode=quick&role=' + encodeURIComponent(role || ''), 10]
  const retry = action.to.includes('#question-')
  const focus = retry ? ['answer_retried', 'Retry your saved answer', action.to, 5] :
    action.to.startsWith('/interview?session=') ? ['interview_completed', action.title, action.to, 10] :
    !resume && settings.resume_status !== 'later' ? ['resume_saved','Add a preparation resume',settings.resume_status === 'build' ? '/resume/build' : '/resume', 10] :
    settings.stage === 'applying' ? ['job_saved','Save a job to prepare for','/jobs', 5] :
    data.roadmap ? ['task_completed','Complete a plan task','/roadmap?plan=' + data.roadmap.id, 10] : null
  const candidates = urgent ? [speaking, focus, interview] : [focus, interview, speaking]
  if (settings.stage === 'applying' || retry) candidates.push(['task_completed','Complete a plan task','/roadmap'])
  const items = []
  let minutes = 0
  for (const item of candidates) {
    if (!item) continue
    const [kind,title,to,cost = 10] = item
    if (minutes + cost > budget || items.some(i => i.kind === kind)) continue
    if ((!resume && item === interview) || (!data.roadmap && kind === 'task_completed')) continue
    items.push({kind,title,to,cost,done:done.has(kind)})
    minutes += cost
  }
  return {items,minutes,days}
}
