'use client'

// The FSudoLab signature blob, the dust it becomes and Sudo (the mascot), in ONE fixed WebGL canvas. One entity changing
// state, "Digital Rebirth" (0660; the rejected liquid drip is gone for good): the hero blob (mesh) dissolves from its surface
// behind a luminous front → the digital dust (dust.ts, born exactly at that front) flows on calm curves → Sudo
// (mascot.ts) forms and powers on. Scroll owns the Hero ↔ About transformation (on a short time-shaped playhead, about
// 0.75 s, faster when the visitor scrolls past) and Sudo while docked in Process; everywhere else Sudo is the visitor's companion: it follows with a
// little lag, can be picked up and flown anywhere (jetpack thrust), and comes home on request.
// Everything per-frame happens in <Director/>'s useFrame with refs (no React state).

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Box3, Group, Matrix4, Mesh, ShaderMaterial, TextureLoader, Vector3, Vector4 } from 'three'
import { readAnchorTarget, snap } from './anchors'
import { DEFAULT_POSE, getBreakpoint, type Pose, TUNING } from './config'
import { FpsMonitor, lowerTier, type Tier, TIER_SETTINGS } from './quality'
import { buildIconGeometries } from './icons'
import { fragmentShader, iconMatcapFragment, iconVertexShader, vertexShader } from './shaders'
import { blobPointer } from './pointer'
import { type Ctx, loadMascot, type Mascot, newState, updateMascot } from './mascot'
import { mascotBus } from './mascot-bus'
import { createThrust, type Thrust } from './thrust'
import { createDust, type Dust, REBIRTH } from './dust'
import { createEgg, EGG, type Egg } from './sudo-egg'

type Rig = {
  root: Group | null; body: Mesh | null; icons: (Mesh | null)[]; iconGroup: Group | null; iconK: number[]
  mascot: Mascot | null; dust: Dust | null; thrust: Thrust | null; draw: boolean
  warm: boolean // every program (dust, Sudo) compiled: only then may the transformation run
  warmPending: boolean; warmOk: number // after the pre-draw: warm once frames are smooth again (ANGLE finishes compiling at first draw)
}

// Contact: one symbol at a time, centred in its visual area (geometry index: 0 question mark, 1 envelope, 2 paper
// plane, 3 chat bubble), on a time loop; never driven by scroll.
const ICON_ORDER = [1, 2, 0, 3]
const ICON_HOLD = 3.4
const ICON_SWAP = 0.95
const ICON_FRAC = 0.55   // of the visual area's width (the brief: about 50–60 %), the same for every symbol

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const band = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const CONTROLS = 'a, button, input, textarea, select, video, [role="dialog"], .collab-logo, .cine-frame, .cine-ui, nav, .cookie-consent'
const FOV = 35

/**
 * Deliver → Selected work handoff. While the pinned #projects section is on screen (desktop only,
 * marked data-handoff="on"), returns its scroll progress 0..1 and the measured screen bounds of the
 * code-window frame; otherwise null. The section uses the same formula for its HTML layers.
 */
let hand: { top: number; height: number; frame: DOMRect | null } | null = null
let handWatch = false
function readHandoff(H: number): { p: number; frame: DOMRect } | null {
  const sec = document.getElementById('projects')
  if (!sec || sec.dataset.handoff !== 'on') return null
  if (!handWatch) {
    handWatch = true
    const reset = () => { hand = null }
    window.addEventListener('resize', reset)
    window.addEventListener('fs:jump', reset)
    new ResizeObserver(reset).observe(document.body)
    let idle = 0
    window.addEventListener('scroll', () => { window.clearTimeout(idle); idle = window.setTimeout(reset, 500) }, { passive: true })
  }
  if (!hand) {
    const r = sec.getBoundingClientRect()
    hand = { top: r.top + window.scrollY, height: r.height, frame: null }
  }
  const top = hand.top - window.scrollY
  if (top > 2 || top + hand.height < H * 0.5) { hand.frame = null; return null }
  if (!hand.frame) {
    const f = sec.querySelector<HTMLElement>('[data-work-frame]')?.getBoundingClientRect()
    if (!f || f.width < 10) return null
    hand.frame = f
  }
  return { p: clamp01(-top / Math.max(1, hand.height - H)), frame: hand.frame }
}

// Page geometry, measured on resize (and every second), never per frame.
type Geo = { aboutTop: number; aboutH: number; sections: { id: string; top: number; bottom: number }[]; t: number }
const geo: Geo = { aboutTop: 0, aboutH: 1, sections: [], t: -1e9 }
function measure(now: number) {
  if (now - geo.t < 1000) return
  geo.t = now
  const y = window.scrollY
  const about = document.getElementById('about')
  if (about) { const r = about.getBoundingClientRect(); geo.aboutTop = r.top + y; geo.aboutH = r.height }
  // a pinned section (Products) is measured by its pin spacer, which holds its place in the page
  geo.sections = [...document.querySelectorAll<HTMLElement>('main > section[id], main > .pin-spacer > section[id]')].map((s) => { const box = s.parentElement?.classList.contains('pin-spacer') ? s.parentElement : s; const r = box.getBoundingClientRect(); return { id: s.id, top: r.top + y, bottom: r.bottom + y } })
}

/** Draws only while something is visible. */
function Renderer({ rig }: { rig: Rig }) {
  const drawn = useRef(false)
  useFrame((state) => {
    const gl = state.gl
    if (rig.draw) {
      gl.render(state.scene, state.camera); drawn.current = true
    } else if (drawn.current) { gl.clear(); drawn.current = false }
  }, 1)
  return null
}

