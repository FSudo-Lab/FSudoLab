// WEB-08: Sudo's voice: small, original, procedural sounds (Web Audio API; no audio files, no third-party sounds).
// - One preference for the whole site: the intro's Sound toggle (sessionStorage 'fs-intro-sound'), also switchable from
//   the footer's "Sudo sounds" control and with M on Sudo (no control in the header or navigation). Off = Sudo is silent. The context is created only after a real
//   user gesture (autoplay rules) and only while the preference is on.
// - Silent while the cinematic intro or Cinema Mode is open (they own the sound).
// - Synchronised by events: the Director reports each reaction as it starts ('fs:mascot-action'), the handle reports
//   drags ('fs:mascot-drag'); the volleyball moment calls play() on its own beats.
// - Character: a tiny formant "voice" (vowel-shaped chirps, like a small digital creature talking), soft FM bells for
//   sparkle, a filtered-noise jelly squish, a small room reverb, and stereo panning that follows Sudo across the screen.
// - Gentle by design: soft envelopes (no clicks), random variants and pitch, low volume behind a compressor, a
//   per-sound minimum gap, at most 3 sounds per 250 ms and a cap on simultaneous voices (rapid taps never stack).
import { mascotBus } from './mascot-bus'

export type Sfx = 'pop' | 'chirp' | 'laugh' | 'surprise' | 'glitch' | 'whoosh' | 'land' | 'dance' | 'sleep' | 'wake'
  | 'juggle' | 'split' | 'hit' | 'celebrate' | 'fuse' | 'shades' | 'dizzy' | 'flip' | 'idea'

const KEY = 'fs-intro-sound'
export const soundOn = () => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } }
export const setSound = (on: boolean) => {
  try { sessionStorage.setItem(KEY, on ? '1' : '0') } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent('fs:sound-pref', { detail: on }))
  if (!on) void ctx?.suspend().catch(() => undefined)
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let wet: GainNode | null = null
let noise: AudioBuffer | null = null
let voices = 0
const last: Partial<Record<Sfx, number>> = {}
const GAP: Partial<Record<Sfx, number>> = { pop: 140, hit: 60, juggle: 120, whoosh: 400, laugh: 700, glitch: 500 }
const recent: number[] = [] // start times of the last sounds: at most 3 in any 250 ms (rapid taps never stack)

