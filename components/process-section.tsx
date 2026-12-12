'use client'

import { useEffect, useRef, useState } from 'react'
import ScrollFloat from '@/components/react-bits/ScrollFloat'
import ScrollReveal from '@/components/react-bits/ScrollReveal'
import { story } from '@/lib/story-content'

// Our process (Discover → Design → Deliver):
// - Desktop (lg+): sticky left panel holding Sudo + vertical scrolling stages on the right.
// - Mobile/tablet (< lg): sticky stage driven by vertical scroll (GSAP ScrollTrigger, scrub 0.3) that slides
//   Discover → Design → Deliver horizontally right-to-left while Sudo sits cleanly above the cards.
export function ProcessSection() {
  const c = story.method
  const [stage, setStage] = useState(0)
  const stepsRef = useRef<HTMLOListElement>(null)
  const mobileWrapRef = useRef<HTMLDivElement>(null)
  const mobileTrackRef = useRef<HTMLDivElement>(null)
  const mobileBarRef = useRef<HTMLSpanElement>(null)
  const scrollBoundsRef = useRef<{ start: number; end: number } | null>(null)
  const stageRef = useRef(0)
  stageRef.current = stage

  // Desktop vertical stage observer
  useEffect(() => {
    const list = stepsRef.current
    if (!list) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setStage(Number((e.target as HTMLElement).dataset.stage)) }),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    list.querySelectorAll('[data-stage]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  // Mobile/tablet (< 1024px): vertical scroll drives horizontal slide of Discover -> Design -> Deliver
  useEffect(() => {
    const wrap = mobileWrapRef.current
    const track = mobileTrackRef.current
    if (!wrap || !track) return
    let disposed = false
    let mm: { revert: () => void } | null = null

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return
      gsap.registerPlugin(ScrollTrigger)
      ScrollTrigger.config({ ignoreMobileResize: true })
      mm = gsap.matchMedia()
      ;(mm as ReturnType<typeof gsap.matchMedia>).add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
        const n = c.steps.length
        const maxShift = () => {
          const cards = Array.from(track.children) as HTMLElement[]
          if (cards.length < 2) return 0
          const first = cards[0]!
          const last = cards[cards.length - 1]!
          return Math.max(0, last.offsetLeft - first.offsetLeft)
        }
        const tween = gsap.to(track, {
          x: () => -maxShift(),
          ease: 'none',
          scrollTrigger: {
            trigger: wrap,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.3,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              scrollBoundsRef.current = { start: self.start, end: self.end }
              if (mobileBarRef.current) mobileBarRef.current.style.transform = `scaleX(${self.progress.toFixed(4)})`
              const idx = Math.min(n - 1, Math.round(self.progress * (n - 1)))
              if (idx !== stageRef.current) setStage(idx)
            },
            onRefresh: (self) => {
              scrollBoundsRef.current = { start: self.start, end: self.end }
            },
          },
        })
        return () => {
          scrollBoundsRef.current = null
          tween.scrollTrigger?.kill()
          tween.kill()
          gsap.set(track, { clearProps: 'transform' })
        }
      })
      ScrollTrigger.refresh()
    })

    return () => {
      disposed = true
      mm?.revert()
    }
  }, [c.steps.length])

  const jumpMobileStage = (i: number) => {
    setStage(i)
    const b = scrollBoundsRef.current
    if (!b) return
    const targetY = b.start + (b.end - b.start) * (i / Math.max(1, c.steps.length - 1))
    window.scrollTo({ top: Math.round(targetY), behavior: 'smooth' })
  }

  const names = c.steps.map((s) => s.name)
  return (
    <section id="process" data-bg="#F4EFFA" data-theme="light" aria-labelledby="process-title" className="relative z-[2] text-[#0B0912]">
      <div className="fs-wrap pt-[clamp(5.5rem,12vw,10rem)]">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-8">
          <h2 id="process-title" className="fs-display fs-h2 max-w-[14ch] lg:col-span-7">
            {c.title} <span className="text-[#7136D0]">{c.accent}</span>
          </h2>
          <p className="fs-lead text-[#2c2540] lg:col-span-4 lg:col-start-9">
            {names.join(', ').replace(/, ([^,]*)$/, ' and $1')}: one continuous way of working.
          </p>
        </div>
      </div>

      {/* ── Mobile & tablet (< lg): PC editorial look, sliding Discover → Design → Deliver horizontally on scroll ── */}
      <div ref={mobileWrapRef} className="relative mt-4 h-[260svh] lg:hidden">
        <div aria-hidden data-blob-anchor="process-in" className="pointer-events-none absolute inset-x-0 top-0 h-px" />
        <div className="sticky top-0 flex min-h-[100dvh] flex-col justify-between overflow-hidden pb-10 pt-20">
          {/* Top: large PC-style stage number + Sudo in open space (no card box) */}
          <div className="fs-wrap flex flex-col">
            <span aria-hidden className="process-num fs-display tabular-nums" key={stage}>
              {String(stage + 1).padStart(2, '0')}
            </span>
            <div aria-hidden data-mascot-spot="process" className="mx-auto my-2 h-44 w-44 sm:h-52 sm:w-52" />
          </div>

          {/* Middle: open borderless editorial typography sliding horizontally (same look as PC) */}
          <div className="overflow-hidden">
            <div
              ref={mobileTrackRef}
              className="flex will-change-transform"
            >
              {c.steps.map((step, i) => (
                <article
                  key={step.name}
                  data-blob-anchor={`process-${i}`}
                  className="fs-wrap w-screen shrink-0"
                >
                  <h3 className="fs-display text-[clamp(2.5rem,11vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-[#0B0912]">
                    {step.name}
                  </h3>
                  <p className="mt-4 max-w-md text-[1.15rem] leading-[1.55] font-medium text-[#2c2540]">
                    {step.text}
                  </p>
                </article>
              ))}
            </div>
          </div>

          {/* Bottom: exact same 3-part segment indicator as PC */}
          <div className="fs-wrap mt-6">
            <ol className="grid grid-cols-3 gap-3">
              {names.map((n, i) => (
                <li key={n} className={`process-seg ${i === stage ? 'is-on' : ''} ${i < stage ? 'is-done' : ''}`}>
                  <button
                    type="button"
                    onClick={() => jumpMobileStage(i)}
                    className="block w-full text-left"
                    aria-current={i === stage ? 'step' : undefined}
                  >
                    <span className="process-seg-bar" />
                    <span className="mt-2.5 block text-xs font-semibold sm:text-sm">{n}</span>
                  </button>
                </li>
              ))}
            </ol>
            <span ref={mobileBarRef} aria-hidden className="sr-only" />
          </div>
        </div>
      </div>

      {/* ── Desktop (lg+): sticky left panel + vertical scrolling stages ── */}
      <div className="fs-wrap relative mt-[clamp(2rem,5vw,4rem)] hidden lg:grid lg:grid-cols-12 lg:gap-10">
        <div aria-hidden data-blob-anchor="process-in" className="pointer-events-none absolute inset-x-0 top-0 h-px" />
        <div className="lg:col-span-5">
          <div className="process-panel sticky top-[calc(var(--nav-space,6rem)+2rem)] flex h-[calc(100svh-var(--nav-space,6rem)-6rem)] max-h-[42rem] flex-col justify-between py-2">
            <span aria-hidden className="process-num fs-display tabular-nums" key={stage}>{String(stage + 1).padStart(2, '0')}</span>
            <div aria-hidden data-mascot-spot="process" className="relative flex-1" />
            <ol aria-hidden className="grid grid-cols-3 gap-3">
              {names.map((n, i) => (
                <li key={n} className={`process-seg ${i === stage ? 'is-on' : ''} ${i < stage ? 'is-done' : ''}`}>
                  <span className="process-seg-bar" />
                  <span className="mt-3 block text-sm font-semibold">{n}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <ol ref={stepsRef} className="lg:col-span-6 lg:col-start-7 lg:pb-[12svh]">
          {c.steps.map((step, i) => (
            <li key={step.name} data-stage={i} data-blob-anchor={`process-${i}`} className="process-stage flex min-h-[78svh] flex-col justify-center border-b border-[#0B0912]/12 py-20 last:border-b-0">
              <ScrollFloat
                as="h3"
                containerClassName="mt-0"
                textClassName="fs-display text-[clamp(2.75rem,5vw,4.5rem)] font-semibold leading-[1.05] tracking-[-0.045em]"
                animationDuration={1}
                ease="back.out(1.6)"
                stagger={0.03}
                scrollStart="top bottom-=10%"
                scrollEnd="center center"
              >
                {step.name}
              </ScrollFloat>
              <ScrollReveal
                as="p"
                containerClassName="mt-6 max-w-lg"
                textClassName="text-[1.35rem] leading-[1.55] font-medium text-[#2c2540]"
                baseOpacity={0.15}
                enableBlur
                blurStrength={3}
                baseRotation={0}
                highlightColor="#7136D0"
                wordAnimationEnd="bottom bottom-=8%"
              >
                {step.text}
              </ScrollReveal>
            </li>
          ))}
        </ol>
      </div>

      <div className="fs-wrap pb-[clamp(5rem,10vw,8rem)] pt-10">
        <div aria-hidden data-blob-anchor="process-hold" className="h-px" />
        <blockquote className="fs-display max-w-3xl border-t border-[#0B0912]/12 pt-12 text-[clamp(1.6rem,3vw,2.6rem)] font-medium leading-[1.15] tracking-[-0.03em] text-[#0B0912]">
          <span aria-hidden className="text-[#E8BC7C]">“</span>{c.quote}<span aria-hidden className="text-[#E8BC7C]">”</span>
        </blockquote>
        <div aria-hidden data-blob-anchor="process-out" className="h-px" />
      </div>
    </section>
  )
}
