import { story } from '@/lib/story-content'

// "What we offer" (WEB-02 restored, WEB-06 refined, WEB-06.1 night violet, no index numbers or kicker): an editorial
// list (service · what it is · a real example), all visible without hover. Content: lib/story-content.ts `services`.
// The original blob is hidden over this full-width list: hidden from its top (offer-in) to its bottom (offer-out).
export function ServicesSection() {
  const c = story.services
  return (
    <section id="services" data-bg={c.bg} data-theme="dark" aria-labelledby="services-title" className="services fs-section relative z-[2] text-[#F4EFFA]">
      {/* placed 30vh above the list so the blob has faded before the heading arrives */}
      <div aria-hidden data-blob-anchor="offer-in" className="pointer-events-none absolute inset-x-0 top-[-30vh] h-px" />
      <div className="fs-wrap">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <h2 id="services-title" className="fs-display fs-h2">{c.chapter}</h2>
            <p className="fs-display mt-6 text-[clamp(1.4rem,2.4vw,2rem)] font-medium tracking-[-0.03em] text-[#F4EFFA]/90">
              {c.title} <span className="text-[#C7B3FA]">{c.accent}</span>
            </p>
          </div>
          <p className="fs-lead text-[#E4DCF2]/90 lg:col-span-4 lg:col-start-9">{c.body}</p>
        </div>

        <ul className="offer-list mt-16 border-t border-[#F4EFFA]/14">
          {c.items.map((item) => (
            <li key={item.name} className="offer-row grid gap-5 border-b border-[#F4EFFA]/14 py-10 lg:grid-cols-12 lg:gap-10 lg:py-12">
              <h3 className="offer-name fs-display text-[clamp(1.9rem,3.4vw,3rem)] font-semibold leading-[1.02] tracking-[-0.04em] lg:col-span-5">{item.name}</h3>
              <div className="lg:col-span-6 lg:col-start-7">
                <p className="text-lg leading-8 text-[#F4EFFA]/92">{item.text}</p>
                <p className="mt-5 text-[15px] leading-7 text-[#E4DCF2]/84">
                  <span className="font-semibold text-[#C7B3FA]">For example: </span>
                  {item.example}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div aria-hidden data-blob-anchor="offer-out" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
    </section>
  )
}
