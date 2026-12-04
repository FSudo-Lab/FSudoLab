'use client'

// Jump links (navbar, phone menu, logo, footer, hero buttons…) don't scroll the whole page past
// the reader. WEB-06.3: an organic violet form emerges from the centre of the viewport (never from the clicked link),
// swells with a living outline until the screen is covered, the page jumps to the section underneath it, and the form
// contracts back into the centre to reveal it (~0.95 s). One element; transform + border-radius only. Rapid clicks are
// ignored while it runs. External, mail and video links are not intercepted (only same-page #anchors).
// Reduced motion: the page simply jumps. `fs:goto` (CustomEvent with the section id) runs the same transition.

import { useEffect, useRef } from 'react'

const COVER = 470 // the form swells from the centre until the screen is covered
const OPEN = 430 // the form contracts back into the centre, revealing the section
const ORB = 640 // drawn size in px; it is scaled up (soft gradient, so scaling is invisible)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const inOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2
const backOut = (t: number) => { const c = 1.4; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u }

/** Page offset that puts this section where a normal link would (respects scroll-margin). */
function targetTop(id: string): number | null {
  // #top is the hero; the cinematic intro (WEB-02) sits above it, so it is no longer at 0.
  if (id === 'top' && !document.getElementById('top')) return 0
  const el = document.getElementById(id)
  if (!el) return null
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  const max = document.documentElement.scrollHeight - window.innerHeight
  return Math.round(Math.min(max, Math.max(0, el.getBoundingClientRect().top + window.scrollY - margin)))
}

export function JumpTransition() {
  const veilRef = useRef<HTMLDivElement>(null)
  const orbRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const html = document.documentElement
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let busy = false

    const jump = (id: string) => {
      const top = targetTop(id)
      if (top === null) return
      window.dispatchEvent(new Event('fs:jump'))
      html.style.scrollBehavior = 'auto'
      window.scrollTo({ top, behavior: 'instant' as ScrollBehavior })
      html.style.scrollBehavior = ''
      if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`)
      // Keyboard and screen-reader users continue from the new section.
      const el = document.getElementById(id)
      if (el) {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
        el.focus({ preventScroll: true })
      }
    }

    // WEB-06.3: a centre-origin organic violet form (the intro's living violet energy). It always emerges from the
    // middle of the viewport, swells with an elastic, blob-like outline (eight radii drifting on slow sines) until the
    // screen is covered, the page jumps underneath, and the form contracts back into the centre to reveal it (~0.95 s).
    const play = (id: string) => {
      const veil = veilRef.current, orb = orbRef.current
      if (!veil || !orb) return jump(id)
      busy = true
      const W = window.innerWidth, H = window.innerHeight
      const far = Math.hypot(W / 2, H / 2)
      // the solid core reaches ~78% of the radius and the outline dips to ~84% of it at its narrowest
      const full = (far / (0.78 * 0.84)) / (ORB / 2)
      orb.style.left = `${W / 2 - ORB / 2}px`
      orb.style.top = `${H / 2 - ORB / 2}px`
      orb.style.transform = 'scale(0.01)'
      veil.style.opacity = '1'
      veil.style.display = 'block'
      const seed = Math.random() * 10
      const shape = (t: number, amp: number) => {
        const r = (i: number) => (50 + amp * Math.sin(t * (1.7 + i * 0.37) + seed + i * 1.9)).toFixed(1)
        return `${r(0)}% ${r(1)}% ${r(2)}% ${r(3)}% / ${r(4)}% ${r(5)}% ${r(6)}% ${r(7)}%`
      }
      let start = 0
      let phase: 'cover' | 'wait' | 'open' = 'cover'
      let waitFrames = 0
      const step = (now: number) => {
        if (!start) start = now
        const t = now / 1000
        if (phase === 'cover') {
          const k = clamp01((now - start) / COVER)
          const u = backOut(k * k * (3 - 2 * k)) // starts gently (the form is seen), then swells with a soft elastic overshoot
          orb.style.transform = `scale(${(0.01 + u * full).toFixed(4)}) rotate(${(k * 28).toFixed(2)}deg)`
          orb.style.borderRadius = shape(t * 2.2, 14 * (1 - 0.5 * k))
          if (k >= 1) { jump(id); phase = 'wait' }
        } else if (phase === 'wait') {
          // Give the new section (and the 3D blob) two frames to settle before revealing it.
          if (++waitFrames >= 2) { phase = 'open'; start = now }
        } else {
          const k = clamp01((now - start) / OPEN)
          const e = inOutSine(k)
          orb.style.transform = `scale(${(full * (1 - e) + 0.01).toFixed(4)}) rotate(${(28 + k * 22).toFixed(2)}deg)`
          orb.style.borderRadius = shape(t * 2.2, 8 + 10 * k)
          veil.style.opacity = (1 - clamp01((k - 0.75) / 0.25)).toFixed(3)
          if (k >= 1) {
            veil.style.display = 'none'
            busy = false
            return
          }
        }
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }

    // Programmatic navigation through the same transition (Cinema Mode's Skip video / Continue exploring).
    const onGoto = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!id || busy || html.dataset.intro === 'on' || (id !== 'top' && !document.getElementById(id))) return
      if (reduced.matches) return jump(id)
      play(id)
    }

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null
      if (!a) return
      const id = decodeURIComponent(a.getAttribute('href')!.slice(1))
      if (!id || html.dataset.intro === 'on') return
      if (id !== 'top' && !document.getElementById(id)) return
      e.preventDefault()
      if (busy) return
      if (reduced.matches) return jump(id)
      play(id) // always from the centre of the viewport, never from the link or the pointer
    }

    document.addEventListener('click', onClick)
    window.addEventListener('fs:goto', onGoto)
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('fs:goto', onGoto)
    }
  }, [])

  return (
    <div ref={veilRef} className="jump-veil" aria-hidden="true">
      <div ref={orbRef} className="jump-orb" />
    </div>
  )
}
