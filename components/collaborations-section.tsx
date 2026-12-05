'use client'

import { ArrowUpRight, Pause, Play, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// Collaborations. WEB-08 (Gio's change of requirement): an automatic, continuous logo marquee replaces the earlier
// scroll-driven strip, so the list can keep growing. The logos drift sideways at one constant speed (px/s, whatever the
// number of logos) and loop seamlessly; vertical scrolling is never held or redirected.
// How: the logo list is rendered once as the real, accessible list, followed by as many visual copies as the screen
// width needs (aria-hidden, out of the tab order, still clickable). One Web Animations API animation moves the track
// by exactly one list width per cycle (compositor-driven; no React update per frame), re-measured when the width
// changes. It pauses while a logo is hovered or keyboard-focused, while a company panel is open, while a finger is on
// the strip (so a tap opens exactly the logo under it), while the section is off screen, and through a pause control
// that is visible only when keyboard-focused (WEB-08 refinement: no visible button). A keyboard-focused logo is brought into view first. Reduced motion: no movement, a plain
// horizontally scrollable list. Logo files are shown exactly as supplied. Each logo opens a company panel (native
// <dialog>: focus kept inside, Escape and backdrop close, focus and scroll position restored) with the verified
// details; empty fields are said to be unpublished, never invented.

type Partner = (typeof story.partners.items)[number]
const SPEED = 36 // px per second, the same on every screen

// Pixel size of each logo file, for equal-area optical sizing; `optical` corrects logos with built-in padding.
const LOGO_SIZE: Record<string, [number, number, number?]> = {
  '/partners/CWM.webp': [992, 1056, 1.3],
  '/partners/genzslangs.webp': [657, 380],
  '/partners/JuanT.webp': [214, 216, 0.9],
  '/partners/jentaime_logo.webp': [610, 610, 1.1],
  '/partners/smartFshop.webp': [418, 373],
  '/partners/smartfarming.webp': [266, 280],
  '/partners/Amen-Matt.webp': [754, 331],
}

function Logo({ p }: { p: Partner }) {
  const [w, h, optical = 1] = LOGO_SIZE[p.logo] ?? [1, 1]
  const k = (optical / Math.sqrt(w / h)).toFixed(3)
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.logo} alt="" width={w} height={h} loading="lazy" decoding="async" draggable={false} className="collab-img" style={{ height: `calc(var(--logo-h) * ${k})` }} />
  )
}

