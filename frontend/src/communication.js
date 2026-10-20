export const TOPIC_GROUPS = {
  everyday: {
    label: 'Everyday ideas',
    topics: [
      'Describe a small habit that has made your life better.',
      'Teach someone a skill you enjoy in simple words.',
      'Should students spend more time learning by doing? Explain your view.',
      'Describe a place you would recommend visiting and explain why.',
      'What makes someone a good teammate?',
      'Describe something you changed your mind about and why.',
    ],
  },
  interview: {
    label: 'Interview practice',
    topics: [
      'Introduce yourself to a recruiter and explain what you want to work on.',
      'Explain a project you built to someone without a technical background.',
      'Describe a challenge you faced and how you approached it.',
      'Tell us about a time you received feedback and used it.',
      'Explain a technical decision you made and the trade-off you considered.',
      'Describe a time you helped a team move forward.',
    ],
  },
}

export function randomTopic(category, current, random = Math.random) {
  const options = TOPIC_GROUPS[category].topics.filter(topic => topic !== current)
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))]
}

export function formatDuration(seconds) {
  const rounded = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}

export function microphoneError(error) {
  switch (error?.name) {
    case 'NotAllowedError': return 'Microphone access was not allowed. Allow it in your browser’s site settings, then try again.'
    case 'NotFoundError': return 'No microphone was found. Connect one and try again.'
    case 'NotReadableError': return 'Your microphone could not be opened. Close other apps using it and try again.'
    default: return 'Recording could not start. Check your microphone and try again.'
  }
}

export function recordingSupport(environment = globalThis) {
  if (!environment.isSecureContext) return 'Recording needs HTTPS or localhost. Open PrepMate using a secure connection.'
  if (!environment.navigator?.mediaDevices?.getUserMedia || !environment.MediaRecorder) {
    return 'This browser cannot record audio here. Try an up-to-date Chrome, Edge, Firefox, or Safari browser.'
  }
  return ''
}

export const initialRecordingState = { phase: 'idle', elapsed: 0, remaining: 0, url: '', mimeType: '', blob: null, uploaded: false, error: '' }

// Browser dependencies are injectable so permission races, timers and cleanup
// can be exercised without accessing a person's microphone.
export function createPracticeRecorder(onChange, environment = globalThis) {
  let state = { ...initialRecordingState }
  let generation = 0
  let disposed = false
  let stream = null
  let recorder = null
  let timer = null
  let chunks = []
  let url = ''
  let startedAt = 0
  let deadline = 0
  let trackListeners = []

  function publish(patch) {
    if (disposed) return
    state = { ...state, ...patch }
    onChange(state)
  }
  function clearTimer() {
    if (timer !== null) environment.clearInterval(timer)
    timer = null
  }
  function releaseStream() {
    for (const [track, listener] of trackListeners) track.removeEventListener('ended', listener)
    trackListeners = []
    stream?.getTracks().forEach(track => track.stop())
    stream = null
  }
  function releaseUrl() {
    if (url) environment.URL.revokeObjectURL(url)
    url = ''
  }
  function teardown() {
    clearTimer()
    if (recorder) {
      recorder.onstop = null
      recorder.ondataavailable = null
      recorder.onerror = null
      try { if (recorder.state !== 'inactive') recorder.stop() } catch { /* Still release tracks if the device failed. */ }
    }
    recorder = null
    chunks = []
    releaseStream()
  }
  function fail(message) {
    generation++
    teardown()
    releaseUrl()
    publish({ ...initialRecordingState, error: message })
  }
  function stop() {
    if (state.phase !== 'recording') return
    const elapsed = (environment.performance.now() - startedAt) / 1000
    clearTimer()
    publish({ phase: 'stopping', elapsed, remaining: 0 })
    // onstop assembles the final dataavailable chunk before releasing the mic.
    try { recorder.stop() } catch { fail('The recording was interrupted. Please try again.') }
  }
  async function capture(duration, run) {
    publish({ phase: 'requesting', remaining: duration })
    let acquired
    try {
      acquired = await environment.navigator.mediaDevices.getUserMedia({ audio: true })
      if (disposed || run !== generation) {
        acquired.getTracks().forEach(track => track.stop())
        return
      }
      stream = acquired
      const Recorder = environment.MediaRecorder
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']
        .find(type => Recorder.isTypeSupported?.(type))
      recorder = new Recorder(stream, mimeType ? { mimeType } : undefined)
      chunks = []
      recorder.ondataavailable = event => {
        if (run === generation && event.data.size) chunks.push(event.data)
      }
      recorder.onerror = () => { if (run === generation) fail('The recording was interrupted. Please try again.') }
      recorder.onstop = () => {
        if (disposed || run !== generation) return
        const type = recorder.mimeType || chunks[0]?.type || ''
        const audio = new environment.Blob(chunks, { type })
        teardown()
        if (!audio.size) {
          fail('No audio was captured. Check your microphone and record again.')
          return
        }
        url = environment.URL.createObjectURL(audio)
        publish({ phase: 'review', url, mimeType: type, blob: audio })
      }
      for (const track of stream.getAudioTracks()) {
        const listener = () => { if (run === generation) fail('Your microphone disconnected. Reconnect it and record again.') }
        track.addEventListener('ended', listener)
        trackListeners.push([track, listener])
      }
      recorder.start()
      startedAt = environment.performance.now()
      deadline = startedAt + duration * 1000
      publish({ phase: 'recording', elapsed: 0, remaining: duration })
      timer = environment.setInterval(() => {
        const now = environment.performance.now()
        if (now >= deadline) stop()
        else publish({ elapsed: (now - startedAt) / 1000, remaining: (deadline - now) / 1000 })
      }, 200)
    } catch (error) {
      // Cancelled permission requests can settle after a newer attempt starts.
      if (disposed || run !== generation) return
      fail(microphoneError(error))
    }
  }
  function start({ duration = 60, preparation = 0 } = {}) {
    if (disposed || !['idle', 'review'].includes(state.phase)) return
    const unsupported = recordingSupport(environment)
    if (unsupported) { publish({ error: unsupported }); return }
    if (![60, 90, 120].includes(duration) || ![0, 15].includes(preparation)) return
    const run = ++generation
    teardown()
    releaseUrl()
    publish({ ...initialRecordingState, remaining: preparation || duration })
    if (!preparation) { void capture(duration, run); return }
    const preparationEnd = environment.performance.now() + preparation * 1000
    publish({ phase: 'preparing' })
    timer = environment.setInterval(() => {
      const remaining = Math.max(0, (preparationEnd - environment.performance.now()) / 1000)
      if (!remaining) {
        clearTimer()
        void capture(duration, run)
      } else publish({ remaining })
    }, 200)
  }
  function reset() {
    generation++
    teardown()
    releaseUrl()
    publish({ ...initialRecordingState })
  }
  return {
    start, stop, reset,
    load(blob) {
      if (disposed) return
      reset()
      if (!blob.size || blob.size > 10 * 1024 * 1024) { publish({ error: 'Choose a recording smaller than 10 MB.' }); return }
      url = environment.URL.createObjectURL(blob)
      publish({ phase: 'review', url, mimeType: blob.type, blob, uploaded: true })
    },
    dispose() { disposed = true; generation++; teardown(); releaseUrl() },
  }
}
