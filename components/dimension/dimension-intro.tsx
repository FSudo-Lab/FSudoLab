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
// a violet heartbeat (62 BPM, double beat) pulses while the visitor is idle; the first scroll opens an eye,
// the camera dives into its pupil and emerges into the dimension. Optional procedural heartbeat sound.
//
// Scroll budget: 380svh desktop / 330svh phones from the first frame to the settled website.
// Skip intro = a jump link to #top (the team's JumpTransition). Enter website = a 1.3 s glide.
// Play = drives the native scroll through the compositions; any wheel, touch or key stops it.
// Reduced motion: one still frame at the gateway, no scrub, no overlap. No WebGL: a CSS backdrop.

import { useEffect, useRef, useState } from 'react'
import type { DimensionScene, DimensionTier } from './dimension-scene'
import { createCinemaAudio, type CinemaAudio } from './cinema-audio'
import { beatAt, createClock } from './heartbeat'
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
  { id: 'ambience', p: 0, note: 'heartbeat (idle, chapter 00), blending into the dimension ambience as the eye opens' },
  { id: 'eye', p: 0.012, note: 'first scroll: the eye begins to open (soft airy swell) [WEB-04, sounded]' },
  { id: 'transition', p: 0.081, note: 'the camera dives into the pupil and emerges (spatial whoosh) [WEB-04, sounded]' },
  { id: 'awakened', p: 0.194, note: 'chapter 01 reached: the world, heartbeat now gone' },
  { id: 'fragments', p: 0.414, note: 'logo shards leave their resting places (j 0.3)' },
  { id: 'rings', p: 0.444, note: 'rings leave their orbits (j 0.34); they lock at p 0.661' },
  { id: 'assembled', p: 0.661, note: 'official logo complete + lighting accent (j 0.6)' },
  { id: 'portal', p: 0.958, note: 'gateway membrane opens (j 0.95)' },
  { id: 'emergence', p: 1, note: 'website reached; ambience fades out' },
] as const

function pickTier(): DimensionTier {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency || 4
  const memory = nav.deviceMemory ?? 4
  const coarse = window.matchMedia('(pointer: coarse)').matches
  if (coarse) return cores >= 6 && memory >= 4 ? 'mid' : 'low'
  if (cores >= 8 && memory >= 6) return 'high'
  return cores >= 4 ? 'mid' : 'low'
}

function webglOk() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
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
  const audio = useRef<CinemaAudio | null>(null)
  const live = useRef<{ clock: () => number; aw: number; progress: number }>({ clock: () => 0, aw: 0, progress: 0 })

  useEffect(() => {
    const root = rootRef.current!
    const canvas = canvasRef.current!
    const html = document.documentElement
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMode(reduced ? 'still' : 'motion')

    const cam = { j: reduced ? 0.62 : 0 }
    const aw = { v: reduced ? 1 : 0 }
    const clock = createClock()
    live.current.clock = clock
    let scene: DimensionScene | null = null
    let disposed = false
    let visible = true
    let progress = 0
    let raf = 0
    let needsStill = true
    const cleanups: Array<() => void> = []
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
    const loop = (now: number) => {
      raf = 0
      if (disposed || !scene) return
      const t = clock()
      if (reduced) {
        if (needsStill) scene.render(cam.j, 8)
        needsStill = false
        return
      }
      scene.render(cam.j, t, aw.v, beatAt(t))
      // Adaptive resolution: if the device can't hold ~45 fps after warm-up, render fewer pixels.
      frames++
      if (frames === 40) sampleStart = now
      if (frames === 130) {
        const ms = (now - sampleStart) / 90
        if (ms > 22 && scene.dpr > 0.75 && !forceDpr) scene.setDpr(scene.dpr - 0.25)
        frames = 0
      }
      kick()
    }
    const running = () => visible && !document.hidden && progress < 0.9995
    const kick = () => {
      if (!raf && scene && (reduced ? needsStill : running())) raf = requestAnimationFrame(loop)
    }
    const size = () => {
      const w = root.querySelector<HTMLElement>('.dim-stage')!.clientWidth
      const h = root.querySelector<HTMLElement>('.dim-stage')!.clientHeight
      scene?.resize(w, h)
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
          size()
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
    html.dataset.dimension = window.scrollY < (root.offsetHeight - window.innerHeight) * 0.955 ? 'on' : 'off'

    // ── Scroll choreography ─────────────────────────────────────────────────────────────────────
    let revert: (() => void) | null = null
    let quietUntil = 0
    let playTl: { kill: () => void } | null = null
    let arrived = false
    let lastP = 0
    let wasOn = true
    const cue = (id: string, direction: 1 | -1) => {
      audio.current?.cue(id, direction)
      window.dispatchEvent(new CustomEvent('fs:dimension-cue', { detail: { id, direction } }))
    }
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
                    if (playTl || performance.now() < quietUntil) return self?.progress ?? value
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
              live.current.aw = aw.v
              audio.current?.update(aw.v, progress)
              kickPulse()
              root.style.setProperty('--dim-p', progress.toFixed(4))
              html.dataset.dimension = progress < 0.955 ? 'on' : 'off'
              for (const c of DIMENSION_AUDIO_CUES) {
                if (c.p > 0 && lastP < c.p && progress >= c.p) cue(c.id, 1)
                else if (c.p > 0 && progress < c.p && lastP >= c.p) cue(c.id, -1)
              }
              const on = progress < 0.999
              if (on && !wasOn) cue('ambience', -1)
              wasOn = on
              lastP = progress
              // The page's smooth CSS scrolling would fight the scrub and the snap: off while here.
              html.style.scrollBehavior = progress < 1 ? 'auto' : ''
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
        // Chapter 00: the awakening (eye opens, dive into the pupil, emergence), then the world's journey.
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
        // Emergence: light swells as the membrane nears, the chrome bows out, the stage hands over.
        tl.fromTo('.dim-bloom', { opacity: 0 }, { opacity: 1, duration: 1.0, ease: 'sine.in' }, o + 8.6)
        tl.to('.dim-bloom', { opacity: 0, duration: 0.5, ease: 'sine.out' }, o + 9.5)
        tl.to(['.dim-chrome', '.dim-rail'], { autoAlpha: 0, duration: 0.5 }, o + 8.4)
        tl.to('.dim-stage', { autoAlpha: 0, duration: 0.15 }, o + 9.85)
        tl.to({}, { duration: 0 }, LEN)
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
    })

    // Any manual input stops Play.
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
    if (next && !audio.current) {
      try { audio.current = createCinemaAudio(live.current.clock) } catch { return }
    }
    audio.current?.setEnabled(next)
    audio.current?.update(live.current.aw, live.current.progress)
    setSound(next)
  }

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
          aria-label="In darkness, a soft violet light pulses like a heartbeat. An eye opens on a violet iris, and the view passes through its pupil into a vast violet dimension: a polished graphite plain, monumental slabs and a colonnade, toward a glowing gateway framed by three rings. Fragments of the FSudoLab logo drift toward the gateway and assemble into the complete logo as the rings lock into alignment."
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
