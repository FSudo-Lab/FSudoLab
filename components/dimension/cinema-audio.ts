// Optional cinematic sound for The Awakening (WEB-04). Procedural Web Audio only: no files, no libraries.
// Nothing is created until the visitor presses "Sound"; the AudioContext is born inside that click.
//
//   heartbeat   low "lub-dub" (pitch-dropping sines + a soft low thump) and a quiet secondary drum,
//               scheduled on the shared heartbeat clock, so it lands with the visual pulse
//   ambience    a dark, slowly breathing bed (detuned low sines + filtered noise) that the heartbeat
//               blends into as the visitor scrolls into the dimension
//   eye         a soft airy swell when the eye begins to open
//   transition  a spatial whoosh (filtered noise sweep, panned) as the camera emerges from the eye
// Everything runs through one reverb send for depth. The master fades out at the website, while the
// showcase film plays, and when the tab is hidden; the context suspends when silent.

import { DUB_DELAY, DUB_LEVEL, PERIOD } from './heartbeat'

export type CinemaAudio = {
  /** awakening 0..1 (0 = dark pulse, 1 = in the dimension), progress 0..1 of the whole intro */
  update(awakening: number, progress: number): void
  cue(id: string, direction: 1 | -1): void
  setEnabled(on: boolean): void
  dispose(): void
}

