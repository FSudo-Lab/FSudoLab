// The shared state between the blob canvas (BlobScene's Director, per frame) and Sudo's DOM controls (the one
// MascotHandle, the call-home dot, the speech bubbles). Plain mutable objects, no React state, no re-renders.
export type MascotContext = 'none' | 'about' | 'discover' | 'design' | 'deliver' | 'products' | 'collab' | 'testimonials' | 'contact' | 'other'

export const mascotBus = {
  /** written by the Director every frame: the mascot's centre and radius in viewport px */
  screen: { x: 0, y: 0, r: 0, visible: false },
  /** where it rests (without the visitor's drag offset), viewport px */
  rest: { x: 0, y: 0 },
  /** written by the MascotHandle while the visitor holds Sudo */
  drag: { active: false, x: 0, y: 0 },
  /** the visitor owns its position (it was dragged and dropped): the call-home dot shows */
  displaced: false,
  /** resting in a section slot (Process) */
  docked: false,
  /** Escape / double tap / the call-home dot: back to its slot or companion spot (the Director clears this) */
  returnHome: false,
  context: 'none' as MascotContext,
  /** formation 0..1 (the Digital Rebirth: dust → Sudo; also the Contact exit, which runs it in reverse) */
  form: 0,
  /** resting at the edge, leaning in (the companion position) */
  peeking: false,
  /** Cinema Mode open, intro active, etc.: the mascot is suspended */
  suspended: false,
  /** WEB-08: the hidden volleyball moment is running (it owns Sudo); `cancel` is set by its Skip control or Escape */
  egg: { active: false, cancel: false },
}
// read-only window handle for automated visual checks (Playwright); nothing on the page depends on it
if (typeof window !== 'undefined') (window as Window & { __fsSudo?: typeof mascotBus }).__fsSudo = mascotBus

