'use client'

import { useEffect, useRef, useState } from 'react'
import { mascotBus } from '@/components/blob/mascot-bus'
import { setSound, soundOn } from '@/components/blob/sudo-sfx'

// Sudo's controls. Sudo is drawn by the site's blob canvas (fixed, behind the page, no pointer events), so this
// transparent, fixed button follows it on screen (positions written by the canvas into mascotBus). It exists only
// while the formed Sudo is on screen.
//   - click / tap / Enter / Space: it reacts (`fs:mascot`).
//   - drag (Pointer Events + pointer capture): mouse/pen after a 6 px move; touch only after a ~250 ms long-press
//     (with a small wiggle as feedback), so ordinary page scrolling is never hijacked. While dragging, touchmove is
//     prevented on this element only.
//   - Escape or a double click / double tap: Sudo flies home (its slot or its companion spot).
// Plus the call-home dot: a small glowing dot with a chevron at the right edge, shown only while the visitor has
// parked Sudo somewhere (deliberately not a round chat-style button).
export function MascotHandle() {
  const ref = useRef<HTMLButtonElement>(null)
  const [on, setOn] = useState(false)
  const [away, setAway] = useState(false)
  const [egg, setEgg] = useState(false)
  const g = useRef({ id: -1, sx: 0, sy: 0, t: 0, type: '', dragging: false, moved: false, hold: 0, lastTap: 0 })

  useEffect(() => {
    let raf = 0
    let shown = false
    let wasAway = false
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const B = mascotBus
      const vis = B.screen.visible
      if (vis !== shown) { shown = vis; setOn(vis); if (!vis && g.current.dragging) end() }
      const aw = vis && B.displaced && !B.drag.active
      if (aw !== wasAway) { wasAway = aw; setAway(aw) }
      const el = ref.current
      if (!el || !vis) return
      const d = Math.max(56, B.screen.r * 2)
      el.style.width = el.style.height = `${d.toFixed(0)}px`
      el.style.transform = `translate3d(${(B.screen.x - d / 2).toFixed(1)}px, ${(B.screen.y - d / 2).toFixed(1)}px, 0)`
    }
    raf = requestAnimationFrame(tick)
    const el = ref.current
    const stop = (e: TouchEvent) => { if (g.current.dragging) e.preventDefault() }
    el?.addEventListener('touchmove', stop, { passive: false })
    return () => { cancelAnimationFrame(raf); el?.removeEventListener('touchmove', stop) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // WEB-08: the volleyball moment (BlobScene) owns Sudo while it runs: a Skip control and Escape end it at once
  useEffect(() => {
    const on = (e: Event) => setEgg((e as CustomEvent<string>).detail === 'start')
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && mascotBus.egg.active) mascotBus.egg.cancel = true }
    window.addEventListener('fs:mascot-egg', on)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('fs:mascot-egg', on); window.removeEventListener('keydown', key) }
  }, [])

  const begin = (x: number, y: number) => {
    const s = g.current
    if (mascotBus.egg.active) return // never held while the moment runs
    s.dragging = true
    mascotBus.drag.active = true; mascotBus.drag.x = x; mascotBus.drag.y = y
    try { ref.current?.setPointerCapture(s.id) } catch { /* the pointer may already be gone */ }
    if (s.type === 'touch' && 'vibrate' in navigator) { try { navigator.vibrate(8) } catch { /* optional */ } }
    ref.current?.classList.add('is-picked')
    window.setTimeout(() => ref.current?.classList.remove('is-picked'), 320)
    window.dispatchEvent(new CustomEvent('fs:mascot-drag', { detail: 'start' }))
  }
  function end() {
    const s = g.current
    window.clearTimeout(s.hold)
    if (s.dragging) {
      s.dragging = false
      mascotBus.drag.active = false
      window.dispatchEvent(new CustomEvent('fs:mascot-drag', { detail: 'end' }))
    }
    s.id = -1
  }
  const tap = () => {
    const s = g.current
    const now = performance.now()
    // a double tap sends a parked Sudo home; otherwise every tap counts (quick taps are a game, not a command)
    if (now - s.lastTap < 320 && mascotBus.displaced) { mascotBus.returnHome = true; s.lastTap = 0; return }
    s.lastTap = now
    window.dispatchEvent(new CustomEvent('fs:mascot'))
  }

  return (
    <>
    {egg && (
      <button type="button" className="sudo-egg-skip" onClick={() => { mascotBus.egg.cancel = true }}>
        Skip <span aria-hidden>✕</span><span className="sr-only"> the Sudo volleyball moment</span>
      </button>
    )}
    <button
      type="button"
      className={`sudo-call ${away ? 'is-on' : ''}`}
      aria-label="Call Sudo back"
      title="Call Sudo back"
      tabIndex={away ? 0 : -1}
      aria-hidden={!away}
      onClick={() => { mascotBus.returnHome = true }}
    >
      <span aria-hidden className="sudo-call-dot" />
      <svg aria-hidden viewBox="0 0 10 16" width="8" height="12"><path d="M8 2 2 8l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <button
      ref={ref}
      type="button"
      aria-label="Sudo, the FSudoLab lab companion. Press to say hello; drag to move. Escape or a double tap sends Sudo home. M turns Sudo’s sounds on or off."
      className={`mascot-handle ${on ? 'is-on' : ''}`}
      tabIndex={on ? 0 : -1}
      aria-hidden={!on}
      onClick={(e) => { if (e.detail === 0) window.dispatchEvent(new CustomEvent('fs:mascot')) }}
      onKeyDown={(e) => { if (e.key === 'Escape') mascotBus.returnHome = true; else if (e.key === 'm' || e.key === 'M') setSound(!soundOn()) }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const s = g.current
        s.id = e.pointerId; s.sx = e.clientX; s.sy = e.clientY; s.t = performance.now(); s.type = e.pointerType; s.moved = false
        if (e.pointerType === 'touch') {
          window.clearTimeout(s.hold)
          s.hold = window.setTimeout(() => { if (s.id === e.pointerId && !s.moved) begin(s.sx, s.sy) }, 250)
        } else { try { ref.current?.setPointerCapture(e.pointerId) } catch { /* ignore */ } }
      }}
      onPointerMove={(e) => {
        const s = g.current
        if (e.pointerId !== s.id) return
        if (s.dragging) { mascotBus.drag.x = e.clientX; mascotBus.drag.y = e.clientY; return }
        const far = Math.hypot(e.clientX - s.sx, e.clientY - s.sy)
        if (s.type === 'touch') { if (far > 10) { s.moved = true; window.clearTimeout(s.hold) } return } // a swipe: the page scrolls
        if (far > 6) begin(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        const s = g.current
        if (e.pointerId !== s.id) return
        const wasDrag = s.dragging
        const quick = performance.now() - s.t < 250 && !s.moved
        end()
        if (!wasDrag && (s.type !== 'touch' || quick)) tap()
      }}
      onPointerCancel={end}
      onLostPointerCapture={() => { if (g.current.dragging) end() }}
    />
    </>
  )
}