export function createCinemaAudio(clock: () => number): CinemaAudio {
  const AC = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  const ctx = new AC()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)

  // Reverb from a generated impulse response (stereo noise, exponential decay).
  const verb = ctx.createConvolver()
  const len = Math.floor(ctx.sampleRate * 2.4)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
  }
  verb.buffer = ir
  const verbGain = ctx.createGain()
  verbGain.gain.value = 0.32
  verb.connect(verbGain).connect(master)

  const bus = (gain: number) => {
    const g = ctx.createGain()
    g.gain.value = gain
    g.connect(master)
    g.connect(verb)
    return g
  }
  const heartBus = bus(1)
  const ambBus = bus(0)
  const fxBus = bus(0.9)

  // White noise source buffer (shared).
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const noiseSrc = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s }

  // ── Heartbeat voices ──────────────────────────────────────────────────────────────────────
  const thump = (at: number, level: number, f0: number, f1: number, decay: number) => {
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(f0, at)
    o.frequency.exponentialRampToValueAtTime(f1, at + 0.14)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(level, at + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 220
    o.connect(lp).connect(g).connect(heartBus)
    o.start(at)
    o.stop(at + decay + 0.05)
    // soft body of the beat: a very short low-passed noise puff
    const n = noiseSrc()
    const nl = ctx.createBiquadFilter()
    nl.type = 'lowpass'
    nl.frequency.value = 140
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.0001, at)
    ng.gain.exponentialRampToValueAtTime(level * 0.35, at + 0.01)
    ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.09)
    n.connect(nl).connect(ng).connect(heartBus)
    n.start(at)
    n.stop(at + 0.12)
  }
  const drum = (at: number, level: number) => {
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(118, at)
    o.frequency.exponentialRampToValueAtTime(72, at + 0.16)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(level, at + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
    o.connect(g).connect(heartBus)
    o.start(at)
    o.stop(at + 0.25)
  }

  // Schedule beats slightly ahead, mapping the shared clock onto the audio clock.
  let scheduledUntil = 0 // shared-clock seconds
  const schedule = () => {
    if (ctx.state !== 'running') return
    const now = clock()
    const toCtx = (t: number) => ctx.currentTime + (t - now)
    if (scheduledUntil < now) scheduledUntil = now
    const horizon = now + 0.35
    let k = Math.ceil(scheduledUntil / PERIOD)
    for (; k * PERIOD < horizon; k++) {
      const t = k * PERIOD
      if (t < now) continue
      thump(toCtx(t), 0.9, 62, 40, 0.34)
      drum(toCtx(t), 0.06)
      thump(toCtx(t + DUB_DELAY), 0.9 * DUB_LEVEL, 74, 50, 0.24)
    }
    scheduledUntil = horizon
  }
  const timer = window.setInterval(schedule, 80)

  // ── Ambience bed ──────────────────────────────────────────────────────────────────────────
  const ambLP = ctx.createBiquadFilter()
  ambLP.type = 'lowpass'
  ambLP.frequency.value = 320
  ambLP.connect(ambBus)
  for (const [f, lvl] of [[55, 0.16], [55.35, 0.16], [82.6, 0.07], [110.2, 0.035]] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = lvl
    o.connect(g).connect(ambLP)
    o.start()
  }
  const air = noiseSrc()
  const airBP = ctx.createBiquadFilter()
  airBP.type = 'bandpass'
  airBP.frequency.value = 420
  airBP.Q.value = 0.6
  const airG = ctx.createGain()
  airG.gain.value = 0.025
  air.connect(airBP).connect(airG).connect(ambBus)
  air.start()
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  const lfoG = ctx.createGain()
  lfoG.gain.value = 140
  lfo.connect(lfoG).connect(ambLP.frequency)
  lfo.start()

  // ── One-shot cues ─────────────────────────────────────────────────────────────────────────
  const swell = (level: number) => {
    const at = ctx.currentTime
    const n = noiseSrc()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.4
    bp.frequency.setValueAtTime(300, at)
    bp.frequency.exponentialRampToValueAtTime(1300, at + 1.6)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.09 * level, at + 1.1)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 2.8)
    n.connect(bp).connect(g).connect(fxBus)
    n.start(at)
    n.stop(at + 3)
    const s = ctx.createOscillator()
    s.frequency.value = 659.3
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0.0001, at)
    sg.gain.exponentialRampToValueAtTime(0.012 * level, at + 1.2)
    sg.gain.exponentialRampToValueAtTime(0.0001, at + 3)
    s.connect(sg).connect(fxBus)
    s.start(at)
    s.stop(at + 3.1)
  }
  const whoosh = (level: number, dir: 1 | -1) => {
    const at = ctx.currentTime
    const n = noiseSrc()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2.2
    bp.frequency.setValueAtTime(dir > 0 ? 180 : 2400, at)
    bp.frequency.exponentialRampToValueAtTime(dir > 0 ? 2400 : 180, at + 1.5)
    const pan = ctx.createStereoPanner()
    pan.pan.setValueAtTime(-0.6 * dir, at)
    pan.pan.linearRampToValueAtTime(0.6 * dir, at + 1.5)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.14 * level, at + 0.7)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.8)
    n.connect(bp).connect(pan).connect(g).connect(fxBus)
    n.start(at)
    n.stop(at + 2)
  }

  // ── Mix state ─────────────────────────────────────────────────────────────────────────────
  let enabled = false
  let filmPlaying = false
  let lastAw = 0
  let lastP = 0
  let silentSince = 0
  const applyMaster = () => {
    const audible = enabled && !filmPlaying && !document.hidden && lastP < 0.995
    master.gain.setTargetAtTime(audible ? 0.8 : 0, ctx.currentTime, audible ? 0.35 : 0.25)
    if (audible) {
      silentSince = 0
      if (ctx.state === 'suspended') ctx.resume().then(schedule)
    } else if (!silentSince) silentSince = performance.now()
  }
  const suspendCheck = window.setInterval(() => {
    if (silentSince && performance.now() - silentSince > 1500 && ctx.state === 'running') ctx.suspend()
  }, 500)
  const onPlay = (e: Event) => { if (e.target instanceof HTMLVideoElement) { filmPlaying = true; applyMaster() } }
  const onStop = (e: Event) => { if (e.target instanceof HTMLVideoElement) { filmPlaying = false; applyMaster() } }
  document.addEventListener('play', onPlay, true)
  document.addEventListener('pause', onStop, true)
  document.addEventListener('ended', onStop, true)
  const onVis = () => applyMaster()
  document.addEventListener('visibilitychange', onVis)

  return {
    update(aw, p) {
      lastAw = aw
      lastP = p
      // The heartbeat leads the dark opening and gives way to the dimension's ambience as the eye opens;
      // the ambience fades out as the website arrives (it must never sit under the film's voice-over).
      const heart = Math.max(0, 1 - aw * 1.15)
      const amb = Math.min(1, aw * 1.4) * (1 - Math.min(1, Math.max(0, (p - 0.9) / 0.09)))
      heartBus.gain.setTargetAtTime(heart, ctx.currentTime, 0.25)
      ambBus.gain.setTargetAtTime(amb, ctx.currentTime, 0.4)
      applyMaster()
    },
    cue(id, direction) {
      if (!enabled || ctx.state !== 'running') return
      if (id === 'eye' && direction > 0) swell(1)
      if (id === 'transition') whoosh(direction > 0 ? 1 : 0.6, direction)
    },
    setEnabled(on) {
      enabled = on
      if (on && ctx.state !== 'running') ctx.resume().then(schedule)
      this.update(lastAw, lastP)
    },
    dispose() {
      window.clearInterval(timer)
      window.clearInterval(suspendCheck)
      document.removeEventListener('play', onPlay, true)
      document.removeEventListener('pause', onStop, true)
      document.removeEventListener('ended', onStop, true)
      document.removeEventListener('visibilitychange', onVis)
      ctx.close()
    },
  }
}
