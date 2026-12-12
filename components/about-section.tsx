import { story } from '@/lib/story-content'

// About FSudoLab (WEB-02 restored, WEB-06 editorial, WEB-06.1 restored + recomposed).
// Content only from existing company copy: the original website's About (main branch: the company definition, the
// point of view, "FS / 2026") and the team's Our story (its opening line, the people, the three disciplines).
// Composition mirrors the hero: the left column (anchor "about") is where, in WEB-06.4, the hero blob becomes the
// supporting mascot (it greets the visitor on arrival; click/tap/keyboard: a brief "Hello!"); the words sit on the right.
// Phones/tablets: the mascot has its own area above the heading, never over the text. The point of view is the section's
// one authored motion moment (lines rise in on arrival).
export function AboutSection() {
  const c = story.about
  const lines = c.pointOfView.split(/(?<=\.)\s+/) // one sentence per line
  return (
    <section id="about" data-bg={c.bg} data-theme="light" aria-labelledby="about-title" className="fs-section relative z-[2] text-[#0B0912]">
      <div className="fs-wrap">
        <div className="grid gap-x-10 lg:grid-cols-12">
          {/* The mascot's place: the left column on large screens, an area above the heading on smaller ones. */}
          {/* the formation point: the hero blob dissolves into dust that becomes Sudo here (drawn by the blob canvas) */}
          <div aria-hidden data-blob-anchor="about" data-mascot-spot="about" className="relative h-60 sm:h-72 lg:col-span-5 lg:h-auto lg:min-h-[30rem]" />
          <div className="lg:col-span-7">
            {/* the original website's running mark, not a kicker */}
            <p aria-hidden className="pr-14 text-right text-[12px] font-semibold uppercase tracking-[0.24em] tabular-nums text-[#6b5f80] lg:pr-0">{c.mark}</p>
            <h2 id="about-title" className="fs-display fs-h2 mt-8 border-t border-[#0B0912]/12 pt-10">
              {c.title} <span className="text-[#7136D0]">{c.accent}</span>
            </h2>
            <p className="fs-lead mt-8 max-w-xl text-[#2c2540]">{c.lead}</p>
          </div>
        </div>

        <figure data-reveal="lines" className="about-pov mt-[clamp(5rem,10vw,9rem)] grid gap-6 lg:grid-cols-12 lg:gap-10">
          <figcaption className="text-[12px] font-semibold uppercase tracking-[0.24em] text-[#7136D0] lg:col-span-3 lg:pt-4">{c.pointOfViewLabel}</figcaption>
          <blockquote className="fs-display text-[clamp(2rem,4.6vw,4.4rem)] font-medium leading-[1.18] tracking-[-0.035em] lg:col-span-9">
            {lines.map((l, i) => (
              <span key={l} className="about-pov-line block overflow-hidden pb-[0.22em]">
                <span className="block" style={{ transitionDelay: `${i * 120}ms` }}>{i === lines.length - 1 ? <span className="text-[#7136D0]">{l}</span> : l}</span>
              </span>
            ))}
          </blockquote>
        </figure>

        <div className="mt-[clamp(4rem,8vw,7rem)] grid gap-12 border-t border-[#0B0912]/12 pt-12 lg:grid-cols-12 lg:gap-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.24em] text-[#6b5f80] lg:col-span-3">{c.storyLabel}</p>
          <div className="max-w-xl text-lg leading-8 text-[#2c2540] lg:col-span-5">
            <p>{c.story}</p>
            <p className="mt-5">{c.body}</p>
            <a href={`mailto:${story.contact.email}`} className="fs-link mt-6 text-[#0B0912]">{story.contact.email}</a>
          </div>
          <ul className="lg:col-span-3 lg:col-start-10" aria-label="Disciplines">
            {c.disciplines.map((d) => (
              <li key={d} className="fs-display border-b border-[#0B0912]/12 py-4 text-[clamp(1.5rem,2.2vw,2rem)] font-medium tracking-[-0.03em] first:pt-0">{d}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
