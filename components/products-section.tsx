'use client'

import { Archive, Boxes, Calculator, Check, Clock, FileText, FolderArchive, LayoutGrid, Lock, Package, ReceiptText, ShieldCheck } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// Sudo pass (6A): FSudoLab's own SaaS products: JuanT, Hear, Meetasco (WEB-08: and Inventries). Everything here derives
// from the product data (count, scroll bands, tabs, keys, progress), so a fifth product needs no code change. Placed after Process: "how we work" flows into
// "what we build and run ourselves", and Sudo, just undocked from Process, turns its attention to them.
// A product selector (ARIA tabs: arrow keys, Home, End) beside one stage whose accent, mini interface and copy change with
// the product. 0660: on desktop it is also a short scrollytelling sequence: the section pins for about 1.6 screens and
// scrolling steps JuanT → Hear → Meetasco (and back); then the page simply continues. One authoritative state (`cur`)
// is shared by the scroll and the tabs: choosing a tab moves the scroll position to that product's band, so the next
// scroll update agrees with the choice instead of overriding it. Phones, short windows and reduced motion keep the
// plain tabs (no pin). No timed rotation. Each product has its own accent, glyph and a small illustrative
// interface (decorative, aria-hidden: shapes only, no data or claims). Copy is DRAFT (lib/story-content.ts).
// Sudo (BlobScene) rests at [data-mascot-spot="products"] and reacts to the product in focus (`fs:product`).
type Item = (typeof story.products.items)[number]

function Preview({ item }: { item: Item }) {
  if (item.id === 'juant') {
    return (
      <div className="prod-ui prod-ui-juant" aria-hidden="true">
        <div className="prod-ui-row">
          <span className="prod-ui-chip"><Clock className="h-3.5 w-3.5" /> Today</span>
          <span className="prod-ui-dot" />
        </div>
        <div className="prod-clock"><span className="prod-clock-h" /><span className="prod-clock-m" /></div>
        <div className="prod-ui-btn">Time in</div>
        <div className="prod-week">{['M', 'T', 'W', 'T', 'F'].map((d, i) => <span key={i} data-on={i < 3}><i />{d}</span>)}</div>
      </div>
    )
  }
  if (item.id === 'hear') {
    return (
      <div className="prod-ui prod-ui-hear" aria-hidden="true">
        <div className="prod-ui-row">
          <span className="prod-ui-chip"><Lock className="h-3.5 w-3.5" /> Confidential</span>
          <ShieldCheck className="h-5 w-5 opacity-80" />
        </div>
        <div className="prod-ui-title">New report</div>
        <div className="prod-lines"><span /><span /><span /><span /></div>
        <div className="prod-ui-btn">Submit report</div>
      </div>
    )
  }
  if (item.id === 'inventries') {
    // WEB-08: a decorative inventory dashboard: abstract stock levels and a few stacked boxes (shapes only, no data)
    return (
      <div className="prod-ui prod-ui-inv" aria-hidden="true">
        <div className="prod-ui-row">
          <span className="prod-ui-chip is-on"><Package className="h-3.5 w-3.5" /> Stock</span>
          <span className="prod-ui-dot" />
        </div>
        <div className="prod-inv">
          <div className="prod-inv-levels">{[0.82, 0.56, 0.68, 0.34].map((v, k) => <span key={k} style={{ ['--v' as string]: v, ['--k' as string]: k }}><i /></span>)}</div>
          <div className="prod-inv-boxes">{[0, 1, 2, 3, 4, 5].map((k) => <i key={k} style={{ ['--k' as string]: k }} />)}</div>
        </div>
        <div className="prod-track"><span /></div>
      </div>
    )
  }
  if (item.id === 'accsaas') {
    // Decorative accounting SaaS preview: ledger rows and balance bars (shapes only, no data)
    return (
      <div className="prod-ui prod-ui-acc" aria-hidden="true">
        <div className="prod-ui-row">
          <span className="prod-ui-chip is-on"><ReceiptText className="h-3.5 w-3.5" /> Ledger</span>
          <span className="prod-ui-dot" />
        </div>
        <div className="prod-acc-bars">
          {[0.48, 0.72, 0.58, 0.88, 0.64, 0.94].map((v, k) => <span key={k} style={{ ['--v' as string]: v, ['--k' as string]: k }}><i /></span>)}
        </div>
        <div className="prod-acc-rows">
          {[0, 1, 2].map((k) => <div key={k} className="prod-acc-row" style={{ ['--k' as string]: k }}><b /><i /></div>)}
        </div>
      </div>
    )
  }
  if (item.id === 'genarchives') {
    // Decorative digital archives preview: indexed archive shelves/folders (shapes only, no data)
    return (
      <div className="prod-ui prod-ui-arch" aria-hidden="true">
        <div className="prod-ui-row">
          <span className="prod-ui-chip is-on"><FolderArchive className="h-3.5 w-3.5" /> Vault</span>
          <span className="prod-ui-dot" />
        </div>
        <div className="prod-arch-grid">
          {[0, 1, 2, 3].map((k) => <div key={k} className="prod-arch-card" style={{ ['--k' as string]: k }}><span /><i /></div>)}
        </div>
        <div className="prod-track"><span /></div>
      </div>
    )
  }
  return (
    <div className="prod-ui prod-ui-meet" aria-hidden="true">
      <div className="prod-ui-row prod-tabs">
        <span className="prod-ui-chip is-on"><FileText className="h-3.5 w-3.5" /> Docs</span>
        <span className="prod-ui-chip"><Check className="h-3.5 w-3.5" /> Tasks</span>
        <span className="prod-ui-chip"><LayoutGrid className="h-3.5 w-3.5" /> Boards</span>
      </div>
      <div className="prod-board">
        {[3, 2, 2].map((n, c) => (
          <div key={c} className="prod-col"><b />{Array.from({ length: n }, (_, k) => <i key={k} style={{ ['--k' as string]: k + c }} />)}</div>
        ))}
      </div>
      <div className="prod-track"><span /></div>
    </div>
  )
}

