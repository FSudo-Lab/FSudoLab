'use client'

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

gsap.registerPlugin(ScrollTrigger)

// Showcase film (WEB-02 → WEB-06.3 Cinema Mode → WEB-06.3 final: scroll-triggered). The approved company film
// (public/video/fsudolab-showcase-1080p.mp4; the Downloads original is never touched) plays as a scroll scene:
//   approach → the 16:9 poster frame expands toward the viewport while the page darkens (GSAP ScrollTrigger, scrubbed)
//   hold     → playback starts automatically once per page view: with sound when the browser allows it, otherwise muted
//              with a clear Unmute control; the visitor can pause, seek, change volume, go fullscreen, skip or close
//   resolve  → scrolling on shrinks it back and pauses it: nobody is trapped, nothing locks the page.
// After Close or Skip it never reopens by itself (Replay is offered). Skip and Continue move on to the next section
// through the site's jump transition. The duration comes from the video's own metadata (loaded as the section
// approaches; the 53 MB film itself only downloads when it plays). Reduced motion: no pinning, no autoplay, inline Play.
// The cinematic intro's audio falls silent whenever a video plays (unchanged mechanism).

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}
const words = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`
const NEXT = 'collaborations'
const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }

export function VideoSection() {
  const v = story.film
  const sectionRef = useRef<HTMLElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const autoDone = useRef(false)
  const dismissed = useRef(false)
  const expandRef = useRef(0)
  // the scroll scene: re-apply it for the current position, ask whether that is the hold (theatre) zone, and where it starts
  const sceneRef = useRef<{ refresh: () => void; inHold: () => boolean; holdY: () => number } | null>(null)
  const [pinned, setPinned] = useState(true)
  const [active, setActive] = useState(false) // expanded enough for the theatre UI
  const [closed, setClosed] = useState(false) // the visitor closed or skipped it (no auto reopen)
  const [playing, setPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const [needsUnmute, setNeedsUnmute] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [canVolume, setCanVolume] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const set = () => setPinned(!mq.matches)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [])

  // Video events → UI state; metadata (duration) is requested as the section approaches.
  useEffect(() => {
    const vid = videoRef.current, sec = sectionRef.current
    if (!vid || !sec) return
    const on = (n: string, f: () => void) => { vid.addEventListener(n, f); return () => vid.removeEventListener(n, f) }
    const offs = [
      on('play', () => { setPlaying(true); setStarted(true); setEnded(false) }),
      on('pause', () => setPlaying(false)),
      on('ended', () => { setPlaying(false); setEnded(true) }),
      on('waiting', () => setBuffering(true)),
      on('playing', () => setBuffering(false)),
      on('canplay', () => setBuffering(false)),
      on('timeupdate', () => setTime(vid.currentTime)),
      on('seeked', () => setTime(vid.currentTime)),
      on('loadedmetadata', () => setDuration(vid.duration || 0)),
      on('durationchange', () => setDuration(vid.duration || 0)),
      on('volumechange', () => { setMuted(vid.muted); setVolume(vid.volume); if (!vid.muted) setNeedsUnmute(false) }),
    ]
    const before = vid.volume
    vid.volume = 0.5
    setCanVolume(Math.abs(vid.volume - 0.5) < 0.01) // iOS ignores script volume: mute only there
    vid.volume = before
    const io = new IntersectionObserver(([e]) => {
      // only before anything has started: load() would abort a playback already under way
      if (e?.isIntersecting && vid.preload === 'none' && vid.readyState === 0 && vid.paused) { vid.preload = 'metadata'; vid.load(); io.disconnect() }
    }, { rootMargin: '100% 0px' })
    io.observe(sec)
    const fs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', fs)
    return () => { offs.forEach((f) => f()); io.disconnect(); document.removeEventListener('fullscreenchange', fs) }
  }, [])

  const autoplay = useCallback(async () => {
    const vid = videoRef.current
    if (!vid || autoDone.current || dismissed.current) return
    autoDone.current = true
    vid.muted = false
    try { await vid.play() } catch {
      // audible autoplay blocked: start muted and offer Unmute
      vid.muted = true
      setNeedsUnmute(true)
      try { await vid.play() } catch { setNeedsUnmute(false) /* fully blocked: the Play control stays */ }
    }
  }, [])

  // The scroll scene: expansion, darkening, autoplay, resolve.
  useEffect(() => {
    const sec = sectionRef.current, slot = slotRef.current, frame = frameRef.current
    if (!pinned || !sec || !slot || !frame) return
    const html = document.documentElement
    const apply = (e: number) => {
      expandRef.current = e
      const r = slot.getBoundingClientRect()
      const vw = window.innerWidth, vh = window.innerHeight
      const w = vw < 640 ? vw : Math.min(vw * 0.94, vh * 0.88 * 16 / 9)
      const k = w / Math.max(1, r.width)
      const dx = (vw - w) / 2 - r.left, dy = (vh - w * 9 / 16) / 2 - r.top
      frame.style.transform = e > 0.001 ? `translate3d(${(dx * e).toFixed(2)}px, ${(dy * e).toFixed(2)}px, 0) scale(${(1 + (k - 1) * e).toFixed(4)})` : ''
      frame.style.borderRadius = `${(16 - 4 * e).toFixed(1)}px`
      if (backRef.current) backRef.current.style.opacity = (e * 0.94).toFixed(3)
      if (headRef.current) headRef.current.style.opacity = (1 - Math.min(1, e * 1.6)).toFixed(3)
      sec.style.zIndex = e > 0.002 ? '85' : ''
      html.classList.toggle('fs-cinema-open', e > 0.5)
      // the controls layer centres on the same height as this maths (WEB-07: written only when it changes; a property
      // written on <html> every scroll frame restyles the whole page)
      if (html.style.getPropertyValue('--cine-vh') !== `${vh}px`) html.style.setProperty('--cine-vh', `${vh}px`)
      setActive(e > 0.92)
    }
    let dwell = 0
    const update = (p: number) => {
        const grow = smooth(p / 0.3), shrink = 1 - smooth((p - 0.8) / 0.2)
        const e = dismissed.current ? 0 : Math.min(grow, shrink)
        apply(e)
        const vid = videoRef.current
        // autoplay only once the visitor stays in the theatre zone (a fast scroll past never spends it)
        if (p >= 0.3 && p < 0.8) {
          if (!dwell) dwell = window.setTimeout(() => { dwell = 0; const q = st.progress; if (q >= 0.3 && q < 0.8) void autoplay() }, 350)
        } else if (dwell) { window.clearTimeout(dwell); dwell = 0 }
        // outside the theatre (its controls hidden): pause, never trap and never play on without a control
        if ((p >= 0.84 || p <= 0.22) && vid && !vid.paused) vid.pause()
    }
    const st = ScrollTrigger.create({
      trigger: sec,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => update(self.progress),
      onLeave: () => { videoRef.current?.pause(); apply(0) },
      onLeaveBack: () => { videoRef.current?.pause(); apply(0) },
    })
    sceneRef.current = {
      refresh: () => update(st.progress),
      inHold: () => st.progress >= 0.3 && st.progress < 0.8,
      holdY: () => st.start + 0.36 * (st.end - st.start),
    }
    return () => { window.clearTimeout(dwell); sceneRef.current = null; st.kill(); html.classList.remove('fs-cinema-open'); html.style.removeProperty('--cine-vh'); sec.style.zIndex = ''; frame.style.transform = '' }
  }, [pinned, autoplay])

  // Controls rest when idle (wake on pointer/keyboard); Escape closes the theatre.
  useEffect(() => {
    if (!active) return
    let t = 0
    function wake() { setIdle(false); window.clearTimeout(t); t = window.setTimeout(() => setIdle(true), 2600) }
    const onKey = (e: KeyboardEvent) => { wake(); if (e.key === 'Escape' && !document.fullscreenElement) close() }
    wake()
    window.addEventListener('pointermove', wake, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(t); window.removeEventListener('pointermove', wake); window.removeEventListener('keydown', onKey) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const collapse = () => {
    const sec = sectionRef.current, frame = frameRef.current
    if (frame) {
      frame.style.transition = 'transform .6s cubic-bezier(.22,1,.36,1), border-radius .6s ease'
      frame.style.transform = ''
      window.setTimeout(() => { frame.style.transition = '' }, 650)
    }
    if (backRef.current) { backRef.current.style.transition = 'opacity .5s ease'; backRef.current.style.opacity = '0' }
    if (headRef.current) headRef.current.style.opacity = '1'
    document.documentElement.classList.remove('fs-cinema-open')
    window.setTimeout(() => { if (sec && dismissed.current) sec.style.zIndex = ''; if (backRef.current) backRef.current.style.transition = '' }, 650)
    setActive(false)
  }
  const close = (refocus: unknown = true) => {
    dismissed.current = true
    videoRef.current?.pause()
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    setClosed(true)
    collapse()
    // the focused control is gone with the theatre: hand focus to the Replay poster (Skip moves on instead)
    if (refocus !== false) window.setTimeout(() => sectionRef.current?.querySelector<HTMLButtonElement>('.cine-poster')?.focus({ preventScroll: true }), 60)
  }
  const skip = () => { close(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent('fs:goto', { detail: NEXT })), 80) }
  const replay = async () => {
    const vid = videoRef.current
    if (!vid) return
    dismissed.current = false
    setClosed(false)
    setEnded(false)
    vid.currentTime = 0
    const sc = sceneRef.current
    if (sc && !sc.inHold()) {
      // pressed before or after the theatre zone: glide into it first (the film expands), then play; otherwise the
      // scene's own "moving on" pause would stop it at once
      vid.muted = false
      const unlock = vid.play().then(() => vid.pause()).catch(() => {}) // inside the click: iOS keeps this element unlocked for the play below
      const top = sc.holdY()
      window.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      await new Promise<void>((done) => {
        const finish = () => { window.removeEventListener('scrollend', end); window.clearTimeout(t); done() }
        const end = () => { if (Math.abs(window.scrollY - top) < 4) finish() } // a stale scrollend (e.g. the click's own) is ignored
        const t = window.setTimeout(finish, 1400) // browsers without scrollend
        window.addEventListener('scrollend', end)
      })
      await unlock // its pause must land before the real play
    }
    vid.muted = false
    try { await vid.play() } catch { vid.muted = true; setNeedsUnmute(true); void vid.play().catch(() => {}) }
    sceneRef.current?.refresh() // re-apply the scroll scene for the current position (expanded in the hold zone)
  }
  const playInline = async () => { // reduced motion / before the scene: the visitor's own Play
    const vid = videoRef.current
    if (!vid) return
    dismissed.current = false
    setClosed(false)
    vid.muted = false
    try { await vid.play() } catch { /* the controls stay available */ }
  }
  const toggle = () => { const vid = videoRef.current; if (!vid) return; if (vid.paused) void vid.play().catch(() => {}); else vid.pause() }
  const seek = (s: number) => { const vid = videoRef.current; if (vid) { vid.currentTime = s; setTime(s) } }
  const toggleMute = () => { const vid = videoRef.current; if (vid) vid.muted = !vid.muted }
  const unmute = () => { const vid = videoRef.current; if (!vid) return; vid.muted = false; if (vid.volume === 0) vid.volume = 1; setNeedsUnmute(false) }
  const setVol = (x: number) => { const vid = videoRef.current; if (!vid) return; vid.volume = x; vid.muted = x === 0 }
  const toggleFs = () => {
    // the video itself goes fullscreen with the browser's own controls (the theatre layer cannot follow it there)
    const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return }
    if (vid?.requestFullscreen) void vid.requestFullscreen().catch(() => vid.webkitEnterFullscreen?.())
    else vid?.webkitEnterFullscreen?.()
  }

  const showUi = active // reduced motion uses the native controls inline instead
  const pct = duration ? (time / duration) * 100 : 0
  return (
    <section ref={sectionRef} id="film" data-bg={v.bg} data-theme="light" aria-labelledby="film-title" className={`showcase relative text-[#0B0912] ${pinned ? 'h-[280svh]' : 'fs-section'}`}>
      <div className={pinned ? 'sticky top-0 flex h-svh flex-col justify-center overflow-hidden pt-[var(--nav-space,6rem)]' : ''}>
        {/* inside the sticky stage (its own stacking context), so the frame (z 90) stays above the darkening (z 89) */}
        <div ref={backRef} aria-hidden className="cine-backdrop" />
        <div className="fs-wrap">
          <div ref={headRef} className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <h2 id="film-title" className="fs-display text-[clamp(2.2rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.045em] lg:col-span-8">{v.title}</h2>
            <p className="fs-lead text-[#2c2540] lg:col-span-4">Our showcase film: how FSudoLab turns ideas into working software.</p>
          </div>
          <div ref={slotRef} className="cine-slot mt-[clamp(1.5rem,3.5vw,2.75rem)]">
            <div ref={frameRef} className="cine-frame">
              <video
                ref={videoRef}
                poster={v.poster}
                preload="none"
                playsInline
                tabIndex={-1}
                controls={(!pinned && started) || fullscreen}
                width={1920}
                height={1080}
                className="cine-video"
                aria-label={v.label}
                onClick={() => showUi && toggle()}
              >
                <source src={v.src} type="video/mp4" />
                Your browser does not support embedded video. <a href={v.src}>Open the showcase film</a>.
              </video>
              {(!playing || closed) && !showUi && (pinned || !started) && (
                <button type="button" onClick={closed || ended ? replay : (pinned ? replay : playInline)} className="cine-poster" aria-label={closed || ended ? 'Replay the showcase film' : 'Play the showcase film, with sound'}>
                  <span className="cine-play">{closed || ended ? <RotateCcw aria-hidden className="size-5" /> : <Play aria-hidden className="size-5 translate-x-px fill-current" />}{closed || ended ? 'Replay showcase' : 'Play showcase'}</span>
                  <span className="cine-meta">{duration ? <span className="tabular-nums">{words(duration)}</span> : null}{duration ? <span aria-hidden>·</span> : null}Sound on</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {showUi && (
        <div className={`cine-ui ${idle && playing ? 'is-idle' : ''}`} role="region" aria-label={`${v.label} controls`}>
          <div className="cine-top">
            {needsUnmute && (
              <button type="button" onClick={unmute} className="cine-unmute"><VolumeX aria-hidden className="size-4" /> Tap to unmute</button>
            )}
            <span className="flex-1" />
            <button type="button" onClick={skip} className="cine-skip">Skip video</button>
            <button type="button" onClick={close} className="cine-icon" aria-label="Close the film"><X aria-hidden className="size-5" /></button>
          </div>
          {buffering && playing && <span className="cine-spinner" role="status" aria-label="Loading" />}
          {ended && (
            <div className="cine-end">
              <p className="fs-display text-[clamp(1.6rem,3vw,2.4rem)] font-semibold tracking-[-0.03em] text-[#F4EFFA]">Thanks for watching.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={replay} className="fs-btn fs-btn-light"><RotateCcw aria-hidden className="size-4" /> Replay</button>
                <button type="button" onClick={skip} className="cine-ghost">Continue exploring</button>
                <button type="button" onClick={close} className="cine-ghost">Close</button>
              </div>
            </div>
          )}
          <div className="cine-controls">
            <input
              type="range" className="cine-seek" min={0} max={duration || 1} step={1} value={time}
              onChange={(e) => seek(Number(e.target.value))} aria-label="Seek" aria-valuetext={`${fmt(time)} of ${fmt(duration)}`}
              style={{ '--pct': `${pct}%` } as React.CSSProperties}
            />
            <div className="flex items-center gap-2 sm:gap-3">
              <button type="button" onClick={toggle} className="cine-icon" aria-label={playing ? 'Pause' : 'Play'}>
                {playing ? <Pause aria-hidden className="size-5 fill-current" /> : <Play aria-hidden className="size-5 translate-x-px fill-current" />}
              </button>
              <span className="cine-time tabular-nums">{fmt(time)} <span className="opacity-60">/ {duration ? fmt(duration) : '–:––'}</span></span>
              <span className="flex-1" />
              <button type="button" onClick={toggleMute} className="cine-icon" aria-label={muted ? 'Unmute' : 'Mute'}>
                {muted || volume === 0 ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
              </button>
              {canVolume && (
                <input type="range" className="cine-vol hidden sm:block" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(e) => setVol(Number(e.target.value))} aria-label="Volume" style={{ '--pct': `${(muted ? 0 : volume) * 100}%` } as React.CSSProperties} />
              )}
              <button type="button" onClick={toggleFs} className="cine-icon" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
                {fullscreen ? <Minimize aria-hidden className="size-5" /> : <Maximize aria-hidden className="size-5" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
