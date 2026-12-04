// ─────────────────────────────────────────────────────────────────────────────
// FSudoLab signature blob — everything you'd want to tweak lives in this file.
// ─────────────────────────────────────────────────────────────────────────────

export type Breakpoint = 'sm' | 'md' | 'lg' | 'xl'

/** sm < 640px · md 640–1023px · lg 1024–1599px · xl ≥ 1600px */
export const getBreakpoint = (width: number): Breakpoint =>
  width >= 1600 ? 'xl' : width >= 1024 ? 'lg' : width >= 640 ? 'md' : 'sm'

/**
 * A pose the blob glides to while a section is on screen.
 *   x, y  position in viewport units (-1 = left/bottom edge, 0 = centre, 1 = right/top edge)
 *   s     size, relative to min(viewport width, viewport height) — 1 ≈ fills the short side
 *   d     how far the soft lobes push out (0 = sphere, 0.45 = very lumpy)
 *   f     lobe count (lower = fewer, bigger lobes)
 *   v     how fast the shape slowly changes
 *   o     opacity
 *   h     tone (0 = deep violet, 1 = lighter orchid)
 *   r     tilt in radians
 *   m1 m2 m3  how much the blob becomes a Chapter 02 shape (0 = blob, 1 = fully the shape):
 *             m1 = Discover sparkle, m2 = Design gem, m3 = Deliver box
 *   b     teleport (0 = here, 1 = beamed away) — the blob is away from Selected work to Partners
 *   ps    WEB-06.3 interactive Process stage (0 = off, 1 = Discover, 2 = Design, 3 = Deliver): the mascot's behaviour
 *   mc    WEB-06.4 how much the supporting mascot replaces the signature blob (0 = the blob, 1 = the mascot)
 */
export type Pose = { x: number; y: number; s: number; d: number; f: number; v: number; o: number; h: number; r: number; m1: number; m2: number; m3: number; b: number; i: number; ps: number; mc: number }

/**
 * Optional `ey` pins the blob to the section instead of the screen: 0 = section top,
 * 1 = section bottom. It then scrolls with the content (overrides `y`), which keeps it
 * clear of text on short phone screens.
 */
export type AnchorPose = Partial<Pose> & { ey?: number }

/** `lg` is the base. `md` overrides lg, `sm` overrides md, `xl` overrides lg. */
export type Anchor = { lg: AnchorPose; md?: AnchorPose; sm?: AnchorPose; xl?: AnchorPose }

export const DEFAULT_POSE: Pose = { x: 0, y: 0, s: 0.8, d: 0.3, f: 0.8, v: 0.4, o: 1, h: 0, r: 0, m1: 0, m2: 0, m3: 0, b: 0, i: 0, ps: 0, mc: 0 }

/**
 * Anchors are attached to page elements with `data-blob-anchor="<id>"`.
 * Keep the blob away from headlines, buttons and the video on every breakpoint.
 */
