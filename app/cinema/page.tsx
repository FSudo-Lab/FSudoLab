import type { Metadata } from 'next'
import { Poppins } from 'next/font/google'
import { CinemaExperience } from '@/components/cinema/cinema-experience'
import { ShowcaseFilm, Threshold } from '@/components/cinema/showcase-film'
import './cinema.css'

// The showcase film sets its type in a geometric sans; Poppins matches it.
const display = Poppins({ subsets: ['latin'], weight: ['500', '600'], variable: '--font-display', display: 'swap' })

export const metadata: Metadata = {
  title: 'FSudoLab · Beyond limits (cinematic prototype)',
  description: 'FSudoLab is a digital innovation studio turning complex challenges into clear, useful, and beautifully engineered experiences.',
  robots: { index: false, follow: false },
}

// WEB-01 sandbox prototype: the cinematic introduction only. It hands off to the actual
// FSudoLab website at / (the development-branch story site), which this route never copies
// or changes. The seamless, reversible intro-to-site transition is the next approved phase.
export default function CinemaPage() {
  return (
    <main className={`${display.variable} cinema-page min-h-screen overflow-x-clip bg-[#fbfafc] text-[#11142f]`}>
      <CinemaExperience />
      <ShowcaseFilm />
      <Threshold />
    </main>
  )
}
