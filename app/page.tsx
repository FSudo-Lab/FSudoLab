import { Poppins } from 'next/font/google'
import { AmbientMusic } from '@/components/ambient-music'
import { AboutSection } from '@/components/about-section'
import { BlobStage } from '@/components/blob/BlobStage'
import { CollaborationsSection } from '@/components/collaborations-section'
import { ContactSection } from '@/components/contact-section'
import { CookieConsent } from '@/components/cookie-consent'
import { IntroGate } from '@/components/dimension/intro-gate'
import { HeroSection } from '@/components/hero-section'
import { JumpTransition } from '@/components/jump-transition'
import { LiquidGlass } from '@/components/liquid-glass'
import { MascotCompanion } from '@/components/mascot-companion'
import { MascotHandle } from '@/components/mascot-handle'
import { MissionVisionSection } from '@/components/mission-vision-section'
import { Navbar } from '@/components/navbar'
import { ProcessSection } from '@/components/process-section'
import { ProductsSection } from '@/components/products-section'
import { SelectedWork } from '@/components/selected-work'
import { ServicesSection } from '@/components/services-section'
import { SiteFooter } from '@/components/site-footer'
import { VideoSection } from '@/components/video-section'
import '@/components/sections.css'

// The display face of the official showcase film (geometric sans), used for the website's headings (WEB-06).
// Its own variable name, so the frozen cinematic intro's typography is not affected.
const studio = Poppins({ subsets: ['latin'], weight: ['500', '600'], variable: '--font-studio', display: 'swap' })

// WEB-06 page order: Beyond Dimensions (approved cinematic intro, frozen) → hero (original blob) → About → What we
// offer → Our process (blob: sparkle → gem → box) → Selected work (the team's box → project hand-off) → Showcase film
// → Collaborations → Contact → footer. The main website scrolls natively.
//
// Kept in the repo but no longer mounted (WEB-06, recorded for team review):
//   components/story/scene-stepper.tsx, components/story/smooth-scroll.tsx  (scene glides / eased wheel; the brief
//     asks for normal browser scrolling on the website)
//   components/story/spark-chapter.tsx  (its idea now opens the cinematic intro)
//   components/story/method-chapter.tsx (pinned; replaced by the scrollable ProcessSection, same copy and blob poses)
//   components/team-section.tsx, components/story-section.tsx, components/testimonials-section.tsx,
//   components/partners-section.tsx  (placeholder or unverified content; logos now in CollaborationsSection)
//   components/intro-section.tsx  (replaced by the reversible intro in WEB-02)
//   components/projects-section.tsx  (WEB-06.2: the box → browser-window hand-off; replaced by components/selected-work.tsx)
//   components/story/chapter-rail.tsx  (WEB-06.4: the right-side section dots removed; the navbar keeps the section links)
export default function Page() {
  return (
    <main className={`${studio.variable} relative min-h-screen overflow-x-clip text-[#0B0912]`}>
      <BlobStage />
      {/* the one mascot's control (follows it on screen) and its rare speech/thought bubbles */}
      <MascotHandle />
      <MascotCompanion />
      <Navbar />
      {/* the cinematic intro: once per session, removed after it hands over to the hero ("Replay intro" in the hero) */}
      <IntroGate />
      <HeroSection />
      <AboutSection />
      <ServicesSection />
      <ProcessSection />
      {/* Sudo pass (6A): FSudoLab's own products (JuanT, Hear, Meetasco, Inventries), after "how we work" */}
      <ProductsSection />
      {/* renders only approved projects (none yet); internal preview: ?preview=work */}
      <SelectedWork />
      <VideoSection />
      <CollaborationsSection />
      {/* Mission & Vision replaces Testimonials on the public site until real partner testimonials are approved */}
      <MissionVisionSection />
      <ContactSection />
      <CookieConsent />
      <LiquidGlass />
      <JumpTransition />
      <AmbientMusic />
      <SiteFooter />
    </main>
  )
}
