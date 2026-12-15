import { ArrowUp, ArrowUpRight } from 'lucide-react'
import { SocialLinks } from '@/components/social-links'
import { SoundToggle } from '@/components/sound-toggle'
import { story } from '@/lib/story-content'

// Footer (team component; WEB-06.2 refined): a compact professional layout. Brand (small official logo + name and the
// original website's company line), useful navigation, the one verified contact channel, and the copyright line.
// The oversized "FSudoLab" wordmark and the cursor spotlight are removed (components/spotlight.tsx is kept).
// No social or legal links until verified ones exist.
const links = [
  { label: 'About', href: '#about' },
  { label: 'Services', href: '#services' },
  { label: 'Process', href: '#process' },
  { label: 'Showcase', href: '#film' },
  { label: 'Collaborations', href: '#collaborations' },
  { label: 'Contact', href: '#contact' },
]

export function SiteFooter() {
  return (
    <footer data-theme="dark" className="site-footer relative z-[2] border-t border-white/[0.08] bg-[#0B0912] text-[#F4EFFA]">
      {/* WEB-06.1: the contact icon fades out as the footer arrives, instead of being cut by it */}
      <div aria-hidden data-blob-anchor="end" className="pointer-events-none absolute inset-x-0 top-0 h-px" />
      <div className="fs-wrap pt-16 pb-8 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <a href="#top" className="inline-flex min-h-11 items-center gap-3" aria-label="FSudoLab, back to the top">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/fsudolablogo.webp" alt="" width={36} height={36} className="size-9 object-contain" />
              <span className="fs-display text-xl font-semibold tracking-[-0.03em]">FSudoLab</span>
            </a>
            <p className="mt-5 max-w-sm text-[15px] leading-7 text-[#E4DCF2]/80">{story.about.lead}</p>
            <SocialLinks className="mt-6" />
          </div>
          <nav aria-label="Footer" className="lg:col-span-3 lg:col-start-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C7B3FA]">Navigate</p>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 lg:grid-cols-1">
              {links.map((l) => (
                <li key={l.href}><a href={l.href} className="inline-flex min-h-11 items-center text-[15px] text-[#F4EFFA]/80 transition-colors hover:text-white">{l.label}</a></li>
              ))}
            </ul>
          </nav>
          <div className="lg:col-span-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C7B3FA]">Contact</p>
            <a href={story.contact.mailto} className="fs-btn fs-btn-light mt-4 inline-flex text-sm">
              {story.contact.cta} <ArrowUpRight aria-hidden className="h-4 w-4" />
            </a>
            <div className="mt-4">
              <a href={`mailto:${story.contact.email}`} className="fs-link text-[15px] text-[#F4EFFA]">{story.contact.email}</a>
            </div>
            <p className="mt-2 text-[15px] leading-7 text-[#E4DCF2]/80">{story.contact.kicker} Write to us.</p>
          </div>
        </div>
        <div className="mt-16 flex flex-col justify-between gap-2 border-t border-white/10 pt-6 text-xs text-[#E4DCF2]/68 sm:flex-row">
          <span>© 2026 FSudoLab · Innovation conquers limits.</span>
          <span className="flex flex-wrap items-center gap-x-5">
            {/* WEB-08: Sudo's sounds (the site's one sound preference) */}
            <SoundToggle />
            Strategy · Design · Technology
            {/* WEB-06.4: the arrow-only Back to top (through the centre-origin transition, like every internal link) */}
            <a href="#top" aria-label="Back to top" className="footer-top"><ArrowUp aria-hidden className="size-4" /></a>
          </span>
        </div>
      </div>
    </footer>
  )
}
