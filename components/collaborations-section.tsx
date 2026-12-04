'use client'

import { ArrowUpRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePinnedTrack } from '@/components/story/use-pinned-track'
import { story } from '@/lib/story-content'

// Collaborations (WEB-06; WEB-06.2: scroll-driven, the original development-branch interaction). The team's partner
// logos and names (lib/story-content.ts `partners`) sit in one horizontal track. On screens ≥768px with motion allowed the
// section holds while vertical scrolling slides the track sideways (the team's usePinnedTrack: travel = the track's real
// overflow, so no extra scroll when everything fits); it stops when scrolling stops, reverses when scrolling back, and
// normal scrolling continues at its end. Phones and reduced motion get a native horizontal swipe. No automatic movement.
// Logo files are shown exactly as supplied (no recolouring or blending). Each logo opens a company panel (native
// <dialog>: focus kept inside, Escape and backdrop close, focus and scroll position restored) with the verified
// details; empty fields are said to be unpublished, never invented.

type Partner = (typeof story.partners.items)[number]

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
    <img src={p.logo} alt="" width={w} height={h} draggable={false} className="collab-img" style={{ height: `calc(var(--logo-h) * ${k})` }} />
  )
}

export function CollaborationsSection() {
  const c = story.partners
  const sectionRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const skipRestore = useRef(false)
  const scrollAtOpen = useRef(0)
  const closeTimer = useRef(0)
  const [open, setOpen] = useState<Partner | null>(null)
  const { active, pinned } = usePinnedTrack(sectionRef, trackRef, {
    pace: 1.1,
    itemSelector: '[data-track-item]',
    media: '(prefers-reduced-motion: no-preference) and (min-width: 768px)',
  })

  // Keyboard: a focused logo outside the view brings its place in the scroll into view (pinned layout).
  useEffect(() => {
    const sec = sectionRef.current, track = trackRef.current
    if (!sec || !track || !pinned) return
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (!el.matches(':focus-visible')) return
      const item = el.closest('[data-track-item]') as HTMLElement | null
      const view = track.parentElement
      if (!item || !view) return
      const travel = Math.max(0, track.scrollWidth - view.clientWidth)
      if (!travel) return
      const p = Math.min(1, Math.max(0, (item.offsetLeft + item.offsetWidth / 2 - view.clientWidth / 2) / travel))
      const top = sec.getBoundingClientRect().top + window.scrollY
      window.scrollTo({ top: top + p * (sec.offsetHeight - window.innerHeight), behavior: 'instant' as ScrollBehavior })
    }
    track.addEventListener('focusin', onFocus)
    return () => track.removeEventListener('focusin', onFocus)
  }, [pinned])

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

  return (
    <section
      ref={sectionRef}
      id="collaborations"
      data-bg={c.bg}
      data-theme="light"
      data-blob-anchor="partners"
      aria-labelledby="collab-title"
      className={`collab relative z-[2] text-[#0B0912] ${pinned ? '' : 'fs-section'}`}
    >
      <div className={pinned ? 'sticky top-0 flex h-svh flex-col justify-center overflow-hidden pt-[var(--nav-space,6rem)]' : ''}>
        <div className="fs-wrap">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <h2 id="collab-title" className="fs-display fs-h2 lg:col-span-7">{c.title}</h2>
            <p className="fs-lead text-[#2c2540] lg:col-span-4 lg:col-start-9">{c.body}</p>
          </div>
        </div>

        {/* overflow-clip, not overflow-hidden: a hidden box is still a scroll container, and focus would scroll it */}
        <div className={`collab-viewport mt-[clamp(2.5rem,6vw,5rem)] ${pinned ? 'overflow-clip' : 'is-swipe'}`}>
          <ul ref={trackRef} className="collab-track" aria-label="Collaborators">
            {c.items.map((p, i) => (
              <li key={p.name} data-track-item>
                <button
                  type="button"
                  className={`collab-logo ${pinned && i === active ? 'is-active' : ''}`}
                  aria-haspopup="dialog"
                  aria-label={`${p.name}, collaboration details`}
                  onClick={(e) => openPanel(p, e.currentTarget)}
                  onPointerMove={spot}
                >
                  <span className="collab-slot"><Logo p={p} /></span>
                  <span className="collab-name">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="fs-wrap mt-8 flex items-center gap-5 text-sm text-[#5b5170]">
          {pinned && (
            <span aria-hidden className="h-px w-24 shrink-0 bg-[#0B0912]/12"><span className="block h-px origin-left bg-[#7136D0]" style={{ transform: 'scaleX(var(--pin-p, 0))' }} /></span>
          )}
          <span>{pinned ? 'Keep scrolling to browse.' : 'Swipe to browse.'} Select a logo for details.</span>
        </div>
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
