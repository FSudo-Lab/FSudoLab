'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// Testimonials (WEB-06.1 → WEB-06.4): the editorial review section, ready for real quotes (WEB-07). The team's original
// (components/testimonials-section.tsx) is kept, unmounted.
// REVIEW ONLY: every quote in lib/story-content.ts `testimonials` is still a placeholder, so this section never renders on
// the public site by default. It shows on the development server, on a local host (localhost, 127.0.0.1, *.local: local
// review of a production build), or with `?preview=testimonials` — always under a visible "sample testimonials" notice.
// When real, approved quotes exist, replace the data and drop the gate (see the Obsidian content checklist).
// Design (WEB-06.4): one large editorial quote at a time with a giant quotation mark, the partner's logo, name, role and
// company; manual Previous/Next (buttons, arrow keys, swipe), a segmented progress indicator and a directional
// transition. No autoplay, no cards. Reduced motion: an instant change.
const isLocalHost = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local')

export function TestimonialsPreview() {
  const c = story.testimonials
  const logos = Object.fromEntries(story.partners.items.map((p) => [p.name, p.logo]))
  const [show, setShow] = useState(process.env.NODE_ENV === 'development')
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(1)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const n = c.items.length

  useEffect(() => {
    if (isLocalHost(window.location.hostname) || new URLSearchParams(window.location.search).get('preview') === 'testimonials') setShow(true)
  }, [])

  if (!show) return null

  const go = (i: number) => {
    const j = Math.max(0, Math.min(n - 1, i))
    if (j === index) return
    setDir(j > index ? 1 : -1)
    setIndex(j)
  }
  const t = c.items[index]!

  return (
    <section id="testimonials" data-bg={c.bg} data-theme="light" data-blob-anchor="partners" aria-labelledby="testimonials-title" className="fs-section relative z-[2] text-[#0B0912]">
      <div className="fs-wrap">
        <p role="note" className="testimonials-flag">
          Preview: sample testimonials (placeholders, not client endorsements). Shown only for local review until real, approved quotes replace them.
        </p>
        <div className="mt-14 grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col lg:col-span-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.24em] text-[#7136D0]">{c.chapter}</p>
            <h2 id="testimonials-title" className="fs-display fs-h2 mt-6 max-w-[12ch]">{c.title}</h2>
            <div className="mt-10 lg:mt-auto">
              <div className="flex items-center gap-4">
                <button type="button" className="testi-nav" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous testimonial"><ArrowLeft aria-hidden className="size-5" /></button>
                <button type="button" className="testi-nav" onClick={() => go(index + 1)} disabled={index === n - 1} aria-label="Next testimonial"><ArrowRight aria-hidden className="size-5" /></button>
                <span className="fs-display ml-2 text-sm font-semibold tabular-nums tracking-[0.08em] text-[#5b5170]">
                  {String(index + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
                </span>
              </div>
              <div aria-hidden className="mt-6 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
                {c.items.map((_, i) => <span key={i} className={`testi-seg ${i <= index ? 'is-on' : ''}`} />)}
              </div>
            </div>
          </div>

          <figure
            className="testi-stage relative lg:col-span-8"
            aria-roledescription="carousel"
            aria-label={`Testimonial ${index + 1} of ${n}`}
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'ArrowRight') go(index + 1); if (e.key === 'ArrowLeft') go(index - 1) }}
            onPointerDown={(e) => { if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY } }}
            onPointerUp={(e) => {
              const s = swipe.current
              swipe.current = null
              if (!s) return
              const dx = e.clientX - s.x, dy = e.clientY - s.y
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1))
            }}
          >
            <span aria-hidden className="testi-mark">“</span>
            <div key={index} aria-live="polite" className={`testi-quote ${dir > 0 ? 'from-next' : 'from-prev'}`}>
              <blockquote className="fs-display text-[clamp(1.7rem,3.4vw,3rem)] font-medium leading-[1.12] tracking-[-0.035em]">
                {t.quote}
              </blockquote>
              <figcaption className="mt-12 flex items-center gap-5 border-t border-[#0B0912]/12 pt-7">
                {logos[t.partner] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logos[t.partner]} alt="" width={56} height={56} loading="lazy" decoding="async" className="testi-logo" />
                )}
                <span>
                  <span className="block text-lg font-semibold">{t.name}</span>
                  <span className="block text-sm text-[#5b5170]">{t.role} · <span className="font-semibold text-[#2c2540]">{t.partner}</span></span>
                </span>
              </figcaption>
            </div>
          </figure>
        </div>
      </div>
    </section>
  )
}
