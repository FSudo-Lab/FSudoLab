// The Awakening's heartbeat (WEB-04): one timing source shared by the CSS pulse, the eye shader and the
// optional Web Audio heartbeat, so picture and sound always beat together.
//
// 62 BPM, a natural double beat ("lub-dub", 0.29 s apart, the second softer). Brightness rises over ~60 ms and
// falls over ~240 ms: a soft swell, never a flash (about one beat per second, low contrast).

export const BPM = 62
export const PERIOD = 60 / BPM
export const DUB_DELAY = 0.29
export const DUB_LEVEL = 0.62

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
