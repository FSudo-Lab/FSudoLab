'use client'

import { useEffect, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { createBlobPlate, frameUrl } from './blob-plate'

const chapters = [
  { id: 'origin', label: 'The origin', time: 0 },
  { id: 'beyond', label: 'Beyond limits', time: 5.9 },
  { id: 'motion', label: 'Ideas in motion', time: 10 },
] as const
const TIMELINE_LENGTH = 10

function scrollToTarget(top: number, reduced: boolean) {
  window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' })
}

export function CinemaExperience() {
  preload(frameUrl(1), { as: 'image', fetchPriority: 'high' })

  const rootRef = useRef<HTMLElement>(null)
  const plateRef = useRef<HTMLCanvasElement>(null)
  const plateWrapRef = useRef<HTMLDivElement>(null)
  const timelineInfo = useRef<{ start: number; end: number } | null>(null)
  const snapQuietUntil = useRef(0)
  const [active, setActive] = useState<(typeof chapters)[number]['id']>('origin')
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const root = rootRef.current!
    const plateCanvas = plateRef.current!
    const plateWrap = plateWrapRef.current!
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const isReduced = motionQuery.matches
    setReduced(isReduced)
    root.dataset.motion = isReduced ? 'reduce' : 'full'

    const shade = { value: 0 }

    let disposed = false
    let visible = true
    let raf = 0
    const plate = createBlobPlate(plateCanvas, { animated: !isReduced, onPlateColor: (c) => root.style.setProperty('--plate', c) })
    const cleanups: Array<() => void> = []

    const size = () => {
      const w = root.querySelector<HTMLElement>('.cinema-stage')!.clientWidth
      const h = root.querySelector<HTMLElement>('.cinema-stage')!.clientHeight
      plate.resize(w, h)
    }

    const loop = (now: number) => {
      raf = 0
      if (disposed) return
      if (shade.value < 0.999) {
        plate.tick(now)
      }
      if (visible && !document.hidden) raf = requestAnimationFrame(loop)
    }
    const kick = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop) }

    // Only render while the stage is on screen.
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; kick() }, { rootMargin: '10% 0px' })
    io.observe(root)
    const onVisibility = () => kick()
    document.addEventListener('visibilitychange', onVisibility)
    const ro = new ResizeObserver(size)
    ro.observe(root.querySelector('.cinema-stage')!)
    size()
    kick()
    cleanups.push(() => { io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVisibility) })

    // The rejected 3D logo treatment (logo-scene.ts / trace-logo.ts) was removed in the
    // development-baseline reconciliation; it is kept only in the WEB-01 backup.

    // Scroll choreography: one GSAP timeline, scrubbed.
    let revertGsap: (() => void) | null = null
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return
      gsap.registerPlugin(ScrollTrigger)
      const ctx = gsap.context(() => {
        if (isReduced) return
        // (The load-in, studio lights coming up on the blob, is pure CSS: it never waits for JS.)
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: root,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 1.1,
            // `?nosnap` is a QA switch so screenshots can rest between chapters.
            snap: new URLSearchParams(window.location.search).has('nosnap')
              ? undefined
              : {
                  // Directional chapter snap: rest on a label you are already near, otherwise
                  // settle on the next label in the scroll direction. Quiet during rail jumps.
                  snapTo: (value: number, self?: { direction: number }) => {
                    if (performance.now() < snapQuietUntil.current) return self && 'progress' in self ? (self as { progress: number }).progress : value
                    const points = chapters.map((c) => c.time / TIMELINE_LENGTH)
                    const near = points.find((p) => Math.abs(p - value) < 0.005)
                    if (near !== undefined) return near
                    return (self?.direction ?? 1) > 0
                      ? (points.find((p) => p >= value) ?? 1)
                      : ([...points].reverse().find((p) => p <= value) ?? 0)
                  },
                  duration: { min: 0.25, max: 0.9 }, delay: 0.12, ease: 'power1.inOut' },
            onUpdate: (self) => {
              const t = self.progress * TIMELINE_LENGTH
              setActive(t < 4.2 ? 'origin' : t < 8.6 ? 'beyond' : 'motion')
              root.style.setProperty('--progress', self.progress.toFixed(4))
            },
            onRefresh: (self) => { timelineInfo.current = { start: self.start, end: self.end } },
          },
        })
        tl.addLabel('origin', 0)
        // Chapter 1 -> 2: the copy steps aside, the camera eases toward the blob
        tl.to('.cinema-ch1', { opacity: 0, y: -40, duration: 1.2, ease: 'power1.in' }, 1.2)
        tl.to('.cinema-scroll-cue', { opacity: 0, duration: 0.6 }, 0.6)
        tl.fromTo(plateWrap, { scale: 1, xPercent: 0 }, { scale: 1.12, xPercent: -3, duration: 4.2, ease: 'power1.inOut' }, 1.4)
        tl.fromTo('[data-line="1"]', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 2.5)
        tl.to('[data-line="1"]', { opacity: 0, y: -16, duration: 0.4 }, 3.8)
        tl.fromTo('[data-line="2"]', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 4.1)
        tl.to('[data-line="2"]', { opacity: 0, y: -16, duration: 0.4 }, 5.2)
        tl.fromTo('[data-line="3"]', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 5.4)
        tl.addLabel('beyond', chapters[1].time)
        tl.to('[data-line="3"]', { opacity: 0, y: -16, duration: 0.4 }, 6.9)
        // Into the idea: the camera dives into the blob's dark core
        tl.to(plateWrap, { scale: 5.2, xPercent: 0, duration: 3.0, ease: 'power1.in' }, 6.8)
        tl.to(shade, { value: 1, duration: 1.3, ease: 'power1.in', onUpdate: () => root.style.setProperty('--shade', String(shade.value)) }, 8.5)
        tl.to(['.cinema-chrome', '.cinema-rail'], { autoAlpha: 0, duration: 0.6 }, 8.8)
        tl.fromTo('.cinema-ch3', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 9.3)
        tl.addLabel('motion', TIMELINE_LENGTH)
        tl.to({}, { duration: 0 }, TIMELINE_LENGTH)
      }, root)
      root.dataset.ready = 'true'
      revertGsap = () => ctx.revert()
      ScrollTrigger.refresh()
    })

    const onMotionChange = () => window.location.reload()
    motionQuery.addEventListener('change', onMotionChange)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      motionQuery.removeEventListener('change', onMotionChange)
      cleanups.forEach((c) => c())
      revertGsap?.()
      plate.dispose()
    }
  }, [])

  const goToChapter = (id: (typeof chapters)[number]['id']) => {
    snapQuietUntil.current = performance.now() + 800
    const chapter = chapters.find((c) => c.id === id)!
    const info = timelineInfo.current
    if (id === 'motion' || !info) {
      const target = id === 'motion' ? document.getElementById('showcase') : rootRef.current
      if (target) scrollToTarget(target.getBoundingClientRect().top + window.scrollY, reduced)
      return
    }
    // Instant scroll; the timeline's 1.1 s scrub glides the scene to the chapter, so nothing fights the snap.
    scrollToTarget(info.start + (info.end - info.start) * (chapter.time / TIMELINE_LENGTH), true)
  }

  const skipIntro = () => {
    // The intro hands off to the actual FSudoLab website (the development-branch story site at /).
    window.location.assign('/')
  }

  return (
    <section id="top" ref={rootRef} className="cinema" aria-labelledby="cinema-title">
      <div className="cinema-stage">
        <div ref={plateWrapRef} className="cinema-plate">
          <canvas ref={plateRef} role="img" aria-label="FSudoLab's signature organic purple form, slowly moving" />
        </div>
        <div className="cinema-scrim" aria-hidden="true" />
        <div className="cinema-shade" aria-hidden="true" />
        <div className="cinema-lights" aria-hidden="true" />

        <div className="cinema-chrome">
          <button type="button" className="cinema-skip" onClick={skipIntro}>
            Skip intro <span aria-hidden="true">↓</span>
          </button>
        </div>

        <div className="cinema-ch1">
          <p className="cinema-eyebrow" data-rise>Digital innovation studio</p>
          <h1 id="cinema-title" className="cinema-wordmark" data-rise>
            FSudo<span>Lab</span>
          </h1>
          <p className="cinema-tagline" data-rise>Innovation conquers limits.</p>
          <p className="cinema-lead" data-rise>
            We partner with ambitious teams to turn complex challenges into clear, useful, and beautifully engineered digital experiences.
          </p>
        </div>

        <div className="cinema-lines">
          <p data-line="1">Every product starts as an idea.</p>
          <p data-line="2">We make complexity feel possible.</p>
          <p data-line="3">
            Not made to fit everyone. <em>Engineered to fit you.</em>
          </p>
        </div>

        <div className="cinema-ch3" aria-hidden={!reduced ? undefined : true}>
          <span className="cinema-index">03</span> Ideas in motion
        </div>

        <p className="cinema-scroll-cue" aria-hidden="true">
          <span /> Scroll
        </p>

        <nav className="cinema-rail" aria-label="Introduction chapters">
          <ol>
            {chapters.map((c, i) => (
              <li key={c.id}>
                <button type="button" onClick={() => goToChapter(c.id)} aria-current={active === c.id ? 'step' : undefined}>
                  <span className="cinema-index">0{i + 1}</span>
                  <span className="cinema-rail-label">{c.label}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="cinema-progress" aria-hidden="true"><span /></div>
        </nav>
      </div>
      {/* Reduced motion has no scroll scene, so the three lines are shown here as plain text instead. */}
      {reduced && (
        <div className="cinema-lines-static">
          <p>Every product starts as an idea.</p>
          <p>We make complexity feel possible.</p>
          <p>
            Not made to fit everyone. <em>Engineered to fit you.</em>
          </p>
        </div>
      )}
    </section>
  )
}
