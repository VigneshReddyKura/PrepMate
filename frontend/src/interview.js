export function interviewView(session) {
  const transcript = session.transcript || []
  return {
    transcript,
    context: transcript[0]?.context || {},
    pending: !session.completed && !session.feedback && transcript.at(-1)?.role === 'candidate',
    stage: session.feedback ? 'feedback' : session.completed ? 'ending' : 'interview',
    answers: transcript.filter(turn => turn.role === 'candidate').length,
  }
}

// The token subject only namespaces drafts; the server still authorizes every request.
export function draftKey(token, sessionId) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { sub } = JSON.parse(atob(payload))
    return sub && sessionId ? `prepmate:interview:${sub}:${sessionId}` : null
  } catch { return null }
}

export function readDraft(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key))
    return typeof value?.text === 'string' && typeof value?.requestId === 'string' ? value : null
  } catch { return null }
}

export const typeName = type => type === 'project' ? 'your project' : type || ''

export function interviewReport(session) {
  const { context, transcript } = interviewView(session)
  const feedback = session.feedback
  return [context.target_role || 'Mock interview', typeName(context.interview_type),
    ...(feedback ? [`Score: ${feedback.score}/100`, feedback.overall_feedback,
      'Strengths', ...feedback.strengths, 'Practice next', ...feedback.areas_to_improve] : []),
    ...(feedback?.reviews || []).flatMap(review => [
      `Question ${review.question_number}: ${review.question}`, `Original answer: ${review.answer}`, `Answer score: ${review.score}/100`,
      `Breakdown: relevance ${review.rubric.relevance}/40; reasoning ${review.rubric.reasoning}/30; examples ${review.rubric.examples}/20; structure ${review.rubric.structure}/10`,
      review.rubric.explanation, `Evidence: ${review.evidence_quote}`, 'What worked', ...review.strengths, 'Missing details', ...review.gaps,
      ...(review.claims?.length ? ['Claims that need support', ...review.claims.map(claim => `“${claim.quote}” ${claim.ask}`)] : []),
      'Improved outline', ...review.improved_outline,
      `Practice task: ${review.practice_task.title}`, review.practice_task.instructions, `Done when: ${review.practice_task.success_criteria}`,
      `In preparation plan: ${review.practice_task.selected ? 'Yes' : 'No'}; completed: ${review.practice_task.completed ? 'Yes' : 'No'}`,
      ...(review.retries || []).flatMap((attempt, index) => [
        `Retry ${index + 1} (${attempt.status})`, attempt.answer,
        ...(attempt.assessment ? [`Score: ${attempt.assessment.score}/100; change: ${attempt.assessment.comparison.score_delta} points`,
          attempt.assessment.rubric.explanation, `Evidence: ${attempt.assessment.evidence_quote}`, ...attempt.assessment.gaps,
          ...(attempt.assessment.comparison.previous_claims ? [`Claims without support: ${attempt.assessment.comparison.previous_claims.length} before, ${(attempt.assessment.claims || []).length} now`] : [])] : ['Assessment pending; your answer is saved.']),
      ]),
    ]),
    ...(feedback?.original_report ? [`Original report score: ${feedback.original_report.score}/100`, feedback.original_report.overall_feedback] : []),
    'Transcript', ...transcript.map(turn => `${turn.role === 'candidate' ? 'You' : 'Interviewer'}: ${turn.content}`)].join('\n\n')
}
