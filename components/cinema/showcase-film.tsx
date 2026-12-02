'use client'

import { useEffect, useRef, useState } from 'react'

// The official showcase film (1920x1080, H.264 + AAC stereo, 62 s). It opens on black with
// "Got an idea? We build it.", so the cinematic dive into the blob ends on black and cuts to it.
const FILM_SRC = '/video/fsudolab-showcase-1080p.mp4'
const POSTER = '/cinema/poster-got-an-idea-1920.webp'

export function ShowcaseFilm() {
  const sectionRef = useRef<HTMLElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const section = sectionRef.current!
    const video = videoRef.current!
    // Courtesy: pause when the film is scrolled fully out of view.
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !video.paused && document.pictureInPictureElement !== video) video.pause()
    }, { threshold: 0 })
    io.observe(video)

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => io.disconnect()
    let revert: (() => void) | null = null
    let disposed = false
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return
      gsap.registerPlugin(ScrollTrigger)
      const ctx = gsap.context(() => {
        // The frame emerges from the black of the dive and settles at full 16:9.
        gsap.fromTo(frameRef.current, { scale: 0.82, '--frame-radius': '28px', opacity: 0.35 }, {
          scale: 1, '--frame-radius': '6px', opacity: 1, ease: 'power2.out',
          scrollTrigger: { trigger: section, start: 'top bottom', end: 'top 15%', scrub: 0.8 },
        })
        gsap.fromTo('.showcase-head > *', { opacity: 0, y: 20 }, {
          opacity: 1, y: 0, stagger: 0.08, ease: 'power2.out',
          scrollTrigger: { trigger: section, start: 'top 85%', end: 'top 35%', scrub: 0.8 },
        })
      }, section)
      revert = () => ctx.revert()
    })
    return () => { disposed = true; io.disconnect(); revert?.() }
  }, [])

  const play = async () => {
    const video = videoRef.current!
    setStarted(true)
    video.muted = false
    video.focus() // before the await: the play button unmounts and focus must not fall to <body>
    try { await video.play() } catch { /* the native controls remain available */ }
  }

  return (
    <section id="showcase" ref={sectionRef} className="showcase" aria-labelledby="showcase-title">
      <div className="showcase-inner">
        <div className="showcase-head">
          <p className="cinema-eyebrow showcase-eyebrow"><span className="cinema-index">03</span> Ideas in motion</p>
          <h2 id="showcase-title" className="showcase-title">Ideas, turned into real, working software.</h2>
          <p className="showcase-meta">Showcase film · 1 min 02 s · with sound</p>
        </div>
        <div ref={frameRef} className="showcase-frame">
          <video
            ref={videoRef}
            className="showcase-video"
            poster={POSTER}
            preload="none"
            playsInline
            tabIndex={-1}
            controls={started}
            controlsList="nodownload noremoteplayback"
            width={1920}
            height={1080}
            aria-label="FSudoLab showcase film"
            onPlay={() => setStarted(true)}
          >
            <source src={FILM_SRC} type="video/mp4" />
            Your browser does not support embedded video. <a href={FILM_SRC}>Open the showcase film</a>.
          </video>
          {!started && (
            <button type="button" className="showcase-play" onClick={play}>
              <span className="showcase-play-icon" aria-hidden="true" />
              <span>Play the film</span>
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

export function Threshold() {
  return (
    <section className="threshold" aria-labelledby="threshold-title">
      <div className="threshold-inner">
        <h2 id="threshold-title" className="threshold-title">
          We build <span>what&apos;s next.</span>
        </h2>
        <div className="threshold-actions">
          <a href="/" className="threshold-primary">Enter the website <span aria-hidden="true">→</span></a>
          <a href="mailto:hello@fsudolab.com" className="threshold-secondary">Start a project</a>
        </div>
      </div>
    </section>
  )
}
