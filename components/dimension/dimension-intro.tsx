'use client'

// FSudoLab — Beyond Dimensions: the cinematic introduction in front of the website (WEB-02).
//
// One section at the top of the page with a sticky, full-screen stage. Native scrolling drives one
// GSAP timeline (scrub 1) that moves a single journey value through the Three.js world and fades the
// chapter copy; a directional snap rests on four compositions. The section's last screen overlaps the
// hero (margin-bottom: -100svh), so the real website rises behind the gateway, and the gateway's
// membrane opens onto it. Scrolling back up plays it all in reverse; nothing navigates or reloads.
//
// Chapter 00, The Awakening (WEB-04): the page opens in near-black while the world loads (no loader, no wait);
// a violet heartbeat (62 BPM, double beat) pulses while the visitor is idle; the first scroll swells an organic violet
// orb over the view (the website's jump-transition language) that opens onto the dimension (WEB-06.2; the WEB-04 eye
// is removed, recoverable from git history). Optional procedural heartbeat sound.
//
// Scroll budget: 380svh desktop / 330svh phones from the first frame to the settled website.
// Skip intro = a jump link to #top (the team's JumpTransition). Enter website = a 1.3 s glide.
// Sudo pass: once handed over it is removed by IntroGate (no scrolling back into it); "Replay intro" plays it again.
// Play = drives the native scroll through the compositions; any wheel, touch or key stops it.
// Reduced motion: one still frame at the gateway, no scrub, no overlap. No WebGL: a CSS backdrop.

import { useEffect, useRef, useState } from 'react'
import type { DimensionScene, DimensionTier } from './dimension-scene'
import { createCinemaAudio, type CinemaAudio } from './cinema-audio'
import { ANCHORS, getBreakpoint, resolvePose } from '@/components/blob/config'
import { detectTier } from '@/components/blob/quality'
import { beatAt, createClock, setBpm } from './heartbeat'
import './dimension.css'

/** Timeline units spent on Chapter 00 (the awakening) before the world's own journey begins. */
const AWAKE = 2.4
const LEN = AWAKE + 10
const CHAPTERS = [
  { n: '00', label: 'The awakening', at: 0 },
  { n: '01', label: 'The unknown', at: AWAKE },
  { n: '02', label: 'Beyond reality', at: AWAKE + 3 },
  { n: '03', label: 'The formation', at: AWAKE + 6 },
  { n: '04', label: 'Emergence', at: LEN },
] as const
const POINTS = CHAPTERS.map((c) => c.at / LEN)

/**
 * Cue points for the future, optional sound design (WEB-03 prepares them; no audio is played).
 * `p` is the intro's scroll progress (0 → 1), the same value that drives picture and copy, so sound will
 * follow the scrub in both directions. Each crossing dispatches `fs:dimension-cue` on window with
 * `{ id, direction: 1 | -1 }`; `ambience` fires when the visitor is (back) in the dimension. A sound layer
 * must stay opt-in and fall silent before the showcase film (its voice-over) can play.
 */
export const DIMENSION_AUDIO_CUES = [
  { id: 'ambience', p: 0, note: 'heartbeat (idle, chapter 00) blending into the dimension ambience + wind as the veil opens' },
  { id: 'swell', p: 0.012, note: 'first scroll: the violet orb begins to swell over the view (soft airy swell)' },
  { id: 'unveil', p: 0.081, note: 'the orb opens from its centre onto the dimension (spatial whoosh)' },
  { id: 'awakened', p: 0.194, note: 'chapter 01: the world (deep resonance, wind, sparse glints)' },
  { id: 'lamp', p: -1, note: 'scene event per colonnade row as it wakes/settles (soft electrical ignition, panned)' },
  { id: 'fragments', p: 0.414, note: 'logo shards leave their resting places (staggered whooshes)' },
  { id: 'rings', p: 0.444, note: 'rings leave their orbits; they lock at p 0.661' },
  { id: 'shard', p: -1, note: 'scene event per shard locking home (metallic tick, panned)' },
  { id: 'assembled', p: 0.661, note: 'official F mark complete (harmonic, metallic resolution; no impact)' },
  { id: 'absorb', p: 0.716, note: 'the assembled F breaks into fragments and dust drawn inward into the portal (inward suction, soft descending hum)' },
  { id: 'enter', p: 0.7284, note: 'camera travels into the portal (deep reverse swell); entry layer continuous (j 0.66-0.86)' },
  { id: 'immerse', p: 0.8642, note: 'purple energy fills the view (soft fluid bloom); immersion layer continuous (j 0.84-0.95)' },
  { id: 'reveal', p: 0.9278, note: 'pull back from inside the original blob (soft cinematic impact)' },
  { id: 'settled', p: 0.9873, note: 'the blob settles in its website position (refined harmonic resolution)' },
  { id: 'emergence', p: 1, note: 'website active; the resolution rings out and the soundtrack fades to silence' },
] as const

