// Lightweight Web Audio API synthesizer + Web Crypto random helper (zero external audio files)

export function secureRandom() {
  const buf = new Uint32Array(1)
  globalThis.crypto.getRandomValues(buf)
  return buf[0] / 4294967296
}

let ctx = null
let muted = false

export function isSoundMuted() {
  return muted
}

export function setSoundMuted(val) {
  muted = val
}

function getCtx() {
  if (muted) return null
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

export function playAirGun() {
  const c = getCtx()
  if (!c) return
  const now = c.currentTime
  // High-pitched F1 pneumatic wheel-gun "BZZZT!"
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(520, now)
  osc.frequency.exponentialRampToValueAtTime(1650, now + 0.08)
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.16)
  gain.gain.setValueAtTime(0.001, now)
  gain.gain.linearRampToValueAtTime(0.14, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17)
  osc.connect(gain).connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.18)
}

export function playCorrect() {
  const c = getCtx()
  if (!c) return
  const now = c.currentTime
  ;[523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now + i * 0.055)
    gain.gain.setValueAtTime(0.001, now + i * 0.055)
    gain.gain.linearRampToValueAtTime(0.11, now + i * 0.055 + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22)
    osc.connect(gain).connect(c.destination)
    osc.start(now + i * 0.055)
    osc.stop(now + i * 0.055 + 0.24)
  })
}

export function playWrong() {
  const c = getCtx()
  if (!c) return
  const now = c.currentTime
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(190, now)
  osc.frequency.linearRampToValueAtTime(115, now + 0.22)
  gain.gain.setValueAtTime(0.09, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
  osc.connect(gain).connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.25)
}

export function playLaunch() {
  const c = getCtx()
  if (!c) return
  const now = c.currentTime
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(160, now)
  osc.frequency.exponentialRampToValueAtTime(860, now + 0.35)
  gain.gain.setValueAtTime(0.12, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38)
  osc.connect(gain).connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.4)
}

export function playPitPortal() {
  const c = getCtx()
  if (!c) return
  const now = c.currentTime
  ;[320, 480, 640, 960].forEach((freq, i) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now + i * 0.04)
    gain.gain.setValueAtTime(0.09, now + i * 0.04)
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.22)
    osc.connect(gain).connect(c.destination)
    osc.start(now + i * 0.04)
    osc.stop(now + i * 0.04 + 0.24)
  })
}
