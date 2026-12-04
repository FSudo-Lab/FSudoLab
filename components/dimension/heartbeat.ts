// The Awakening's heartbeat (WEB-04, tempo refined in WEB-05): one timing source shared by the CSS pulse,
// the awakening veil shader and the optional Web Audio heartbeat, so picture and sound always beat together.
//
// Natural double beat ("lub-dub", the second softer). Default 66 BPM: a calm resting pulse with a little
// more cinematic drive than the first 62. `?dimbpm=62|75` (or any 55–80) compares tempos in review.
// Brightness rises over ~60 ms and falls over ~240 ms: a soft swell, never a flash.

export let BPM = 66
export let PERIOD = 60 / BPM
export const DUB_DELAY = 0.28
export const DUB_LEVEL = 0.62

export function setBpm(bpm: number) {
  if (!Number.isFinite(bpm)) return
  BPM = Math.min(80, Math.max(55, bpm))
  PERIOD = 60 / BPM
}

const env = (x: number) => (x < 0 ? 0 : (1 - Math.exp(-x / 0.06)) * Math.exp(-x / 0.24) / 0.53)

/** Shared clock in seconds since the intro mounted. */
export function createClock() {
  const origin = performance.now()
  return () => (performance.now() - origin) / 1000
}

/** Pulse intensity 0..1 at clock time t (seconds). */
export function beatAt(t: number) {
  const ph = ((t % PERIOD) + PERIOD) % PERIOD
  // the previous beat's dub can still be fading at the start of a period
  const v = env(ph) + DUB_LEVEL * env(ph - DUB_DELAY) + DUB_LEVEL * env(ph + PERIOD - DUB_DELAY)
  return Math.min(1, v)
}
