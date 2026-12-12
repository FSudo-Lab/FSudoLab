'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { DimensionIntro } from './dimension-intro'

// The cinematic intro, once per session, never reachable by scrolling back once it has handed over to the hero.
//   - First visit in a session: the intro (unchanged: Beyond Dimensions and its portal → blob hand-over) plays as before.
//   - When the visitor has arrived at the hero (by scrolling, Enter, Play, Skip or a deep link) and the hand-over has
//     settled, the intro is removed from the page in the same frame the scroll position is shifted by its height, so
//     nothing moves on screen; the top of the page is now the hero. sessionStorage remembers it for the session.
//   - Reload in the same session: a tiny head script (app/layout.tsx) hides the intro before the first paint, the
//     intro does not even load its world, and the page starts at the hero.
//   - "Replay intro" (hero corner, `fs:intro-replay`): the page fades to black, the intro is mounted again at the very
//     top (its pitch-black opening with the violet heartbeat, all of its state new), the black lifts, and the visitor
//     scrolls through it (or presses Play). It hands over to the hero again and is removed again.
//     0660 root-cause fix: re-inserting the 4320 px intro above the hero made the browser's scroll anchoring jump the
//     page to the hero, which armed the hero floor, which then fought the intro every frame until the intro was
//     removed again. Anchoring is now off while the intro is inserted, and the floor only re-arms once the replayed
//     intro has actually been on screen and handed over again.
export const INTRO_SEEN_KEY = 'fs-intro-seen'

