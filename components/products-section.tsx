'use client'

import { Check, Clock, FileText, LayoutGrid, Lock, ShieldCheck } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// Sudo pass (6A): FSudoLab's own SaaS products: JuanT, Hear, Meetasco. Placed after Process: "how we work" flows into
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
  if (item.id === 'juant') return <img src="/partners/JuanT.webp" alt="" width={40} height={40} className="prod-glyph-img" />
  const Icon = item.id === 'hear' ? ShieldCheck : LayoutGrid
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
      ;(mm as ReturnType<typeof gsap.matchMedia>).add('(min-width: 1024px) and (min-height: 680px) and (prefers-reduced-motion: no-preference)', () => {
        // (the compact pinned layout is applied by the same media query in CSS, so the height is final before the pin)
        const st = ScrollTrigger.create({
          trigger: el,
          start: 'top top',
          end: () => `+=${Math.round(window.innerHeight * 1.6)}`,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            scrolly.current = { start: self.start, end: self.end }
            if (bar.current) bar.current.style.transform = `scaleX(${self.progress.toFixed(4)})`
            const idx = Math.min(n - 1, Math.floor(self.progress * n * 0.9999))
            if (idx !== curRef.current) setCur(idx)
          },
          onRefresh: (self) => { scrolly.current = { start: self.start, end: self.end } },
        })
        scrolly.current = { start: st.start, end: st.end }
        return () => { scrolly.current = null; st.kill() }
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
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setInView(true) }, { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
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
      style={{ ['--acc' as string]: item.accent }}
    >
      <div className="prod-glow" aria-hidden="true" />
      <div className="fs-wrap relative grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="relative lg:col-span-5">
          {/* Sudo rests here, beside the heading (drawn by the blob canvas): never over the copy or the product stage */}
          <div aria-hidden data-mascot-spot="products" className="pointer-events-none absolute right-0 top-14 hidden h-44 w-36 lg:block" />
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
              <p className="mt-4 max-w-xl text-[1.05rem] leading-7 text-[#d8d0ec]">{item.body}</p>
              <ul className="prod-points mt-6">
                {item.points.map((t) => <li key={t}><span aria-hidden className="prod-tick"><Check className="h-3 w-3" /></span>{t}</li>)}
              </ul>
              {/* no product URL yet: not a link (no dead ends) */}
              <p className="prod-soon mt-8"><span aria-hidden className="prod-soon-dot" />{item.cta}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
