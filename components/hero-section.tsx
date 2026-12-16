'use client'

import Magnet from '@/components/react-bits/Magnet'
import { ArrowUpRight, RotateCcw, Star } from 'lucide-react'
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

  // Hero blob artwork stays crisp in #top (the slow dropping-blob hand-off transition is removed).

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
      image.onerror = () => countLoadedFrame(index)
      return image
    })

    // Wait until the cinematic intro has handed over, then load the 120 hero frames in fast batches
    // (10 at a time) so the hero blob animates quickly without freezing the handover frame.
    const html = document.documentElement
    let started = false
    let batchTimer = 0
    const start = () => {
      if (started || !isActive) return
      started = true
      let cursor = 0
      const pump = () => {
        if (!isActive || cursor >= frameCount) return
        const end = Math.min(frameCount, cursor + 10)
        for (let i = cursor; i < end; i++) frames[i]!.src = frameUrl(i + 1)
        cursor = end
        if (cursor < frameCount) batchTimer = window.setTimeout(pump, 28)
      }
      batchTimer = window.setTimeout(pump, 180)
    }
    const mo = new MutationObserver(() => { if (html.dataset.dimension !== 'on') start() })
    if (html.dataset.dimension === 'on') {
      mo.observe(html, { attributes: true, attributeFilter: ['data-dimension'] })
    } else start()

    return () => {
      mo.disconnect()
      window.clearTimeout(batchTimer)
      isActive = false
      frames.forEach((image) => {
        image.onload = null
      })
    }
  }, [])

  useEffect(() => {
    if (!allFramesLoaded) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let direction = 1
    let currentFrame = 1
    let rafId = 0
    let lastTime = 0
    let accumulator = 0
    let onScreen = true

    const hero = document.getElementById('top')
    const io = new IntersectionObserver(([e]) => {
      onScreen = !!e?.isIntersecting
      hero?.toggleAttribute('data-offscreen', !onScreen)
      if (onScreen) lastTime = 0
    })
    if (hero) io.observe(hero)

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick)
      if (!onScreen || document.hidden) return
      if (!lastTime) {
        lastTime = now
        return
      }
      const dt = Math.min(100, now - lastTime)
      lastTime = now
      accumulator += dt
      if (accumulator < frameDuration) return

      const steps = Math.min(3, Math.floor(accumulator / frameDuration))
      accumulator -= steps * frameDuration

      for (let s = 0; s < steps; s++) {
        if (currentFrame === frameCount) direction = -1
        if (currentFrame === 1) direction = 1
        currentFrame += direction
      }

      const img = imgRef.current
      if (img && img.style.opacity !== '0') img.src = frameUrl(currentFrame)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      io.disconnect()
    }
  }, [allFramesLoaded])

  return (
    <section id="top" data-bg="#f5f3ef" data-theme="light" data-blob-anchor="hero" className={`relative isolate z-[2] min-h-svh overflow-hidden px-6 pb-20 pt-32 transition-colors duration-700 lg:px-10 lg:py-28 ${live ? 'bg-transparent' : 'bg-[#f5f3ef]'}`}>
      <img ref={imgRef} src={frameUrl(1)} alt="" aria-hidden="true" decoding="async" className="hero-frames absolute inset-0 h-full w-full object-cover object-left will-change-transform md:object-center" />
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
              <a href={story.contact.mailto} className="fs-btn fs-btn-primary">
                {story.hero.primary} <ArrowUpRight aria-hidden className="h-4 w-4" />
              </a>
            </Magnet>
            <a href="http://portfolio.fsudolab.com/" target="_blank" rel="noopener noreferrer" className="fs-link text-white lg:text-[#0B0912]">{story.hero.secondary}</a>
          </div>
          <dl className="mt-10 flex flex-wrap items-center gap-x-10 gap-y-4 border-t border-white/20 pt-6 lg:border-[#0B0912]/10">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75 lg:text-[#5b5272]">Projects</dt>
              <dd className="fs-display mt-1 text-3xl font-semibold tracking-[-0.03em] text-white lg:text-[#0B0912]">
                20<span className="text-[#E9D9FF] lg:text-[#7136D0]">+</span>
              </dd>
            </div>
            <div className="h-9 w-px bg-white/20 lg:bg-[#0B0912]/12" aria-hidden="true" />
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75 lg:text-[#5b5272]">Partner rating</dt>
              <dd className="fs-display mt-1 flex items-center gap-2 text-3xl font-semibold tracking-[-0.03em] text-white lg:text-[#0B0912]">
                <span>4.7</span>
                <span className="flex items-center gap-0.5 text-[#FBBF24] lg:text-[#7136D0]" aria-label="4.7 out of 5 stars">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />
                  ))}
                  <span className="relative inline-block h-3.5 w-3.5" aria-hidden="true">
                    <Star className="h-3.5 w-3.5 opacity-30" />
                    <span className="absolute inset-y-0 left-0 w-[70%] overflow-hidden">
                      <Star className="h-3.5 w-3.5 fill-current" />
                    </span>
                  </span>
                </span>
              </dd>
            </div>
          </dl>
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
