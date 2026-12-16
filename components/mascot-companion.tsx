'use client'

import { useEffect, useRef, useState } from 'react'
import { type MascotContext, mascotBus } from '@/components/blob/mascot-bus'
import { listenSudoSfx } from '@/components/blob/sudo-sfx'

// Sudo's occasional speech and thought bubbles (provisional copy, see the content checklist). Not a chatbot and no external
// service: a small local library of original lines (WEB-08: expanded per Gio's brief).
// Rules: one bubble at a time, ~3 s each; a polite live region for screen readers; placed above Sudo, clear of the navbar,
// the viewport edges and any control; hidden in Cinema Mode and the intro.
// WEB-08 selection: contextual categories, weighted randomness, a per-category cooldown, a global gap (shorter for
// direct interaction), and a short history of recent lines so nothing repeats soon. Section lines still come at most
// once per section entry; ambient idle lines are rare (a chance per idle gesture plus a long cooldown).
type Kind = 'speech' | 'thought'
type Cat = { k: Kind; t: string[]; w?: number[]; cool: number; chance?: number }
const LINES: Record<string, Cat> = {
  greeting: { k: 'speech', t: ['Oh, hello there!', 'Welcome to my dimension.', 'You found me!', 'Ready for an adventure?'], w: [3, 2, 2, 2], cool: 60000 },
  click: { k: 'speech', t: ['Boop!', 'Personal space, human!', 'Are you testing my durability?', 'Is this a stress test?', 'Please don’t turn me into a button.', 'I can do this all day. Probably.'], w: [3, 2, 1, 1, 1, 1], cool: 5000 },
  persist: { k: 'speech', t: ['My pixels are getting nervous.', 'You’re surprisingly persistent.'], cool: 4000 },
  idle: { k: 'thought', t: ['Thinking in pixels...', 'Just a blob with big dreams.', 'Processing good vibes...', 'I wonder what’s beyond the portal.', 'Currently buffering my thoughts.'], cool: 45000, chance: 0.35 },
  doze: { k: 'thought', t: ['Innovation never sleeps. Except me.'], cool: 120000 },
  drag: { k: 'speech', t: ['Wheeeee!', 'Maximum blob velocity!', 'I believe I can fly!', 'Where are we going?', 'Houston, we have a blob!', 'I regret nothing!'], w: [3, 2, 2, 2, 1, 1], cool: 7000 },
  land: { k: 'speech', t: ['Nailed it!', 'Totally intentional.', 'Let’s pretend that was graceful.'], cool: 12000 },
  // the rare surprises (mascot.ts RARE), each with its own little joke
  glitch: { k: 'speech', t: ['Definitely not a bug.', 'I’m a feature, not a bug.'], cool: 20000 },
  flip: { k: 'speech', t: ['Task failed successfully.'], cool: 20000 },
  shades: { k: 'speech', t: ['Too cool to debug.'], cool: 20000 },
  inspect: { k: 'thought', t: ['It worked on my machine.', 'Definitely not a bug.'], cool: 20000 },
  bulb: { k: 'thought', t: ['Powered by curiosity.'], cool: 20000 },
  juggle: { k: 'thought', t: ['I’m not procrastinating. I’m rendering.'], cool: 20000 },
  dance: { k: 'speech', t: ['Time for a dance break!'], cool: 20000 },
  discover: { k: 'thought', t: ['Hmm… what if?', 'Ooh, a question!'], cool: 30000 },
  design: { k: 'thought', t: ['Let me try something.', 'Pixels, assemble!'], cool: 30000 },
  deliver: { k: 'speech', t: ['Shipped it!', 'Ta-da!'], cool: 30000 },
  // the products: Sudo speaks for every product (01–06) whenever selected
  juant: { k: 'speech', t: ['Every second counts!', 'Clocking in with JuanT!'], cool: 1200 },
  hear: { k: 'speech', t: ['Speaking up should feel safe.', 'I’m all ears. Well… almost.'], cool: 1200 },
  meetasco: { k: 'speech', t: ['Let’s get organized!', 'Docs, tasks, boards — all tidy!'], cool: 1200 },
  inventries: { k: 'speech', t: ['Counting stock… all present!', 'Every item right where it belongs!'], cool: 1200 },
  accountra: { k: 'speech', t: ['Balancing the books with Accountra!', 'Every cent neatly accounted for!'], cool: 600 },
  genarchives: { k: 'speech', t: ['Safely archived!', 'History, preserved & indexed!'], cool: 1200 },
  skedmii: { k: 'speech', t: ['Booked and right on time with Skedmii!', 'Your calendar looks super tidy!'], cool: 600 },
  collab: { k: 'speech', t: ['Great people, right?'], cool: 60000 },
  testimonials: { k: 'speech', t: ['Kind words!'], cool: 60000 },
  contact: { k: 'speech', t: ['Say hello. I’ll wait.', 'Let’s build something!'], cool: 60000 },
  dizzy: { k: 'speech', t: ['Woah… spinning.'], cool: 15000 },
  wake: { k: 'speech', t: ['Oh! I’m awake!'], cool: 30000 },
  idea: { k: 'thought', t: ['I have an idea!'], cool: 30000 },
  home: { k: 'speech', t: ['Coming home!'], cool: 15000 },
}
// consecutive taps (the Director's one count): fixed lines at the milestones, a random click line on a single tap,
// nothing in between (so tapping is not a wall of text)
const TAP_STEPS: Record<number, string> = {
  3: 'That tickles!', 5: 'What are you doing?', 8: 'Too cool to debug.', 10: 'Time for a dance break!',
  15: 'My pixels are spinning!', 17: 'Something is happening...', 19: 'You’ve discovered something!',
}
const IDLE_ACTIONS = new Set(['look', 'stretch', 'yawn', 'poke', 'peek', 'wave', 'curious', 'laugh'])
const RARE_ACTIONS = new Set(['glitch', 'flip', 'shades', 'inspect', 'bulb', 'juggle', 'dance'])
const SHOW_MS = 3000
const GAP_MS = 9000
const RECENT = 6

