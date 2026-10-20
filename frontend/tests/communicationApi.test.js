import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assessmentForm, waitForAssessment } from '../src/communicationApi.js'

test('upload includes original recording and matching retry settings', () => {
  const form = assessmentForm('current', { topic: 'Project', category: 'interview', duration: 90, preparation: 15, previous_attempt_id: 'previous' }, new Blob(['audio']))
  assert.equal(form.get('attempt_id'), 'current')
  assert.equal(form.get('previous_attempt_id'), 'previous')
  assert.equal(form.get('target_duration'), '90')
  assert.equal(form.get('preparation_seconds'), '15')
  assert.equal(form.get('audio').size, 5)
})

test('pending duplicate submissions poll their existing identifier until complete', async () => {
  const paths = []
  const api = async path => { paths.push(path); return { attempt: { id: 'same', status: paths.length === 2 ? 'completed' : 'processing' } } }
  const result = await waitForAssessment(api, { id: 'same', status: 'processing' }, new AbortController().signal, async () => {})
  assert.equal(result.status, 'completed')
  assert.deepEqual(paths, ['/communication/attempts/same', '/communication/attempts/same'])
})

test('failed results are returned without pretending there is a score', async () => {
  const result = await waitForAssessment(null, { status: 'failed', assessment: null }, new AbortController().signal)
  assert.equal(result.assessment, null)
})

test('unmount abort prevents further polling', async () => {
  const abort = new AbortController(); abort.abort()
  await assert.rejects(waitForAssessment(null, { status: 'processing' }, abort.signal), { name: 'AbortError' })
})
