import { ArrowUpRight } from 'lucide-react'
import { story } from '@/lib/story-content'

// About FSudoLab (WEB-02, restored). The main-branch About section's company information, adapted to
// the story site: a studio profile that complements Chapter 02 instead of repeating it.
// Every line comes from existing company copy (lib/story-content.ts `about`); nothing is invented.
export function AboutSection() {
  const c = story.about
  return (
    <section id="about" data-bg={c.bg} data-theme="light" aria-labelledby="about-title" className="about relative z-[2] px-6 py-24 text-[#11142f] lg:px-10 lg:py-32">
      <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-[1.08fr_0.92fr] lg:gap-20">
        <div className="flex flex-col">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8b25cf]">{c.chapter}</p>
          <h2 id="about-title" className="mt-6 max-w-2xl text-4xl font-semibold leading-[1] tracking-[-0.055em] text-[#1f2150] sm:text-6xl lg:text-7xl">
            {c.title} <span className="text-[#8b25cf]">{c.accent}</span>
          </h2>
          <p className="mt-8 max-w-xl text-lg leading-8 text-[#45475f]">{c.body}</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a href="#services" className="about-btn inline-flex min-h-12 items-center rounded-full bg-[#27275c] px-6 text-sm font-semibold text-white transition hover:bg-[#3b3383]">
              {c.primary} <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </a>
            <a href="#contact" className="about-btn inline-flex min-h-12 items-center rounded-full border border-[#d8d1e3] bg-white/70 px-6 text-sm font-semibold text-[#27275c] transition hover:bg-white">
              {c.secondary}
            </a>
          </div>
        </div>

        <div className="about-profile rounded-[2rem] border border-[#e6dff0] bg-white/80 p-7 shadow-[0_30px_80px_-50px_rgba(60,30,120,0.45)] sm:p-10">
          <div className="flex items-center gap-4 border-b border-[#ebe5f3] pb-6">
            {/* The official flat logo (no 3D treatment). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/fsudolablogo.webp" alt="FSudoLab logo" width={56} height={56} className="size-14 object-contain" />
            <div>
              <p className="text-lg font-semibold tracking-[-0.02em] text-[#1f2150]">FSudoLab</p>
              <p className="text-sm text-[#6a6c82]">{c.kind}</p>
            </div>
          </div>
          <dl className="divide-y divide-[#ebe5f3]">
            {c.facts.map((f) => (
              <div key={f.term} className="grid gap-1 py-5 sm:grid-cols-[9.5rem_1fr] sm:gap-6">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b25cf] sm:pt-1">{f.term}</dt>
                <dd className="text-base leading-7 text-[#2b2d4a]">{f.detail}</dd>
              </div>
            ))}
            <div className="grid gap-1 py-5 sm:grid-cols-[9.5rem_1fr] sm:gap-6">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b25cf] sm:pt-1">Get in touch</dt>
              <dd>
                <a href={`mailto:${story.contact.email}`} className="about-mail inline-flex min-h-11 items-center text-base font-semibold text-[#27275c]">{story.contact.email}</a>
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
