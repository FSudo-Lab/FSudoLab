'use client'

import { ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { story } from '@/lib/story-content'

// Selected work (WEB-06.2): a reusable editorial project showcase, ready for approved content.
// Publicly it renders ONLY projects marked `approved: true` in lib/story-content.ts `selectedWork`; with none approved it
// renders nothing (no empty or fabricated section). `?preview=work` shows every listed project under an internal-preview
// notice. Layout: a large image with a clip-path reveal and a subtle hover drift, beside the title, category, year and
// summary; projects alternate sides. Replaces the team's box → browser-window hand-off (components/projects-section.tsx,
// kept, unmounted).
export function SelectedWork() {
  const c = story.selectedWork
  const [preview, setPreview] = useState(false)
  useEffect(() => { setPreview(new URLSearchParams(window.location.search).get('preview') === 'work') }, [])
  const items = c.items.filter((p) => p.approved || preview)
  const ref = useRef<HTMLElement>(null)
  // this section can mount after the global reveal observer ran, so it watches its own images
  useEffect(() => {
    const els = ref.current?.querySelectorAll('[data-reveal="clip"]')
    if (!els?.length) return
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -12% 0px' })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [items.length])
  if (!items.length) return null
  return (
    <section ref={ref} id="work" data-bg="#F4EFFA" data-theme="light" aria-labelledby="work-title" className="fs-section relative z-[2] text-[#0B0912]">
      <div className="fs-wrap">
        {preview && (
          <p role="note" className="testimonials-flag mb-12">Internal preview: no project is approved for publication yet, so this section is hidden on the public site.</p>
        )}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <h2 id="work-title" className="fs-display fs-h2 lg:col-span-7">{c.title}</h2>
          <p className="fs-lead text-[#2c2540] lg:col-span-4 lg:col-start-9">{c.lead}</p>
        </div>
        <ul className="mt-[clamp(3rem,6vw,5rem)] space-y-[clamp(4rem,8vw,7rem)]">
          {items.map((p, i) => (
            <li key={p.title} className="work-item grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
              <figure data-reveal="clip" className={`work-media overflow-hidden rounded-xl lg:col-span-8 ${i % 2 ? 'lg:order-2 lg:col-start-5' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt={p.imageAlt} width={1600} height={1000} loading="lazy" className="aspect-[16/10] w-full object-cover" />
              </figure>
              <div className={`lg:col-span-4 ${i % 2 ? 'lg:order-1 lg:col-start-1' : ''}`}>
                <p className="flex items-center gap-3 text-sm font-semibold text-[#7136D0]">
                  {p.category}<span aria-hidden className="h-px w-6 bg-[#E8BC7C]" /><span className="tabular-nums text-[#6b5f80]">{p.year}</span>
                </p>
                <h3 className="fs-display mt-4 text-[clamp(2rem,3.4vw,3rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{p.title}</h3>
                <p className="mt-5 text-lg leading-8 text-[#2c2540]">{p.summary}</p>
                {p.link && (
                  <a href={p.link} className="fs-link mt-6 text-[#0B0912]" target="_blank" rel="noopener noreferrer">View project <ArrowUpRight aria-hidden className="ml-1 h-4 w-4" /></a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
