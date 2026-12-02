import { story } from '@/lib/story-content'

// "What we offer" (WEB-02): the heading is restored and the three services are shown together as one
// numbered index (name · what it is · a real example), so the offer reads at a glance. Same content
// as before (lib/story-content.ts `services`); this replaces the sideways film strip, nothing is duplicated.
export function ServicesSection() {
  const c = story.services
  return (
    <section id="services" data-bg={c.bg} data-theme="dark" aria-labelledby="services-title" className="services services-dark relative z-[2] px-6 py-24 text-white lg:px-10 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 border-b border-white/15 pb-12 lg:grid-cols-[1fr_minmax(0,24rem)] lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#e782f5]">{c.eyebrow}</p>
            <h2 id="services-title" className="mt-5 text-5xl font-semibold leading-[0.95] tracking-[-0.06em] sm:text-7xl lg:text-8xl">{c.chapter}</h2>
            <p className="mt-6 text-2xl font-medium tracking-[-0.035em] text-white/85 sm:text-3xl">
              {c.title} <span className="text-[#e782f5]">{c.accent}</span>
            </p>
          </div>
          <p className="max-w-sm text-lg leading-7 text-white/65">{c.body}</p>
        </div>

        <ol className="offer-list">
          {c.items.map((item, i) => (
            <li key={item.name} className="offer-row grid gap-5 border-b border-white/12 py-10 lg:grid-cols-[7rem_minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:py-12">
              <span className="font-mono text-sm tracking-[0.12em] text-[#e782f5]" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="offer-name text-3xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-4xl lg:text-5xl">{item.name}</h3>
              <div>
                <p className="text-lg leading-8 text-white/78">{item.text}</p>
                <div className="mt-6 border-l-2 border-[#e782f5]/70 pl-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e782f5]">Example</p>
                  <p className="mt-1.5 text-[15px] leading-7 text-white/70">{item.example}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
