import { ArrowUpRight, Mail } from 'lucide-react'
import Magnet from '@/components/react-bits/Magnet'
import { SocialLinks } from '@/components/social-links'
import { story } from '@/lib/story-content'

// Contact (team component). WEB-06: palette, one primary inquiry CTA. WEB-06.1: the original website's contact heading
// (main branch: "Have a challenge? Let's make the next thing matter.").
// WEB-06.4: the closing composition. The words on the left; on the right (below the words on phones) the four
// communication symbols — question mark, envelope, paper plane, speech bubble — stay together in fixed places, drawn by
// the site's blob canvas (anchor "contact", see ICON_LAYOUT in components/blob/BlobScene.tsx), over a soft violet glow
// that gives the section depth. The primary CTA has a restrained magnetic pull on desktop (React Bits Magnet; off for
// touch and reduced motion). The only verified channel is the e-mail address; there is no form or inquiry backend, so
// nothing here claims that a message is sent: both actions open the visitor's own mail app.
export function ContactSection() {
  const c = story.contact
  return (
    <section
      id="contact"
      data-bg={c.bg}
      data-theme="dark"
      data-blob-anchor="contact"
      aria-labelledby="contact-title"
      className="contact-stage relative z-[2] flex min-h-svh items-start overflow-hidden pb-[34svh] pt-28 text-[#F4EFFA] sm:pb-[30svh] lg:items-center lg:py-32"
    >
      <div aria-hidden className="contact-glow" />
      {/* the communication symbol's own visual area (right on large screens, below the words on phones); the symbol is
          drawn by the blob canvas, centred here, and never moves with the scroll */}
      <div aria-hidden data-contact-visual className="pointer-events-none absolute inset-x-0 bottom-0 h-[34svh] sm:h-[30svh] lg:inset-y-0 lg:left-auto lg:right-0 lg:h-auto lg:w-1/2" />
      <div className="fs-wrap relative">
        <div className="max-w-2xl lg:max-w-[50%]">
          <p data-reveal className="text-[12px] font-semibold uppercase tracking-[0.24em] text-[#C7B3FA]">Contact</p>
          <h2 id="contact-title" tabIndex={-1} data-reveal className="fs-display mt-6 text-[clamp(2.6rem,5vw,5rem)] font-semibold leading-[1] tracking-[-0.045em] text-balance">
            <span className="block text-[#C7B3FA]">{c.kicker}</span>
            {c.title}
          </h2>
          <p data-reveal className="mt-8 max-w-lg text-lg leading-8 text-[#E4DCF2]/92">{c.lead}</p>
          <div data-reveal className="mt-11 flex flex-wrap items-center gap-x-8 gap-y-5">
            <Magnet padding={70} magnetStrength={5} maxOffset={10} wrapperClassName="contact-magnet">
              <a href={c.mailto} className="fs-btn fs-btn-light contact-cta">
                {c.cta} <ArrowUpRight aria-hidden className="h-4 w-4" />
              </a>
            </Magnet>
            <a href={`mailto:${c.email}`} className="fs-link inline-flex items-center gap-2 text-[#F4EFFA]">
              <Mail aria-hidden className="h-4 w-4 text-[#C7B3FA]" />
              {c.email}
            </a>
          </div>
          <div data-reveal className="mt-9">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C7B3FA]/85">Follow us</p>
            <SocialLinks showLabels />
          </div>
        </div>
      </div>
    </section>
  )
}