export const ANCHORS: Record<string, Anchor> = {
    // The hero blob. Pinned to the hero (ey) so it sits exactly behind the animated hero
  // blob and scrolls with it; the frames fade out as you scroll and reveal this blob,
  // which then travels down into the chapters.
  hero: {
    lg: { x: -0.6, ey: 0.34, s: 1.05, d: 0.55, f: 0.55, v: 0.35, h: 0.15 },
    md: { x: -0.45, ey: 0.4, s: 1.0 },
    sm: { x: -0.35, ey: 0.36, s: 1.0 },
  },
  // WEB-06.1 choreography. The hero blob settles into About's empty left column (mirroring the hero: blob left,
  // words right) as a smaller resting form. Phones and tablets have no free column there, so it fades out.
  // WEB-06.4: in About the hero blob becomes the supporting mascot (mc crossfades with the scroll; its eyes open as it
  // arrives). Phones/tablets: it sits in its own area above the About heading (ey = the middle of that area).
  about: {
    lg: { x: -0.55, ey: 0.5, s: 0.52, d: 0.5, f: 0.55, v: 0.32, h: 0.12, mc: 1 },
    xl: { x: -0.52, s: 0.6 },
    md: { x: 0, ey: 0.5, s: 0.36 },
    sm: { s: 0.46 },
  },
  // What we offer is a full-width text list: the blob is hidden from the list's top (it shrinks away up-left,
  // with the About column) to its bottom, where it already waits, hidden, at the Discover sparkle's place.
  'offer-in': {
    lg: { x: -0.6, y: 0.75, s: 0.2, d: 0.45, f: 0.6, v: 0.35, h: 0.15, o: 0, mc: 1 },
  },
  'offer-out': {
    // WEB-06.2: stays hidden through the redesigned Process (no sparkle/gem/box), until the contact icon
    lg: { x: 0.45, y: -0.55, s: 0.22, d: 0.3, f: 0.7, v: 0.45, h: 0.25, o: 0, mc: 1 },
    md: { x: 0.45, s: 0.2 },
  },
  // ── WEB-06.3: the interactive Process blob (the original blob, reused) ──────────────────────
  // Large screens: it lives in the sticky panel on the left (a fixed screen position); its anchors sit at the top of
  // each stage, so it changes stage as each one is read. Phones/tablets: it sits in a visual area above each stage
  // (ey = the middle of that area). ps drives the droplets and the pointer response (BlobScene).
  'process-in': {
    lg: { x: -0.47, y: -0.06, s: 0.46, d: 0.46, f: 0.62, v: 0.42, h: 0.18, o: 0, ps: 1, mc: 1 },
    md: { x: 0, ey: 0.5, s: 0.32, o: 0 },
    sm: { s: 0.42 },
  },
  'process-0': {
    lg: { x: -0.47, y: -0.06, s: 0.46, d: 0.48, f: 0.62, v: 0.45, h: 0.18, ps: 1, mc: 1 },
    md: { x: 0, ey: 0.3, s: 0.34 }, // tablets: the mascot area in the upper part of the stage (sizes relative to the wider screen)
    sm: { ey: 0.27, s: 0.48 }, // phones
  },
  'process-1': {
    lg: { x: -0.5, y: -0.06, s: 0.44, d: 0.26, f: 0.5, v: 0.26, h: 0.3, ps: 2, mc: 1 }, // Design: the mascot's voxel fragments (a little left: room for the trail)
    md: { x: -0.12, ey: 0.3, s: 0.32 },
    sm: { ey: 0.27, s: 0.44 },
  },
  'process-2': {
    lg: { x: -0.47, y: -0.06, s: 0.5, d: 0.2, f: 0.55, v: 0.22, h: 0.42, ps: 3, mc: 1 },
    md: { x: 0, ey: 0.3, s: 0.36 },
    sm: { ey: 0.27, s: 0.5 },
  },
  // WEB-06.4 refinement: Deliver holds its pose until the closing quote (short tablet/phone layouts faded it early)
  'process-hold': {
    lg: { x: -0.47, y: -0.06, s: 0.5, d: 0.2, f: 0.55, v: 0.22, h: 0.42, ps: 3, mc: 1 },
    md: { x: 0, y: 0.62, s: 0.36 },
    sm: { s: 0.5 },
  },
  'process-out': {
    lg: { x: -0.47, y: 0.3, s: 0.4, d: 0.2, f: 0.55, v: 0.22, h: 0.42, ps: 3, o: 0, mc: 1 },
    md: { x: 0, y: 0.62, s: 0.32 }, // phones/tablets: it rises toward the top as it fades, never across the text
    sm: { s: 0.42 },
  },
  // Our process heading: on large screens the Discover sparkle already appears beside it; on phones and tablets
  // (where the sparkle sits at the top, over the heading) it stays faded until the first step.
  'process-intro': {
    lg: { x: 0.45, y: -0.02, s: 0.4, d: 0.3, f: 0.7, v: 0.45, h: 0.25, m1: 1 },
    md: { x: 0.45, ey: 1.9, s: 0.26, o: 0 }, // below the heading, where the first step's shape appears
    sm: { x: 0.1, ey: 1.9, s: 0.32, o: 0 },
  },
  // Chapter 01 is pinned and told in two beats: a small unformed lump, then it grows.
  'spark-0': {
    lg: { x: 0.5, y: 0.05, s: 0.4, d: 0.4, f: 0.6, v: 0.5, h: 0 },
    md: { x: 0.55, y: 0.4, s: 0.3 },
    sm: { x: 0.35, y: 0.5, s: 0.32 },
  },
  'spark-1': {
    lg: { x: 0.45, y: 0, s: 0.72, d: 0.52, f: 0.55, v: 0.4, h: 0.2 },
    md: { x: 0.5, y: 0.38, s: 0.55 },
    sm: { x: 0.2, y: 0.48, s: 0.55 },
    xl: { s: 0.6 },
  },
  // Chapter 02: the blob becomes each word's shape as you scroll —
  // Discover = sparkle, Design = cut gem, Deliver = a package (rounded box) — and melts back into
  // the blob when you leave the chapter (every other anchor has m1–m3 at 0).
  'method-0': {
    lg: { x: 0.45, y: -0.02, s: 0.4, d: 0.3, f: 0.7, v: 0.45, h: 0.25, m1: 1 },
    // WEB-06: tablets pin the shape inside its Process row's upper area (ey), beside the text; on phones the
    // shapes stay hidden here (between rows they would cross the full-width text)
    md: { x: 0.45, ey: 0.3, s: 0.26 },
    sm: { x: 0.1, ey: 0.3, s: 0.32, o: 0 },
  },
  'method-1': {
    lg: { x: 0.45, y: -0.02, s: 0.4, d: 0.3, f: 0.7, v: 0.35, h: 0.4, m2: 1 },
    md: { x: 0.45, ey: 0.3, s: 0.26 },
    sm: { x: 0.1, ey: 0.3, s: 0.32, o: 0 },
  },
  'method-2': {
    lg: { x: 0.45, y: -0.02, s: 0.42, d: 0.3, f: 0.7, v: 0.35, h: 0.55, m3: 1 },
    md: { x: 0.45, ey: 0.3, s: 0.28 },
    sm: { x: 0.1, ey: 0.3, s: 0.34, o: 0 },
  },
  // After Deliver the blob teleports away: it beams out right where it was (same pose as
  // method-2, b: 1), stays away through Selected work, Insights and Partners, and beams back in
  // at the contact section: it appears small where contact's blob sits and grows to full size as it untwists.
  work: {
    lg: { x: 0.45, y: -0.02, s: 0.42, d: 0.3, f: 0.7, v: 0.35, h: 0.55, m3: 1, b: 1 },
    md: { x: 0.55, y: 0.6, s: 0.28 },
    sm: { x: 0, y: 0.5, s: 0.34, o: 0.95 },
  },
  insights: {
    lg: { x: 0, y: -0.02, s: 0.3, d: 0.44, f: 0.55, v: 0.3, h: 0.45, b: 1 },
    sm: { s: 0.3 },
    xl: { s: 0.3 },
  },
  partners: {
    // WEB-06.1: hidden at the contact icon's own place (right), so it beams back in there, not mid-screen
    // WEB-06.2: also transparent, so the long stretch after Services (Process, Showcase) never shows a half-beamed blob
    lg: { x: 0.5, y: -0.04, s: 0.3, d: 0.44, f: 0.55, v: 0.3, h: 0.45, b: 1, o: 0 },
    md: { x: 0.3, y: -0.55 },
    sm: { s: 0.3 },
    xl: { s: 0.3 },
  },
  // WEB-06.1: the footer's top edge, same place as the contact icon, faded out.
  end: {
    lg: { x: 0.52, y: -0.04, s: 0.4, d: 0.44, f: 0.55, v: 0.3, h: 0.45, i: 1, o: 0 }, // WEB-06.4: the contact symbols' own place, fading
    md: { x: 0.2, y: -0.6, s: 0.34 },
    sm: { x: 0.05, s: 0.36, y: -0.72 },
  },
  // Big, behind the closing headline.
  // Contact: the blob cycles through icons every few seconds (question mark → email → send → check),
  // see ICON_SECONDS in BlobScene.tsx. i = how much it is an icon (0 = blob, 1 = icon).
  contact: {
    // WEB-06.1: beside the left-aligned contact copy on large screens; below the email button on smaller ones
    // WEB-06.4: the four communication symbols, together (their layout spans about ±1.4 of this size)
    // creative pass: the Contact symbol has its own anchor ([data-contact-visual]); the blob root stays hidden here
    lg: { x: 0.52, y: -0.04, s: 0.4, d: 0.44, f: 0.55, v: 0.3, h: 0.45, o: 0 },
    // phones/tablets: pinned to the section's own empty lower area (ey), below the words, wherever the copy ends
    md: { x: 0.2, ey: 0.8, s: 0.34 },
    sm: { x: 0.05, ey: 0.8, s: 0.36 },
    xl: { s: 0.42 },
  },
}

export function resolvePose(anchor: Anchor, bp: Breakpoint): Pose & { ey?: number } {
  if (bp === 'xl') return { ...DEFAULT_POSE, ...anchor.lg, ...anchor.xl }
  if (bp === 'md') return { ...DEFAULT_POSE, ...anchor.lg, ...anchor.md }
  if (bp === 'sm') return { ...DEFAULT_POSE, ...anchor.lg, ...anchor.md, ...anchor.sm }
  return { ...DEFAULT_POSE, ...anchor.lg }
}

/** Motion tuning. */
export const TUNING = {
  follow: 3, // how quickly the blob catches up with its chapter pose (higher = less lag)
  breathe: 0.022, // gentle size pulse (fraction of size)
  breatheSpeed: 1.7,
  gemSpin: 0.5, // radians per second the Design gem turns
  stretchPerSpeed: 1 / 3500, // stretch per px/s of scroll speed
  maxStretch: 0.12,
  wobbleKick: 2.6, // jelly wobble when it changes into a new shape
  squashStiffness: 110, // spring that settles stretch and wobble (lower = wobblier)
  squashDamping: 7,
  introFrom: 0.55, // pop-in on load starts at this size
}
