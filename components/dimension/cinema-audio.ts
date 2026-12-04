// Optional cinematic sound for Beyond Dimensions (WEB-04 heartbeat, WEB-05 soundscape, WEB-05.1 polish).
// Procedural Web Audio only: no files, no libraries, nothing copyrighted. Nothing exists until the visitor
// presses "Sound"; the AudioContext is born inside that click. Direction: premium cinematic sci-fi.
//
// Continuous layers follow the scrubbed journey (and its velocity) every frame, so they reverse with the scroll:
//   heartbeat    low lub-dub + a soft drum on the shared heartbeat clock (chapter 00)
//   ambience     deep resonance; wind (filtered air, slowly panned); rare soft glints
//   convergence  the F's fragments: layered filtered air sweeping across the stereo field, a slowly rising
//                harmonic chord (tension) and a faint metallic resonance, louder while the pieces move fast
//   entry        travelling into the portal: a deep reverse swell (opening low-pass) + rising sub
//   immersion    inside the energy: a smooth, slowly breathing fluid texture and a deep drone
// One-shots (direction-aware; cooldowns + the intro's hysteresis prevent repeats):
//   swell · unveil · lamp (an energy system waking: low resonance, filtered energy, soft ignition, warm
//   fifth; varied and panned) · fragments (start of the convergence) · shard (rare harmonic tine) ·
//   assembled (harmonic, metallic resolution) · enter (reverse swell) · immerse (fluid bloom) ·
//   reveal (soft cinematic impact) · settled (refined harmonic resolution, ringing out into silence)
// A gentle limiter guards against clipping. The master mutes during the showcase film and when the tab is
// hidden; on the website the resolution rings out and the soundtrack fades to silence; the context suspends.

import { DUB_DELAY, DUB_LEVEL, PERIOD } from './heartbeat'