export function CollaborationsSection() {
  const c = story.partners
  const sectionRef = useRef<HTMLElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const skipRestore = useRef(false)
  const scrollAtOpen = useRef(0)
  const closeTimer = useRef(0)
  const [open, setOpen] = useState<Partner | null>(null)
  const [items, setItems] = useState<readonly Partner[]>(c.items)
  const [copies, setCopies] = useState(1) // visual copies after the real list
  const [paused, setPaused] = useState(false) // the visitor's Pause control
  const [moving, setMoving] = useState(true) // motion allowed (else: the plain scrollable list); the server renders the marquee
  const why = useRef({ user: false, hover: false, focus: false, dialog: false, touch: false, off: true })
  const anim = useRef<Animation | null>(null)
  const touchT = useRef(0)

  // review only: ?collabfixtures=N appends N clearly labelled placeholder entries to test how the marquee scales with
  // a longer list (never present otherwise; not company content)
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('collabfixtures') || 0)
    if (n > 0) setItems([...c.items, ...Array.from({ length: Math.min(40, n) }, (_, i) => ({ ...c.items[i % c.items.length]!, name: `Test fixture ${i + 1}` }))])
  }, [c.items])

  const sync = useCallback(() => {
    const a = anim.current
    if (!a) return
    const w = why.current
    const stop = w.user || w.hover || w.focus || w.dialog || w.touch || w.off
    if (stop && a.playState === 'running') a.pause()
    else if (!stop && a.playState !== 'running') a.play()
  }, [])

  // the marquee: measure one list width, enough copies to cover the screen, one animation of exactly that width
  useEffect(() => {
    const view = viewRef.current, track = trackRef.current, list = listRef.current
    if (!view || !track || !list) return
    const mq = window.matchMedia('(prefers-reduced-motion: no-preference)')
    let lastW = -1
    const build = () => {
      const allow = mq.matches && typeof track.animate === 'function'
      setMoving(allow)
      if (!allow) { anim.current?.cancel(); anim.current = null; setCopies(0); return }
      const L = list.offsetWidth, V = view.clientWidth
      if (L < 10) return
      const need = Math.max(1, Math.ceil(V / L))
      setCopies(need)
      const frac = anim.current?.effect?.getComputedTiming().progress ?? 0
      anim.current?.cancel()
      const dur = (L / SPEED) * 1000
      const a = track.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-L}px,0,0)` }], { duration: dur, iterations: Infinity, easing: 'linear' })
      a.currentTime = (frac ?? 0) * dur
      anim.current = a
      sync()
    }
    const ro = new ResizeObserver(() => { const w = view.clientWidth + list.offsetWidth * 1e-3; if (Math.abs(w - lastW) > 0.5) { lastW = w; build() } })
    ro.observe(view); ro.observe(list)
    mq.addEventListener('change', build)
    const io = new IntersectionObserver(([e]) => { why.current.off = !e?.isIntersecting; sync() })
    io.observe(view)
    return () => { ro.disconnect(); io.disconnect(); mq.removeEventListener('change', build); anim.current?.cancel(); anim.current = null }
  }, [items, sync])

  useEffect(() => { why.current.user = paused; sync() }, [paused, sync])
  useEffect(() => { why.current.dialog = !!open; sync() }, [open, sync])

  // a keyboard-focused logo is held still and, if it is outside the visible strip, brought into view
  const onFocusIn = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement
    // only keyboard focus holds the strip (focus restored to a logo after a mouse or touch close does not)
    why.current.focus = el.matches(':focus-visible'); sync()
    const a = anim.current, view = viewRef.current, list = listRef.current
    if (!a || !view || !list || !el.matches(':focus-visible')) return
    const li = el.closest('li') as HTMLElement | null
    if (!li || !list.contains(li)) return
    const L = list.offsetWidth, dur = (L / SPEED) * 1000
    const vr = view.getBoundingClientRect(), r = li.getBoundingClientRect()
    if (r.left >= vr.left + 8 && r.right <= vr.right - 8) return
    const x = Math.min(0, Math.max(-L + 1, -(li.offsetLeft + li.offsetWidth / 2 - view.clientWidth / 2)))
    a.currentTime = (-x / L) * dur
  }
  const onFocusOut = (e: React.FocusEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { why.current.focus = false; sync() } }
  // touch: a finger on the strip holds it still (a tap opens exactly the logo under it); it drifts on 2.5 s later
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => { if (e.pointerType === 'mouse') return; window.clearTimeout(touchT.current); why.current.touch = true; sync() }
  const releaseTouch = (e: React.PointerEvent<HTMLDivElement>) => { if (e.pointerType === 'mouse') return; window.clearTimeout(touchT.current); touchT.current = window.setTimeout(() => { why.current.touch = false; sync() }, 2500) }
  useEffect(() => () => window.clearTimeout(touchT.current), [])

  const openPanel = (p: Partner, el: HTMLElement) => {
    window.clearTimeout(closeTimer.current)
    dialogRef.current?.classList.remove('is-closing')
    triggerRef.current = el
    scrollAtOpen.current = window.scrollY
    setOpen(p)
  }
  useEffect(() => {
    const d = dialogRef.current
    if (!open || !d) return
    if (!d.open) d.showModal()
    const html = document.documentElement
    html.style.setProperty('--sbw', `${window.innerWidth - html.clientWidth}px`)
    html.classList.add('fs-modal-open')
    return () => html.classList.remove('fs-modal-open')
  }, [open])
  // WEB-06.3: the panel animates out before it closes (Close button, backdrop, Escape)
  const close = useCallback(() => {
    const d = dialogRef.current
    if (!d?.open || d.classList.contains('is-closing')) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { d.close(); return }
    d.classList.add('is-closing')
    closeTimer.current = window.setTimeout(() => { d.classList.remove('is-closing'); d.close() }, 200)
  }, [])
  // the spotlight follows the pointer inside the logo it is over
  const spot = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`)
    e.currentTarget.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`)
  }
  const onClosed = () => {
    window.clearTimeout(closeTimer.current)
    dialogRef.current?.classList.remove('is-closing')
    setOpen(null)
    if (skipRestore.current) { skipRestore.current = false; return } // "Start a project" jumps to #contact
    // the visitor returns exactly where they were, on the logo they opened
    if (Math.abs(window.scrollY - scrollAtOpen.current) > 1) window.scrollTo({ top: scrollAtOpen.current, behavior: 'instant' as ScrollBehavior })
    triggerRef.current?.focus({ preventScroll: true })
  }

  const logoButton = (p: Partner, real: boolean) => (
    <button
      type="button"
      className="collab-logo"
      aria-haspopup={real ? 'dialog' : undefined}
      aria-label={real ? `${p.name}, collaboration details` : undefined}
      tabIndex={real ? undefined : -1}
      onClick={(e) => openPanel(p, e.currentTarget)}
      onPointerMove={spot}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') { why.current.hover = true; sync() } }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') { why.current.hover = false; sync() } }}
    >
      <span className="collab-slot"><Logo p={p} /></span>
      <span className="collab-name">{p.name}</span>
    </button>
  )

  return (
    <section
      ref={sectionRef}
      id="collaborations"
      data-bg={c.bg}
      data-theme="light"
      data-blob-anchor="partners"
      aria-labelledby="collab-title"
      className="collab fs-section relative z-[2] text-[#0B0912]"
    >
      <div className="fs-wrap">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <h2 id="collab-title" className="fs-display fs-h2 lg:col-span-7">{c.title}</h2>
          <p className="fs-lead text-[#2c2540] lg:col-span-4 lg:col-start-9">{c.body}</p>
        </div>
      </div>

      {/* overflow-clip, not overflow-hidden: a hidden box is still a scroll container, and focus would scroll it */}
      <div
        ref={viewRef}
        className={`collab-viewport mt-[clamp(2.5rem,6vw,4.5rem)] ${moving ? 'is-marquee' : 'is-static'}`}
        onFocus={onFocusIn}
        onBlur={onFocusOut}
        onPointerDown={onPointerDown}
        onPointerUp={releaseTouch}
        onPointerCancel={releaseTouch}
      >
        <div ref={trackRef} className="collab-track">
          <ul ref={listRef} className="collab-list" aria-label="Collaborators">
            {items.map((p) => <li key={p.name}>{logoButton(p, true)}</li>)}
          </ul>
          {/* visual copies for a seamless loop: hidden from assistive technology and the tab order, still clickable */}
          {Array.from({ length: copies }, (_, k) => (
            <ul key={k} className="collab-list" aria-hidden="true">
              {items.map((p) => <li key={p.name}>{logoButton(p, false)}</li>)}
            </ul>
          ))}
        </div>
      </div>

      <div className="fs-wrap mt-6 text-sm text-[#5b5170]">
        {/* WEB-08 refinement: no visible Pause button. The strip pauses on its own on hover, keyboard focus, touch and while a
            panel is open; this control stays for keyboard and screen-reader users (visible only when focused: WCAG 2.2.2) */}
        {moving && (
          <button type="button" className="collab-pause sr-only focus:not-sr-only" aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
            {paused ? <Play aria-hidden className="h-3.5 w-3.5" /> : <Pause aria-hidden className="h-3.5 w-3.5" />}
            <span>{paused ? 'Play the moving logos' : 'Pause the moving logos'}</span>
          </button>
        )}
        <p>{moving ? 'Select a logo for details.' : 'Scroll sideways to browse. Select a logo for details.'}</p>
      </div>

      <dialog ref={dialogRef} className="company-dialog" aria-labelledby="company-title" onClose={onClosed} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
        {open && (
          <div className="company-panel">
            <button type="button" onClick={close} aria-label="Close" className="company-close">
              <X aria-hidden className="size-5" />
            </button>
            <div className="company-logo"><Logo p={open} /></div>
            <p className="mt-10 text-[12px] font-semibold uppercase tracking-[0.22em] text-[#7136D0]">{open.kind}</p>
            <h2 id="company-title" className="fs-display mt-3 text-[clamp(2rem,4vw,2.8rem)] font-semibold leading-[1.05] tracking-[-0.04em]">{open.name}</h2>
            {open.about ? (
              <p className="mt-5 text-[17px] leading-7 text-[#2c2540]">{open.about}</p>
            ) : (
              <p className="mt-5 text-[17px] leading-7 text-[#5b5170]">Details of this collaboration have not been published yet.</p>
            )}
            {open.together && (
              <div className="mt-6 border-t border-[#0B0912]/12 pt-5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#6b5f80]">What we built together</p>
                <p className="mt-2 text-[17px] leading-7 text-[#2c2540]">{open.together}</p>
              </div>
            )}
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <a href="#contact" onClick={() => { skipRestore.current = true; close(); requestAnimationFrame(() => document.getElementById('contact-title')?.focus({ preventScroll: true })) }} className="fs-btn fs-btn-ink">Start a project <ArrowUpRight aria-hidden className="h-4 w-4" /></a>
              {open.link && (
                <a href={open.link} target="_blank" rel="noopener noreferrer" className="fs-link text-[#0B0912]">Visit website <span className="sr-only">(opens in a new tab)</span></a>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
