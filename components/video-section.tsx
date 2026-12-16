'use client'

import { ArrowUpRight, Play, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { story } from '@/lib/story-content'

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string
          playerVars?: Record<string, string | number>
          events?: {
            onReady?: (e: { target: YTPlayer }) => void
            onStateChange?: (e: { data: number; target: YTPlayer }) => void
          }
        }
      ) => YTPlayer
    }
    onYouTubeIframeAPIReady?: () => void
  }
}

type YTPlayer = {
  playVideo: () => void
  pauseVideo: () => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  getCurrentTime: () => number
  getDuration: () => number
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  destroy: () => void
}

type OriginRect = { top: number; left: number; width: number; height: number }

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+'

function loadYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.YT?.Player) return Promise.resolve()
  return new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve()
    }
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.async = true
      document.head.appendChild(s)
    }
  })
}

// Lusion-inspired Showreel Player:
// - Desktop (>=1024px): true scroll-scrubbed sticky stage!
//   At scroll start (p = 0), the live muted looping video starts on the LEFT (~48% width) with a subtle
//   violet wash beside the editorial copy on the right. As you scroll down (p: 0 -> 1), the copy fades up
//   while the video smoothly glides from the left into the center and expands to full width, crosshairs
//   rotate × -> +, and PLAY [ ▶ ] REEL scrambles into view. Reverses smoothly on scroll up.
// - Click -> FLIP-style expansion from the video card's exact current rect to 100vw × 100vh edge-to-edge,
//   with cursor-following white ×/+ close circle and minimalist PAUSE — scrub rail — MUTE bottom bar.
export function VideoSection() {
  const v = story.film
  const ytId = v.youtubeId || 'IU1tapENB7I'

  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [inView, setInView] = useState(false)
  const [previewReady, setPreviewReady] = useState(false)
  const [playLabel, setPlayLabel] = useState('PLAY')
  const [reelLabel, setReelLabel] = useState('REEL')

  const [isPlaying, setIsPlaying] = useState(true)
  const [isMuted, setIsMuted] = useState(false)
  const [progress, setProgress] = useState(0)
  const [overBar, setOverBar] = useState(false)
  const [cursorVisible, setCursorVisible] = useState(false)

  const sectionRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const tintRef = useRef<HTMLDivElement>(null)
  const lockupRef = useRef<HTMLSpanElement>(null)
  const crossTopRef = useRef<HTMLDivElement>(null)
  const crossBotRef = useRef<HTMLDivElement>(null)
  const originRectRef = useRef<OriginRect | null>(null)
  const modalShellRef = useRef<HTMLDivElement>(null)

  const playerHostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const targetRef = useRef({ x: 0, y: 0 })
  const curRef = useRef({ x: 0, y: 0, rot: 45 })
  const draggingRef = useRef(false)
  const scrambledRef = useRef(false)

  const triggerScramble = useCallback(() => {
    if (scrambledRef.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    scrambledRef.current = true
    const targetA = 'PLAY'
    const targetB = 'REEL'
    let frame = 0
    const total = 18
    const timer = window.setInterval(() => {
      frame++
      const reveal = Math.floor((frame / total) * 4)
      const mk = (word: string) =>
        word
          .split('')
          .map((ch, idx) =>
            idx < reveal ? ch : SCRAMBLE_CHARS[(frame * 7 + idx * 13) % SCRAMBLE_CHARS.length]!
          )
          .join('')
      setPlayLabel(mk(targetA))
      setReelLabel(mk(targetB))
      if (frame >= total) {
        window.clearInterval(timer)
        setPlayLabel(targetA)
        setReelLabel(targetB)
      }
    }, 34)
  }, [])

  // Lazy-activate live muted video preview as soon as #film approaches viewport
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true)
          if (window.innerWidth < 1024) triggerScramble()
        }
      },
      { rootMargin: '320px 0px 320px 0px', threshold: 0.01 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [triggerScramble])

  // Lusion scroll-scrubbed Side-to-Center Morph (desktop) & scale entrance (mobile)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0

    const update = () => {
      raf = 0
      const section = sectionRef.current
      const card = cardRef.current
      if (!section || !card) return

      const vw = window.innerWidth
      const vh = window.innerHeight || 900
      const desktop = vw >= 1024 && !reduced

      if (desktop) {
        const sRect = section.getBoundingClientRect()
        const runway = Math.max(1, sRect.height - vh)
        // Progress 0 -> 1 across the sticky scroll runway (completes full morph at 88% of runway so it rests nicely)
        const raw = -sRect.top / (runway * 0.88)
        const p = Math.max(0, Math.min(1, raw))
        // Smooth cubic in-out for gliding side -> center
        const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2

        // Video card starts at left side (~48% width, transformOrigin: left center) and glides + expands to 100% centered
        const scale = 0.48 + ease * 0.52
        const tx = (1 - ease) * -14
        const ty = (1 - ease) * 18
        const rad = 24 - ease * 8
        card.style.transformOrigin = 'left center'
        card.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
        card.style.borderRadius = `${rad.toFixed(1)}px`

        // Right-side editorial copy fades & rises away cleanly in the first half of the morph
        if (copyRef.current) {
          const copyP = Math.max(0, Math.min(1, p / 0.44))
          const copyAlpha = 1 - copyP
          copyRef.current.style.opacity = copyAlpha.toFixed(3)
          copyRef.current.style.transform = `translate3d(0, ${(-copyP * 44).toFixed(1)}px, 0)`
          copyRef.current.style.pointerEvents = copyAlpha > 0.15 ? 'auto' : 'none'
        }

        // Subtle violet wash on the left-side preview clears to full color as it expands to center
        if (tintRef.current) {
          const tintAlpha = Math.max(0, 1 - p / 0.6) * 0.45
          tintRef.current.style.opacity = tintAlpha.toFixed(3)
        }

        // PLAY [ ▶ ] REEL overlay fades/scales in once the card expands past halfway
        if (lockupRef.current) {
          const lp = Math.max(0, Math.min(1, (p - 0.52) / 0.36))
          const le = 1 - Math.pow(1 - lp, 3)
          lockupRef.current.style.opacity = le.toFixed(3)
          lockupRef.current.style.transform = `scale(${(0.88 + le * 0.12).toFixed(3)})`
          if (p >= 0.58) triggerScramble()
          if (p < 0.15) scrambledRef.current = false
        }

        // 5 top & bottom '+' crosshairs fade in and rotate from × (45deg) -> + (0deg)
        const crossP = Math.max(0, Math.min(1, (p - 0.42) / 0.5))
        const crossRot = (1 - crossP) * 45
        for (const bar of [crossTopRef.current, crossBotRef.current]) {
          if (!bar) continue
          bar.style.opacity = crossP.toFixed(3)
          const marks = bar.children
          for (let i = 0; i < marks.length; i++) {
            ;(marks[i] as HTMLElement).style.transform = `rotate(${(crossRot * (i % 2 === 0 ? 1 : -1)).toFixed(1)}deg)`
          }
        }
      } else {
        // Mobile / reduced-motion: clean centered card with gentle scroll scale entrance
        card.style.transformOrigin = 'center center'
        if (copyRef.current) {
          copyRef.current.style.opacity = '1'
          copyRef.current.style.transform = ''
          copyRef.current.style.pointerEvents = 'auto'
        }
        if (tintRef.current) tintRef.current.style.opacity = '0'
        if (lockupRef.current) {
          lockupRef.current.style.opacity = '1'
          lockupRef.current.style.transform = 'scale(1)'
        }
        if (reduced) {
          card.style.transform = ''
          card.style.borderRadius = '16px'
          for (const bar of [crossTopRef.current, crossBotRef.current]) {
            if (bar) bar.style.opacity = '1'
          }
          return
        }
        const r = card.getBoundingClientRect()
        const t = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.72)))
        const ease = 1 - Math.pow(1 - t, 3)
        card.style.transform = `translate3d(0, ${((1 - ease) * 24).toFixed(1)}px, 0) scale(${(0.92 + ease * 0.08).toFixed(4)})`
        card.style.borderRadius = `${(24 - ease * 8).toFixed(1)}px`
        const rot = (1 - ease) * 45
        for (const bar of [crossTopRef.current, crossBotRef.current]) {
          if (!bar) continue
          bar.style.opacity = '1'
          const marks = bar.children
          for (let i = 0; i < marks.length; i++) {
            ;(marks[i] as HTMLElement).style.transform = `rotate(${(rot * (i % 2 === 0 ? 1 : -1)).toFixed(1)}deg)`
          }
        }
      }
    }

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [triggerScramble])

  const openModal = useCallback(() => {
    const rect = cardRef.current?.getBoundingClientRect()
    originRectRef.current = rect
      ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
      : null
    setClosing(false)
    setIsPlaying(true)
    setIsMuted(false)
    setProgress(0)
    setOverBar(false)
    setCursorVisible(false)
    setOpen(true)
    document.documentElement.classList.add('fs-modal-open')
    window.dispatchEvent(new Event('fs:video-play'))
  }, [])

  const closeModal = useCallback(() => {
    if (closing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const shell = modalShellRef.current
    const rect = cardRef.current?.getBoundingClientRect()
    if (!reduced && shell && rect) {
      setClosing(true)
      const vw = window.innerWidth
      const vh = window.innerHeight
      const sx = rect.width / vw
      const sy = rect.height / vh
      const tx = rect.left + rect.width / 2 - vw / 2
      const ty = rect.top + rect.height / 2 - vh / 2
      shell.style.transition = 'transform 0.44s cubic-bezier(0.16, 1, 0.3, 1), border-radius 0.44s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.36s ease'
      shell.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
      shell.style.borderRadius = '24px'
      shell.style.opacity = '0'
      window.setTimeout(() => {
        setOpen(false)
        setClosing(false)
        document.documentElement.classList.remove('fs-modal-open')
        window.dispatchEvent(new Event('fs:video-stop'))
      }, 420)
      return
    }
    setOpen(false)
    document.documentElement.classList.remove('fs-modal-open')
    window.dispatchEvent(new Event('fs:video-stop'))
  }, [closing])

  // FLIP-style Lusion entrance: expand modal shell seamlessly from preview card's exact screen rect -> 100vw × 100vh
  useLayoutEffect(() => {
    if (!open || closing) return
    const shell = modalShellRef.current
    const origin = originRectRef.current
    if (!shell || !origin || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const sx = origin.width / vw
    const sy = origin.height / vh
    const tx = origin.left + origin.width / 2 - vw / 2
    const ty = origin.top + origin.height / 2 - vh / 2

    shell.style.transition = 'none'
    shell.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
    shell.style.borderRadius = '24px'
    void shell.getBoundingClientRect()
    shell.style.transition = 'transform 0.62s cubic-bezier(0.16, 1, 0.3, 1), border-radius 0.62s cubic-bezier(0.16, 1, 0.3, 1)'
    shell.style.transform = 'translate3d(0, 0, 0) scale(1, 1)'
    shell.style.borderRadius = '0px'
  }, [open, closing])

  // Mount YouTube IFrame Player API inside the fullscreen overlay
  useEffect(() => {
    if (!open) return
    let cancelled = false
    let poll = 0

    loadYouTubeApi().then(() => {
      if (cancelled || !playerHostRef.current || !window.YT?.Player) return
      const mount = document.createElement('div')
      mount.className = 'h-full w-full'
      playerHostRef.current.innerHTML = ''
      playerHostRef.current.appendChild(mount)

      const player = new window.YT.Player(mount, {
        videoId: ytId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3,
          disablekb: 1,
          fs: 0,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return
            e.target.playVideo()
            setIsMuted(e.target.isMuted())
          },
          onStateChange: (e) => {
            if (cancelled) return
            if (e.data === 1) setIsPlaying(true)
            else if (e.data === 2) setIsPlaying(false)
            else if (e.data === 0) {
              setProgress(1)
              setIsPlaying(false)
            }
          },
        },
      })
      playerRef.current = player

      poll = window.setInterval(() => {
        if (draggingRef.current || !playerRef.current) return
        try {
          const cur = playerRef.current.getCurrentTime()
          const dur = playerRef.current.getDuration()
          if (dur > 0) setProgress(Math.max(0, Math.min(1, cur / dur)))
        } catch {}
      }, 160)
    })

    return () => {
      cancelled = true
      window.clearInterval(poll)
      try {
        playerRef.current?.destroy()
      } catch {}
      playerRef.current = null
    }
  }, [open, ytId])

  // Escape & Space keys + body scroll lock while fullscreen reel is open
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal()
      else if (e.key === ' ') {
        e.preventDefault()
        const p = playerRef.current
        if (!p) return
        if (isPlaying) p.pauseVideo()
        else p.playVideo()
      }
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, closeModal, isPlaying])

  // Smooth inertia + dynamic rotation for Lusion's white cursor-following close circle
  useEffect(() => {
    if (!open || !cursorVisible) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const dx = targetRef.current.x - curRef.current.x
      const dy = targetRef.current.y - curRef.current.y
      curRef.current.x += dx * 0.16
      curRef.current.y += dy * 0.16
      const targetRot = 45 + Math.max(-35, Math.min(35, dx * 0.45))
      curRef.current.rot += (targetRot - curRef.current.rot) * 0.12
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${curRef.current.x.toFixed(1)}px, ${curRef.current.y.toFixed(1)}px, 0) translate(-50%, -50%)`
        const cross = cursorRef.current.firstElementChild as HTMLElement | null
        if (cross) cross.style.transform = `rotate(${curRef.current.rot.toFixed(1)}deg)`
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open, cursorVisible])

  const onOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    targetRef.current = { x: e.clientX, y: e.clientY }
    if (!cursorVisible) {
      curRef.current = { x: e.clientX, y: e.clientY, rot: 45 }
      setCursorVisible(true)
    }
  }

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation()
    const p = playerRef.current
    if (!p) return
    if (isPlaying) {
      p.pauseVideo()
      setIsPlaying(false)
    } else {
      p.playVideo()
      setIsPlaying(true)
    }
  }

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation()
    const p = playerRef.current
    if (!p) return
    if (isMuted) {
      p.unMute()
      setIsMuted(false)
    } else {
      p.mute()
      setIsMuted(true)
    }
  }

  const seekAtClientX = (clientX: number) => {
    const track = trackRef.current
    const p = playerRef.current
    if (!track || !p) return
    const rect = track.getBoundingClientRect()
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    setProgress(frac)
    try {
      const dur = p.getDuration()
      if (dur > 0) p.seekTo(frac * dur, true)
    } catch {}
  }

  const previewEmbedSrc = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&controls=0&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&disablekb=1&fs=0`

  return (
    <section
      ref={sectionRef}
      id="film"
      data-bg={v.bg}
      data-theme="light"
      aria-labelledby="film-title"
      className="fs-section relative z-[2] text-[#0B0912] lg:min-h-[205vh] lg:py-0"
    >
      <div className="lg:sticky lg:top-0 lg:flex lg:min-h-[100dvh] lg:items-center lg:overflow-x-clip">
        <div className="fs-wrap relative z-[2] w-full">
          {/* Editorial copy: stacked on mobile; sits beside the left-aligned video on desktop and fades up as the video expands */}
          <div
            ref={copyRef}
            className="mb-8 will-change-transform lg:pointer-events-auto lg:absolute lg:right-0 lg:top-1/2 lg:z-[3] lg:mb-0 lg:w-[46%] lg:-translate-y-1/2"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7136D0]">{v.chapter}</p>
            <h2 id="film-title" className="fs-display fs-h2 mt-3 max-w-[16ch]">
              {v.title}
            </h2>
            <p className="mt-4 max-w-[40ch] text-sm leading-relaxed text-[#4f4766] sm:text-base">
              Scroll to expand our studio reel — or click the live preview anytime to watch full screen.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#544a6e]">
                {v.label} · {v.duration}
              </span>
              <a
                href={v.youtubeUrl || `https://youtu.be/${ytId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0B0912]/15 px-4 py-2 text-xs font-semibold text-[#0B0912] transition-colors hover:border-[#7136D0] hover:text-[#7136D0]"
              >
                Watch on YouTube <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          </div>

          {/* Full-width showreel stage: starts scaled to ~48% on the left on desktop, glides & expands to 100% centered on scroll */}
          <div className="relative">
            {/* Lusion-style top registration crosshairs */}
            <div ref={crossTopRef} className="mb-3 flex items-center justify-between px-1 text-xs font-light text-[#0B0912]/45 select-none" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="lusion-cross">+</span>
              ))}
            </div>

            <div
              ref={cardRef}
              className="lusion-reel-card relative aspect-video w-full overflow-hidden rounded-2xl border border-[#0B0912]/10 bg-[#0B0912] shadow-[0_32px_80px_-32px_rgba(11,9,18,0.42)]"
            >
              <button
                type="button"
                onClick={openModal}
                className="cine-poster group relative block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7136D0]"
                aria-label={`Play ${v.label} reel`}
              >
                {/* Instant lightweight poster base */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.poster}
                  alt={v.label}
                  className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.035]"
                  loading="eager"
                  decoding="async"
                />

                {/* Live muted autoplay looping preview */}
                {inView && !open && (
                  <iframe
                    src={previewEmbedSrc}
                    title=""
                    aria-hidden="true"
                    tabIndex={-1}
                    onLoad={() => setPreviewReady(true)}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.15] border-0 transition-opacity duration-700 ${
                      previewReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                )}

                {/* Subtle studio violet tint when parked on the left, clearing to full natural color as it expands */}
                <div
                  ref={tintRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#5B2AD6] mix-blend-color opacity-0"
                />
                <div className="absolute inset-0 bg-[#0B0912]/14 transition-colors duration-500 group-hover:bg-[#0B0912]/08" />

                {/* Centered Lusion-style PLAY [ ▶ ] REEL lockup (fades/scrambles in as the card expands to center) */}
                <span
                  ref={lockupRef}
                  className="absolute inset-0 flex items-center justify-center gap-4 px-4 sm:gap-7"
                >
                  <span className="min-w-[4.6ch] text-right font-mono text-sm font-semibold uppercase tracking-[0.26em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.5)] sm:text-xl md:text-2xl">
                    {playLabel}
                  </span>
                  <span className="group/play relative flex h-12 w-18 items-center justify-center overflow-hidden rounded-full bg-white text-[#0B0912] shadow-[0_14px_40px_rgba(0,0,0,0.38)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-110 sm:h-16 sm:w-24">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-x-2 -bottom-2 h-[135%] translate-y-full rounded-t-[50%] bg-gradient-to-t from-[#5a28b8] via-[#7136D0] to-[#a855f7] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/play:translate-y-0 group-hover/play:rounded-t-none"
                    />
                    <Play className="relative z-10 ml-0.5 h-5 w-5 fill-current transition-colors duration-300 group-hover/play:text-white sm:h-6 sm:w-6" aria-hidden />
                  </span>
                  <span className="min-w-[4.6ch] text-left font-mono text-sm font-semibold uppercase tracking-[0.26em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.5)] sm:text-xl md:text-2xl">
                    {reelLabel}
                  </span>
                </span>
              </button>
            </div>

            {/* Lusion-style bottom registration crosshairs */}
            <div ref={crossBotRef} className="mt-3 flex items-center justify-between px-1 text-xs font-light text-[#0B0912]/45 select-none" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className="lusion-cross">+</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Lusion-style FLIP-expanding true edge-to-edge 100vw × 100vh fullscreen reel overlay */}
      {open && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={v.label}
          onPointerMove={onOverlayPointerMove}
          onPointerLeave={() => setCursorVisible(false)}
          className={`lusion-modal-backdrop fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-black/95 ${
            cursorVisible && !overBar ? 'md:cursor-none' : ''
          }`}
        >
          {/* FLIP-animated shell that expands directly from the preview card's current rect */}
          <div
            ref={modalShellRef}
            className="relative h-full w-full overflow-hidden bg-black"
          >
            <div
              ref={playerHostRef}
              className="pointer-events-none h-full w-full [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0"
            />
            <button
              type="button"
              aria-label="Close showcase film"
              onClick={closeModal}
              className="absolute inset-0 z-10 h-full w-full cursor-inherit bg-transparent focus-visible:outline-none"
            />
          </div>

          {/* Mobile / touch fallback close button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              closeModal()
            }}
            aria-label="Close showcase film"
            className="fixed right-5 top-5 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0912] shadow-lg md:hidden"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>

          {/* Lusion-style cursor-following white circle (× / +) on desktop; shrinks to 16px dot over bottom bar */}
          <div
            ref={cursorRef}
            aria-hidden="true"
            className={`pointer-events-none fixed left-0 top-0 z-30 hidden items-center justify-center rounded-full bg-white text-[#0B0912] shadow-[0_14px_40px_rgba(0,0,0,0.4)] transition-[width,height,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] md:flex ${
              !cursorVisible || closing ? 'opacity-0' : overBar ? 'h-4 w-4 opacity-95' : 'h-[84px] w-[84px] opacity-100'
            }`}
            style={{ transform: 'translate(-50%, -50%)' }}
          >
            <span className={`relative block h-5 w-5 transition-opacity duration-200 ${overBar ? 'opacity-0' : 'opacity-100'}`}>
              <span className="absolute left-1/2 top-0 h-full w-[1.5px] -translate-x-1/2 bg-[#0B0912]" />
              <span className="absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 bg-[#0B0912]" />
            </span>
          </div>

          {/* Lusion-style minimalist transparent bottom control bar */}
          <div
            onPointerEnter={() => setOverBar(true)}
            onPointerLeave={() => setOverBar(false)}
            onClick={(e) => e.stopPropagation()}
            className={`fixed bottom-6 left-1/2 z-20 flex w-[min(90vw,940px)] -translate-x-1/2 items-center gap-5 px-2 py-2 transition-opacity duration-300 sm:bottom-8 sm:gap-8 ${
              closing ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={togglePlay}
              className="shrink-0 cursor-pointer text-[11px] font-semibold uppercase tracking-[0.22em] text-white/95 transition-opacity hover:opacity-75 sm:text-xs"
            >
              {isPlaying ? 'PAUSE' : 'PLAY'}
            </button>

            <div
              ref={trackRef}
              role="slider"
              tabIndex={0}
              aria-label="Video progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              onPointerDown={(e) => {
                e.stopPropagation()
                draggingRef.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
                seekAtClientX(e.clientX)
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return
                seekAtClientX(e.clientX)
              }}
              onPointerUp={(e) => {
                draggingRef.current = false
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
              className="relative flex h-6 flex-1 cursor-pointer items-center"
            >
              <div className="relative h-[2px] w-full rounded-full bg-white/30">
                <div
                  className="absolute left-0 top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-white transition-[width] duration-150 ease-linear"
                  style={{ width: `${(progress * 100).toFixed(2)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              className="shrink-0 cursor-pointer text-[11px] font-semibold uppercase tracking-[0.22em] text-white/95 transition-opacity hover:opacity-75 sm:text-xs"
            >
              {isMuted ? 'UNMUTE' : 'MUTE'}
            </button>
          </div>
        </div>,
        document.body
      )}
    </section>
  )
}
