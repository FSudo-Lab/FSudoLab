'use client'

import { useEffect, useRef, useState } from 'react'
import { type MascotContext, mascotBus } from '@/components/blob/mascot-bus'

// Sudo's occasional speech and thought bubbles (provisional copy, see the content checklist). Not a chatbot: a small local set of original lines.
// Rules: at most 6 words; at most about one per section entry; never repeated in the same visit; ~3 s each; one at a time;
// a polite live region for screen readers; placed above Sudo, clear of the navbar, the viewport edges and any control, hidden in
// Cinema Mode and the intro. (No toggle: they are rare enough to stay out of the way.)
type Kind = 'speech' | 'thought'
const LINES: Record<string, { k: Kind; t: string[] }> = {
  about: { k: 'speech', t: ['Hi! I’m Sudo.', 'Oh, hello there!'] },
  discover: { k: 'thought', t: ['Hmm… what if?', 'Ooh, a question!'] },
  design: { k: 'thought', t: ['Let me try something.', 'Pixels, assemble!'] },
  deliver: { k: 'speech', t: ['Shipped it!', 'Ta-da!'] },
  products: { k: 'speech', t: ['Ooh, our own products!'] },
  collab: { k: 'speech', t: ['Great people, right?'] },
  testimonials: { k: 'speech', t: ['Kind words!'] },
  contact: { k: 'speech', t: ['Say hello. I’ll wait.', 'Let’s build something!'] },
  tap: { k: 'speech', t: ['Hehe!', 'Hello, human!', 'Boop!'] },
  drag: { k: 'speech', t: ['Wheee!', 'Whoa, flying!'] },
  dizzy: { k: 'speech', t: ['Woah… spinning.'] },
  land: { k: 'speech', t: ['Nice landing!'] },
  wake: { k: 'speech', t: ['Oh! I’m awake!'] },
  idea: { k: 'thought', t: ['I have an idea!'] },
  home: { k: 'speech', t: ['Coming home!'] },
}
const SHOW_MS = 3000
const GAP_MS = 9000

export function MascotCompanion() {
  const [say, setSay] = useState<{ id: number; k: Kind; t: string } | null>(null)
  const el = useRef<HTMLDivElement>(null)
  const st = useRef({ used: new Set<string>(), lastAt: -1e9, hideT: 0, ctx: 'none' as MascotContext | string, ctxSaid: new Set<string>(), ctxT: 0 })

  useEffect(() => {
    const S = st.current
    const speak = (key: string, soon = false) => {
      const B = mascotBus
      if (B.suspended || !B.screen.visible) return
      const now = performance.now()
      if (now - S.lastAt < (soon ? 2500 : GAP_MS)) return
      const set = LINES[key]
      if (!set) return
      const t = set.t.find((x) => !S.used.has(x))
      if (!t) return // never repeated in the same visit
      S.used.add(t); S.lastAt = now
      setSay({ id: now, k: set.k, t })
      window.clearTimeout(S.hideT)
      S.hideT = window.setTimeout(() => setSay(null), SHOW_MS)
    }
    const onTap = () => speak('tap', true)
    const onDrag = (e: Event) => { if ((e as CustomEvent<string>).detail === 'start') speak('drag', true) }
    const onAction = (e: Event) => {
      const { kind } = (e as CustomEvent<{ kind: string }>).detail
      if (kind === 'dizzy') speak('dizzy', true)
      else if (kind === 'land') speak('land', true)
      else if (kind === 'wake') speak('wake', true)
      else if (kind === 'idea') speak('idea')
      else if (kind === 'twirl' && !mascotBus.docked) speak('home', true)
    }
    window.addEventListener('fs:mascot', onTap)
    window.addEventListener('fs:mascot-drag', onDrag)
    window.addEventListener('fs:mascot-action', onAction)
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const B = mascotBus
      if (B.context !== S.ctx) {
        S.ctx = B.context
        const c = B.context
        if (c !== 'none' && c !== 'other' && !S.ctxSaid.has(c)) { // about one line per section entry
          window.clearTimeout(S.ctxT)
          S.ctxT = window.setTimeout(() => { if (mascotBus.context === c) { S.ctxSaid.add(c); speak(c) } }, 1100)
        }
      }
      const node = el.current
      if (!node || !node.firstElementChild) return
      const hide = B.suspended || !B.screen.visible
      node.style.visibility = hide ? 'hidden' : ''
      if (hide) return
      const W = window.innerWidth, Hh = window.innerHeight
      // Sudo's visual half-height (its head top, with the bob and the halo's soft edge) and a clear gap above it: the
      // bubble sits above one shoulder, its tail pointing down at the head, never touching or entering the body
      const half = B.screen.r / 0.8, w = node.offsetWidth, h = node.offsetHeight
      const nav = (document.querySelector('.site-nav') as HTMLElement | null)?.getBoundingClientRect().bottom ?? 80
      const gap = 14
      // peeking from the right edge: the bubble always opens toward the page (left), above the leaning head
      let side = B.peeking ? 'l' : 'r'
      let x = side === 'r' ? B.screen.x + half * 0.18 : B.screen.x - half * 0.55 - w
      let y = B.screen.y - half * 1.08 - gap - h
      let v = 't'
      if (side === 'r' && x + w > W - 12) { x = B.screen.x - half * 0.18 - w; side = 'l' }
      if (y < nav + 8) { y = B.screen.y + half * 1.0 + gap; v = 'b' }
      x = Math.max(12, Math.min(W - w - 12, x)); y = Math.max(nav + 8, Math.min(Hh - h - 12, y))
      // never over a control: try the other side, then below
      const overControl = (bx: number, by: number) => [[0.1, 0.2], [0.9, 0.2], [0.5, 0.5], [0.1, 0.8], [0.9, 0.8]].some(([fx, fy]) =>
        document.elementsFromPoint(bx + w * fx!, by + h * fy!).some((q) => !q.closest('.mascot-bubble-anchor, .mascot-handle') && !!q.closest('a, button, input, textarea, select, video, [role="dialog"], nav')))
      if (overControl(x, y)) {
        const alt = side === 'r' ? B.screen.x - half * 0.18 - w : B.screen.x + half * 0.18
        const ax = Math.max(12, Math.min(W - w - 12, alt))
        if (!overControl(ax, y)) { x = ax; side = side === 'r' ? 'l' : 'r' }
        else { const by = Math.max(nav + 8, Math.min(Hh - h - 12, B.screen.y + half * 1.0 + gap)); if (!overControl(x, by)) { y = by; v = 'b' } }
      }
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      node.dataset.side = side
      node.dataset.v = v
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf); window.clearTimeout(S.hideT); window.clearTimeout(S.ctxT)
      window.removeEventListener('fs:mascot', onTap); window.removeEventListener('fs:mascot-drag', onDrag); window.removeEventListener('fs:mascot-action', onAction)
    }
  }, [])

  return (
    <div ref={el} className="mascot-bubble-anchor" role="status" aria-live="polite">
      {say && <p key={say.id} className={`mascot-bubble is-${say.k}`}>{say.t}</p>}
    </div>
  )
}