export function MascotCompanion() {
  const [say, setSay] = useState<{ id: number; k: Kind; t: string } | null>(null)
  const el = useRef<HTMLDivElement>(null)
  const st = useRef({ recent: [] as string[], catAt: {} as Record<string, number>, lastAt: -1e9, hideT: 0, ctx: 'none' as MascotContext | string, ctxSaid: new Set<string>(), ctxT: 0, egg: false })

  useEffect(() => {
    const S = st.current
    const show = (k: Kind, t: string, ms = SHOW_MS) => {
      S.recent.push(t); if (S.recent.length > RECENT) S.recent.shift()
      S.lastAt = performance.now()
      setSay({ id: S.lastAt, k, t })
      window.clearTimeout(S.hideT)
      S.hideT = window.setTimeout(() => setSay(null), ms)
    }
    const speak = (key: string, soon = false) => {
      const B = mascotBus
      if (B.suspended || !B.screen.visible || S.egg) return
      const now = performance.now()
      if (now - S.lastAt < (soon ? 2500 : GAP_MS)) return
      const cat = LINES[key]
      if (!cat || now - (S.catAt[key] ?? -1e9) < cat.cool) return
      if (cat.chance !== undefined && Math.random() > cat.chance) return
      // weighted pick among the lines not said recently (all recent: the least recent one)
      const pool = cat.t.map((t, i) => ({ t, w: cat.w?.[i] ?? 1 })).filter((x) => !S.recent.includes(x.t))
      let t: string | undefined
      if (pool.length) { let r = Math.random() * pool.reduce((a, x) => a + x.w, 0); for (const x of pool) { r -= x.w; if (r <= 0) { t = x.t; break } } t = t ?? pool[pool.length - 1]!.t }
      else t = cat.t.find((x) => x === S.recent[0]) ?? cat.t[0]
      if (!t) return
      S.catAt[key] = now
      show(cat.k, t)
    }
    let firstTap = true
    const onTaps = (e: Event) => {
      const n = Number((e as CustomEvent<number>).detail) || 0
      if (S.egg || !mascotBus.screen.visible) return
      const step = TAP_STEPS[n]
      if (step) { show('speech', step, 2200); return }
      if (n === 1) { if (firstTap) { firstTap = false; show('speech', 'Oh, hello there!', 2200) } else speak('click', true) }
      else if (n === 12) speak('persist', true)
    }
    const onDrag = (e: Event) => { if ((e as CustomEvent<string>).detail === 'start') speak('drag', true) }
    // a line the volleyball moment needs said now (it owns the bubble while it runs)
    const onSay = (e: Event) => { const d = (e as CustomEvent<{ k: Kind; t: string }>).detail; if (d?.t) show(d.k ?? 'speech', d.t, 2600) }
    const onEgg = (e: Event) => { S.egg = (e as CustomEvent<string>).detail === 'start' }
    let currentProduct = 'juant'
    let prodTimer = 0
    const speakProduct = (id: string) => {
      const B = mascotBus
      if (B.suspended || !B.screen.visible || S.egg) return
      const cat = LINES[id]
      if (!cat) return
      const pool = cat.t.filter((x) => !S.recent.includes(x))
      const t = pool.length ? pool[Math.floor(Math.random() * pool.length)]! : cat.t[0]!
      S.catAt[id] = performance.now()
      show(cat.k, t, 3200)
    }
    const onProduct = (e: Event) => {
      const id = String((e as CustomEvent<string>).detail || '')
      if (!id) return
      currentProduct = id
      window.clearTimeout(prodTimer)
      prodTimer = window.setTimeout(() => {
        speakProduct(id)
      }, 90)
    }
    const onAction = (e: Event) => {
      const { kind } = (e as CustomEvent<{ kind: string }>).detail
      if (kind === 'dizzy') speak('dizzy', true)
      else if (kind === 'land') speak('land', true)
      else if (kind === 'doze') speak('doze', true)
      else if (RARE_ACTIONS.has(kind) && !mascotBus.peeking && mascotBus.context !== 'products') { if (Math.random() < 0.8) speak(kind, true) }
      else if (kind === 'wake') speak('wake', true)
      else if (kind === 'idea') speak('idea')
      else if (kind === 'twirl' && !mascotBus.docked) speak('home', true)
      else if (IDLE_ACTIONS.has(kind)) speak('idle')
    }
    window.addEventListener('fs:mascot-say', onSay)
    window.addEventListener('fs:mascot-egg', onEgg)
    window.addEventListener('fs:product', onProduct)
    window.addEventListener('fs:mascot-taps', onTaps)
    const unSfx = listenSudoSfx()
    window.addEventListener('fs:mascot-drag', onDrag)
    window.addEventListener('fs:mascot-action', onAction)
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const B = mascotBus
      if (B.context !== S.ctx) {
        S.ctx = B.context
        const c = B.context
        // about one line per section entry (Products speaks for the active product on entry & every tab switch)
        if (c === 'products') {
          window.clearTimeout(prodTimer)
          prodTimer = window.setTimeout(() => {
            if (mascotBus.context === 'products') speakProduct(currentProduct)
          }, 350)
        } else if (c !== 'none' && c !== 'other' && !S.ctxSaid.has(c)) {
          window.clearTimeout(S.ctxT)
          S.ctxT = window.setTimeout(() => { if (mascotBus.context === c) { S.ctxSaid.add(c); speak(c === 'about' ? 'greeting' : c) } }, 1100)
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
      window.removeEventListener('fs:mascot-taps', onTaps); unSfx(); window.removeEventListener('fs:mascot-drag', onDrag); window.removeEventListener('fs:mascot-action', onAction)
      window.removeEventListener('fs:mascot-say', onSay); window.removeEventListener('fs:mascot-egg', onEgg); window.removeEventListener('fs:product', onProduct)
    }
  }, [])

  return (
    <div ref={el} className="mascot-bubble-anchor" role="status" aria-live="polite">
      {say && <p key={say.id} className={`mascot-bubble is-${say.k}`}>{say.t}</p>}
    </div>
  )
}
