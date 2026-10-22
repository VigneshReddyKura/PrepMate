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

export function interviewReport(session) {
  const { context, transcript } = interviewView(session)
  const feedback = session.feedback
  return [context.target_role || 'Mock interview', context.interview_type || '',
    ...(feedback ? [`Score: ${feedback.score}/100`, feedback.overall_feedback,
      'Strengths', ...feedback.strengths, 'Practice next', ...feedback.areas_to_improve] : []),
    'Transcript', ...transcript.map(turn => `${turn.role === 'candidate' ? 'You' : 'Interviewer'}: ${turn.content}`)].join('\n\n')
}
