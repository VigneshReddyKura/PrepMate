// Reusing one identifier after network failure prevents duplicate AI assessments.
export function assessmentForm(id, attempt, blob) {
  const body = new FormData()
  body.set('attempt_id', id)
  body.set('topic', attempt.topic)
  body.set('category', attempt.category)
  body.set('target_duration', attempt.duration)
  body.set('preparation_seconds', attempt.preparation)
  if (attempt.previous_attempt_id) body.set('previous_attempt_id', attempt.previous_attempt_id)
  body.set('audio', blob, 'practice-recording')
  return body
}

export async function waitForAssessment(api, initial, signal, pause = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let attempt = initial
  for (let count = 0; attempt.status === 'processing' && count < 120; count++) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    await pause(2000)
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    attempt = (await api(`/communication/attempts/${attempt.id}`, { signal })).attempt
  }
  if (attempt.status === 'processing') throw new Error('Your assessment is still processing. Check your saved attempts shortly.')
  return attempt
}
