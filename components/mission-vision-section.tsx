'use client'

const ITEMS = [
  {
    index: '01',
    label: 'Mission',
    body: 'To turn ambitious ideas into powerful digital solutions through continuous innovation, modern engineering, and creative technology, building intelligent platforms, custom web and mobile applications, gamified experiences, and immersive digital environments that move businesses forward.',
  },
  {
    index: '02',
    label: 'Vision',
    body: 'A future where technological limitations no longer define what is possible, powered by innovation that transforms industries, reimagines digital experiences, and creates limitless opportunities.',
  },
] as const

export function MissionVisionSection() {
  return (
    <section
      id="mission-vision"
      data-bg="#F4EFFA"
      data-theme="light"
      data-blob-anchor="partners"
      aria-labelledby="mission-vision-title"
      className="fs-section relative z-[2] text-[#0B0912]"
    >
      <div className="fs-wrap relative z-[2]">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7136D0]">
              Our direction
            </p>
            <h2 id="mission-vision-title" className="fs-display fs-h2 mt-3 max-w-[14ch]">
              Mission &amp; Vision
            </h2>
          </div>
          <p className="max-w-[40ch] text-sm leading-relaxed text-[#4f4766] lg:col-span-5 lg:justify-self-end sm:text-base">
            The principles behind every platform, product, and immersive experience we engineer at FSudoLab.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:mt-14 lg:grid-cols-2 lg:gap-8">
          {ITEMS.map((item) => (
            <article
              key={item.label}
              className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#0B0912]/10 bg-white/75 p-7 shadow-[0_24px_60px_-36px_rgba(39,39,92,0.28)] backdrop-blur-sm transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-[#7136D0]/30 hover:shadow-[0_32px_72px_-32px_rgba(113,54,208,0.26)] sm:p-10"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#5a28b8] via-[#7136D0] to-[#c447f0] opacity-75 transition-opacity duration-300 group-hover:opacity-100"
              />
              <div>
                <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7136D0]">
                  {item.index} · {item.label}
                </span>
                <h3 className="fs-display mt-5 text-2xl font-semibold tracking-[-0.025em] text-[#0B0912] sm:text-3xl">
                  {item.label}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-[#3a3550] sm:text-[1.0625rem] sm:leading-[1.72]">
                  {item.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
