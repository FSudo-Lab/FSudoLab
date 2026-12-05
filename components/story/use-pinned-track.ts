'use client'

import { type RefObject, useEffect, useState } from 'react'

// Srut-style pinned strip: the section is made tall, its inner frame sticks to the screen, and
// scrolling down slides `track` sideways. The item nearest the middle of the screen is "active".
// `pace` = page pixels scrolled per pixel the strip moves (higher = slower, more deliberate).
// With reduced motion the strip is not pinned (returns pinned = false) and nothing moves.

export function usePinnedTrack(
  sectionRef: RefObject<HTMLElement | null>,
  trackRef: RefObject<HTMLElement | null>,
  // WEB-06.2: `media` decides when the strip is pinned (default: whenever motion is allowed, as before)
  // WEB-07.1: `mobilePace` (below 768 px) keeps the phone scroll distance short; the distance itself is the track's real overflow
  { pace = 1.25, mobilePace, itemSelector = '[data-track-item]', media = '(prefers-reduced-motion: no-preference)' }: { pace?: number; mobilePace?: number; itemSelector?: string; media?: string } = {},
) {
  const [active, setActive] = useState(0)
  const [pinned, setPinned] = useState(true)

  useEffect(() => {
    const mq = window.matchMedia(media)
    const set = () => setPinned(mq.matches)
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [media])

  useEffect(() => {
    const section = sectionRef.current
    const track = trackRef.current
    if (!section || !track) return
    if (!pinned) {
      section.style.height = ''
      track.style.transform = ''
      return
    }
    let frame = 0
    let last = -1
    let travel = 0
    let shown = -1 // eased progress actually drawn (follows the scroll with a soft lag)

    // Item centres along the track, measured once (not every frame), so finding the middle
    // item is plain arithmetic with no layout reads while scrolling.
    let centres: number[] = []
    let viewW = 0
    // WEB-07.1: the section's height follows width changes only (a phone's address bar resizes innerHeight while
    // scrolling; re-sizing the section then made the page jump)
    let lastW = -1, vh = window.innerHeight
    const measure = () => {
      if (window.innerWidth !== lastW) { lastW = window.innerWidth; vh = window.innerHeight }
      viewW = track.parentElement!.clientWidth
      travel = Math.max(0, track.scrollWidth - viewW)
      const k = window.innerWidth < 768 && mobilePace !== undefined ? mobilePace : pace
      section.style.height = `${Math.round(vh + travel * k)}px`
      centres = Array.from(track.querySelectorAll<HTMLElement>(itemSelector)).map((el) => el.offsetLeft + el.offsetWidth / 2)
    }
    const update = () => {
      frame = 0
      const vh = window.innerHeight
      const r = section.getBoundingClientRect()
      const span = Math.max(1, r.height - vh)
      const target = Math.min(1, Math.max(0, -r.top / span))
      // Ease toward the scroll position so the strip glides even on notchy mouse wheels and touch.
      shown = shown < 0 ? target : shown + (target - shown) * 0.16
      if (Math.abs(target - shown) < 0.0004) shown = target
      const p = shown
      track.style.transform = `translate3d(${(-p * travel).toFixed(2)}px,0,0)`
      section.style.setProperty('--pin-p', p.toFixed(4))
      const mid = p * travel + viewW / 2
      let best = 0
      let bestD = Infinity
      centres.forEach((c, i) => {
        const d = Math.abs(c - mid)
        if (d < bestD) { bestD = d; best = i }
      })
      if (best !== last) { last = best; setActive(best) }
      if (shown !== target) frame = requestAnimationFrame(update)
    }
    const req = () => { if (!frame) frame = requestAnimationFrame(update) }
    const onResize = () => { measure(); req() }

    measure()
    update()
    const ro = new ResizeObserver(onResize)
    ro.observe(track)
    // After a jump link the strip lands in place instead of sliding from where it was.
    const onJump = () => { shown = -1; req() }
    window.addEventListener('fs:jump', onJump)
    window.addEventListener('scroll', req, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('fs:jump', onJump)
      cancelAnimationFrame(frame)
      ro.disconnect()
      window.removeEventListener('scroll', req)
      window.removeEventListener('resize', onResize)
      section.style.height = ''
      track.style.transform = ''
    }
  }, [sectionRef, trackRef, pinned, pace, mobilePace, itemSelector])

  return { active, pinned }
}