const blocked = () => {
  const h = document.documentElement
  return h.dataset.dimension === 'on' || h.classList.contains('fs-cinema-open')
}
function ensure(): AudioContext | null {
  if (!soundOn() || blocked()) return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15
      comp.connect(ctx.destination)
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(comp)
      // a small, soft room (generated impulse: 0.8 s of decaying stereo noise) for a little air around the voice
      const len = Math.floor(ctx.sampleRate * 0.8), ir = ctx.createBuffer(2, len, ctx.sampleRate)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) }
      const verb = ctx.createConvolver(); verb.buffer = ir
      wet = ctx.createGain(); wet.gain.value = 0.16
      wet.connect(verb).connect(master)
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate)
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } catch { ctx = null; return null }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
  return ctx
}
let unlocked = false
/** Creates/resumes the audio context on the first real gesture (only if the visitor wants sound). */
export function armSudoSfx() {
  if (unlocked || typeof window === 'undefined') return
  unlocked = true
  const go = () => { ensure() }
  window.addEventListener('pointerdown', go, { passive: true })
  window.addEventListener('keydown', go)
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]!
// the bus each sound plays into: panned to where Sudo is on screen, a dry path and a little reverb
function bus(at: number, dur: number): GainNode | null {
  if (!ctx || !master || !wet || voices > 10) return null
  const g = ctx.createGain(); g.gain.value = 1
  const pan = ctx.createStereoPanner()
  const x = mascotBus.screen.visible && typeof window !== 'undefined' ? (mascotBus.screen.x / window.innerWidth) * 2 - 1 : 0
  pan.pan.value = Math.max(-0.6, Math.min(0.6, x * 0.6))
  g.connect(pan); pan.connect(master); pan.connect(wet)
  voices++; window.setTimeout(() => { voices--; try { pan.disconnect() } catch { /* gone */ } }, (at + dur + 0.6) * 1000)
  return g
}
const env = (g: GainNode, t: number, dur: number, peak: number, attack = 0.012) => {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}
// vowel formants (scaled up for a small creature's voice)
const VOWEL = { a: [800, 1250], e: [520, 1900], i: [320, 2350], o: [520, 900], u: [340, 800] } as const
/** A tiny voiced syllable: a buzzy source through two vowel formants, gliding f0 → f1, with a little vibrato. */
function voice(f0: number, f1: number, dur: number, v: keyof typeof VOWEL, gain: number, at = 0, vib = 6) {
  const b = bus(at, dur); if (!b || !ctx) return
  const t = ctx.currentTime + at
  const o = ctx.createOscillator(); o.type = 'sawtooth'
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur * 0.85)
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 7 + Math.random() * 3; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05) }
  const out = ctx.createGain(); env(out, t, dur, gain, 0.02)
  for (const [i, F] of VOWEL[v].entries()) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = F * 1.45; f.Q.value = i ? 9 : 6; o.connect(f).connect(out) }
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200
  out.connect(lp).connect(b)
  o.start(t); o.stop(t + dur + 0.05)
}
/** A soft FM bell (sparkle, ideas, catches). */
function bell(f: number, dur: number, gain: number, at = 0, ratio = 3.5, index = 1.6) {
  const b = bus(at, dur); if (!b || !ctx) return
  const t = ctx.currentTime + at
  const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain()
  c.frequency.value = f; m.frequency.value = f * ratio
  mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur)
  m.connect(mg).connect(c.frequency); env(g, t, dur, gain, 0.004)
  c.connect(g).connect(b)
  c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05)
}
/** A plain soft tone (thumps, boings), low-passed so it never sounds like a beep. */
function blip(f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', at = 0, vib = 0) {
  const b = bus(at, dur); if (!b || !ctx) return
  const t = ctx.currentTime + at
  const o = ctx.createOscillator(); o.type = type
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur)
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 11; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05) }
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200
  const g = ctx.createGain(); env(g, t, dur, gain, 0.006)
  o.connect(lp).connect(g).connect(b)
  o.start(t); o.stop(t + dur + 0.05)
}
/** Filtered noise: the jelly squish, air, the jetpack. */
function squish(f0: number, f1: number, dur: number, gain: number, at = 0, q = 5, type: BiquadFilterType = 'lowpass') {
  const b = bus(at, dur); if (!b || !ctx || !noise) return
  const t = ctx.currentTime + at
  const s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = rnd(0.8, 1.2)
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain(); env(g, t, dur, gain, 0.01)
  s.connect(f).connect(g).connect(b)
  s.start(t); s.stop(t + dur + 0.05)
}

