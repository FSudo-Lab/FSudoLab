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
  const [live, setLive] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const framesRef = useRef<HTMLImageElement[]>([])

  useEffect(() => {
    const sync = () => setLive(document.documentElement.dataset.blobLive === '1')
    sync()
    window.addEventListener('blob-live', sync)
    return () => window.removeEventListener('blob-live', sync)
  }, [])

  // Preload all 120 frames and keep them referenced in framesRef so the browser
  // never evicts or re-decodes them when scrolling down and back up to #top.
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
        image.decode?.().catch(() => {}).finally(() => countLoadedFrame(index))
      }
      image.onerror = () => countLoadedFrame(index)
      return image
    })
    framesRef.current = frames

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
    const mo = new MutationObserver(() => {
      if (html.dataset.dimension !== 'on') start()
    })
    if (html.dataset.dimension === 'on') {
      mo.observe(html, { attributes: true, attributeFilter: ['data-dimension'] })
    } else start()

    return () => {
      mo.disconnect()
      window.clearTimeout(batchTimer)
      isActive = false
      frames.forEach((image) => {
        image.onload = null
        image.onerror = null
      })
    }
  }, [])

  // Draw frames onto a persistent 2D canvas (never swaps <img src>, eliminating
  // async-decode blinking/glitching when scrolling back up into #top).
  useEffect(() => {
    if (!allFramesLoaded) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { alpha: false })
    if (!canvas || !ctx) return

    let direction = 1
    let currentFrame = 1
    let lastDrawn = -1
    let rafId = 0
    let lastTime = 0
    let accumulator = 0
    let onScreen = true
    let cw = 0
    let ch = 0

    const drawFrame = (idx: number, force = false) => {
      if (!force && idx === lastDrawn) return
      const img = framesRef.current[idx - 1]
      if (!img || !img.complete || img.naturalWidth === 0) return

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      const targetW = Math.max(1, Math.round(rect.width * dpr))
      const targetH = Math.max(1, Math.round(rect.height * dpr))
      if (targetW !== cw || targetH !== ch) {
        cw = targetW
        ch = targetH
        canvas.width = cw
        canvas.height = ch
      }

      const iw = img.naturalWidth
      const ih = img.naturalHeight
      const scale = Math.max(cw / iw, ch / ih)
      const dw = iw * scale
      const dh = ih * scale
      // Match object-left on mobile (<768px) and object-center on md+
      const dx = window.innerWidth >= 768 ? (cw - dw) * 0.5 : 0
      const dy = (ch - dh) * 0.5

      ctx.drawImage(img, dx, dy, dw, dh)
      lastDrawn = idx
    }

    drawFrame(1, true)

    const onResize = () => drawFrame(currentFrame, true)
    window.addEventListener('resize', onResize, { passive: true })

    const hero = document.getElementById('top')
    const io = new IntersectionObserver(([e]) => {
      onScreen = !!e?.isIntersecting
      hero?.toggleAttribute('data-offscreen', !onScreen)
      if (onScreen) {
        lastTime = 0
        drawFrame(currentFrame, true)
      }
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

      drawFrame(currentFrame)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      io.disconnect()
    }
  }, [allFramesLoaded])

  return (
    <section id="top" data-bg="#f5f3ef" data-theme="light" data-blob-anchor="hero" className={`relative isolate z-[2] min-h-svh overflow-hidden px-6 pb-20 pt-32 transition-colors duration-700 lg:px-10 lg:py-28 ${live ? 'bg-transparent' : 'bg-[#f5f3ef]'}`}>
      {/* Static first-frame fallback underneath; canvas paints smoothly on top once ready with zero blinking */}
      <img src={frameUrl(1)} alt="" aria-hidden="true" decoding="sync" className="hero-frames absolute inset-0 h-full w-full object-cover object-left md:object-center" />
      <canvas ref={canvasRef} aria-hidden="true" className={`hero-frames pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300 ${allFramesLoaded ? 'opacity-100' : 'opacity-0'}`} />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div className="relative hidden min-h-[430px] lg:block" aria-hidden="true" />
        <div className="relative z-10 max-w-xl p-1 text-white [text-shadow:0_2px_18px_rgba(20,16,64,0.72)] lg:justify-self-end lg:p-0 lg:text-[#0B0912] lg:[text-shadow:none]">
          <h1 className="fs-display max-w-[10ch] text-[clamp(3rem,6.4vw,6.2rem)] lg:max-w-none font-semibold leading-[0.95] tracking-[-0.045em] text-white lg:text-[#0B0912]">
            {story.hero.title} <span className="text-[#E9D9FF] lg:text-[#7136D0]">{story.hero.accent}</span>
          </h1>
          <p className="mt-7 max-w-sm text-lg leading-8 text-white/90 lg:max-w-md lg:text-[#3d3550]">{story.hero.body}</p>
          <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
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
                <span>5.0</span>
                <span className="flex items-center gap-0.5 text-[#FBBF24] lg:text-[#7136D0]" aria-label="5.0 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />
                  ))}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </div>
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
