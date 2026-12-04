'use client'

import { useEffect, useRef, useState } from 'react'
import ScrollFloat from '@/components/react-bits/ScrollFloat'
import ScrollReveal from '@/components/react-bits/ScrollReveal'
import { story } from '@/lib/story-content'

// Our process (WEB-06 → WEB-06.4): the team's Discover → Design → Deliver method (lib/story-content.ts `method`, copy
// unchanged), told by the supporting FSudoLab mascot (WEB-06.4, proposed; components/blob/mascot.ts, pose value `ps`), the
// same character throughout:
//   Discover: curious — a small "o", its pixel eyes follow the pointer, it leans toward it; a tap: a surprised bounce.
//   Design:   creative transformation — part of its crown leaves as violet voxels that organise into a grid, then
//             return and re-form the mascot (a tap: a quick burst and re-forming).
//   Deliver:  resolved and confident — happy eyes, a broad smile, one small celebratory hop (and again on a tap).
// Large screens: a sticky panel on the left holds the mascot (drawn by the fixed blob canvas behind it), the stage number
// and a three-part stage indicator; the stages scroll on the right (titles: React Bits ScrollFloat; text: React Bits
// ScrollReveal). Phones/tablets: the mascot sits in an area above each stage; taps only (no cursor proximity), so
// vertical scrolling is never blocked. Reduced motion: still poses and expressions. No WebGL: the CSS blob.
export function ProcessSection() {
  const c = story.method
  const [stage, setStage] = useState(0)
  const stepsRef = useRef<HTMLOListElement>(null)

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

  const names = c.steps.map((s) => s.name)
  return (
    <section id="process" data-bg="#F4EFFA" data-theme="light" aria-labelledby="process-title" className="relative z-[2] text-[#0B0912]">
      <div className="fs-wrap pt-[clamp(6rem,12vw,10rem)]">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <h2 id="process-title" className="fs-display fs-h2 max-w-[14ch] lg:col-span-7">
            {c.title} <span className="text-[#7136D0]">{c.accent}</span>
          </h2>
          <p className="fs-lead text-[#2c2540] lg:col-span-4 lg:col-start-9">
            {names.join(', ').replace(/, ([^,]*)$/, ' and $1')}: one continuous way of working.
          </p>
        </div>
      </div>

      <div className="fs-wrap relative mt-[clamp(2rem,5vw,4rem)] grid lg:grid-cols-12 lg:gap-10">
        {/* the blob starts to appear only as the panel arrives (not over the heading) */}
        <div aria-hidden data-blob-anchor="process-in" className="pointer-events-none absolute inset-x-0 top-0 h-px" />
        {/* The interactive panel (large screens): the mascot is drawn behind it by the site's blob canvas. */}
        <div className="hidden lg:col-span-5 lg:block">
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
            <li key={step.name} data-stage={i} data-blob-anchor={`process-${i}`} className="process-stage flex flex-col justify-center border-b border-[#0B0912]/12 py-14 last:border-b-0 lg:min-h-[78svh] lg:py-20">
              {/* Phones/tablets: the mascot's place for this stage (tap it); large screens: a zero-height anchor. */}
              <div aria-hidden data-mascot-spot="stage" className="process-touch relative h-64 md:h-80 lg:h-0" />
              <p className="mt-6 fs-display text-sm font-semibold tabular-nums tracking-[0.12em] text-[#7136D0] lg:hidden">{String(i + 1).padStart(2, '0')} / 03</p>
              <ScrollFloat
                as="h3"
                containerClassName="mt-3 lg:mt-0"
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
                wordAnimationEnd="bottom bottom-=8%" // WEB-06.4: fully sharp once the paragraph is on screen (phones: it sits below the mascot)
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
        {/* the mascot fades out only here, at the end of the section (Deliver stays whole while it is read) */}
        <div aria-hidden data-blob-anchor="process-out" className="h-px" />
      </div>
    </section>
  )
}
