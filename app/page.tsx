import { ContactSection } from '@/components/contact-section'
import { CookieConsent } from '@/components/cookie-consent'
import { AboutSection } from '@/components/about-section'
import { DimensionIntro } from '@/components/dimension/dimension-intro'
import { HeroSection } from '@/components/hero-section'
import { LiquidGlass } from '@/components/liquid-glass'
import { Navbar } from '@/components/navbar'
import { PartnersSection } from '@/components/partners-section'
import { ProjectsSection } from '@/components/projects-section'
import { SiteFooter } from '@/components/site-footer'
import { MethodChapter } from '@/components/story/method-chapter'
import { SparkChapter } from '@/components/story/spark-chapter'
import { BlobStage } from '@/components/blob/BlobStage'
import { ChapterRail } from '@/components/story/chapter-rail'
import { SceneStepper } from '@/components/story/scene-stepper'
import { ServicesSection } from '@/components/services-section'
import { TeamSection } from '@/components/team-section'
import { VideoSection } from '@/components/video-section'
import { StorySection } from '@/components/story-section'
import { TestimonialsSection } from '@/components/testimonials-section'
import { SmoothScroll } from '@/components/story/smooth-scroll'
import { JumpTransition } from '@/components/jump-transition'
import '@/components/sections.css'

// Story order: Beyond Dimensions (WEB-02 cinematic intro, reversible, scroll-scrubbed) → hero (signature blob
// frames) → spark → method → work → about → what we offer → showcase film → people → circle → your turn.
// (The previous one-shot logo intro, components/intro-section.tsx, is kept in the repo but no longer mounted:
// it locked scrolling and removed itself, which the reversible intro replaces.)
// The signature blob in <BlobStage /> (styled like the hero blob) follows the reader through
// every chapter; <ChapterRail /> shows where you are in the story.
export default function Page() {
  return (
    <main className="relative min-h-screen overflow-x-clip text-[#11142f]">
      <BlobStage />
      <Navbar />
      <ChapterRail />
      <SceneStepper />
      <SmoothScroll />
      <DimensionIntro />
      <HeroSection />
      <SparkChapter />
      <MethodChapter />
      <ProjectsSection />
      <AboutSection />
      <ServicesSection />
      <VideoSection />
      <TeamSection />
      <StorySection />
      <PartnersSection />
      <TestimonialsSection />
      <ContactSection />
      <CookieConsent />
      <LiquidGlass />
      <JumpTransition />
      <SiteFooter />
    </main>
  )
}