function BlobBody({ rig, segments, tier }: { rig: Rig; segments: number; tier: Tier }) {
  const { gl, scene, camera } = useThree()
  const uniforms = useMemo(
    () => ({
      uTime: { value: Math.random() * 10 }, uDistort: { value: 0.3 }, uFreq: { value: 0.8 }, uOpacity: { value: 1 }, uHue: { value: 0 },
      uShape: { value: new Vector3() }, uSpin: { value: 0 }, uBreak: { value: 0 }, uFace: { value: 0 }, uInk: { value: 0 },
      uIcon: { value: new Vector4(1, 0, 0, 0) }, uIconMix: { value: 0 }, uPoke: { value: new Vector3(0, 0, 1) }, uPokeAmt: { value: 0 },
      uDissolve: { value: 0 }, uDisT: { value: new Vector3(0, -1, 0) },
    }),
    [],
  )
  const thrust = useMemo(() => createThrust(Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)), [])
  useEffect(() => {
    rig.thrust = thrust
    return () => { thrust.dispose(); rig.thrust = null }
  }, [rig, thrust])
  // Sudo and the dust, after the page settles; then every material is compiled once (non-blocking), so no
  // first-use shader compile lands in the middle of a scroll
  useEffect(() => {
    let disposed = false
    let made: { m: Mascot; d: Dust } | null = null
    // loaded and compiled only once the cinematic intro is over (its heavy shaders must never compete with the
    // intro's frames); the transformation itself waits for this warm-up (rig.warm)
    let t = 0
    const start = () => {
      void loadMascot().then((m) => {
        if (!m) return
        if (disposed) { m.dispose(); return }
        const coarse = window.matchMedia('(pointer: coarse)').matches
        const count = coarse || tier === 'low' ? 2000 : tier === 'medium' ? 3500 : 6000
        const d = createDust(count, m.targets, m.forms, uniforms)
        scene.add(m.group, d.points)
        rig.mascot = m; rig.dust = d
        made = { m, d }
        const hidden: { visible: boolean }[] = []
        scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
        // after compiling, the Director draws Sudo and the dust invisibly for a few frames (ANGLE finishes at first draw)
        const done = () => { rig.warmPending = true; rig.warmOk = 0 } // warm once frames are smooth again
        void gl.compileAsync(scene, camera).then(done, done)
        hidden.forEach((o) => { o.visible = false })
      }).catch(() => { /* the signature blob remains */ })
    }
    // wait until the intro has been over for a moment (its shaders never compete with the intro's frames)
    // 0650: or earlier, while the visitor rests on the intro's opening screen (at the very top, no input for 2 s): the
    // compile (a few hundred ms on first run) then happens during the still awakening instead of as a freeze right
    // after arriving at the hero, and Sudo is ready the moment the visitor scrolls on
    let offSince = -1, lastInput = performance.now()
    const onScroll = () => { lastInput = performance.now() }
    const INPUTS = ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'] as const
    INPUTS.forEach((n) => window.addEventListener(n, onScroll, { passive: true }))
    const unlisten = () => INPUTS.forEach((n) => window.removeEventListener(n, onScroll))
    const wait = () => {
      if (disposed) return
      const now = performance.now()
      const html = document.documentElement
      const idleIntro = html.dataset.dimension === 'on' && window.scrollY < 4 && now - lastInput > 2000 && !!document.querySelector('#dimension[data-ready="true"]')
      if (html.dataset.dimension === 'on') offSince = -1
      else if (offSince < 0) offSince = now
      if (idleIntro || (offSince >= 0 && now - offSince > 600)) { unlisten(); start() }
      else t = window.setTimeout(wait, 250)
    }
    t = window.setTimeout(wait, 900)
    return () => { disposed = true; window.clearTimeout(t); unlisten(); rig.warm = false; rig.warmPending = false; if (made) { made.m.dispose(); made.d.dispose(); rig.mascot = null; rig.dust = null } }
  }, [rig, gl, scene, camera, uniforms, tier])
  // Contact symbols in a Blender-baked glossy material (matcap), each with its own symbol
  const iconGeos = useMemo(() => buildIconGeometries(), [])
  useEffect(() => {
    // one on-screen size for every symbol: each is scaled by its own extent (the larger of width and height)
    rig.iconK = iconGeos.map((g) => { g.computeBoundingBox(); const b = g.boundingBox ?? new Box3(); return 2 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, 1e-3) })
  }, [rig, iconGeos])
  const iconMatcap = useMemo(() => new TextureLoader().load('/blob/icon-matcap.webp'), [])
  useEffect(() => () => iconMatcap.dispose(), [iconMatcap])
  const iconUniforms = useMemo(
    () => iconGeos.map((_, j) => ({ uOpacity: { value: 0 }, uMatcap: { value: iconMatcap }, uIcon: { value: new Vector4(j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0, j === 3 ? 1 : 0) } })),
    [iconGeos, iconMatcap],
  )
  return (
    <>
      <group ref={(g) => void (rig.root = g)} visible={false}>
        <mesh ref={(m) => void (rig.body = m)}>
          <sphereGeometry args={[1, segments, segments]} />
          <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} transparent />
        </mesh>
      </group>
      <primitive object={thrust.group} />
      <group ref={(g) => void (rig.iconGroup = g)} visible={false}>
        {iconGeos.map((g, j) => (
          <mesh key={j} ref={(m) => void (rig.icons[j] = m)} geometry={g} visible={false}>
            <shaderMaterial vertexShader={iconVertexShader} fragmentShader={iconMatcapFragment} uniforms={iconUniforms[j]} transparent />
          </mesh>
        ))}
      </group>
    </>
  )
}

// read-only diagnostics for automated checks (Playwright): scene and GPU memory counts when the volleyball moment
// starts and ends (proves its temporary objects are removed); nothing on the page depends on it
const eggLog = (phase: string, st: { scene: { children: unknown[] }; gl: { info: { memory: { geometries: number; textures: number }; programs?: unknown[] | null } } }) => {
  const w = window as Window & { __fsEggLog?: unknown[] }
  ;(w.__fsEggLog ??= []).push({ phase, t: Math.round(performance.now()), children: st.scene.children.length, geometries: st.gl.info.memory.geometries, textures: st.gl.info.memory.textures, programs: st.gl.info.programs?.length ?? -1 })
}
// scratch objects (no per-frame allocation)
const DIS_T = new Vector3(), DIS_M = new Matrix4()
// WEB-07.2: an exact critically damped spring step toward 0 (frame-rate independent): returns [x, v]
const crit = (x: number, v: number, omega: number, dt: number): [number, number] => {
  const e = Math.exp(-omega * dt), k = v + omega * x
  return [(x + k * dt) * e, (v - omega * k * dt) * e]
}

