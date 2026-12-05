const SOUND_STORAGE_KEY = 'resto-admin-sound-muted'

let sharedAudioContext = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx()
  }
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {})
  }
  return sharedAudioContext
}

export function isSoundMuted() {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setSoundMuted(muted) {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, muted ? 'true' : 'false')
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function playOrderChime({ force = false } = {}) {
  if (!force && isSoundMuted()) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [
      { freq: 587.33, start: 0, duration: 0.16, gain: 0.12 }, // D5
      { freq: 880.0, start: 0.13, duration: 0.28, gain: 0.14 }, // A5
    ]

    notes.forEach(({ freq, start, duration, gain }) => {
      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + start)

      gainNode.gain.setValueAtTime(0.0001, now + start)
      gainNode.gain.exponentialRampToValueAtTime(gain, now + start + 0.02)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)

      osc.connect(gainNode)
      gainNode.connect(ctx.destination)

      osc.start(now + start)
      osc.stop(now + start + duration + 0.02)
    })
  } catch {
    // Audio playback blocked until user interaction
  }
}

export function playComplaintChime({ force = false } = {}) {
  if (!force && isSoundMuted()) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [
      { freq: 440.0, start: 0, duration: 0.14, gain: 0.1 }, // A4
      { freq: 349.23, start: 0.15, duration: 0.22, gain: 0.1 }, // F4
    ]

    notes.forEach(({ freq, start, duration, gain }) => {
      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()

      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, now + start)

      gainNode.gain.setValueAtTime(0.0001, now + start)
      gainNode.gain.exponentialRampToValueAtTime(gain, now + start + 0.02)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)

      osc.connect(gainNode)
      gainNode.connect(ctx.destination)

      osc.start(now + start)
      osc.stop(now + start + duration + 0.02)
    })
  } catch {
    // Ignore audio context restrictions
  }
}
