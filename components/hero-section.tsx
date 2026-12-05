'use client'

import Magnet from '@/components/react-bits/Magnet'
import { ArrowUpRight, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

const frameCount = 120
const frameDuration = 1000 / 30

const frameUrl = (frame: number) => {
  const timestamp = ((frame - 1) / 30).toFixed(2)
    return `/FSudoLabBackground/frame_${String(frame).padStart(4, '0')}_${timestamp}s.webp`
}

export function HeroSection() {
  const [allFramesLoaded, setAllFramesLoaded] = useState(false)
  // The original frame animation plays in the hero. When the moving signature blob is
  // running, it sits exactly behind the animated blob; as you scroll, the frames fade
  // out and the moving blob is revealed in the same spot, then travels down the page.
  // Without WebGL / with data saver the frames simply stay.
  const [live, setLive] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const sync = () => setLive(document.documentElement.dataset.blobLive === '1')
    sync()
    window.addEventListener('blob-live', sync)
    return () => window.removeEventListener('blob-live', sync)
  }, [])

  // Scroll-driven hand-over: frames fully visible at the top, gone after ~28% of a screen.
  useEffect(() => {
    const img = imgRef.current
    if (!img || !live) return
    let raf = 0
    const update = () => {
      raf = 0
      // Measured from the hero's own position (the brand intro sits above it).
      const scrolled = -(img.parentElement?.getBoundingClientRect().top ?? 0)
      // Desktop: the artwork melts into the moving blob over the first quarter screen of scroll.
      // Phones/tablets put white text on the artwork, so there the same melt starts a little later
      // (once the text has scrolled up out of the way).
      const small = window.innerWidth < 1024
      const k = small
        ? Math.min(1, Math.max(0, (scrolled / window.innerHeight - 0.35) / 0.45))
        : Math.min(1, Math.max(0, scrolled / (window.innerHeight * 0.24)))
      const e = k * k * (3 - 2 * k)
      // Blur while fading so the two blobs melt together instead of showing a sharp double image.
      img.style.opacity = String(1 - e)
      img.style.filter = e > 0 ? `blur(${e * 18}px)` : ''
      // Tell the moving blob how visible it may be: hidden while the hero artwork shows (so it
      // never peeks through as a second blob), fading in only as it takes over.
      const handoff = e
      ;(window as Window & { __fsHeroHandoff?: number }).__fsHeroHandoff = handoff
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      img.style.opacity = ''
      img.style.filter = ''
      delete (window as Window & { __fsHeroHandoff?: number }).__fsHeroHandoff
    }
  }, [live])

  useEffect(() => {
    let loadedFrames = 0
    let isActive = true
    const countedFrames = new Set<number>()
    const countLoadedFrame = (index: number) => {
      if (countedFrames.has(index)) return
      countedFrames.add(index)
      loadedFrames += 1
      if (isActive && loadedFrames === frameCount) setAllFramesLoaded(true)
    }
    const frames = Array.from({ length: frameCount }, (_, index) => {
      const image = new window.Image()
      image.decoding = 'async'
      image.onload = () => {
        // Decode ahead of time so swapping frames later never stalls a frame.
        image.decode?.().catch(() => {}).finally(() => countLoadedFrame(index))
      }
      return image
    })

    // WEB-07: the 120 frames (~2.9 MB) wait while the cinematic intro is on screen (they competed with the intro's own
    // loading, badly on slow networks); they start once the intro has handed over, or after 5 s of idle time
    const html = document.documentElement
    let started = false, idleT = 0
    const start = () => {
      if (started || !isActive) return
      started = true
      frames.forEach((image, index) => { image.src = frameUrl(index + 1) })
    }
    const mo = new MutationObserver(() => { if (html.dataset.dimension !== 'on') start() })
    if (html.dataset.dimension === 'on' || (!html.dataset.dimension && document.getElementById('dimension'))) {
      mo.observe(html, { attributes: true, attributeFilter: ['data-dimension'] })
      idleT = window.setTimeout(() => {
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
        if (ric) ric(start, { timeout: 3000 }); else start()
      }, 5000)
    } else start()

    return () => {
      mo.disconnect()
      window.clearTimeout(idleT)
      isActive = false
      frames.forEach((image) => {
        image.onload = null
      })
    }
  }, [])

  useEffect(() => {
    if (!allFramesLoaded) return

    let direction = 1
    let currentFrame = 1
    let animation = 0

    const advanceFrame = () => {
      if (currentFrame === frameCount) direction = -1
      if (currentFrame === 1) direction = 1

      currentFrame += direction
      // Swap the picture directly (no React re-render of the whole hero 30 times a second),
      // and only while the hero is on screen and its frames are still showing.
      const img = imgRef.current
      if (img && onScreen && img.style.opacity !== '0') img.src = frameUrl(currentFrame)

      animation = window.setTimeout(advanceFrame, frameDuration)
    }

    let onScreen = true
    const hero = document.getElementById('top')
    const io = new IntersectionObserver(([e]) => { onScreen = !!e?.isIntersecting; hero?.toggleAttribute('data-offscreen', !onScreen) })
    if (hero) io.observe(hero)
    animation = window.setTimeout(advanceFrame, frameDuration)

    return () => {
      window.clearTimeout(animation)
      io.disconnect()
    }
  }, [allFramesLoaded])

  return (
    <section id="top" data-bg="#f5f3ef" data-theme="light" data-blob-anchor="hero" className={`relative isolate z-[2] min-h-svh overflow-hidden px-6 pb-20 pt-32 transition-colors duration-700 lg:px-10 lg:py-28 ${live ? 'bg-transparent' : 'bg-[#f5f3ef]'}`}>
      <img ref={imgRef} src={frameUrl(1)} alt="" aria-hidden="true" className="hero-frames absolute inset-0 h-full w-full object-cover object-left md:object-center" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div className="relative hidden min-h-[430px] lg:block" aria-hidden="true" />
        {/* WEB-06: tagline + verified lead, one primary business CTA, one exploration CTA; no statistics. WEB-06.1: no kicker. */}
        <div className="relative z-10 max-w-xl p-1 text-white [text-shadow:0_2px_18px_rgba(20,16,64,0.72)] lg:justify-self-end lg:p-0 lg:text-[#0B0912] lg:[text-shadow:none]">
          <h1 className="fs-display max-w-[10ch] text-[clamp(3rem,6.4vw,6.2rem)] lg:max-w-none font-semibold leading-[0.95] tracking-[-0.045em] text-white lg:text-[#0B0912]">
            {story.hero.title} <span className="text-[#E9D9FF] lg:text-[#7136D0]">{story.hero.accent}</span>
          </h1>
          <p className="mt-7 max-w-sm text-lg leading-8 text-white/90 lg:max-w-md lg:text-[#3d3550]">{story.hero.body}</p>
          <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
            {/* WEB-06.4: a restrained magnetic pull on desktop (React Bits Magnet; off for touch and reduced motion) */}
            <Magnet padding={70} magnetStrength={5} maxOffset={10}>
              <a href="#contact" className="fs-btn fs-btn-primary">
                {story.hero.primary} <ArrowUpRight aria-hidden className="h-4 w-4" />
              </a>
            </Magnet>
            <a href="#process" className="fs-link text-white lg:text-[#0B0912]">{story.hero.secondary}</a>
          </div>
        </div>
      </div>
      {/* Sudo pass: the intro is not reachable by scrolling once seen; it can be replayed from here */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event('fs:intro-replay'))}
        className="intro-replay absolute bottom-8 left-6 z-10 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#4a4060] lg:left-10"
        aria-label="Replay the cinematic intro"
      >
        <RotateCcw aria-hidden className="h-3.5 w-3.5" /> Replay intro
      </button>
      <a href="#about" className={`scroll-cue absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#4a4060]`}>
        {story.hero.scrollCue}
        <span className="scroll-cue-line" aria-hidden="true" />
      </a>
    </section>
  )
}
