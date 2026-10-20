import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPracticeRecorder, randomTopic, recordingSupport, TOPIC_GROUPS } from '../src/communication.js'

const settle = async () => { await Promise.resolve(); await Promise.resolve() }

function setup() {
  let time = 0
  let timerId = 0
  let snapshot
  let requests = 0
  const timers = new Map()
  const revoked = []
  const blobs = []
  const instances = []
  const track = new EventTarget()
  track.stops = 0
  track.stop = () => { track.stops++ }
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
  class Recorder {
    static isTypeSupported(type) { return type === 'audio/mp4' }
    constructor(_, options) { this.state = 'inactive'; this.mimeType = options?.mimeType || 'audio/webm'; instances.push(this) }
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable?.({ data: new Blob(['synthetic audio'], { type: this.mimeType }) })
        this.onstop?.()
      })
    }
  }
  const environment = {
    isSecureContext: true, MediaRecorder: Recorder, Blob,
    navigator: { mediaDevices: { getUserMedia: async () => { requests++; return stream } } },
    performance: { now: () => time },
    setInterval: callback => { timers.set(++timerId, callback); return timerId },
    clearInterval: id => timers.delete(id),
    URL: { createObjectURL: blob => { blobs.push(blob); return `blob:test-${blobs.length}` }, revokeObjectURL: url => revoked.push(url) },
  }
  const controller = createPracticeRecorder(next => { snapshot = next }, environment)
  return {
    controller, environment, stream, track, instances, revoked, blobs, timers,
    state: () => snapshot, requests: () => requests,
    advance(ms) { time += ms; for (const callback of [...timers.values()]) callback() },
  }
}

test('preparation does not open the microphone; recording starts after its deadline', async () => {
  const h = setup()
  h.controller.start({ duration: 90, preparation: 15 })
  assert.equal(h.state().phase, 'preparing')
  h.advance(14999)
  assert.equal(h.requests(), 0)
  h.advance(1)
  await settle()
  assert.equal(h.requests(), 1)
  assert.equal(h.state().phase, 'recording')
  assert.equal(h.state().remaining, 90)
  h.controller.dispose()
})

test('deadline uses elapsed clock time, and final chunk becomes playable before mic release', async () => {
  const h = setup()
  h.controller.start()
  await settle()
  h.advance(60000)
  assert.equal(h.state().phase, 'stopping')
  await settle()
  assert.equal(h.state().phase, 'review')
  assert.equal(h.state().elapsed, 60)
  assert.equal(h.state().mimeType, 'audio/mp4')
  assert.equal(h.blobs[0].size, 'synthetic audio'.length)
  assert.equal(h.track.stops, 1)
  assert.equal(h.timers.size, 0)
  h.controller.dispose()
  assert.deepEqual(h.revoked, ['blob:test-1'])
})

test('stopping early preserves actual duration and repeated stops do not corrupt audio', async () => {
  const h = setup()
  h.controller.start({ duration: 120 })
  await settle()
  h.advance(7300)
  h.controller.stop()
  h.controller.stop()
  await settle()
  assert.equal(h.state().elapsed, 7.3)
  assert.equal(h.state().phase, 'review')
  assert.equal(h.blobs.length, 1)
  h.controller.dispose()
})

test('cancelling preparation clears its timer without ever asking for a microphone', async () => {
  const h = setup()
  h.controller.start({ preparation: 15 })
  h.controller.reset()
  h.advance(20000)
  await settle()
  assert.equal(h.requests(), 0)
  assert.equal(h.state().phase, 'idle')
  assert.equal(h.timers.size, 0)
})

test('cancelling an unresolved permission prompt releases the late stream', async () => {
  const h = setup()
  let resolve
  h.environment.navigator.mediaDevices.getUserMedia = () => new Promise(done => { resolve = done })
  h.controller.start()
  h.controller.reset()
  resolve(h.stream)
  await settle()
  assert.equal(h.track.stops, 1)
  assert.equal(h.instances.length, 0)
  assert.equal(h.state().phase, 'idle')
})