function Director({ tier, reduced, rig, onLowFps }: { tier: Tier; reduced: boolean; rig: Rig; onLowFps: () => void }) {
  const setFrameloop = useThree((s) => s.setFrameloop)
  const fps = useMemo(() => new FpsMonitor(), [])
  const s = useRef({
    ready: false, live: false, frames: 0,
    cur: { ...DEFAULT_POSE } as Pose, target: { ...DEFAULT_POSE } as Pose,
    time: 0, lastScroll: 0, scrollVel: 0, squash: 1, squashV: 0, intro: TUNING.introFrom, introV: 0, shapeId: -1,
    // the transformation playhead (scroll sets the target; the playhead chases it)
    p: 0, pV: 0,
    // Sudo in viewport space (px)
    mascot: newState(), tap: false, act: false,
    mx: -1, my: -1, msize: 140, mvx: 0, mvy: 0, owner: 'section' as 'section' | 'visitor', vx0: 0, vy0: 0,
    visX: 0, visY: 0, lock: null as null | { x: number; y: number }, spot: '', fromX: 0, fromY: 0, fromS: 140, travel: 1, tripDist: 0, tripDur: 0.85,
    wasDrag: false, landed: false, flung: false, hide: 1, lastW: 0, lastH: 0, avoid: null as null | { x: number; y: number }, avoidFrame: 0,
    dimOn: false, dimT: -1e9,
    lag: 0, lagV: 0, peekY: 0.66, peekDeep: 0, peekMiss: 0, peekFrame: 0, ox: 0, oy: 0, os: 0, ovx: 0, ovy: 0, ovs: 0, stageIdx: -1, lean: 0, exit: 0, lastSpotKey: '', product: '', homing: false, twirlAt: -1, baseX: -1, baseY: -1,
    // contact symbol
    iconT: 0, iconIn: 0,
    // WEB-08: the hidden volleyball moment (tap count, the running controller, its replay cooldown)
    taps: 0, tapAt: 0, egg: null as Egg | null, eggCool: 0,
  })

  // one page-wide pointer (mouse/pen; touch uses the handle), taps, activity (wakes it up)
  useEffect(() => {
    const S = s.current
    const move = (e: PointerEvent) => { S.act = true; if (e.pointerType === 'touch') return; blobPointer.x = e.clientX; blobPointer.y = e.clientY; blobPointer.active = true }
    const leave = () => { blobPointer.active = false }
    const tap = () => { S.tap = true; S.act = true }
    const act = () => { S.act = true }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('scroll', act, { passive: true })
    window.addEventListener('keydown', act)
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    window.addEventListener('fs:mascot', tap)
    const product = (e: Event) => { S.product = String((e as CustomEvent<string>).detail || '') }
    window.addEventListener('fs:product', product)
    return () => {
      if (S.egg) { S.egg.dispose(); S.egg = null; mascotBus.egg.active = false; delete document.documentElement.dataset.sudoEgg }
      window.removeEventListener('fs:product', product)
      window.removeEventListener('pointermove', move); window.removeEventListener('scroll', act); window.removeEventListener('keydown', act)
      document.documentElement.removeEventListener('pointerleave', leave); window.removeEventListener('blur', leave); window.removeEventListener('fs:mascot', tap)
    }
  }, [])

  useEffect(() => { fps.reset() }, [tier, fps])
  useEffect(() => {
    const warm = () => fps.reset()
    window.addEventListener('fs:blob-warm', warm)
    return () => window.removeEventListener('fs:blob-warm', warm)
  }, [fps])
  useEffect(() => {
    // WEB-07: while the cinematic intro covers the page this canvas draws nothing, but its per-frame logic (anchor
    // measuring, Sudo's placement probes, the section map) cost ~40% of the intro's main-thread time under CPU
    // throttling (Confirmed by a trace). It sleeps while the intro is on, except while its shaders warm up.
    const html = document.documentElement
    let mode: 'always' | 'never' | '' = ''
    const apply = () => {
      const introOn = html.dataset.dimension === 'on'
      const next = document.hidden || document.fullscreenElement || (introOn && !rig.warmPending) ? 'never' : 'always'
      // the per-frame code that hides Sudo's DOM parts (handle, bubbles) does not run while asleep: hide them here
      if (introOn) { mascotBus.suspended = true; mascotBus.screen.visible = false; mascotBus.context = 'none' }
      if (next !== mode) { mode = next; setFrameloop(next) }
    }
    apply()
    const mo = new MutationObserver(apply)
    mo.observe(html, { attributes: true, attributeFilter: ['data-dimension'] })
    const poll = window.setInterval(apply, 250) // the warm-up starting or finishing
    document.addEventListener('visibilitychange', apply)
    document.addEventListener('fullscreenchange', apply)
    return () => { mo.disconnect(); window.clearInterval(poll); document.removeEventListener('visibilitychange', apply); document.removeEventListener('fullscreenchange', apply) }
  }, [setFrameloop, rig])

  useFrame((state, delta) => {
    const S = s.current
    const u = (rig.body?.material as ShaderMaterial | undefined)?.uniforms
    if (!rig.root || !rig.body || !u) return
    // the intro → site hand-over (its known first-run GPU stutter) is not representative: the tier ignores it
    const dimNow = document.documentElement.dataset.dimension === 'on'
    if (dimNow !== S.dimOn) { S.dimOn = dimNow; S.dimT = performance.now() }
    if (performance.now() - S.dimT < 2500) fps.reset()
    else if (rig.mascot && !rig.warm) { // compiling: not a reason to lower the quality tier
      fps.reset()
      if (rig.warmPending) { rig.warmOk = delta < 0.025 ? rig.warmOk + 1 : 0; if (rig.warmOk > 20) { rig.warm = true; rig.warmPending = false; window.dispatchEvent(new Event('fs:blob-warm')) } }
    }
    else if (!reduced && fps.sample(delta)) { fps.reset(); if (tier !== 'low') onLowFps() }
    const dt = Math.min(delta, 0.05)
    const W = state.size.width, H = state.size.height
    const vp = state.viewport.getCurrentViewport(state.camera, [0, 0, 0])
    const unit = vp.width / W // world units per px
    const now = performance.now()
    measure(now)
    S.frames++
    readAnchorTarget(getBreakpoint(W), S.target)
    const snapping = snap.frames > 0
    if (snapping) snap.frames--
    const k = !S.ready || reduced || snapping ? 1 : damp(TUNING.follow, dt)
    for (const key of Object.keys(S.cur) as (keyof Pose)[]) S.cur[key] += (S.target[key] - S.cur[key]) * k
    S.ready = true
    const c = S.cur
    const launch = reduced ? 0 : c.m3 * (0.5 - 0.5 * Math.cos(S.time * 2.2)) * Math.min(W, H) * 0.025
    const cx = ((c.x + 1) / 2) * W + launch * 0.8
    const cy = ((1 - c.y) / 2) * H - launch
    const r = (c.s * Math.min(W * 0.95, H)) / 2
    const rw = ((r * vp.width) / W) / (1 + c.d * 0.8)
    S.time += dt
    S.introV += (60 * (1 - S.intro) - 9 * S.introV) * dt
    S.intro = reduced ? 1 : S.intro + S.introV * dt
    const breathe = reduced ? 1 : 1 + Math.sin(S.time * TUNING.breatheSpeed) * TUNING.breathe
    const y = window.scrollY
    const rawVel = S.frames > 2 ? (y - S.lastScroll) / Math.max(dt, 1e-3) : 0
    S.scrollVel += (rawVel - S.scrollVel) * damp(10, dt)
    S.lastScroll = y
    const shapes = [c.m1, c.m2, c.m3]
    const strongest = Math.max(...shapes)
    const shapeId = strongest > 0.6 ? shapes.indexOf(strongest) : -1
    if (shapeId !== S.shapeId) { if (S.frames > 3) S.squashV += TUNING.wobbleKick; S.shapeId = shapeId }
    const stretch = reduced ? 1 : 1 + Math.min(Math.abs(S.scrollVel) * TUNING.stretchPerSpeed, TUNING.maxStretch)
    S.squashV += (TUNING.squashStiffness * (stretch - S.squash) - TUNING.squashDamping * S.squashV) * dt
    S.squash = reduced ? 1 : Math.min(1.35, Math.max(0.75, S.squash + S.squashV * dt))

    // ── Deliver → Selected work handoff (unchanged) ──
    const hand = reduced ? null : readHandoff(H)
    const hp = hand ? hand.p : -1
    const face = hand ? band(0, 0.2, hp) : 0
    const morph = hand ? band(0.2, 0.4, hp) : 0
    const ink = hand ? band(0.24, 0.4, hp) : 0
    const handFade = hand ? 1 - band(0.38, 0.45, hp) : 1
    const calm = 1 - face
    const k2 = rw * (1 + (breathe - 1) * calm) * S.intro
    const sq = 1 + (S.squash - 1) * calm
    const bx = ((cx - launch * 0.8 * face) / W - 0.5) * vp.width
    const by = (0.5 - (cy + launch * face) / H) * vp.height
    let px = bx, py = by
    let sx = k2 / Math.sqrt(sq), sy = k2 * sq, sz = k2 / Math.sqrt(sq)
    if (hand && morph > 0) {
      const f = hand.frame
      const camZ = 6
      const tz = ((f.height / 2) * vp.height) / H / 0.9 * 0.12
      const persp = (camZ - tz * 0.9) / camZ
      const tx = ((f.width / 2) * vp.width) / W / 0.9 * persp
      const ty = ((f.height / 2) * vp.height) / H / 0.9 * persp
      const fx = ((f.left + f.width / 2) / W - 0.5) * vp.width
      const fy = (0.5 - (f.top + f.height / 2) / H) * vp.height
      px = bx + (fx - bx) * morph; py = by + (fy - by) * morph
      sx += (tx - sx) * morph; sy += (ty - sy) * morph; sz += (tz - sz) * morph
    }
    const handoff = (window as Window & { __fsHeroHandoff?: number }).__fsHeroHandoff ?? 1
    rig.root.position.set(px, py, 0)
    rig.root.rotation.z = c.r * calm
    rig.root.scale.set(sx, sy, sz)
    rig.root.updateMatrixWorld()
    const html = document.documentElement
    const suspended = html.classList.contains('fs-cinema-open') || html.dataset.dimension === 'on'
    mascotBus.suspended = suspended

    // ── Digital Rebirth: scroll owns it only between the hero and About. Scroll sets the target; the playhead chases
    // it (about a second forward at a normal scroll, reverse a little quicker) and stops where the visitor stops.
    // Scrolled past the zone, it plays about twice as fast so Sudo is ready when the visitor arrives.
    const inZone = y < geo.aboutTop + geo.aboutH * 0.45
    // the scroll target itself (not the smoothed pose, which would add its own lag on top of the playhead's)
    const rawP = rig.mascot && rig.warm ? (inZone ? clamp01(S.target.mc) : 1) : 0
    // past About with its formation spot off screen (a deep link, a jump): the transformation is simply complete
    const formRect = document.querySelector<HTMLElement>('[data-mascot-spot="about"]')?.getBoundingClientRect()
    const formOff = !formRect || formRect.bottom < -40 || formRect.top > H + 40
    if (!inZone && formOff && rawP === 1) { S.p = 1; S.pV = 0 }
    else if (reduced) { S.p = rawP > 0.5 ? 1 : 0; S.pV = 0 }
    else {
      const gap = rawP - S.p
      const boost = !inZone ? 2 : gap > 0.5 ? 1.35 : 1
      // WEB-08: a direct rebirth, about 0.75 s forward at an ordinary scroll (was ~1.05 s), reverse a little quicker
      const rate = gap > 0 ? 1.35 * boost : 1.6
      const want = Math.sign(gap) * Math.min(rate, Math.abs(gap) * 7)
      S.pV += (want - S.pV) * damp(12, dt)
      const next = S.p + S.pV * dt
      S.p = clamp01(gap > 0 ? Math.min(next, rawP) : Math.max(next, rawP))
    }
    const P = S.p
    // Sudo's own reveal runs on its original 0.7 / 0.93 / 0.99 timeline (mascot.ts): map the rebirth's progress onto it
    const pm = (q: number, a0: number, a1: number, b0: number, b1: number) => b0 + (b1 - b0) * clamp01((q - a0) / (a1 - a0))
    const FM = P < REBIRTH.FORM0 ? pm(P, 0, REBIRTH.FORM0, 0, 0.7) : P < REBIRTH.FORM1 ? pm(P, REBIRTH.FORM0, REBIRTH.FORM1, 0.7, 0.93) : P < 0.9 ? pm(P, REBIRTH.FORM1, 0.9, 0.93, 0.99) : pm(P, 0.9, 1, 0.99, 1)
    const blobO = c.o * handoff * handFade
    // the hero blob itself carries Stage B: its surface dissolves behind a luminous front (shaders.ts), from the side
    // that faces Sudo's formation point; phones show it once the hero artwork has handed over
    const dis = reduced ? 0 : clamp01((P - REBIRTH.DIS0) / (REBIRTH.DIS1 - REBIRTH.DIS0))
    const meshO = reduced ? blobO * (1 - band(0.2, 0.6, rawP)) : dis < 1 ? (W < 640 ? c.o * handFade * Math.max(handoff, band(0, 0.08, P)) : blobO) : 0
    u.uDissolve.value = dis
    u.uTime.value += reduced ? 0 : dt * c.v
    u.uDistort.value = c.d * (1 - face * 0.85)
    u.uFreq.value = c.f
    u.uHue.value = c.h
    u.uOpacity.value = meshO
    if (hand) u.uShape.value.set(0, 0, 1)
    else u.uShape.value.set(c.m1, c.m2, c.m3)
    u.uBreak.value = hand ? 0 : band(0.25, 0.75, c.b)
    u.uFace.value = face
    u.uInk.value = ink
    u.uIconMix.value = 0
    rig.body.visible = meshO > 0.003
    rig.root.visible = rig.body.visible
    if (!reduced) u.uSpin.value += dt * TUNING.gemSpin

    const coarse = W < 640
    const spotEl = (sel: string) => { const el = document.querySelector<HTMLElement>(sel); const rr = el?.getBoundingClientRect(); return rr && rr.width > 4 && rr.height > 4 ? rr : null }
    // the formation point: the About spot (where the dust builds Sudo)
    const fr = spotEl('[data-mascot-spot="about"]')
    const formX = fr ? fr.left + fr.width / 2 : W * 0.25, formY = fr ? fr.top + fr.height / 2 : H * 0.5
    const formS = fr ? Math.max(120, Math.min(260, Math.min(fr.width, fr.height) * 0.62)) : 160

    // the dissolve starts on the side of the blob that faces Sudo's formation point (object space of the blob)
    DIS_T.set((formX / W - 0.5) * vp.width - px, (0.5 - formY / H) * vp.height - py, 0.6)
    DIS_M.copy(rig.root.matrixWorld).invert()
    DIS_T.transformDirection(DIS_M)
    u.uDisT.value.copy(DIS_T)

    // ── Sudo: one instance, in viewport space ──
    const M = rig.mascot
    let mascotVisible = false
    let thrustAmt = 0
    if (M) {
      // which part of the page is being read (the section under the viewport centre)
      const mid = y + H * 0.5
      const sec = geo.sections.find((q) => q.top <= mid && q.bottom > mid)?.id ?? ''
      let ctx: Ctx = 'other'
      if (sec === 'about' || sec === 'top' || sec === 'dimension') ctx = 'about'
      else if (sec === 'process') ctx = c.ps < 1.5 ? 'discover' : c.ps < 2.5 ? 'design' : 'deliver'
      else if (sec === 'products') ctx = 'products'
      else if (sec === 'collaborations') ctx = 'collab'
      else if (sec === 'testimonials') ctx = 'testimonials'
      else if (sec === 'contact') ctx = 'contact'
      const inProcess = ctx === 'discover' || ctx === 'design' || ctx === 'deliver'
      // the companion position: peeking in from the right edge, leaning in, with most of the body and the whole face in
      // view (WEB-07.1: about 70% visible; the old deep "head only" peek hid the face on phones), trailing the scroll a
      // little, with a soft bob. Its size follows the screen. Every 15 frames it tests its projected bounds against the
      // real text lines (not whole text blocks) and controls in view, at several heights; if no height is clear for half
      // a second it steps away (dissolves, like at Contact) rather than cover what is being read, and returns once clear.
      const compS = coarse ? 92 : 128
      const peekS = coarse ? Math.max(70, Math.min(92, W * 0.21)) : 124
      const lagT = reduced ? 0 : Math.max(-18, Math.min(18, -S.scrollVel * 0.015)) // WEB-07.2: a hint of trailing, no bobbing
      S.lagV += (60 * (lagT - S.lag) - 15.5 * S.lagV) * dt; S.lag += S.lagV * dt
      const peekX = () => W - peekS * (coarse ? 0.3 : 0.22)
      if (++S.peekFrame % 15 === 1) {
        const navB2 = document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 80
        const bandL = peekX() - peekS * 0.5
        // the text lines and controls in the right-hand band of the screen (measured once per check)
        const blocks: DOMRect[] = []
        for (const el of document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main h4, main p, main li, main blockquote, main figcaption, main dd, main dt, main label, main span, footer p, footer li')) {
          const r = el.getBoundingClientRect()
          if (r.right < bandL || r.bottom < navB2 || r.top > H || r.width < 2 || el.closest('.collab-viewport')) continue
          const rg = document.createRange(); rg.selectNodeContents(el)
          for (const q of rg.getClientRects()) if (q.right > bandL && q.bottom > navB2 && q.top < H && q.width > 1) blocks.push(q)
        }
        // a sliding logo strip counts as its fixed window, so logos passing by never make Sudo hop (WEB-07.2)
        for (const el of document.querySelectorAll<HTMLElement>('.collab-viewport')) {
          const r = el.getBoundingClientRect()
          if (r.right > bandL && r.bottom > navB2 && r.top < H && r.width > 1) blocks.push(r)
        }
        for (const el of document.querySelectorAll<HTMLElement>(CONTROLS)) {
          if (el.closest('.mascot-handle, .mascot-bubble-anchor, .sudo-call, .collab-viewport')) continue
          const r = el.getBoundingClientRect()
          if (r.right > bandL && r.bottom > navB2 && r.top < H && r.width > 1) blocks.push(r)
        }
        const covers = (cx: number, cy: number) => {
          const x0 = cx - peekS * 0.5, y0 = cy - peekS * 0.58, y1 = cy + peekS * 0.52
          if (y0 < navB2 + 6 || y1 > H - 6) return true
          return blocks.some((q) => q.left < W && q.right > x0 && q.top < y1 && q.bottom > y0)
        }
        // hysteresis: the current height is kept while it stays clear (re-choosing every check made it hop)
        let pick: number | null = !covers(peekX(), H * S.peekY) ? S.peekY : null
        if (pick === null) for (const fy of [0.64, 0.74, 0.54, 0.84, 0.44, 0.9, 0.36, 0.28]) if (!covers(peekX(), H * fy)) { pick = fy; break }
        if (pick !== null) { S.peekY = pick; S.peekMiss = 0 } else S.peekMiss++
      }
      S.peekDeep = 0
      let spotX = peekX(), spotY = H * S.peekY + S.lag + (reduced ? 0 : Math.sin(S.time * 1.3) * 6), spotS = peekS, spotKey = `companion:${S.peekY}`
      if (ctx === 'about' && fr) { spotX = formX; spotY = formY; spotS = formS; spotKey = 'about' }
      else if (inProcess) {
        // docked: Sudo fills about half of the Process column's height, centred in the empty left slot
        const rr = spotEl('[data-mascot-spot="process"]')
        const panel = spotEl('.process-panel')
        if (rr) { spotX = rr.left + rr.width / 2; spotY = rr.top + rr.height / 2; spotS = Math.max(150, Math.min((panel?.height ?? rr.height) * 0.5, rr.height * 0.92, rr.width * 0.8)); spotKey = 'process' }
        else {
          const stages = [...document.querySelectorAll<HTMLElement>('[data-mascot-spot="stage"]')]
          // the stage nearest the reading line, with hysteresis (a new stage must be clearly nearer), one key per stage so
          // a change of stage is a journey, never a jump
          const rects = stages.map((el) => el.getBoundingClientRect())
          const dist = (q: DOMRect) => (q.bottom > 0 && q.top < H ? Math.abs(q.top + q.height / 2 - H * 0.4) : Infinity)
          let bi = -1
          rects.forEach((q, i) => { if (dist(q) < (bi < 0 ? Infinity : dist(rects[bi]!))) bi = i })
          if (bi >= 0 && S.stageIdx >= 0 && rects[S.stageIdx] && bi !== S.stageIdx && dist(rects[S.stageIdx]!) - dist(rects[bi]!) < H * 0.08) bi = S.stageIdx
          if (bi >= 0 && Number.isFinite(dist(rects[bi]!))) { const best = rects[bi]!; S.stageIdx = bi; spotX = best.left + best.width / 2; spotY = best.top + best.height / 2; spotS = Math.max(120, Math.min(240, best.height * 0.78)); spotKey = `stage:${bi}` }
        }
      }
      else if (ctx === 'products') {
        // Products: Sudo rests beside the heading, never over the copy or the product stage
        const rr = spotEl('[data-mascot-spot="products"]')
        // (WEB-07.2: on the shortest phones the stage sticks by its bottom and the heading, with this spot, scrolls under the
        // navigation: then Sudo steps away rather than sit over the product card)
        const navTop = document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 80
        if (rr && rr.top + rr.height * 0.35 > navTop) { spotS = Math.min(132, rr.height * (coarse ? 0.92 : 0.8)); spotX = rr.left + rr.width / 2; spotY = rr.top + rr.height / 2; spotKey = 'products' }
        else if (rr) spotKey = 'products-away'
      }
      const dockKey = spotKey === 'process' || spotKey.startsWith('stage')
      if (S.mx < 0) { S.mx = formX; S.my = formY; S.msize = formS }
      // docking points reclaim Sudo: entering Process brings it home to the slot
      let twirl = false, hop = false
      const wasDock = S.lastSpotKey === 'process' || S.lastSpotKey.startsWith('stage')
      if (P >= 0.999 && spotKey !== S.lastSpotKey) {
        if (dockKey && !wasDock) { if (S.owner === 'visitor') S.owner = 'section'; if (S.owner === 'section') twirl = true }
        if (!dockKey && wasDock && S.owner === 'section') hop = true
      }
      S.lastSpotKey = spotKey
      // ownership: scroll owns it in the transformation zone; the visitor owns it once dragged elsewhere
      const dragging = mascotBus.drag.active && P >= 0.999 && !suspended
      if (P < 0.999 && S.p >= 0) {
        if (!S.lock && P < 0.995 && S.owner === 'visitor' && S.lastW) S.lock = { x: S.mx, y: S.my } // dissolve from where it is
        if (P < 0.05) S.lock = null
      } else S.lock = null
      let tx: number, ty: number, ts: number
      if (P < 0.999) { tx = S.lock ? S.lock.x : formX; ty = S.lock ? S.lock.y : formY; ts = S.lock ? S.msize : formS }
      else if (dragging) { tx = mascotBus.drag.x; ty = mascotBus.drag.y; ts = compS * 1.1 }
      else if (S.owner === 'visitor') { tx = S.visX; ty = S.visY; ts = compS }
      else { tx = spotX; ty = spotY; ts = spotS }
      // WEB-08: while the volleyball moment runs it owns Sudo (a court around where Sudo was; nothing else moves it)
      if (S.egg && P >= 0.999) { tx = S.egg.cx; ty = S.egg.cy; ts = S.egg.mainSize }
      if (P >= 0.999 && !dragging && S.owner === 'visitor' && !S.egg) {
        if (++S.avoidFrame % 20 === 0) {
          const hh = ts * 0.42
          const probe = [[0, 0], [-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]].some(([ax, ay]) =>
            document.elementsFromPoint(tx + ax! * hh, ty + ay! * hh).some((el) => !el.closest('.mascot-handle, .mascot-bubble-anchor, .sudo-call') && !!el.closest(CONTROLS)))
          S.avoid = null
          if (probe) {
            const nb = document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 80
            outer: for (let ring = 1; ring <= 8; ring++) for (let a = 0; a < 16; a++) {
              const ang = (a / 16) * Math.PI * 2, d = ring * 42
              const qx = Math.min(W - hh, Math.max(hh, tx + Math.cos(ang) * d)), qy = Math.min(H - hh, Math.max(nb + hh, ty + Math.sin(ang) * d))
              const hit = [[0, 0], [-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]].some(([ax, ay]) => document.elementsFromPoint(qx + ax! * hh, qy + ay! * hh).some((el) => !el.closest('.mascot-handle, .mascot-bubble-anchor, .sudo-call') && !!el.closest(CONTROLS)))
              if (!hit) { S.avoid = { x: qx, y: qy }; break outer }
            }
          }
        }
        if (S.avoid) { tx = S.avoid.x; ty = S.avoid.y }
      } else S.avoid = null
      // ── WEB-07.2: the one motion model. Rendered = target + offset. A change of destination (another anchor, another
      // stage, another peek height, the hand-over between page-anchored and screen-anchored places, a drag release) is
      // absorbed into the offset, so the rendered position never jumps; the offset then decays with an exact critically
      // damped spring that keeps its velocity across retargets (interrupted or reversed journeys stay continuous). A
      // destination that only moves because its anchor scrolls with the page is followed exactly (no lag behind slots).
      const tripKey = P < 0.999 ? 'form' : S.egg ? 'egg' : dragging ? 'drag' : S.owner === 'visitor' ? 'visitor' : spotKey
      const key = tripKey + (S.avoid ? `@${Math.round(S.avoid.x)},${Math.round(S.avoid.y)}` : '')
      const pxPrev = S.mx, pyPrev = S.my
      if (key !== S.spot) {
        S.spot = key
        // WEB-08: a new destination while Sudo is far off screen (its old anchor scrolled away, e.g. after Products)
        // starts the journey just outside the screen edge: the move is invisible, and Sudo glides in instead of diving
        // in from a thousand pixels away
        const edge = S.msize * 0.6
        if (!dragging && P >= 0.999) {
          S.mx = Math.min(W + edge, Math.max(-edge, S.mx)); S.my = Math.min(H + edge, Math.max(-edge, S.my))
          S.ovx = Math.max(-1200, Math.min(1200, S.ovx)); S.ovy = Math.max(-1200, Math.min(1200, S.ovy))
        }
        S.ox = S.mx - tx; S.oy = S.my - ty; S.os = S.msize - ts
        S.tripDist = Math.hypot(S.ox, S.oy)
        S.twirlAt = S.homing ? 0.45 : -1
      }
      const prevTravel = S.travel
      if (dragging) {
        // elastic inertia under the pointer (the visitor owns it)
        S.mvx += (240 * (tx - S.mx) - 24 * S.mvx) * dt; S.mvy += (240 * (ty - S.my) - 24 * S.mvy) * dt
        S.mx += S.mvx * dt; S.my += S.mvy * dt
        S.msize += (ts - S.msize) * damp(6, dt)
        S.ox = S.mx - tx; S.oy = S.my - ty; S.os = S.msize - ts; S.ovx = S.mvx; S.ovy = S.mvy; S.ovs = 0
        S.travel = 1
      } else {
        const omega = reduced ? 60 : dockKey ? 7 : 8 // rad/s: settles in about 0.6-0.7 s, no overshoot
        ;[S.ox, S.ovx] = crit(S.ox, S.ovx, omega, dt)
        ;[S.oy, S.ovy] = crit(S.oy, S.ovy, omega, dt)
        ;[S.os, S.ovs] = crit(S.os, S.ovs, omega * 0.9, dt)
        const left = Math.hypot(S.ox, S.oy)
        S.travel = S.tripDist > 1 ? Math.min(1, Math.max(0, 1 - left / S.tripDist)) : 1
        if (left < 0.75) S.travel = 1
        // real trips rise a little on the way (a flight, with the jetpack), proportional to the distance
        const lift = reduced || S.tripDist < 80 ? 0 : Math.sin(Math.PI * S.travel) * Math.min(70, S.tripDist * 0.14)
        S.mx = tx + S.ox; S.my = ty + S.oy - lift; S.msize = ts + S.os
      }
      const vxp = (S.mx - pxPrev) / Math.max(dt, 1e-3), vyp = (S.my - pyPrev) / Math.max(dt, 1e-3)
      S.vx0 += (vxp - S.vx0) * damp(14, dt); S.vy0 += (vyp - S.vy0) * damp(14, dt)
      // flying home: spin on the way in, land with a squash
      let homeLanding = false
      if (S.twirlAt >= 0 && prevTravel < S.twirlAt && S.travel >= S.twirlAt) twirl = true
      if (S.homing && S.travel >= 1) { S.homing = false; S.twirlAt = -1; homeLanding = true }
      // never on top of controls: probes under Sudo (looking through its own handle), and the nearest clear spot
      const halfB = S.msize * 0.42
      const navB = document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 80
      const blocked = (x: number, yy: number) => [[0, 0], [-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]].some(([ax, ay]) =>
        document.elementsFromPoint(x + ax! * halfB, yy + ay! * halfB).some((el) => !el.closest('.mascot-handle, .mascot-bubble-anchor, .sudo-call') && !!el.closest(CONTROLS)))
      const clearSpot = (x0: number, y0: number) => {
        const lx = Math.min(W - halfB, Math.max(halfB, x0)), ly = Math.min(H - halfB, Math.max(navB + halfB, y0))
        if (!blocked(lx, ly)) return { x: lx, y: ly }
        for (let ring = 1; ring <= 8; ring++) for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2, d = ring * 42
          const qx = Math.min(W - halfB, Math.max(halfB, lx + Math.cos(ang) * d)), qy = Math.min(H - halfB, Math.max(navB + halfB, ly + Math.sin(ang) * d))
          if (!blocked(qx, qy)) return { x: qx, y: qy }
        }
        return { x: lx, y: ly }
      }
      // release: inside Process it floats back to its slot; elsewhere it stays where it is dropped (inside the
      // viewport; on a control it slides aside to the nearest clear spot) until the next docking point or a return
      S.landed = false
      if (S.wasDrag && !dragging) {
        S.flung = Math.hypot(S.vx0, S.vy0) > 2200
        S.landed = true
        if (inProcess && dockKey) { S.owner = 'section' }
        else {
          const c2 = clearSpot(S.mx, S.my)
          S.owner = 'visitor'; S.visX = c2.x; S.visY = c2.y
          // settle from where it was let go (carrying a little of the throw), never a snap
          S.spot = 'visitor'; S.ox = S.mx - c2.x; S.oy = S.my - c2.y; S.os = 0; S.ovx = S.mvx * 0.25; S.ovy = S.mvy * 0.25; S.tripDist = Math.hypot(S.ox, S.oy)
        }
      }
      S.wasDrag = dragging
      if (mascotBus.returnHome) { mascotBus.returnHome = false; if (S.owner === 'visitor') { S.owner = 'section'; S.homing = true } }
      // resize: keep a dropped Sudo inside the viewport
      if ((W !== S.lastW || H !== S.lastH) && S.lastW) { const half = S.msize * 0.42; S.visX = Math.min(W - half, Math.max(half, S.visX)); S.visY = Math.min(H - half, Math.max(half + 70, S.visY)) }
      S.lastW = W; S.lastH = H
      // hide gracefully for Cinema Mode and the intro (fade and shrink), re-form afterwards
      S.hide += ((suspended ? 0 : 1) - S.hide) * damp(suspended ? 9 : 4, dt)
      // Contact (and below): Sudo powers down and dissolves (its formation, reversed) so the contact copy and symbols
      // stay clear; it re-forms when the visitor scrolls back up. Never while held.
      const contactTop = geo.sections.find((q) => q.id === 'contact')?.top ?? Infinity
      // ... and steps away when no clear resting place exists (the peek search above, two failed checks in a row)
      const noRoom = S.owner === 'section' && !S.egg && ((spotKey.startsWith('companion') && S.peekMiss >= 2) || spotKey === 'products-away')
      const exitWant = P >= 0.999 && !dragging && (ctx === 'contact' || mid >= contactTop || noRoom) ? 1 : 0
      S.exit = reduced ? exitWant : Math.min(1, Math.max(0, S.exit + (exitWant ? dt / 1.1 : -dt / 0.9)))
      if (S.exit >= 1 && S.owner === 'visitor') S.owner = 'section' // gone: next time it returns to its own place
      const exitE = S.exit * S.exit * (3 - 2 * S.exit)
      const formEff = P < 0.999 ? FM : 1 - exitE * 0.31
      // leaning in from the edge while peeking
      const leanT = !reduced && spotKey.startsWith('companion') && S.owner === 'section' && !dragging && P >= 0.999 ? 0.3 + S.peekDeep * 0.14 : 0
      S.lean += (leanT - S.lean) * damp(4, dt)
      const show = P > REBIRTH.FORM0 - 0.01 && S.hide > 0.02 && formEff > 0.7
      mascotVisible = show
      M.group.visible = show
      const ws = (S.msize / 2) * unit * (0.55 + 0.45 * S.hide)
      // the Contact exit: it rises a little and fades while its formation runs backwards (evaporating, not cut away)
      const exitLift = exitE * S.msize * 0.22
      M.group.position.set((S.mx / W - 0.5) * vp.width, (0.5 - (S.my - exitLift) / H) * vp.height, 0)
      M.group.scale.setScalar(ws * (1 - exitE * 0.18))
      M.group.rotation.z = S.lean
      const op = S.hide * (reduced ? band(0.4, 0.8, rawP) : 1) * (1 - band(0.15, 0.85, exitE))
      M.u.uOpacity!.value = op; M.pixU.uOpacity!.value = op; M.haloU.uOpacity!.value = op
      M.group.updateMatrixWorld()
      // pointer and look targets in Sudo's local units (half-height 1, y up)
      const half = S.msize / 2
      const pointer = blobPointer.active ? { x: (blobPointer.x - S.mx) / half, y: -(blobPointer.y - S.my) / half } : null
      let lookAt: { x: number; y: number } | null = null
      if (ctx === 'contact' && rig.iconGroup?.visible) {
        const ip = rig.iconGroup.position
        lookAt = { x: ((ip.x / vp.width + 0.5) * W - S.mx) / half, y: -(((0.5 - ip.y / vp.height) * H) - S.my) / half }
      }
      const vel = { x: S.vx0 / half, y: -S.vy0 / half }
      const pxSpeed = Math.hypot(S.vx0, S.vy0)
      const flying = !dragging && S.travel < 1 && S.tripDist > 60 && !reduced ? Math.sin(Math.PI * S.travel) : 0
      // WEB-08: 20 deliberate taps in a row (each within 1.6 s of the last; drags and scrolling never count: the handle
      // only reports real taps, one per press) start the volleyball moment; never in the intro, Cinema Mode, the
      // Contact dissolve, while hidden, held or while a dialog is open; then a cooldown before it can play again
      const modalOpen = !!document.querySelector('dialog[open]') || document.documentElement.classList.contains('fs-modal-open')
      // the one count of consecutive taps (each within 1.6 s of the last): it drives Sudo's tap reactions (mascot.ts),
      // the bubbles (`fs:mascot-taps`) and, at 20, the volleyball moment; the replay cooldown only blocks the moment
      let tapN = 0
      if (S.tap) {
        const ok = show && P >= 0.999 && !suspended && S.exit === 0 && !dragging && !modalOpen && !S.egg
        if (!ok) S.taps = 0
        else {
          S.taps = now - S.tapAt > EGG.GAP_MS ? 1 : S.taps + 1
          S.tapAt = now
          tapN = S.taps
          window.dispatchEvent(new CustomEvent('fs:mascot-taps', { detail: S.taps }))
          if (S.taps >= EGG.TAPS && now > S.eggCool) {
            S.taps = 0; tapN = 0
            const navB3 = document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 80
            S.egg = createEgg(state.scene, M, { x: S.mx, y: S.my, size: S.msize, W, H, navBottom: navB3, reduced })
            mascotBus.egg.active = true; mascotBus.egg.cancel = false
            S.mascot.dizzyT = 0
            window.dispatchEvent(new CustomEvent('fs:mascot-egg', { detail: 'start' }))
            eggLog('start', state)
            document.documentElement.dataset.sudoEgg = '1' // the canvas rises above the page while it runs (sections.css)
          }
        }
      }
      if (S.egg) S.tap = false // taps during the moment are not reactions
      const action = updateMascot(M, S.mascot, {
        dt, time: S.time, reduced, form: formEff, ctx: show && P >= 0.999 && S.exit === 0 ? ctx : 'none', pointer: show ? pointer : null, dragging,
        vel, speed: Math.hypot(vel.x, vel.y), tap: S.tap && show, tapN, landed: S.landed || homeLanding, flungHard: S.flung && S.landed, activity: S.act, lookAt,
        idleOk: show && P >= 0.999 && !suspended && S.exit === 0, twirl: twirl && show, hop: hop && show, flying,
        docked: S.owner === 'section' && (dockKey || spotKey === 'about' || spotKey === 'products') && S.travel >= 1 && !dragging,
        product: S.product,
      })
      if (action) window.dispatchEvent(new CustomEvent('fs:mascot-action', { detail: { kind: action, ctx } }))
      mascotBus.context = show && P >= 0.999 && S.exit === 0 ? ctx : 'none'
      mascotBus.screen.x = S.mx; mascotBus.screen.y = S.my; mascotBus.screen.r = half * 0.8
      mascotBus.screen.visible = show && P >= 0.999 && !suspended && S.exit < 0.05
      mascotBus.form = formEff
      mascotBus.peeking = spotKey.startsWith('companion') && S.owner === 'section' && !dragging
      mascotBus.displaced = S.owner === 'visitor'
      mascotBus.docked = S.owner === 'section' && dockKey
      ;(window as Window & { __fsSudoSize?: number }).__fsSudoSize = S.msize
      if (S.egg) {
        const stop = mascotBus.egg.cancel || suspended || P < 0.999 || exitWant > 0 || modalOpen || !show
        if (stop) S.egg.cancel()
        const ef = S.egg.update(dt, W, H, vp.width, vp.height, S.time)
        if (ef.done) {
          S.egg.dispose(); S.egg = null; S.eggCool = now + EGG.COOLDOWN_MS
          mascotBus.egg.active = false; mascotBus.egg.cancel = false
          S.mascot.landT = 0; S.mascot.sqV += 4 // back in one piece, with a small squash
          window.dispatchEvent(new CustomEvent('fs:mascot-egg', { detail: 'end' }))
          eggLog('end', state)
          delete document.documentElement.dataset.sudoEgg
        } else {
          M.group.visible = show && ef.mainVisible
          M.group.scale.set(M.group.scale.x * ef.mainSx, M.group.scale.y * ef.mainSy, M.group.scale.z)
          mascotBus.screen.x = ef.speaker.x; mascotBus.screen.y = ef.speaker.y; mascotBus.screen.r = ef.speaker.r
          mascotVisible = true
        }
      }
      // the dust: born on the blob's dissolve front, converging on Sudo's surface
      if (rig.dust) {
        rig.dust.points.visible = !reduced && P > REBIRTH.DIS0 && P < REBIRTH.FORM1 + 0.02 && c.o * handFade > 0.01
        if (rig.dust.points.visible) {
          rig.dust.u.uP!.value = P
          ;(rig.dust.u.uBlobModel!.value as Matrix4).copy(rig.root.matrixWorld)
          ;(rig.dust.u.uDisT!.value as Vector3).copy(DIS_T)
          M.body.updateMatrixWorld()
          ;(rig.dust.u.uMascotModel!.value as Matrix4).copy(M.body.matrixWorld)
        }
      }
      // the jetpack: a glow at the base and a fine streak along the path, scaled by speed (drag or a flight)
      if (rig.thrust) {
        const moving = show && !reduced && (dragging || flying > 0.05)
        const baseX = S.mx, baseY = S.my + half * 0.86
        if (moving) {
          const sp = clamp01(pxSpeed / 1600)
          thrustAmt = Math.max(0.12, sp)
          const dx = pxSpeed > 1 ? -S.vx0 / pxSpeed : 0, dy = pxSpeed > 1 ? -S.vy0 / pxSpeed : 1
          const wx = (bX: number) => (bX / W - 0.5) * vp.width, wy = (bY: number) => (0.5 - bY / H) * vp.height
          if (S.baseX >= 0 && pxSpeed > 30) rig.thrust.trail(wx(S.baseX), wy(S.baseY), wx(baseX), wy(baseY), dx, -dy, sp, half * unit, unit, S.time)
          const ang = pxSpeed > 120 ? Math.atan2(-dy, dx) : -Math.PI / 2
          rig.thrust.flame(wx(baseX), wy(baseY), ang, half * unit * 0.62, thrustAmt, S.time)
        } else rig.thrust.flame(0, 0, 0, 0, 0, S.time)
        S.baseX = moving ? baseX : -1; S.baseY = baseY
      }
    } else rig.thrust?.flame(0, 0, 0, 0, 0, S.time)
    const thrustAlive = rig.thrust ? rig.thrust.update(S.time) : false
    S.tap = false; S.act = false

    // ── Contact: one symbol, centred in its own visual area, on a time loop (never driven by scroll) ──
    let iconsVisible = false
    if (rig.iconGroup) {
      const box = document.querySelector<HTMLElement>('[data-contact-visual]')?.getBoundingClientRect()
      const onScreen = !!box && box.bottom > 0 && box.top < H && box.width > 8
      S.iconIn += ((onScreen ? 1 : 0) - S.iconIn) * damp(reduced ? 3 : 5, dt)
      iconsVisible = S.iconIn > 0.01 && !!box
      rig.iconGroup.visible = iconsVisible
      if (iconsVisible && box) {
        if (onScreen) S.iconT += dt // paused while Contact is not visible
        const ccx = box.left + box.width / 2, ccy = box.top + box.height / 2
        rig.iconGroup.position.set((ccx / W - 0.5) * vp.width, (0.5 - ccy / H) * vp.height, 0)
        // about 55 % of the area's width, with margins; never closer than 24 px to the viewport edge; the same for all
        const halfPx = Math.max(24, Math.min(box.width * ICON_FRAC / 2, box.height * 0.36, ccx - 24, W - 24 - ccx))
        const size = halfPx * unit
        const cycle = ICON_HOLD + ICON_SWAP
        const slot = Math.floor(S.iconT / cycle)
        const phase = S.iconT - slot * cycle
        const cur = ICON_ORDER[slot % 4]!, nxt = ICON_ORDER[(slot + 1) % 4]!
        const sw = Math.max(0, (phase - ICON_HOLD) / ICON_SWAP)
        rig.icons.forEach((m, j) => {
          if (!m) return
          const mu = (m.material as ShaderMaterial).uniforms
          const kj = (rig.iconK[j] ?? 1) * size
          const isPlane = j === 2
          // the paper plane flies at a dynamic 3/4 angle (nose up and toward the viewer) with a bob and a tilt
          const baseRx = isPlane ? 0.62 + Math.sin(S.time * 1.7) * 0.07 : 0.08
          const baseRy = isPlane ? -0.95 : 0
          const baseRz = isPlane ? 0.82 + Math.sin(S.time * 1.3) * 0.08 : 0
          if (reduced) { // a slow crossfade, no motion
            const isCur = j === cur, isNxt = j === nxt
            m.visible = isCur || isNxt
            if (!m.visible) return
            m.position.set(0, 0, 0.1); m.rotation.set(isPlane ? 0.62 : 0.08, isPlane ? -0.95 : -0.2, isPlane ? 0.82 : 0); m.scale.setScalar(kj)
            mu.uOpacity!.value = S.iconIn * (isCur ? 1 - sw : sw)
            return
          }
          const isCur = j === cur && sw < 0.5, isNxt = j === nxt && sw >= 0.5
          m.visible = isCur || isNxt
          if (!m.visible) return
          let rotY: number, k3: number, sqz = 1
          if (isCur) { const e2 = band(0, 1, sw / 0.5); rotY = e2 * Math.PI * 0.5; k3 = 1 - 0.14 * e2; sqz = 1 - 0.1 * e2 }
          else { const v = (sw - 0.5) / 0.5; const back = 1 + 2.4 * Math.pow(v - 1, 3) + 1.4 * Math.pow(v - 1, 2); rotY = (1 - back) * -Math.PI * 0.5; k3 = 0.86 + 0.14 * back; sqz = 0.9 + 0.1 * back }
          const bobY = Math.sin(S.time * (isPlane ? 1.7 : 0.9)) * (isPlane ? 0.07 : 0.05) * size
          m.position.set(isPlane ? Math.sin(S.time * 0.8) * 0.03 * size : 0, bobY, 0.1)
          m.scale.set(kj * k3, kj * k3 * sqz, kj * k3)
          m.rotation.set(baseRx, baseRy + rotY + Math.sin(S.time * 0.55) * (isPlane ? 0.06 : 0.12), baseRz)
          mu.uOpacity!.value = S.iconIn
        })
      }
    }
    // warm-up: draw Sudo and the dust invisibly (opacity 0) on the real canvas for a few frames,
    // so ANGLE finishes their real programs now, not on their first visible frame mid-transition
    let warmDraw = false
    if (rig.warmPending && rig.warmOk < 6 && rig.mascot) {
      warmDraw = true
      const M2 = rig.mascot
      M2.group.visible = true; M2.u.uOpacity!.value = 0; M2.pixU.uOpacity!.value = 0; M2.haloU.uOpacity!.value = 0
      if (rig.dust) { rig.dust.points.visible = true; rig.dust.u.uOpacity!.value = 0 }
    } else if (rig.dust) rig.dust.u.uOpacity!.value = 1
    rig.draw = warmDraw || rig.root.visible || (rig.dust?.points.visible ?? false) || mascotVisible || iconsVisible || thrustAlive || thrustAmt > 0

    if (!S.live && S.frames > 3) {
      S.live = true
      document.documentElement.dataset.blobLive = '1'
      window.dispatchEvent(new Event('blob-live'))
    }
  })
  return null
}

export default function BlobScene({ initialTier, lockTier = false, reduced }: { initialTier: Tier; lockTier?: boolean; reduced: boolean }) {
  const [tier, setTier] = useState<Tier>(initialTier)
  const settings = TIER_SETTINGS[tier]
  const rig = useMemo<Rig>(() => ({ root: null, body: null, icons: [], iconGroup: null, iconK: [], mascot: null, dust: null, thrust: null, draw: false, warm: false, warmPending: false, warmOk: 0 }), [])
  useEffect(() => { document.documentElement.dataset.blobTier = tier }, [tier])
  return (
    <Canvas
      key={tier}
      dpr={settings.dpr}
      camera={{ position: [0, 0, 6], fov: FOV }}
      gl={{ antialias: tier !== 'low', alpha: true, powerPreference: 'default' }}
      style={{ pointerEvents: 'none' }}
      tabIndex={-1}
      aria-hidden="true"
    >
      <BlobBody rig={rig} segments={settings.segments} tier={tier} />
      <Director tier={tier} reduced={reduced} rig={rig} onLowFps={() => !lockTier && setTier((t) => lowerTier(t))} />
      <Renderer rig={rig} />
    </Canvas>
  )
}