/** Plays one of Sudo's sounds now (if allowed). Random variants and pitch on every call. */
export function playSfx(k: Sfx) {
  const c = ensure()
  if (!c) return
  const now = performance.now()
  if (now - (last[k] ?? -1e9) < (GAP[k] ?? 150)) return
  while (recent.length && now - recent[0]! > 250) recent.shift()
  if (recent.length >= 3 && k !== 'hit') return
  last[k] = now; recent.push(now)
  const p = rnd(0.94, 1.08) // pitch variation
  switch (k) {
    case 'pop': { // a jelly boop, three variants
      squish(2200, 500, 0.09, 0.05, 0, 6)
      const v = pick([['i', 1050, 1400], ['e', 900, 1250], ['o', 760, 1050]] as const)
      voice(v[1] * p, v[2] * p, 0.08, v[0], 0.035, 0.01, 0)
      break
    }
    case 'chirp': voice(700 * p, 1080 * p, 0.12, 'a', 0.04); voice(980 * p, 1420 * p, 0.14, 'i', 0.036, 0.13); bell(2093 * p, 0.35, 0.01, 0.22); break // "hi-i!"
    case 'laugh': { const n = pick([4, 5]); for (let i = 0; i < n; i++) voice((1150 - i * 70) * p, (980 - i * 60) * p, 0.075, i % 2 ? 'e' : 'i', 0.034, i * 0.095, 22); break } // "hee-hee-hee"
    case 'surprise': voice(430 * p, 980 * p, 0.3, 'o', 0.045, 0, 10); bell(1568 * p, 0.25, 0.01, 0.2); break // "oh?!"
    case 'glitch': for (let i = 0; i < 7; i++) blip(rnd(300, 1800), rnd(300, 1800), 0.03, 0.016, 'square', i * 0.035); squish(4000, 1200, 0.2, 0.025, 0.02, 2, 'bandpass'); voice(600, 300, 0.12, 'u', 0.02, 0.22, 40); break
    case 'whoosh': squish(500, 2400, 0.4, 0.045, 0, 2.5, 'bandpass'); blip(110 * p, 160 * p, 0.38, 0.02, 'triangle'); voice(700 * p, 1150 * p, 0.12, 'i', 0.02, 0.05); break // jetpack + "wee"
    case 'land': blip(240 * p, 115 * p, 0.3, 0.05, 'sine', 0, 16); squish(1600, 300, 0.12, 0.04, 0, 7); voice(320 * p, 230 * p, 0.12, 'u', 0.025, 0.03); break // "boing… oof"
    case 'dance': [523, 659, 784, 659, 880].forEach((f, i) => { bell(f * 2 * p, 0.22, 0.016, i * 0.12, 2, 0.8); if (i % 2 === 0) blip(120, 60, 0.08, 0.04, 'sine', i * 0.12) }); voice(800 * p, 1200 * p, 0.15, 'a', 0.025, 0.5); break
    case 'sleep': voice(230, 190, 0.7, 'u', 0.018, 0, 3); squish(900, 400, 0.6, 0.012, 0.05, 1, 'bandpass'); voice(210, 175, 0.7, 'u', 0.015, 0.8, 3); break // "zzz…"
    case 'wake': voice(480 * p, 1050 * p, 0.2, 'a', 0.04, 0, 8); bell(1760 * p, 0.3, 0.012, 0.15); break
    case 'juggle': bell(pick([1568, 1760, 2093]) * p, 0.18, 0.016, 0, 2.5, 1); break
    case 'split': squish(2600, 600, 0.12, 0.05, 0, 6); voice(650, 1300, 0.16, 'i', 0.035, 0.05); bell(1319, 0.3, 0.014, 0.12); bell(1976, 0.3, 0.012, 0.2); break
    case 'hit': blip(190 * p, 80 * p, 0.12, 0.06, 'sine'); squish(5000, 1800, 0.04, 0.03, 0, 1, 'highpass'); break
    case 'celebrate': [1047, 1319, 1568, 2093].forEach((f, i) => bell(f * p, 0.4, 0.016, i * 0.08)); voice(780 * p, 1250 * p, 0.2, 'a', 0.035, 0.1, 10); break // "yay!"
    case 'fuse': blip(300, 900, 0.32, 0.03, 'triangle'); squish(400, 2400, 0.3, 0.025, 0, 3, 'bandpass'); [1047, 1319, 1568].forEach((f) => bell(f, 0.6, 0.012, 0.3)); break
    case 'shades': voice(640 * p, 430 * p, 0.2, 'u', 0.035, 0, 4); bell(2637 * p, 0.3, 0.012, 0.18, 4, 1.2); break // "coool" + glint
    case 'dizzy': voice(620 * p, 360 * p, 0.6, 'o', 0.03, 0, 45); break // a wobbly "woooah"
    case 'flip': squish(600, 2000, 0.3, 0.03, 0, 2.5, 'bandpass'); voice(420 * p, 820 * p, 0.2, 'o', 0.035, 0.05); voice(820 * p, 520 * p, 0.18, 'a', 0.03, 0.4); break // "whoa… ta-da"
    case 'idea': bell(1760 * p, 0.5, 0.02, 0, 3.5, 1.4); bell(2637 * p, 0.45, 0.012, 0.06); break // ding!
  }
}

// which sound each reaction makes (the reaction names from mascot.ts)
const ACTION_SFX: Record<string, Sfx> = {
  tap: 'pop', wave: 'chirp', greet: 'chirp', laugh: 'laugh', surprised: 'surprise', shades: 'shades', dance: 'dance',
  stars: 'dizzy', dizzy: 'dizzy', land: 'land', glitch: 'glitch', juggle: 'juggle', flip: 'flip', doze: 'sleep', wake: 'wake',
  bulb: 'idea', idea: 'idea', celebrate: 'celebrate', twirl: 'whoosh', inspect: 'juggle',
}
let listening = false
/** Subscribes Sudo's sound to its reactions (once per page). Returns an unsubscribe function. */
export function listenSudoSfx(): () => void {
  if (listening) return () => undefined
  listening = true
  armSudoSfx()
  const onAction = (e: Event) => { const k = ACTION_SFX[(e as CustomEvent<{ kind: string }>).detail?.kind ?? '']; if (k) playSfx(k) }
  const onDrag = (e: Event) => { if ((e as CustomEvent<string>).detail === 'start') playSfx('whoosh') }
  // the juggling act ticks on each catch (the Director reports catches as 'juggle' actions)
  window.addEventListener('fs:mascot-action', onAction)
  window.addEventListener('fs:mascot-drag', onDrag)
  return () => { listening = false; window.removeEventListener('fs:mascot-action', onAction); window.removeEventListener('fs:mascot-drag', onDrag) }
}