test('late permission failures cannot overwrite a newer attempt', async () => {
  const h = setup()
  let reject
  h.environment.navigator.mediaDevices.getUserMedia = () => new Promise((_, fail) => { reject = fail })
  h.controller.start()
  h.controller.reset()
  h.environment.navigator.mediaDevices.getUserMedia = async () => h.stream
  h.controller.start()
  await settle()
  reject({ name: 'NotAllowedError' })
  await settle()
  assert.equal(h.state().phase, 'recording')
  assert.equal(h.state().error, '')
  h.controller.dispose()
})

test('permission denial is actionable and a later retry can record', async () => {
  const h = setup()
  h.environment.navigator.mediaDevices.getUserMedia = async () => { throw { name: 'NotAllowedError' } }
  h.controller.start()
  await settle()
  assert.equal(h.state().phase, 'idle')
  assert.match(h.state().error, /site settings/)
  h.environment.navigator.mediaDevices.getUserMedia = async () => h.stream
  h.controller.start()
  await settle()
  assert.equal(h.state().phase, 'recording')
  h.controller.dispose()
})

test('leaving during recording stops tracks and suppresses late callbacks', async () => {
  const h = setup()
  h.controller.start()
  await settle()
  const oldState = h.state()
  h.controller.dispose()
  await settle()
  assert.equal(h.track.stops, 1)
  assert.equal(h.timers.size, 0)
  assert.equal(h.blobs.length, 0)
  assert.equal(h.state(), oldState)
})

test('leaving with a pending permission request also releases its late stream', async () => {
  const h = setup()
  let resolve
  h.environment.navigator.mediaDevices.getUserMedia = () => new Promise(done => { resolve = done })
  h.controller.start()
  h.controller.dispose()
  resolve(h.stream)
  await settle()
  assert.equal(h.track.stops, 1)
  assert.equal(h.instances.length, 0)
})

test('retry revokes the old playback URL and never reuses old audio chunks', async () => {
  const h = setup()
  h.controller.start()
  await settle()
  h.controller.stop()
  await settle()
  h.controller.start()
  await settle()
  assert.deepEqual(h.revoked, ['blob:test-1'])
  h.controller.stop()
  await settle()
  assert.equal(h.blobs[1].size, h.blobs[0].size)
  h.controller.dispose()
})

test('device disconnection clears timers, releases mic and gives an honest error', async () => {
  const h = setup()
  h.controller.start()
  await settle()
  h.track.dispatchEvent(new Event('ended'))
  await settle()
  assert.equal(h.state().phase, 'idle')
  assert.match(h.state().error, /disconnected/)
  assert.equal(h.timers.size, 0)
  assert.equal(h.track.stops, 1)
  assert.equal(h.blobs.length, 0)
})

test('empty recorder output yields no playable or fabricated result', async () => {
  const h = setup()
  h.controller.start()
  await settle()
  h.instances[0].stop = function () { this.state = 'inactive'; queueMicrotask(() => this.onstop?.()) }
  h.controller.stop()
  await settle()
  assert.equal(h.state().phase, 'idle')
  assert.match(h.state().error, /No audio/)
  assert.equal(h.blobs.length, 0)
  assert.equal(h.track.stops, 1)
})

test('encoder startup failures release an already granted microphone', async () => {
  const h = setup()
  h.environment.MediaRecorder = class { constructor() { throw new Error('encoder') } }
  h.controller.start()
  await settle()
  assert.equal(h.track.stops, 1)
  assert.equal(h.state().phase, 'idle')
})

test('unsupported and insecure contexts never request audio', () => {
  const h = setup()
  h.environment.isSecureContext = false
  h.controller.start()
  assert.match(h.state().error, /HTTPS/)
  assert.equal(h.requests(), 0)
  assert.match(recordingSupport({ isSecureContext: true }), /cannot record/)
})

test('surprise topics stay in category and avoid an immediate repeat', () => {
  for (const category of Object.keys(TOPIC_GROUPS)) {
    const current = TOPIC_GROUPS[category].topics[0]
    const next = randomTopic(category, current, () => 0)
    assert.notEqual(next, current)
    assert.ok(TOPIC_GROUPS[category].topics.includes(next))
  }
})
