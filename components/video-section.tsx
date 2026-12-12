'use client'

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowDown, ArrowUpRight, Play, Volume2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

gsap.registerPlugin(ScrollTrigger)
if (typeof window !== 'undefined') ScrollTrigger.config({ ignoreMobileResize: true })

const NEXT = 'collaborations'
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function VideoSection() {
  const v = story.film
  const ytId = v.youtubeId || 'IU1tapENB7I'
  const sectionRef = useRef<HTMLElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const autoDone = useRef(false)
  const dismissed = useRef(false)
  const sceneRef = useRef<{ inHold: () => boolean; holdY: () => number } | null>(null)

  const [pinned, setPinned] = useState(true)
  const [active, setActive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [mutedAuto, setMutedAuto] = useState(false)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const set = () => setPinned(!mq.matches)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [])

  const startAutoplay = useCallback(() => {
    if (autoDone.current || dismissed.current) return
    autoDone.current = true
    // Muted autoplay is universally permitted by Chrome/Safari/iOS/Android; visitor can tap Unmute any time
    setMutedAuto(true)
    setPlaying(true)
  }, [])

  // Scroll-triggered Cinema Mode: zoom-in expansion, backdrop darkening, YouTube autoplay, and clean resolve
  useEffect(() => {
    const sec = sectionRef.current
    const slot = slotRef.current
    const frame = frameRef.current
    if (!pinned || !sec || !slot || !frame) return
    const html = document.documentElement

    const apply = (e: number) => {
      const r = slot.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const w = vw < 640 ? vw : Math.min(vw * 0.94, (vh * 0.86 * 16) / 9)
      const k = w / Math.max(1, r.width)
      const dx = (vw - w) / 2 - r.left
      const dy = (vh - (w * 9) / 16) / 2 - r.top
      frame.style.transform =
        e > 0.001
          ? `translate3d(${(dx * e).toFixed(2)}px, ${(dy * e).toFixed(2)}px, 0) scale(${(1 + (k - 1) * e).toFixed(4)})`
          : ''
      frame.style.borderRadius = `${(16 - 4 * e).toFixed(1)}px`
      if (backRef.current) backRef.current.style.opacity = (e * 0.94).toFixed(3)
      if (headRef.current) headRef.current.style.opacity = (1 - Math.min(1, e * 1.6)).toFixed(3)
      sec.style.zIndex = e > 0.002 ? '85' : ''
      html.classList.toggle('fs-cinema-open', e > 0.5)
      setActive(e > 0.88)
    }

    let dwell = 0
    const update = (p: number) => {
      const grow = smooth(p / 0.28)
      const shrink = 1 - smooth((p - 0.8) / 0.2)
      const e = dismissed.current ? 0 : Math.min(grow, shrink)
      apply(e)

      if (p >= 0.28 && p < 0.8 && !dismissed.current) {
        if (!dwell) {
          dwell = window.setTimeout(() => {
            dwell = 0
            if (st.progress >= 0.28 && st.progress < 0.8) startAutoplay()
          }, 320)
        }
      } else if (dwell) {
        window.clearTimeout(dwell)
        dwell = 0
      }

      // Leaving the theatre zone stops the YouTube player cleanly so audio/video never plays offscreen
      if (p >= 0.85 || p <= 0.18) {
        setPlaying(false)
      }
    }

    const st = ScrollTrigger.create({
      trigger: sec,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => update(self.progress),
      onLeave: () => {
        setPlaying(false)
        apply(0)
      },
      onLeaveBack: () => {
        setPlaying(false)
        apply(0)
      },
    })

    sceneRef.current = {
      inHold: () => st.progress >= 0.28 && st.progress < 0.8,
      holdY: () => st.start + 0.36 * (st.end - st.start),
    }

    return () => {
      window.clearTimeout(dwell)
      sceneRef.current = null
      st.kill()
      html.classList.remove('fs-cinema-open')
      sec.style.zIndex = ''
      frame.style.transform = ''
    }
  }, [pinned, startAutoplay])

  const collapse = () => {
    const sec = sectionRef.current
    const frame = frameRef.current
    if (frame) {
      frame.style.transition = 'transform .55s cubic-bezier(.22,1,.36,1), border-radius .55s ease'
      frame.style.transform = ''
      window.setTimeout(() => {
        frame.style.transition = ''
      }, 600)
    }
    if (backRef.current) {
      backRef.current.style.transition = 'opacity .45s ease'
      backRef.current.style.opacity = '0'
    }
    if (headRef.current) headRef.current.style.opacity = '1'
    document.documentElement.classList.remove('fs-cinema-open')
    window.setTimeout(() => {
      if (sec && dismissed.current) sec.style.zIndex = ''
      if (backRef.current) backRef.current.style.transition = ''
    }, 600)
    setActive(false)
  }

  const close = () => {
    dismissed.current = true
    setPlaying(false)
    setClosed(true)
    collapse()
  }

  const skip = () => {
    close()
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('fs:goto', { detail: NEXT })), 80)
  }

  const unmute = () => {
    // Tell the YouTube IFrame API to unmute & set volume 100 inside the user's tap
    const win = iframeRef.current?.contentWindow
    if (win) {
      win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: '' }), '*')
      win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }), '*')
    }
    setMutedAuto(false)
  }

  const playManually = () => {
    dismissed.current = false
    setClosed(false)
    setMutedAuto(false)
    const sc = sceneRef.current
    if (pinned && sc && !sc.inHold()) {
      window.scrollTo({ top: Math.round(sc.holdY()), behavior: 'smooth' })
    }
    setPlaying(true)
  }

  // Escape key closes the theatre cleanly
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const embedSrc = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=${mutedAuto ? 1 : 0}&rel=0&modestbranding=1&playsinline=1&enablejsapi=1`

  return (
    <section
      id="film"
      ref={sectionRef}
      data-bg={v.bg}
      data-theme="light"
      aria-labelledby="film-title"
      className={`relative z-[2] text-[#0B0912] ${pinned && !closed ? 'h-[260svh]' : 'fs-section'}`}
    >
      {/* Dark cinema backdrop when zoomed in */}
      <div
        ref={backRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-[#07050d] opacity-0"
      />

      {/* Top cinema controls (Unmute, Skip, Close) visible while zoomed in */}
      {active && (
        <div className="fixed inset-x-0 top-[max(16px,env(safe-area-inset-top))] z-[90] flex items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-2">
            {mutedAuto && playing && (
              <button
                type="button"
                onClick={unmute}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-[#150E24]/85 px-4 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-[#7136D0]"
              >
                <Volume2 className="h-4 w-4" aria-hidden />
                Unmute
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={skip}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/25 bg-[#150E24]/85 px-4 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-white hover:text-[#0B0912]"
            >
              Skip <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close showcase film"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#150E24]/85 text-white shadow-lg transition-colors hover:bg-white hover:text-[#0B0912]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      )}

      <div className={pinned && !closed ? 'sticky top-0 z-[10] flex min-h-[100svh] flex-col justify-center py-20' : 'relative z-[10]'}>
        <div className="fs-wrap relative z-[2]">
          <div ref={headRef} className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7136D0]">{v.chapter}</p>
              <h2 id="film-title" className="fs-display fs-h2 mt-3 max-w-[16ch]">
                {v.title}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 lg:col-span-5 lg:justify-end">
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

          <div ref={slotRef} className="mt-8 sm:mt-10">
            <div
              ref={frameRef}
              className="relative aspect-video w-full origin-top-left overflow-hidden rounded-2xl border border-[#0B0912]/10 bg-[#0B0912] shadow-[0_32px_80px_-32px_rgba(11,9,18,0.45)] will-change-transform"
            >
              {playing ? (
                <iframe
                  ref={iframeRef}
                  src={embedSrc}
                  title={v.label}
                  className="absolute inset-0 h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <button
                  type="button"
                  onClick={playManually}
                  className="cine-poster group relative block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7136D0]"
                  aria-label={`Play ${v.label} on YouTube`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.poster}
                    alt={v.label}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0912]/70 via-[#0B0912]/15 to-transparent" />
                  <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#0B0912] shadow-[0_14px_38px_rgba(11,9,18,0.45)] transition-transform duration-300 group-hover:scale-110 sm:h-20 sm:w-20">
                    <Play className="ml-1 h-7 w-7 fill-current sm:h-8 sm:w-8" aria-hidden />
                  </span>
                  <span className="absolute bottom-4 left-4 rounded-full bg-[#0B0912]/75 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm sm:bottom-6 sm:left-6">
                    {closed ? 'Replay film' : 'Play film'} · {v.duration}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