// WEB-07: the website's own detector (cores, memory, pointer, and the GPU renderer string, so software and weak GPUs
// start low); the sustained frame time then adapts the resolution both ways (the render loop below)
function pickTier(): DimensionTier {
  const t = detectTier()
  return t === 'high' ? 'high' : t === 'medium' ? 'mid' : 'low'
}

function webglOk() {
  try {
    const c = document.createElement('canvas')
    // WEB-07: a probe context is released at once (each one used to stay alive; browsers cap live contexts at ~16
    // and then force-lose the oldest, which could be the website's own canvas after a few replays)
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

export function DimensionIntro() {
  const rootRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const api = useRef<{ play: () => void; stop: () => void; enter: () => void }>({ play() {}, stop() {}, enter() {} })
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [mode, setMode] = useState<'pending' | 'motion' | 'still'>('pending')
  const [gl, setGl] = useState<'pending' | 'on' | 'off'>('pending')
  const [loaded, setLoaded] = useState(false)
  const [sound, setSound] = useState(false)
  const toggleRef = useRef<(() => void) | null>(null)
  const audio = useRef<CinemaAudio | null>(null)
  const live = useRef<{ clock: () => number; aw: number; progress: number; j: number; check: boolean }>({ clock: () => 0, aw: 0, progress: 0, j: 0, check: false })

  useEffect(() => {
    const root = rootRef.current!
    const canvas = canvasRef.current!
    const html = document.documentElement
    // Sudo pass: already seen this session (IntroGate) → do not load the world; the gate removes this section
    if (html.dataset.intro === 'done') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMode(reduced ? 'still' : 'motion')

    const qs0 = new URLSearchParams(window.location.search)
    if (qs0.has('dimbpm')) setBpm(Number(qs0.get('dimbpm')))
    live.current.check = qs0.has('dimcheck')
    const cam = { j: reduced ? 0.62 : 0 }
    const aw = { v: reduced ? 1 : 0 }
    const clock = createClock()
    live.current.clock = clock
    let scene: DimensionScene | null = null
    let immerseRGB: [number, number, number] | null = null // sampled from the hero frames (stage D tint)
    let disposed = false
    let visible = true
    let progress = 0
    let raf = 0
    let needsStill = true
    const cleanups: Array<() => void> = []
    const cue = (id: string, direction: 1 | -1, o?: { pan?: number; i?: number }) => {
      audio.current?.cue(id, direction, o)
      window.dispatchEvent(new CustomEvent('fs:dimension-cue', { detail: { id, direction, pan: o?.pan } }))
    }
    let glReady = false
    let glOff = false
    let tlReady = false
    const markReady = () => { if ((glReady || glOff) && tlReady) setLoaded(true) }

    // The heartbeat as a CSS variable: drives the pre-WebGL / no-WebGL pulse immediately (no three.js needed).
    let pulseRaf = 0
    const pulse = () => {
      pulseRaf = 0
      if (disposed) return
      root.style.setProperty('--dim-beat', beatAt(clock()).toFixed(3))
      if (visible && !document.hidden && aw.v < 0.999 && !reduced) pulseRaf = requestAnimationFrame(pulse)
    }
    const kickPulse = () => { if (!pulseRaf) pulseRaf = requestAnimationFrame(pulse) }
    kickPulse()
    cleanups.push(() => cancelAnimationFrame(pulseRaf))

    // ── Rendering: only while the stage is on screen and not yet fully handed over ────────────
    let frames = 0
    let sampleStart = 0
    let lastDprChange = -1e9, fastWindows = 0, startDpr = 1
    const loop = (now: number) => {
      raf = 0
      if (disposed || !scene) return
      const t = clock()
      if (reduced) {
        if (needsStill) scene.render(cam.j, 8)
        needsStill = false
        return
      }
      if (cam.j <= 0.918) scene.render(cam.j, t, aw.v, beatAt(t)) // after that the stage is hidden: the website shows
      for (const e of scene.drainEvents()) cue(e.id, e.dir, { pan: e.pan, i: e.i })
      live.current.j = cam.j
      audio.current?.update({ aw: aw.v, p: progress, j: cam.j })
      // Adaptive resolution, both ways, with hysteresis and cooldowns (WEB-07): a window of 90 frames after 40 settling
      // frames; slower than ~45 fps → render fewer pixels (at most every 2.5 s); three windows in a row faster than
      // ~70 fps of headroom (< 14 ms) → give some back (at most every 6 s, smaller steps up than down). It never flips
      // back and forth: the gap between 14 and 22 ms is a dead band.
      frames++
      if (frames === 40) sampleStart = now
      if (frames === 130) {
        const ms = (now - sampleStart) / 90
        const since = now - lastDprChange
        if (!forceDpr && ms > 22 && scene.dpr > 0.6 && since > 2500) { scene.setDpr(scene.dpr - 0.25); root.dataset.dpr = String(scene.dpr); lastDprChange = now; fastWindows = 0 }
        else if (!forceDpr && ms < 14) { fastWindows++; if (fastWindows >= 3 && since > 6000 && scene.dpr < startDpr) { scene.setDpr(Math.min(startDpr, scene.dpr + 0.125)); root.dataset.dpr = String(scene.dpr); lastDprChange = now; fastWindows = 0 } }
        else fastWindows = 0
        frames = 0
      }
      kick()
    }
    const running = () => visible && !document.hidden && (progress < 0.9995 || cam.j < 0.9995)
    const kick = () => {
      if (!raf && scene && (reduced ? needsStill : running())) raf = requestAnimationFrame(loop)
    }
    const size = () => {
      const w = root.querySelector<HTMLElement>('.dim-stage')!.clientWidth
      const h = root.querySelector<HTMLElement>('.dim-stage')!.clientHeight
      scene?.resize(w, h)
      frames = 0 // resizing produces slow frames: never let them trigger the adaptive-resolution downgrade
      needsStill = true
      kick()
    }
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; kick(); kickPulse() })
    io.observe(root)
    const ro = new ResizeObserver(size)
    ro.observe(root.querySelector('.dim-stage')!)
    const onVis = () => { kick(); kickPulse() }
    document.addEventListener('visibilitychange', onVis)
    cleanups.push(() => { io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis) })

    // ── The world (three.js is its own chunk) ───────────────────────────────────────────────────
    // QA switches: ?dimfallback (CSS world), ?dimclouds=0 / ?dimfrag=0 (WEB-02-equivalent scene), ?dimdpr=N (fixed DPR),
    // ?dimcheck (logo silhouette IoU on window.__fsLogoCheck).
    const qs = new URLSearchParams(window.location.search)
    const forceOff = qs.has('dimfallback')
    const forceDpr = qs.has('dimdpr') ? Number(qs.get('dimdpr')) || undefined : undefined
    if (!webglOk() || forceOff) { setGl('off'); glOff = true }
    else {
      import('./dimension-scene')
        .then(({ createDimensionScene }) => (disposed ? null : createDimensionScene(canvas, {
          tier: pickTier(), clouds: qs.get('dimclouds') !== '0', fragments: qs.get('dimfrag') !== '0', forceDpr, check: qs.has('dimcheck'),
        })))
        .then((s) => {
          if (!s) return
          if (disposed) { s.dispose(); return }
          scene = s
          startDpr = s.dpr; root.dataset.dpr = String(s.dpr) // the starting resolution is also the ceiling the adaptive loop may climb back to
          size()
          if (immerseRGB) scene.setImmerseColor(...immerseRGB)
          scene.render(cam.j, clock(), aw.v, beatAt(clock())) // first frame before revealing the canvas
          setGl('on')
          glReady = true
          markReady()
          kick()
        })
        .catch(() => { if (!disposed) { setGl('off'); glOff = true; markReady() } })
      const onLost = (e: Event) => { e.preventDefault(); scene = null; setGl('off'); glOff = true; markReady() }
      canvas.addEventListener('webglcontextlost', onLost)
      cleanups.push(() => canvas.removeEventListener('webglcontextlost', onLost))
    }

    if (reduced) {
      html.dataset.dimension = 'off'
      tlReady = true
      markReady()
      return () => {
        disposed = true
        cancelAnimationFrame(raf)
        cleanups.forEach((c) => c())
        scene?.dispose()
        delete html.dataset.dimension
      }
    }

    // The website's chrome stays hidden from the first frame until the visitor emerges.
    // Also follows the real scroll position (deep links like /#about can scroll after this runs), so the website's
    // navbar never stays hidden outside the intro.
    let lastDimP = ''
    const setDim = (v: 'on' | 'off') => { if (html.dataset.dimension !== v) html.dataset.dimension = v }
    const syncDimension = () => {
      if (window.scrollY >= (root.offsetHeight - window.innerHeight) * 0.99) setDim('off')
    }
    html.dataset.dimension = window.scrollY < (root.offsetHeight - window.innerHeight) * 0.99 ? 'on' : 'off'
    window.addEventListener('scroll', syncDimension, { passive: true })
    const syncT = window.setTimeout(syncDimension, 300)
    cleanups.push(() => { window.removeEventListener('scroll', syncDimension); window.clearTimeout(syncT) })

    // ── Scroll choreography ─────────────────────────────────────────────────────────────────────
    let revert: (() => void) | null = null
    let quietUntil = 0
    let userInput = false
    let playTl: { kill: () => void } | null = null
    let arrived = false
    let lastP = 0
    let wasOn = true
    // Cue crossings with hysteresis (no re-triggering while hovering on a threshold).
    const cueAbove = new Map<string, boolean>()

    // ── WEB-05.1, stages D-F: the original blob, revealed by pulling back from inside it ─────────
    // The hero's own children (frames image, copy, cue) are scaled up around the blob's centre and pinned
    // to the top of the screen, so the real blob fills the view with purple behind the stage. The stage's
    // fullscreen purple energy (tinted to the hero frames' own tone) cross-fades onto it; zooming back out
    // then reveals that the energy is the original blob, with the website around it. The hero section
    // itself is never transformed (the team's hero and blob code measure it), only its children, and only
    // between j 0.8 and 1; everything is restored afterwards.
    const hero = document.getElementById('top')
    const heroKids = hero ? (Array.from(hero.children) as HTMLElement[]) : []
    let zoomOn = false
    let kidOffsets: { left: number; top: number }[] = []
    const heroImg = heroKids.find((k) => k.tagName === 'IMG')
    let heroOrigin = { x: 0, y: 0 }
    let heroZ = 6
    const progressRef = { v: 0 }
    const sm = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
    const measureHero = () => {
      if (!hero) return null
      const W = window.innerWidth, H = window.innerHeight
      const pose = resolvePose(ANCHORS.hero, getBreakpoint(W))
      const heroH = hero.offsetHeight
      let cx = ((pose.x + 1) / 2) * W
      let cy = pose.ey !== undefined ? pose.ey * heroH : ((1 - pose.y) / 2) * H
      let r = (pose.s * Math.min(W * 0.95, H)) / 2
      if (W < 640) { cx = W * 0.3; cy = H * 0.42; r = Math.max(W, H) * 0.6 } // phones: the frames fill the view
      const far = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy))
      heroOrigin = { x: cx, y: cy }
      kidOffsets = heroKids.map((k) => ({ left: k.offsetLeft, top: k.offsetTop })) // cached: no layout reads per frame
      heroZ = Math.min(10, Math.max(3.5, far / (0.5 * r)))
      return { cx, cy, far, heroH, W }
    }
    const clearHero = () => {
      if (!zoomOn || !hero) return
      for (const k of heroKids) { k.style.transform = ''; k.style.transformOrigin = ''; k.style.willChange = k === heroImg && progressRef.v < 0.9995 ? 'transform' : ''; k.style.opacity = '' }
      hero.style.overflow = ''
      zoomOn = false
    }
    const applyHero = (j: number) => {
      if (!hero) return
      if (j <= 0.8 || j >= 0.9995) { clearHero(); return }
      const top = hero.getBoundingClientRect().top // the section's natural position (never transformed)
      const pull = sm(0.915, 0.985, j)
      const e = pull < 0.5 ? 4 * pull * pull * pull : 1 - Math.pow(-2 * pull + 2, 3) / 2
      const settle = sm(0.955, 0.998, j)
      let z = heroZ + (1 - heroZ) * e
      z *= 1 + Math.sin(settle * Math.PI * 2) * (1 - settle) * 0.016 * e // a soft elastic settle
      if (!zoomOn) { hero.style.overflow = 'visible'; zoomOn = true }
      // Only the frames image (the blob itself) zooms; the copy and buttons keep their size and rise in once
      // the blob has nearly settled (intentional order: blob, then typography; the navbar follows at p 0.99).
      const copyIn = sm(0.95, 0.99, j)
      if (kidOffsets.length !== heroKids.length) measureHero()
      heroKids.forEach((k, n) => {
        k.style.willChange = 'transform'
        if (k === heroImg) {
          k.style.transformOrigin = `${heroOrigin.x - kidOffsets[n].left}px ${heroOrigin.y - kidOffsets[n].top}px`
          k.style.transform = `translate3d(0, ${(-top).toFixed(1)}px, 0) scale(${z.toFixed(4)})`
        } else {
          k.style.transform = `translate3d(0, ${(-top + (1 - copyIn) * 18).toFixed(1)}px, 0)`
          k.style.opacity = copyIn.toFixed(3)
        }
      })
    }
    // The immersion takes the hero frames' own tone: average colour of the blob region the pull-back starts from.
    const sampleImmerse = async () => {
      const m = measureHero()
      if (!m) return
      try {
        const img = new Image()
        img.src = '/FSudoLabBackground/frame_0001_0.00s.webp'
        await img.decode()
        const scale = Math.max(m.W / img.naturalWidth, m.heroH / img.naturalHeight)
        const ox = m.W < 768 ? 0 : (m.W - img.naturalWidth * scale) / 2
        const oy = (m.heroH - img.naturalHeight * scale) / 2
        const rad = m.far / heroZ
        const c = document.createElement('canvas')
        c.width = c.height = 32
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(img, (m.cx - rad - ox) / scale, (m.cy - rad - oy) / scale, (2 * rad) / scale, (2 * rad) / scale, 0, 0, 32, 32)
        const d = g.getImageData(0, 0, 32, 32).data
        let r = 0, gg = 0, b = 0, n = 0
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++ }
        if (n) immerseRGB = [r / n / 255, gg / n / 255, b / n / 255]
        if (immerseRGB && scene) scene.setImmerseColor(...immerseRGB)
      } catch { /* keep the default palette tone */ }
    }
    void sampleImmerse()
    const onHeroResize = () => { measureHero(); void sampleImmerse() }
    window.addEventListener('resize', onHeroResize)
    cleanups.push(() => { window.removeEventListener('resize', onHeroResize); clearHero() })
    let info = { start: 0, end: 1 }
    const scrollTo = (y: number) => window.scrollTo(0, y)
    const yAt = (p: number) => info.start + (info.end - info.start) * p

    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return
      gsap.registerPlugin(ScrollTrigger)
      const ctx = gsap.context(() => {
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: root,
            start: 'top top',
            end: () => `+=${root.offsetHeight - window.innerHeight}`,
            scrub: 1,
            invalidateOnRefresh: true,
            snap: new URLSearchParams(window.location.search).has('nosnap')
              ? undefined
              : {
                  // Directional: rest on a composition you are already at, otherwise settle on the
                  // next one in the direction you scrolled. Quiet while Play or Enter is gliding.
                  snapTo: (value: number, self?: ScrollTrigger) => {
                    // never snap before the visitor's own input (a deep link or restored scroll must stay put)
                    if (!userInput || playTl || performance.now() < quietUntil) return self?.progress ?? value
                    const near = POINTS.find((p) => Math.abs(p - value) < 0.006)
                    if (near !== undefined) return near
                    return (self?.direction ?? 1) > 0
                      ? (POINTS.find((p) => p >= value) ?? 1)
                      : ([...POINTS].reverse().find((p) => p <= value) ?? 0)
                  },
                  delay: 0.25,
                  duration: { min: 0.6, max: 1.4 },
                  ease: 'power2.inOut',
                  inertia: false,
                },
            onUpdate: (self) => {
              progress = self.progress
              const t = progress * LEN
              setActive(t < 1.2 ? 0 : t < AWAKE + 1.6 ? 1 : t < AWAKE + 4.6 ? 2 : t < AWAKE + 8 ? 3 : 4)
              live.current.progress = progress
              progressRef.v = progress
              live.current.aw = aw.v
              audio.current?.update({ aw: aw.v, p: progress, j: cam.j })
              kickPulse()
              // WEB-07: write to the document only when a value really changes (each write on <html> invalidated the
              // whole page's styles on every scroll tick)
              const dp = progress.toFixed(3)
              // (WEB-07: written on its two consumers, not as an inherited property on the intro's root, which restyled all
              // ~50 of its elements on every change)
              if (dp !== lastDimP) {
                lastDimP = dp
                const vig = root.querySelector<HTMLElement>('.dim-vignette'), bar = root.querySelector<HTMLElement>('.dim-progress span')
                if (vig) vig.style.opacity = String(Math.max(0, 1 - progress * 1.1))
                if (bar) bar.style.transform = `scaleX(${dp})`
              }
              const moved = progress > 0.02
              if (moved !== root.hasAttribute('data-moved')) root.toggleAttribute('data-moved', moved)
              // the website's chrome returns last, once the blob has landed
              setDim(progress < 0.99 ? 'on' : 'off')
              for (const c of DIMENSION_AUDIO_CUES) {
                if (c.p <= 0) continue
                const above = cueAbove.get(c.id) ?? progress >= c.p
                if (!above && progress >= Math.min(c.p + 0.002, 0.9995)) { cueAbove.set(c.id, true); cue(c.id, 1) }
                else if (above && progress <= c.p - 0.002) { cueAbove.set(c.id, false); cue(c.id, -1) }
                else cueAbove.set(c.id, above)
              }
              const on = progress < 0.999
              if (on && !wasOn) cue('ambience', -1)
              wasOn = on
              lastP = progress
              // The page's smooth CSS scrolling would fight the scrub and the snap: off while here.
              const sb = progress < 1 ? 'auto' : ''
              if (html.style.scrollBehavior !== sb) html.style.scrollBehavior = sb
              // Arriving at the website: let the team's scene stepper ignore the tail of the gesture.
              if (progress >= 0.999 && !arrived && self.direction > 0) {
                arrived = true
                window.dispatchEvent(new Event('fs:intro-arrive'))
              } else if (progress < 0.99) arrived = false
              kick()
            },
            onRefresh: (self) => { info = { start: self.start, end: self.end } },
          },
        })
        // Chapter 00: the awakening (violet orb swells, opens onto the dimension), then the world's journey.
        tl.to(aw, { v: 1, duration: AWAKE }, 0)
        tl.to('.dim-dark', { autoAlpha: 0, duration: 1.5 }, 0.6) // the CSS darkness (seen only without WebGL)
        tl.to('.dim-cue', { autoAlpha: 0, duration: 0.4 }, 0.08)
        const o = AWAKE
        // Camera journey: one value, three gentle chapters.
        tl.to(cam, { j: 0.33, duration: 3 }, o)
        tl.to(cam, { j: 0.62, duration: 3 }, o + 3)
        tl.to(cam, { j: 1, duration: 4 }, o + 6)
        // Copy
        tl.fromTo('.dim-ch1', { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 1.75)
        tl.to('.dim-ch1', { autoAlpha: 0, y: -36, duration: 0.9, ease: 'power1.in' }, o + 0.7)
        tl.fromTo('.dim-ch2', { autoAlpha: 0, y: 32 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' }, o + 1.9)
        tl.to('.dim-ch2', { autoAlpha: 0, y: -28, duration: 0.7, ease: 'power1.in' }, o + 4.1)
        tl.fromTo('.dim-ch3', { autoAlpha: 0, y: 30, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'power2.out' }, o + 5.4)
        tl.fromTo('.dim-enter', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, o + 5.6)
        tl.to(['.dim-ch3', '.dim-enter'], { autoAlpha: 0, y: -24, duration: 0.6, ease: 'power1.in' }, o + 7.0)
        // Emergence (WEB-05): no flash. The chrome bows out during the metamorphosis; the world is erased
        // around the landing blob in the canvas; the stage hands over once the blob has landed.
        tl.to(['.dim-chrome', '.dim-rail'], { autoAlpha: 0, duration: 0.5 }, o + 8.4)
        tl.to('.dim-grain', { autoAlpha: 0, duration: 0.6 }, o + 8.8)
        // stage D: hand over to the (zoomed-in) original blob while the purple fills the whole view (j 0.885-0.915)
        tl.to('.dim-stage', { autoAlpha: 0, duration: 0.32 }, o + 8.79)
        tl.to({}, { duration: 0 }, LEN)
        // stages E-F follow the scrubbed timeline (every scrub tick, in both directions)
        tl.eventCallback('onUpdate', () => applyHero(cam.j))
        measureHero()
        // Promote the hero frames' layer now, at normal scale (a cheap raster in the dark), so the later zoom only
        // re-composites it instead of re-rasterising a huge enlarged layer on the first transition frame.
        if (heroImg && window.scrollY < info.end * 0.99) heroImg.style.willChange = 'transform'
      }, root)
      root.dataset.ready = 'true'
      tlReady = true
      markReady()
      if (window.scrollY < info.end) cue('ambience', 1)
      revert = () => ctx.revert()

      // Glide the native scroll position (used by Enter and Play); manual input always wins.
      const glide = (to: number, dur: number, onDone?: () => void) => {
        const proxy = { y: window.scrollY }
        return gsap.to(proxy, { y: to, duration: dur, ease: 'power2.inOut', onUpdate: () => scrollTo(proxy.y), onComplete: onDone })
      }
      const focusSite = () => {
        const hero = document.getElementById('top')
        if (!hero) return
        if (!hero.hasAttribute('tabindex')) hero.setAttribute('tabindex', '-1')
        hero.focus({ preventScroll: true })
      }
      api.current.stop = () => {
        playTl?.kill()
        playTl = null
        setPlaying(false)
        quietUntil = performance.now() + 400
      }
      api.current.enter = () => {
        api.current.stop()
        quietUntil = performance.now() + 1700
        glide(yAt(1), 1.3, focusSite)
      }
      api.current.play = () => {
        if (playTl) return api.current.stop()
        const tl = gsap.timeline({ onComplete: () => { playTl = null; setPlaying(false); focusSite() } })
        let from = window.scrollY
        for (const p of POINTS) {
          const y = yAt(p)
          if (y <= from + 4) continue
          const proxy = { y: from }
          tl.to(proxy, { y, duration: p === 1 ? 2.6 : 2.4, ease: 'power2.inOut', onUpdate: () => scrollTo(proxy.y) })
          if (p < 1) tl.to({}, { duration: 1.6 })
          from = y
        }
        playTl = tl
        setPlaying(true)
      }
      ScrollTrigger.refresh()
      // "Replay intro" (IntroGate): play the whole introduction through by itself, from the top
      // (0660: no automatic Play any more: the replay lands on the pitch-black opening and the visitor scrolls or presses
      // Play; the visitor's sound choice from this session comes back on)
      if (html.dataset.intro === 'replay') {
        delete html.dataset.intro
        window.scrollTo(0, 0)
        try { if (sessionStorage.getItem('fs-intro-sound') === '1') toggleRef.current?.() } catch { /* private mode */ }
      }
      // A link to a website section (e.g. /#about) lands on that section, even if the page scrolled before the
      // intro's layout and timeline were ready.
      let target: HTMLElement | null = null
      try { target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null } catch { /* malformed hash */ }
      // only if the visitor has not started scrolling meanwhile
      if (target && !root.contains(target) && !userInput) requestAnimationFrame(() => target.scrollIntoView({ behavior: 'instant' as ScrollBehavior }))
    })

    // Any manual input stops Play.
    const markInput = () => { userInput = true }
    ;(['wheel', 'touchstart', 'keydown', 'pointerdown'] as const).forEach((n) => window.addEventListener(n, markInput, { passive: true, once: true }))
    cleanups.push(() => (['wheel', 'touchstart', 'keydown', 'pointerdown'] as const).forEach((n) => window.removeEventListener(n, markInput)))
    const stopOnInput = (e: Event) => {
      if (!playTl) return
      if (e.type === 'keydown' && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes((e as KeyboardEvent).key)) return
      if (e.type === 'pointerdown' && (e.target as Element | null)?.closest?.('.dim-play')) return
      api.current.stop()
    }
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
    inputs.forEach((n) => window.addEventListener(n, stopOnInput, { passive: true }))
    cleanups.push(() => inputs.forEach((n) => window.removeEventListener(n, stopOnInput)))

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      playTl?.kill()
      cleanups.forEach((c) => c())
      revert?.()
      scene?.dispose()
      audio.current?.dispose()
      audio.current = null
      delete html.dataset.dimension
      html.style.scrollBehavior = ''
    }
  }, [])

  // Optional sound: the AudioContext is created inside this click (browsers block autoplay); the picture
  // never waits for it.
  const toggleSound = () => {
    const next = !sound
    try { sessionStorage.setItem('fs-intro-sound', next ? '1' : '0') } catch { /* private mode */ }
    if (next && !audio.current) {
      try { audio.current = createCinemaAudio(live.current.clock, { check: live.current.check }) } catch { return }
    }
    audio.current?.setEnabled(next)
    audio.current?.update({ aw: live.current.aw, p: live.current.progress, j: live.current.j })
    setSound(next)
  }
  toggleRef.current = toggleSound

  return (
    <section
      id="dimension"
      ref={rootRef}
      className="dim"
      data-mode={mode}
      data-gl={gl}
      data-loaded={loaded}
      aria-roledescription="cinematic introduction"
      aria-label="FSudoLab: Beyond Dimensions, a short cinematic introduction"
    >
      <div className="dim-stage">
        <div className="dim-backdrop" aria-hidden="true" />
        <div className="dim-dark" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          className="dim-canvas"
          role="img"
          aria-label="In darkness, a soft violet light pulses like a heartbeat. A violet glow swells across the view and opens onto a vast dimension: a polished graphite plain, monumental slabs and a colonnade whose warm lamps wake as you pass, toward a glowing gateway framed by three rings. Fragments of the FSudoLab logo assemble into the complete logo inside the gateway, then break into fragments and dust that are drawn into the portal; its violet energy then contracts into a soft, elastic violet form that becomes the FSudoLab blob as the website appears around it."
        />
        <div className="dim-vignette" aria-hidden="true" />
        <div className="dim-grain" aria-hidden="true" />
        <div className="dim-bloom" aria-hidden="true" />

        <p className="sr-only" role="status" aria-live="polite">
          {loaded ? 'Ready. Scroll down to begin the introduction, or use Skip intro.' : 'Preparing the cinematic introduction.'}
        </p>
        <div className="dim-chrome">
          <button type="button" className="dim-sound" aria-pressed={sound} onClick={toggleSound}>
            <span className="dim-sound-icon" aria-hidden="true" data-on={sound} />
            {sound ? 'Sound on' : 'Sound off'}
          </button>
          <a href="#top" className="dim-skip">
            Skip intro <span aria-hidden="true">↓</span>
          </a>
        </div>

        <div className="dim-copy dim-ch1">
          <p className="dim-eyebrow"><span className="dim-n">01</span> FSudoLab · Beyond dimensions</p>
          <h2 className="dim-title">Every idea begins somewhere unknown.</h2>
        </div>
        <div className="dim-copy dim-ch2">
          <p className="dim-eyebrow"><span className="dim-n">02</span> Beyond reality</p>
          <p className="dim-title">Where complexity becomes structure.</p>
        </div>
        <div className="dim-copy dim-ch3">
          <p className="dim-eyebrow"><span className="dim-n">03</span> The formation</p>
          <p className="dim-title dim-title-xl">
            Innovation conquers <em>limits.</em>
          </p>
        </div>
        <div className="dim-enter-wrap">
          {mode === 'still' ? (
            <a href="#top" className="dim-enter">Enter the website <span aria-hidden="true">↓</span></a>
          ) : (
            <button type="button" className="dim-enter" onClick={() => api.current.enter()}>
              Enter the website <span aria-hidden="true">↓</span>
            </button>
          )}
        </div>

        <p className="dim-cue" aria-hidden="true"><span /> Scroll to awaken</p>

        <div className="dim-rail">
          <button type="button" className="dim-play" aria-pressed={playing} onClick={() => api.current.play()}>
            <span className="dim-play-icon" aria-hidden="true" data-on={playing} />
            {playing ? 'Pause cinematic' : 'Play cinematic'}
          </button>
          <ol aria-label="Introduction chapters">
            {CHAPTERS.map((c, i) => (
              <li key={c.n} aria-current={active === i ? 'step' : undefined}>
                <span className="dim-n">{c.n}</span>
                <span className="dim-rail-label">{c.label}</span>
              </li>
            ))}
          </ol>
          <div className="dim-progress" aria-hidden="true"><span /></div>
        </div>
      </div>
    </section>
  )
}