export type CinemaAudioState = { aw: number; p: number; j: number }
export type CinemaAudio = {
  update(state: CinemaAudioState): void
  cue(id: string, direction: 1 | -1, opts?: { pan?: number; i?: number }): void
  setEnabled(on: boolean): void
  dispose(): void
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function createCinemaAudio(clock: () => number, opts: { check?: boolean } = {}): CinemaAudio {
  const AC = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  const ctx = new AC()
  const master = ctx.createGain()
  master.gain.value = 0
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.25
  master.connect(limiter).connect(ctx.destination)

  // QA meter (only with ?dimcheck): peak and RMS after the limiter.
  if (opts.check) {
    const an = ctx.createAnalyser()
    an.fftSize = 2048
    limiter.connect(an)
    const buf = new Float32Array(an.fftSize)
    let peak = 0, sum = 0, n = 0
    const tick = window.setInterval(() => {
      an.getFloatTimeDomainData(buf)
      for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > peak) peak = v; sum += v * v; n++ }
    }, 40)
    ;(window as Window & { __fsAudioMeter?: unknown }).__fsAudioMeter = () => {
      const out = { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(4), state: ctx.state }
      peak = 0; sum = 0; n = 0
      return out
    }
    ;(window as Window & { __fsAudioMeterStop?: unknown }).__fsAudioMeterStop = () => window.clearInterval(tick)
  }

  // Reverb from a generated impulse response (stereo noise, exponential decay); its send grows inside the portal.
  const verb = ctx.createConvolver()
  const len = Math.floor(ctx.sampleRate * 2.8)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4)
  }
  verb.buffer = ir
  const verbGain = ctx.createGain()
  verbGain.gain.value = 0.28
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
  const windBus = bus(0)
  const convBus = bus(0)
  const entryBus = bus(0)
  const immBus = bus(0)
  const fxBus = bus(0.9)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const noiseSrc = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s }
  const env = (g: GainNode, at: number, peak: number, attack: number, decay: number) => {
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
  }
  const panned = (pan: number, dest: AudioNode) => {
    const p = ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    p.connect(dest)
    return p
  }
  const persistent: AudioScheduledSourceNode[] = []
  const lfo = (freq: number, depth: number, target: AudioParam) => {
    const o = ctx.createOscillator()
    o.frequency.value = freq
    const g = ctx.createGain()
    g.gain.value = depth
    o.connect(g).connect(target)
    o.start()
    persistent.push(o)
    return { o, g }
  }

  // ── Heartbeat (chapter 00, approved in WEB-04/05) ─────────────────────────────────────────
  const thump = (at: number, level: number, f0: number, f1: number, decay: number) => {
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(f0, at)
    o.frequency.exponentialRampToValueAtTime(f1, at + 0.14)
    const g = ctx.createGain()
    env(g, at, level, 0.012, decay)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 220
    o.connect(lp).connect(g).connect(heartBus)
    o.start(at)
    o.stop(at + decay + 0.05)
    const n = noiseSrc()
    const nl = ctx.createBiquadFilter()
    nl.type = 'lowpass'
    nl.frequency.value = 140
    const ng = ctx.createGain()
    env(ng, at, level * 0.35, 0.01, 0.08)
    n.connect(nl).connect(ng).connect(heartBus)
    n.start(at)
    n.stop(at + 0.12)
  }
  const drum = (at: number, level: number) => {
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(96, at)
    o.frequency.exponentialRampToValueAtTime(58, at + 0.22)
    const g = ctx.createGain()
    env(g, at, level, 0.006, 0.3)
    o.connect(g).connect(heartBus)
    o.start(at)
    o.stop(at + 0.36)
    const n = noiseSrc()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 0.8
    const ng = ctx.createGain()
    env(ng, at, level * 0.28, 0.003, 0.07)
    n.connect(bp).connect(ng).connect(heartBus)
    n.start(at)
    n.stop(at + 0.1)
  }
  let scheduledUntil = 0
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
      drum(toCtx(t), 0.14)
      thump(toCtx(t + DUB_DELAY), 0.9 * DUB_LEVEL, 74, 50, 0.24)
    }
    scheduledUntil = horizon
  }
  const timer = window.setInterval(schedule, 80)

  // ── Ambience: deep resonance + wind ───────────────────────────────────────────────────────
  const ambLP = ctx.createBiquadFilter()
  ambLP.type = 'lowpass'
  ambLP.frequency.value = 300
  ambLP.connect(ambBus)
  for (const [f, lvl] of [[55, 0.14], [55.35, 0.14], [82.6, 0.06], [110.2, 0.03]] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = lvl
    o.connect(g).connect(ambLP)
    o.start()
    persistent.push(o)
  }
  lfo(0.07, 120, ambLP.frequency)
  const air = noiseSrc()
  const airBP = ctx.createBiquadFilter()
  airBP.type = 'bandpass'
  airBP.frequency.value = 480
  airBP.Q.value = 0.5
  const airLP = ctx.createBiquadFilter()
  airLP.type = 'lowpass'
  airLP.frequency.value = 1800
  const airPan = ctx.createStereoPanner()
  const airG = ctx.createGain()
  airG.gain.value = 0.04
  air.connect(airBP).connect(airLP).connect(airG).connect(airPan).connect(windBus)
  air.start()
  persistent.push(air)
  lfo(0.045, 0.6, airPan.pan)
  lfo(0.11, 200, airBP.frequency)

  // ── 0650: the mist: a soft, slowly breathing air bed through the colonnade (darker and closer than the wind,
  // two decorrelated noise voices panned apart), so the new ground mist is heard as much as seen ──────────────
  const mistG = ctx.createGain()
  mistG.gain.value = 0
  mistG.connect(windBus)
  for (const [off, pan, f] of [[0, -0.55, 640], [0.9, 0.55, 760]] as const) {
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.loopStart = off; n.loopEnd = off + 1
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f; lp.Q.value = 0.3
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120
    const g = ctx.createGain(); g.gain.value = 0.5
    n.connect(lp).connect(hp).connect(g).connect(panned(pan, mistG))
    n.start(0, off)
    persistent.push(n)
    lfo(0.05 + off * 0.03, 0.22, g.gain) // the mist breathes: slow swells, never a steady hiss
    lfo(0.07 + off * 0.02, 160, lp.frequency)
  }

  // ── Convergence (the F's fragments) ───────────────────────────────────────────────────────
  const convAir = noiseSrc()
  const convBP = ctx.createBiquadFilter()
  convBP.type = 'bandpass'
  convBP.frequency.value = 300
  convBP.Q.value = 0.9
  const convLP = ctx.createBiquadFilter()
  convLP.type = 'lowpass'
  convLP.frequency.value = 2200
  const convAirG = ctx.createGain()
  convAirG.gain.value = 0
  const convPan = ctx.createStereoPanner()
  convAir.connect(convBP).connect(convLP).connect(convAirG).connect(convPan).connect(convBus)
  convAir.start()
  persistent.push(convAir)
  const convPanLfo = lfo(0.09, 0.75, convPan.pan)
  const chordLP = ctx.createBiquadFilter()
  chordLP.type = 'lowpass'
  chordLP.frequency.value = 400
  chordLP.Q.value = 0.7
  const chordG = ctx.createGain()
  chordG.gain.value = 0
  chordLP.connect(chordG).connect(convBus)
  const chordOsc = [110, 164.81, 220, 220.6].map((f, i) => {
    const o = ctx.createOscillator()
    o.type = i === 3 ? 'sine' : 'triangle'
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = i === 0 ? 0.5 : 0.32
    o.connect(g).connect(chordLP)
    o.start()
    persistent.push(o)
    return { o, f }
  })
  const metal = noiseSrc()
  const metalG = ctx.createGain()
  metalG.gain.value = 0
  for (const f of [1180, 1770]) {
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = 18
    metal.connect(bp).connect(metalG)
  }
  metalG.connect(panned(0.15, convBus))
  metal.start()
  persistent.push(metal)

  // ── Portal entry: a deep reverse swell + rising sub ───────────────────────────────────────
  const entryN = noiseSrc()
  const entryLP = ctx.createBiquadFilter()
  entryLP.type = 'lowpass'
  entryLP.frequency.value = 120
  entryLP.Q.value = 0.8
  const entryNG = ctx.createGain()
  entryNG.gain.value = 0
  entryN.connect(entryLP).connect(entryNG).connect(entryBus)
  entryN.start()
  const sub = ctx.createOscillator()
  sub.frequency.value = 38
  const subG = ctx.createGain()
  subG.gain.value = 0
  sub.connect(subG).connect(entryBus)
  sub.start()
  persistent.push(entryN, sub)

  // ── Immersion: smooth, slowly breathing fluid + deep drone ────────────────────────────────
  const fluid = noiseSrc()
  const fluidBP = ctx.createBiquadFilter()
  fluidBP.type = 'bandpass'
  fluidBP.frequency.value = 260
  fluidBP.Q.value = 1.1
  const fluidLP = ctx.createBiquadFilter()
  fluidLP.type = 'lowpass'
  fluidLP.frequency.value = 700
  const fluidG = ctx.createGain()
  fluidG.gain.value = 0.06
  fluid.connect(fluidBP).connect(fluidLP).connect(fluidG).connect(immBus)
  fluid.start()
  persistent.push(fluid)
  lfo(0.18, 80, fluidBP.frequency)
  const breath = ctx.createGain()
  breath.gain.value = 0.7
  breath.connect(immBus)
  lfo(0.22, 0.3, breath.gain)
  for (const [f, lvl] of [[49, 0.06], [73.42, 0.035], [98.1, 0.012]] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = lvl
    o.connect(g).connect(breath)
    o.start()
    persistent.push(o)
  }

  // ── One-shots ─────────────────────────────────────────────────────────────────────────────
  const tone = (f: number, level: number, attack: number, decay: number, type: OscillatorType = 'sine', pan = 0, at = ctx.currentTime, glideTo?: number) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f, at)
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + attack + decay * 0.5)
    const g = ctx.createGain()
    env(g, at, level, attack, decay)
    o.connect(g).connect(panned(pan, fxBus))
    o.start(at)
    o.stop(at + attack + decay + 0.05)
  }
  const filtered = (level: number, f0: number, f1: number, attack: number, decay: number, type: BiquadFilterType = 'bandpass', q = 1.4, pan = 0, at = ctx.currentTime) => {
    const n = noiseSrc()
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, at)
    f.frequency.exponentialRampToValueAtTime(f1, at + attack + decay * 0.6)
    const g = ctx.createGain()
    env(g, at, level, attack, decay)
    n.connect(f).connect(g).connect(panned(pan, fxBus))
    n.start(at)
    n.stop(at + attack + decay + 0.1)
  }
  /** harmonic bell/tine: FM with an integer ratio (no clangy inharmonics), soft attack */
  const bell = (f: number, level: number, decay: number, pan = 0, at = ctx.currentTime) => {
    const car = ctx.createOscillator()
    car.frequency.value = f
    const mod = ctx.createOscillator()
    mod.frequency.value = f * 2
    const modG = ctx.createGain()
    modG.gain.setValueAtTime(f * 0.9, at)
    modG.gain.exponentialRampToValueAtTime(f * 0.05, at + decay * 0.6)
    mod.connect(modG).connect(car.frequency)
    const g = ctx.createGain()
    env(g, at, level, 0.012, decay)
    car.connect(g).connect(panned(pan, fxBus))
    car.start(at); mod.start(at)
    car.stop(at + decay + 0.1); mod.stop(at + decay + 0.1)
  }
  const pad = (freqs: number[], level: number, attack: number, decay: number, at = ctx.currentTime) =>
    freqs.forEach((f, i) => tone(f, level / (1 + i * 0.4), attack, decay, i % 2 ? 'triangle' : 'sine', (i - (freqs.length - 1) / 2) * 0.22, at))

  let lampVoices = 0
  const lamp = (dir: 1 | -1, pan: number, i: number) => {
    const at = ctx.currentTime
    const v = 1 + ((i % 5) - 2) * 0.012 // restrained per-lamp variation
    if (dir > 0) {
      if (lampVoices >= 4) return
      lampVoices++
      window.setTimeout(() => { lampVoices-- }, 1500)
      tone(57 * v, 0.05, 0.14, 1.4, 'sine', pan * 0.5, at, 62 * v) // low electrical resonance, gently rising
      filtered(0.018, 240 * v, 720 * v, 0.22, 0.6, 'bandpass', 1.6, pan, at) // filtered energy moving through
      filtered(0.02, 180, 1300, 0.05, 0.35, 'lowpass', 0.6, pan, at) // a warm breath of light as it catches (was a hard click)
      filtered(0.008, 2400, 3600, 0.08, 0.5, 'bandpass', 2.2, pan, at + 0.03) // a faint shimmer on top
      tone(220 * v, 0.009, 0.07, 1.1, 'sine', pan, at + 0.04) // warm activation accent (a fifth)
      tone(329.63 * v, 0.006, 0.08, 1.0, 'sine', pan, at + 0.05)
    } else {
      tone(62 * v, 0.02, 0.05, 0.6, 'sine', pan * 0.5, at, 47 * v)
    }
  }

  // ── Mix state ─────────────────────────────────────────────────────────────────────────────
  let enabled = false
  let filmPlaying = false
  let state: CinemaAudioState = { aw: 0, p: 0, j: 0 }
  let silentSince = 0
  let lastUpdate = 0
  let lastJ = 0
  let vel = 0
  let glintAt = 0
  const lastCue = new Map<string, number>()
  const applyMaster = () => {
    const onWebsite = state.p >= 0.999
    const audible = enabled && !filmPlaying && !document.hidden && !onWebsite
    // on the website the resolution rings out and the soundtrack fades to silence (no cut)
    master.gain.setTargetAtTime(audible ? 0.8 : 0, ctx.currentTime, audible ? 0.35 : onWebsite ? 1.2 : 0.25)
    if (audible) {
      silentSince = 0
      if (ctx.state === 'suspended') ctx.resume().then(schedule)
    } else if (!silentSince) silentSince = performance.now()
  }
  const suspendCheck = window.setInterval(() => {
    if (silentSince && performance.now() - silentSince > 6000 && ctx.state === 'running') ctx.suspend()
    if (enabled && ctx.state === 'running' && state.aw > 0.95 && state.j < 0.5 && performance.now() > glintAt) {
      glintAt = performance.now() + 4500 + Math.random() * 4500
      tone([659.25, 783.99, 880, 987.77][Math.floor(Math.random() * 4)], 0.0035, 0.02, 1.6, 'sine', Math.random() * 1.2 - 0.6)
    }
  }, 500)
  const onPlay = (e: Event) => { if (e.target instanceof HTMLVideoElement) { filmPlaying = true; applyMaster() } }
  const onStop = (e: Event) => { if (e.target instanceof HTMLVideoElement) { filmPlaying = false; applyMaster() } }
  document.addEventListener('play', onPlay, true)
  document.addEventListener('pause', onStop, true)
  document.addEventListener('ended', onStop, true)
  const onVis = () => applyMaster()
  document.addEventListener('visibilitychange', onVis)

  const api: CinemaAudio = {
    update(next) {
      state = next
      const now = performance.now()
      const dtMs = now - lastUpdate
      if (dtMs < 45) return
      lastUpdate = now
      const { aw, j } = next
      // journey velocity (j per second), smoothed: movement-driven layers breathe with the scroll
      const v = Math.min(1, (Math.abs(j - lastJ) / Math.max(0.001, dtMs / 1000)) * 8)
      vel += (v - vel) * 0.35
      lastJ = j
      const T = ctx.currentTime
      const world = Math.min(1, aw * 1.4) * (1 - sm(0.84, 0.92, j))
      heartBus.gain.setTargetAtTime(Math.max(0, 1 - aw * 1.15), T, 0.25)
      ambBus.gain.setTargetAtTime(world * (1 - 0.4 * sm(0.66, 0.84, j)), T, 0.4)
      windBus.gain.setTargetAtTime(world * (0.6 + 0.4 * sm(0.1, 0.35, j)) * (1 - sm(0.66, 0.84, j)), T, 0.5)
      mistG.gain.setTargetAtTime(0.05 * sm(0.03, 0.14, j) * (1 - sm(0.55, 0.7, j)), T, 0.6)
      // convergence: from the first moving fragment to the locked F
      const conv = sm(0.3, 0.6, j)
      const approach = sm(0.28, 0.36, j) * (1 - sm(0.57, 0.62, j))
      convBus.gain.setTargetAtTime(1, T, 0.3)
      convAirG.gain.setTargetAtTime(0.06 * approach * (0.35 + 0.65 * vel), T, 0.12)
      convBP.frequency.setTargetAtTime(260 + 1100 * conv, T, 0.2)
      convPanLfo.o.frequency.setTargetAtTime(0.09 + 0.4 * approach, T, 0.3)
      const pitch = 1 + 0.1225 * conv // a slow whole-tone rise: tension as the pieces approach
      chordOsc.forEach(({ o, f }) => o.frequency.setTargetAtTime(f * pitch, T, 0.3))
      chordG.gain.setTargetAtTime(0.02 * approach, T, 0.25)
      chordLP.frequency.setTargetAtTime(380 + 1500 * conv, T, 0.3)
      metalG.gain.setTargetAtTime(0.006 * approach * (0.5 + 0.5 * conv), T, 0.25)
      // entering the portal, then the immersion inside the energy
      const entry = sm(0.66, 0.86, j) * (1 - sm(0.88, 0.93, j))
      entryBus.gain.setTargetAtTime(1, T, 0.3)
      entryNG.gain.setTargetAtTime(0.075 * Math.pow(entry, 1.5), T, 0.2)
      entryLP.frequency.setTargetAtTime(120 + 780 * entry, T, 0.25)
      subG.gain.setTargetAtTime(0.1 * entry, T, 0.25)
      sub.frequency.setTargetAtTime(38 + 14 * entry, T, 0.4)
      const imm = sm(0.84, 0.88, j) * (1 - sm(0.95, 0.99, j))
      immBus.gain.setTargetAtTime(imm, T, 0.3)
      verbGain.gain.setTargetAtTime(0.28 + 0.24 * Math.max(entry, imm), T, 0.4)
      applyMaster()
    },
    cue(id, direction, o = {}) {
      if (!enabled || ctx.state !== 'running') return
      const now = performance.now()
      const cool = id === 'lamp' ? 120 : id === 'shard' ? 500 : 350
      const key = id === 'lamp' || id === 'shard' ? id : `${id}${direction}`
      if (now - (lastCue.get(key) ?? -1e9) < cool) return
      lastCue.set(key, now)
      const pan = o.pan ?? 0
      switch (id) {
        case 'swell': if (direction > 0) filtered(0.08, 300, 1100, 1.1, 1.6, 'bandpass', 1.2); break
        case 'unveil': filtered(direction > 0 ? 0.09 : 0.05, direction > 0 ? 180 : 1800, direction > 0 ? 1800 : 180, 0.7, 0.9, 'bandpass', 1.4); break
        case 'lamp': lamp(direction, pan, o.i ?? 0); break
        case 'fragments':
          if (direction > 0) filtered(0.03, 200, 620, 1.2, 1.4, 'bandpass', 1.1)
          else filtered(0.02, 620, 200, 0.6, 1.0, 'bandpass', 1.1)
          break
        case 'shard':
          // sparing: only a few of the fourteen pieces ring, very softly, as they lock
          if (direction > 0 && (o.i ?? 0) % 5 === 2) bell((o.i ?? 0) % 2 ? 659.25 : 523.25, 0.007, 0.9, pan)
          break
        case 'assembled':
          if (direction > 0) {
            const at = ctx.currentTime
            bell(440, 0.016, 2.6, -0.2, at)
            bell(659.25, 0.012, 2.4, 0.2, at + 0.09)
            pad([220, 277.18, 329.63], 0.02, 0.28, 3.0, at + 0.04)
          } else filtered(0.018, 700, 260, 0.5, 0.8, 'bandpass', 1.1)
          break
        case 'absorb':
          // WEB-06.2: the F drawn into the portal: an inward suction (bandpass sweeping down) and a soft descending hum
          if (direction > 0) {
            filtered(0.034, 2600, 320, 0.9, 1.5, 'bandpass', 1.6)
            tone(110, 0.016, 1.1, 1.5, 'sine', 0, ctx.currentTime, 82)
          } else filtered(0.018, 320, 1800, 0.6, 1.0, 'bandpass', 1.4)
          break
        case 'enter':
          if (direction > 0) {
            filtered(0.05, 150, 1200, 2.0, 0.5, 'lowpass', 0.9)
            tone(36, 0.07, 1.8, 0.9, 'sine', 0, ctx.currentTime, 52)
          } else filtered(0.025, 1000, 150, 0.4, 1.2, 'lowpass', 0.9)
          break
        case 'immerse': if (direction > 0) filtered(0.03, 180, 420, 0.6, 2.0, 'lowpass', 0.8); break
        case 'reveal':
          if (direction > 0) {
            tone(52, 0.07, 0.03, 1.4, 'sine', 0, ctx.currentTime, 38)
            filtered(0.03, 300, 160, 0.02, 0.9, 'lowpass', 0.7)
          }
          break
        case 'settled':
          if (direction > 0) {
            pad([146.83, 220, 293.66, 369.99, 440], 0.03, 0.7, 4.5)
            bell(587.33, 0.007, 3.0, 0.1, ctx.currentTime + 0.25)
          }
          break
      }
    },
    setEnabled(on) {
      enabled = on
      if (on && ctx.state !== 'running') ctx.resume().then(schedule)
      lastUpdate = 0
      api.update(state)
    },
    dispose() {
      window.clearInterval(timer)
      window.clearInterval(suspendCheck)
      document.removeEventListener('play', onPlay, true)
      document.removeEventListener('pause', onStop, true)
      document.removeEventListener('ended', onStop, true)
      document.removeEventListener('visibilitychange', onVis)
      persistent.forEach((n) => { try { n.stop() } catch { /* already stopped */ } })
      ;(window as Window & { __fsAudioMeterStop?: () => void }).__fsAudioMeterStop?.()
      ctx.close()
    },
  }
  return api
}