export function IntroGate() {
  const [show, setShow] = useState(true)
  const [epoch, setEpoch] = useState(0)
  const [cover, setCover] = useState(false)
  const showRef = useRef(true)
  showRef.current = show

  useEffect(() => {
    const html = document.documentElement
    // review/test only: ?keepintro keeps the intro reachable (the regression suites that scrub its mechanics)
    const keep = new URLSearchParams(window.location.search).has('keepintro')
    if (html.dataset.intro === 'done' && !keep) setShow(false)
    const scrollNow = (y: number) => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
    const collapse = () => {
      const hero = document.getElementById('top')
      if (!hero) return
      const heroTop = hero.getBoundingClientRect().top + window.scrollY
      const y = window.scrollY
      try { sessionStorage.setItem(INTRO_SEEN_KEY, '1') } catch { /* private mode: it simply plays again next time */ }
      flushSync(() => setShow(false))
      html.dataset.intro = 'done'
      // WEB-07: the browser's scroll anchoring keeps the hero exactly where it is when the intro above it goes (and is
      // not a layout shift; the manual correction alone counted as a full-viewport shift, CLS 1.0). Fallback only if
      // anchoring did not apply.
      const want = Math.max(0, y - heroTop)
      if (Math.abs(window.scrollY - want) > 2) scrollNow(want)
      refresh()
    }
    // re-measure after the page changed height: ScrollTrigger and the blob's anchors (not a synthetic resize, which
    // other components, e.g. Cinema Mode, would treat as a real one)
    const refresh = () => {
      window.dispatchEvent(new Event('fs:jump'))
      void import('gsap/ScrollTrigger').then(({ ScrollTrigger }) => ScrollTrigger.refresh())
    }
    // arrived and settled: the dimension is off, the visitor is at or past the hero, no scrolling for a moment,
    // and the hand-over (scrubbed, about 1 s behind the scroll) has had time to finish
    let offSince = -1, lastScroll = performance.now()
    // The floor: from the moment the visitor reaches the hero (or anything below it) until the intro is removed,
    // the hero is the top of the page. Upward wheel / touch / keys at the hero are swallowed, and any other path
    // (scrollbar drag, momentum, Home) is clamped back to the hero, so the intro can never be re-entered by scrolling.
    let floor = false
    // after a replay: the floor and the removal wait until the intro has been seen on screen (dimension on, above the hero)
    let replayed = false, seenOn = false, replaying = false
    // the (replayed) intro is ready and the visitor is inside it, above the hero (any mode: motion, still, no WebGL)
    const introSeen = () => !replaying && !!document.querySelector('#dimension[data-ready="true"], #dimension[data-mode="still"]') && window.scrollY < heroY() - 2
    const heroY = () => { const h = document.getElementById('top'); return h ? h.getBoundingClientRect().top + window.scrollY : 0 }
    const armed = () => floor && showRef.current && !keep && !html.classList.contains('fs-cinema-open')
    const isTouch = window.matchMedia('(pointer: coarse)').matches
    const onScroll = () => {
      lastScroll = performance.now()
      if (!showRef.current || keep) return
      const top = heroY()
      if (introSeen()) seenOn = true
      if (!floor && (!replayed || seenOn) && !replaying && html.dataset.dimension !== 'on' && window.scrollY >= top - 2) floor = true
      // Never call scrollTo during active touch scrolling (causes iOS Safari momentum scroll jumps)
      if (!isTouch && armed() && window.scrollY < top - 1) scrollNow(top)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    const atFloor = () => armed() && window.scrollY <= heroY() + 2
    const onWheel = (e: WheelEvent) => { if (e.deltaY < 0 && atFloor()) e.preventDefault() }
    let touchY = 0
    const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0]?.clientY ?? 0 }
    const onTouchMove = (e: TouchEvent) => { const y = e.touches[0]?.clientY ?? 0; if (y > touchY && atFloor() && e.cancelable) e.preventDefault() }
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (!armed()) return
      const up = e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home' || (e.key === ' ' && e.shiftKey)
      if (!up) return
      if (e.key === 'Home') { e.preventDefault(); scrollNow(heroY()); return }
      if (atFloor()) e.preventDefault()
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('keydown', onKey)
    const poll = window.setInterval(() => {
      if (!showRef.current || keep) { offSince = -1; return }
      if (html.classList.contains('fs-cinema-open')) return // never while the film is open
      // the replayed intro is on screen (it may be skipped without a single scroll event)
      if (introSeen()) seenOn = true
      if (replaying || (replayed && !seenOn)) { offSince = -1; return } // a replay has not started playing yet
      const now = performance.now()
      if (html.dataset.dimension === 'on') { offSince = -1; return }
      if (offSince < 0) offSince = now
      const hero = document.getElementById('top')
      if (!hero) return
      const heroTop = hero.getBoundingClientRect().top + window.scrollY
      if (window.scrollY >= heroTop - 2 && (!replayed || seenOn)) floor = true
      // Wait longer on touch devices (950ms idle) so iOS Safari momentum scroll has completely stopped before unmounting the intro
      const idleNeed = isTouch ? 950 : 350
      if (window.scrollY >= heroTop - 2 && now - offSince > 1300 && now - lastScroll > idleNeed) collapse()
    }, 200)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let anchorT = 0
    const replay = () => {
      if (replaying) return // rapid repeated clicks
      replaying = true
      floor = false; replayed = true; seenOn = false
      setCover(true) // fade to black first (the intro opens in black, so the cut is invisible)
      window.setTimeout(() => {
        html.style.overflowAnchor = 'none' // the root cause: no scroll anchoring while the intro is inserted above
        html.dataset.intro = 'replay'
        scrollNow(0)
        flushSync(() => { setEpoch((e) => e + 1); setShow(true) })
        scrollNow(0)
        refresh()
        requestAnimationFrame(() => { scrollNow(0); requestAnimationFrame(() => { scrollNow(0); replaying = false; setCover(false) }) })
        window.clearTimeout(anchorT)
        anchorT = window.setTimeout(() => { html.style.overflowAnchor = '' }, 1500)
      }, reduced ? 0 : 340)
    }
    window.addEventListener('fs:intro-replay', replay)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('fs:intro-replay', replay)
      window.clearTimeout(anchorT)
      html.style.overflowAnchor = ''
    }
  }, [])

  return (
    <>
      {show ? <DimensionIntro key={epoch} /> : null}
      <div aria-hidden className={`intro-cover${cover ? ' is-on' : ''}`} />
    </>
  )
}
