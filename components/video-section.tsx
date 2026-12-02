'use client'

import { useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// The showcase film, given its own scene (WEB-02). The section holds still while a true 16:9 frame
// grows from a rounded window to its full size (the team's scene idea, kept), then waits on its poster.
// Nothing downloads and nothing plays until the visitor presses Play: then it plays with its own
// soundtrack and native controls, and it pauses when scrolled away. Reduced motion: no growing.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const ease = (t: number) => t * t * (3 - 2 * t)

export function VideoSection() {
  const v = story.film
  const sectionRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [pinned, setPinned] = useState(true)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const set = () => setPinned(!mq.matches)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [])

  // Scroll-driven growth (eased toward the scroll position so it glides).
  useEffect(() => {
    const sec = sectionRef.current
    if (!sec || !pinned) return
    let frame = 0
    let shown = -1
    const update = () => {
      frame = 0
      const r = sec.getBoundingClientRect()
      const span = Math.max(1, r.height - window.innerHeight)
      const target = clamp01((window.innerHeight * 0.35 - r.top) / (span + window.innerHeight * 0.35))
      shown = shown < 0 ? target : shown + (target - shown) * 0.18
      if (Math.abs(target - shown) < 0.0005) shown = target
      sec.style.setProperty('--grow', ease(clamp01(shown / 0.6)).toFixed(4))
      if (shown !== target) frame = requestAnimationFrame(update)
    }
    const req = () => { if (!frame) frame = requestAnimationFrame(update) }
    const onJump = () => { shown = -1; req() }
    update()
    window.addEventListener('fs:jump', onJump)
    window.addEventListener('scroll', req, { passive: true })
    window.addEventListener('resize', req)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('fs:jump', onJump)
      window.removeEventListener('scroll', req)
      window.removeEventListener('resize', req)
    }
  }, [pinned])

  // Courtesy: pause when the film leaves the screen (never auto-plays).
  useEffect(() => {
    const vid = videoRef.current
    if (!vid) return
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting && !vid.paused && document.pictureInPictureElement !== vid) vid.pause()
    })
    io.observe(vid)
    return () => io.disconnect()
  }, [])

  const play = async () => {
    const vid = videoRef.current
    if (!vid) return
    setStarted(true)
    vid.muted = false
    vid.focus() // before the await: the Play button unmounts and focus must not fall to <body>
    try { await vid.play() } catch { /* the native controls stay available */ }
  }

  return (
    <section
      ref={sectionRef}
      id="film"
      data-bg={v.bg}
      data-theme="dark"
      aria-labelledby="film-title"
      className={`showcase relative z-[2] text-white ${pinned ? 'is-pinned h-[190svh]' : 'px-6 py-24'}`}
    >
      <div className={pinned ? 'sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden px-5 pb-6 pt-[calc(env(safe-area-inset-top)+6.5rem)] sm:px-8' : 'mx-auto max-w-7xl'}>
        <div className="showcase-head mb-6 flex w-full max-w-[min(100%,var(--frame-w))] flex-col gap-2 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#e782f5]">{v.chapter}</p>
            <h2 id="film-title" className="mt-3 text-3xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-5xl">{v.title}</h2>
          </div>
          <p className="text-sm text-white/60 sm:text-right">{v.duration} · with sound</p>
        </div>
        <div className="showcase-frame relative overflow-hidden bg-black">
          <video
            ref={videoRef}
            poster={v.poster}
            preload="none"
            playsInline
            tabIndex={-1}
            controls={started}
            controlsList="nodownload noremoteplayback"
            width={1920}
            height={1080}
            className="size-full object-contain"
            aria-label={v.label}
            onPlay={() => setStarted(true)}
          >
            <source src={v.src} type="video/mp4" />
            Your browser does not support embedded video. <a href={v.src}>Open the showcase film</a>.
          </video>
          {!started && (
            <button type="button" onClick={play} className="showcase-play absolute inset-0 flex items-end justify-start p-5 text-left sm:p-8 lg:p-10" aria-label={`Play the showcase film (${v.duration}, with sound)`}>
              <span className="showcase-play-pill inline-flex min-h-12 items-center gap-3 rounded-full px-5 text-sm font-semibold sm:min-h-14 sm:px-7 sm:text-base">
                <span className="showcase-play-icon" aria-hidden="true" />
                Play the film
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