function Glyph({ item }: { item: Item }) {
  if (item.id === 'juant') return <img src="/partners/JuanT.webp" alt="" width={40} height={40} loading="lazy" decoding="async" className="prod-glyph-img" />
  const Icon = item.id === 'hear'
    ? ShieldCheck
    : item.id === 'inventries'
      ? Boxes
      : item.id === 'accsaas'
        ? Calculator
        : item.id === 'genarchives'
          ? Archive
          : LayoutGrid
  return <span className="prod-glyph-ico"><Icon className="h-5 w-5" aria-hidden /></span>
}

export function ProductsSection() {
  const c = story.products
  const [cur, setCur] = useState(0)
  const [inView, setInView] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const item = c.items[cur]!
  const curRef = useRef(0)
  curRef.current = cur
  const scrolly = useRef<{ start: number; end: number } | null>(null)
  const bar = useRef<HTMLSpanElement>(null)

  // the scroll-driven sequence (desktop, enough height, motion allowed)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let mm: { revert: () => void } | null = null
    let disposed = false
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return
      gsap.registerPlugin(ScrollTrigger)
      const n = c.items.length
      mm = gsap.matchMedia()
      // WEB-07.1: the sequence on every screen size when motion is allowed (phones included; only reduced motion keeps
      // the plain tabs). Desktop (≥1024 × 680): a 2.6-screen section, sticky at the top. Phones and short windows: a compact
      // sticky stage (sections.css) whose height is measured here: the section is that height + 130svh of scroll, and if
      // the stage is taller than the screen it sticks with its bottom on the screen's bottom (--prod-stick < 0), so no
      // product content is ever out of reach. Measured on width changes and when the stage grows, never per frame.
      ;(mm as ReturnType<typeof gsap.matchMedia>).add('(prefers-reduced-motion: no-preference)', () => {
        const sticky = el.querySelector<HTMLElement>('.prod-sticky')
        const desk = window.matchMedia('(min-width: 1024px) and (min-height: 680px)')
        let stick = 0, maxH = 0, lastW = -1, vh = window.innerHeight
        const size = () => {
          if (!sticky) return false
          // (desktop too: a stage taller than a short window, e.g. 1024 × 768, also sticks by its bottom)
          if (window.innerWidth !== lastW) { lastW = window.innerWidth; vh = window.innerHeight; maxH = 0 }
          const h = sticky.offsetHeight
          if (h <= maxH) return false // grow-only: products of different lengths never re-size the page while scrolling
          maxH = h
          stick = Math.min(0, Math.round(vh - h))
          el.style.setProperty('--prod-h', `${h}px`)
          el.style.setProperty('--prod-stick', `${stick}px`)
          return true
        }
        let refreshT = 0
        const ro = new ResizeObserver(() => { if (size()) { window.clearTimeout(refreshT); refreshT = window.setTimeout(() => ScrollTrigger.refresh(), 120) } })
        if (sticky) ro.observe(sticky)
        const onDesk = () => { maxH = 0; size(); ScrollTrigger.refresh() }
        desk.addEventListener('change', onDesk)
        size()
        const st = ScrollTrigger.create({
          trigger: el,
          start: () => `top ${stick}`,
          invalidateOnRefresh: true,
          // WEB-07: no JS pin. The section is 2.6 screens tall and its content is CSS-sticky (sections.css), which the
          // compositor keeps in step with smooth scrolling (the JS pin applied position: fixed a frame late on a fast
          // wheel: a visible jump and a layout shift at every entry and exit); this trigger only reads the progress
          end: 'bottom bottom',
          onUpdate: (self) => {
            scrolly.current = { start: self.start, end: self.end }
            if (bar.current) bar.current.style.transform = `scaleX(${self.progress.toFixed(4)})`
            const idx = Math.min(n - 1, Math.floor(self.progress * n * 0.9999))
            if (idx !== curRef.current) setCur(idx)
          },
          onRefresh: (self) => { scrolly.current = { start: self.start, end: self.end } },
        })
        scrolly.current = { start: st.start, end: st.end }
        return () => { scrolly.current = null; st.kill(); ro.disconnect(); window.clearTimeout(refreshT); desk.removeEventListener('change', onDesk); el.style.removeProperty('--prod-h'); el.style.removeProperty('--prod-stick') }
      })
      // created after the sections below it (async import): re-order every trigger by page position before refreshing,
      // so the film's and the others' positions include this pin's spacer
      ScrollTrigger.sort()
      ScrollTrigger.refresh()
    })
    return () => { disposed = true; mm?.revert() }
  }, [c.items.length])

  // one way to choose a product (click, arrows, Home, End): in the scroll sequence, the scroll moves to that product's
  // band (the section is pinned, so nothing on screen jumps) and the scroll state agrees with the choice
  const choose = (i: number) => {
    setCur(i)
    const sc = scrolly.current
    if (sc) window.scrollTo({ top: Math.round(sc.start + (sc.end - sc.start) * ((i + 0.5) / c.items.length)), behavior: 'instant' as ScrollBehavior })
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // WEB-07: is-live only while on screen (its preview loops pause otherwise; an infinite CSS animation off screen still
    // costs a style recalculation every frame)
    const live = new IntersectionObserver(([e]) => el.toggleAttribute('data-live', !!e?.isIntersecting))
    live.observe(el)
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setInView(true) }, { threshold: 0.2 })
    io.observe(el)
    return () => { io.disconnect(); live.disconnect() }
  }, [])
  // Sudo follows the product in focus
  useEffect(() => { window.dispatchEvent(new CustomEvent('fs:product', { detail: item.id })) }, [item.id])

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const n = c.items.length
    const next = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? (cur + 1) % n : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? (cur - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    choose(next)
    tabs.current[next]?.focus()
  }

  return (
    <section
      ref={ref}
      id="products"
      data-bg={c.bg}
      data-theme="dark"
      aria-labelledby="products-title"
      className={`products fs-section relative z-[2] text-[#F4EFFA] ${inView ? 'is-in' : ''}`}
      style={{ ['--acc' as string]: item.accent, ['--prod-n' as string]: c.items.length }}
    >
      <div className="prod-sticky relative">
      <div className="prod-glow" aria-hidden="true" />
      <div className="fs-wrap relative grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="relative lg:col-span-5">
          {/* Sudo rests here, beside the heading, on every screen size (WEB-07.2: on phones too, in the empty space right of the
              heading, outside the product card); drawn by the blob canvas, never over the copy, the chips or the stage */}
          <div aria-hidden data-mascot-spot="products" className="prod-sudo-spot pointer-events-none absolute right-0 top-14 h-44 w-36" />
          <p className="prod-eyebrow">{c.eyebrow}</p>
          <h2 id="products-title" className="fs-display fs-h2 mt-4 max-w-[12ch]">
            {c.title} <span className="text-[#C9A8FF]">{c.accent}</span>
          </h2>
          <p className="fs-lead mt-6 max-w-md text-[#cfc6e4]">{c.lead}</p>
          <div role="tablist" aria-label="FSudoLab products" aria-orientation="vertical" className="prod-list mt-10">
            {c.items.map((p, i) => (
              <button
                key={p.id}
                ref={(b) => void (tabs.current[i] = b)}
                id={`prod-tab-${p.id}`}
                role="tab"
                type="button"
                aria-selected={i === cur}
                aria-controls={`prod-panel-${p.id}`}
                tabIndex={i === cur ? 0 : -1}
                onClick={() => choose(i)}
                onKeyDown={onKey}
                className="prod-tab"
                style={{ ['--a' as string]: p.accent, ['--i' as string]: i }}
              >
                <span className="prod-tab-n">{String(i + 1).padStart(2, '0')}</span>
                <span className="prod-tab-text">
                  <span className="prod-tab-name fs-display">{p.name}</span>
                  <span className="prod-tab-kind">{p.kind}</span>
                </span>
              </button>
            ))}
          </div>
          {/* the sequence's progress (only in the scroll-driven mode) */}
          <span aria-hidden className="prod-progress"><span ref={bar} /></span>
        </div>

        <div className="lg:col-span-7">
          <div id={`prod-panel-${item.id}`} role="tabpanel" aria-labelledby={`prod-tab-${item.id}`} className="prod-stage" key={item.id}>
            <div className="prod-stage-ui"><Preview item={item} /></div>
            <div className="prod-stage-copy">
              <div className="flex items-center gap-3">
                <Glyph item={item} />
                <div>
                  <h3 className="fs-display text-2xl font-semibold tracking-[-0.02em]">{item.name}</h3>
                  <p className="text-sm text-[#b9aed6]">{item.kind}</p>
                </div>
              </div>
              <p className="prod-tagline fs-display mt-6">{item.tagline}</p>
              <p className="prod-body mt-4 max-w-xl text-[1.05rem] leading-7 text-[#d8d0ec]">{item.body}</p>
              <ul className="prod-points mt-6">
                {item.points.map((t) => <li key={t}><span aria-hidden className="prod-tick"><Check className="h-3 w-3" /></span>{t}</li>)}
              </ul>
              {/* no product URL yet: not a link (no dead ends) */}
              <p className="prod-soon mt-8"><span aria-hidden className="prod-soon-dot" />{item.cta}</p>
            </div>
          </div>
        </div>
      </div>
      </div>
    </section>
  )
}
