// WEB-08: the hidden "Sudo Volleyball" moment (tap or click Sudo 20 times in a row). An original, automatic and short
// (about 11 s) piece of deterministic choreography, not a game and not a physics simulation:
//   1. surprise: Sudo goes dizzy ("Wait... I'm multiplying?!");
//   2. split: it stretches sideways and two smaller Sudos pop out of it with an elastic overshoot (never a drip);
//   3. setup: a miniature net rises from a glowing court line and a ball pops in;
//   4. rally: five hits with anticipation, jumps, squash and stretch, parabolic arcs over the net and impact rings;
//      the last spike wins the point, one twin celebrates, the other is briefly dizzy;
//   5. fusion: the net folds away, the twins hug into one Sudo ("That was a smashing success!", "Okay, back to work!").
// The Director (BlobScene) owns the decision to start, the cancellation rules and the hand-back; this module only
// draws the temporary scene, in the same canvas, reusing Sudo's geometry, face atlas and shading. Everything it makes
// is removed and disposed by dispose(). Reduced motion: no split and no movement, only the lines.
import { Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, type BufferGeometry, type Scene } from 'three'
import { CELL, type Expr, type Mascot } from './mascot'
import { sudoLook } from './sudo-look'
import { playSfx, type Sfx } from './sudo-sfx'

export const EGG = { TAPS: 20, GAP_MS: 1600, COOLDOWN_MS: 30000 }
const DURATION = 11
const REDUCED_DURATION = 4.6
// the rally: who hits and when (s); the last hit is the winning spike
const HITS = [{ t: 2.9, by: 0 }, { t: 3.95, by: 1 }, { t: 5.0, by: 0 }, { t: 6.05, by: 1 }, { t: 7.1, by: 0 }]
const LAND_T = 8.0

const cl = (v: number) => Math.min(1, Math.max(0, v))
const sm = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const backOut = (k: number) => { const c = 1.9; const x = k - 1; return 1 + (c + 1) * x * x * x + c * x * x }

const simpleVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const shadowFrag = /* glsl */ `uniform float uOpacity; varying vec2 vUv;
void main(){ vec2 d = (vUv - 0.5) * 2.0; float a = exp(-dot(d, d) * 2.6) * 0.32; gl_FragColor = vec4(0.18, 0.063, 0.384, a * uOpacity); }`
// the net, seen edge-on in this side view: a fine mesh band with a white top tape and a slim post
const netFrag = /* glsl */ `uniform float uOpacity; varying vec2 vUv;
void main(){
  float post = 1.0 - smoothstep(0.08, 0.16, abs(vUv.x - 0.5));
  float band = step(0.42, vUv.y);
  vec2 g = fract(vec2(vUv.x * 3.0, vUv.y * 9.0));
  float mesh = band * max(1.0 - smoothstep(0.0, 0.12, min(g.x, 1.0 - g.x)), 1.0 - smoothstep(0.0, 0.12, min(g.y, 1.0 - g.y)));
  float tape = step(0.93, vUv.y);
  vec3 col = mix(vec3(0.62, 0.48, 0.98), vec3(1.0, 0.97, 1.0), max(tape, post * 0.6));
  float a = max(max(mesh * 0.55, tape), post * 0.9);
  gl_FragColor = vec4(col, a * uOpacity);
}`
const lineFrag = /* glsl */ `uniform float uOpacity; varying vec2 vUv;
void main(){ float x = abs(vUv.x - 0.5) * 2.0; float a = (1.0 - smoothstep(0.55, 1.0, x)) * (1.0 - smoothstep(0.0, 0.5, abs(vUv.y - 0.5))) * 0.6;
  gl_FragColor = vec4(0.79, 0.66, 1.0, a * uOpacity); }`
// the bounded stage: a deep violet rounded panel with a soft lilac glow and a hairline edge (the canvas sits above the
// page while the moment runs, so the scene never mixes with the copy underneath)
const panelFrag = /* glsl */ `uniform float uOpacity; uniform vec2 uSize; varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * uSize; vec2 hb = uSize * 0.5 - 1.0; float r = 28.0;
  vec2 q = abs(p) - hb + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  float inside = 1.0 - smoothstep(-1.0, 0.5, d);
  float edge = (1.0 - smoothstep(0.0, 1.4, abs(d + 0.8))) * 0.32;
  float glow = exp(-dot(p / uSize * vec2(1.6, 2.4) + vec2(0.0, 0.18), p / uSize * vec2(1.6, 2.4) + vec2(0.0, 0.18)) * 3.0);
  vec3 col = mix(vec3(0.082, 0.055, 0.141), vec3(0.24, 0.13, 0.42), glow * 0.55);
  col = mix(col, vec3(0.79, 0.66, 1.0), edge);
  gl_FragColor = vec4(col, (inside * 0.97 + edge) * uOpacity);
}`
const ringFrag = /* glsl */ `uniform float uOpacity; varying vec2 vUv;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 0.12, abs(r - 0.82))) * uOpacity;
  gl_FragColor = vec4(0.96, 0.92, 1.0, a); }`
const ballVert = /* glsl */ `varying vec3 vN; varying vec3 vObj;
void main(){ vObj = position; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const ballFrag = /* glsl */ `uniform float uOpacity; varying vec3 vN; varying vec3 vObj;
${sudoLook}
void main(){
  vec3 N = normalize(vN);
  vec3 L = normalize(vec3(-0.42, 0.58, 0.70));
  float diff = clamp(dot(N, L) * 0.55 + 0.5, 0.0, 1.0);
  vec3 col = mix(vec3(0.70, 0.62, 0.90), vec3(1.0, 0.98, 1.0), diff);
  // three curved panel seams, in Sudo's violet
  float s1 = abs(vObj.y - 0.35 * sin(vObj.x * 2.2));
  float s2 = abs(vObj.x - 0.35 * sin(vObj.z * 2.2));
  float s3 = abs(vObj.z - 0.35 * sin(vObj.y * 2.2));
  float seam = 1.0 - smoothstep(0.035, 0.07, min(s1, min(s2, s3)));
  col = mix(col, sudoShade(N, 0.6), seam * 0.85);
  float nz = clamp(N.z, 0.0, 1.0);
  col = mix(col, vec3(0.91, 0.73, 1.0), pow(1.0 - nz, 2.4) * 0.5);
  gl_FragColor = vec4(col, uOpacity);
}`

type Twin = {
  root: Group; body: Mesh; mat: ShaderMaterial; shadow: Mesh; shadowMat: ShaderMaterial
  sq: number; sqV: number; armL: number; armR: number; armVL: number; armVR: number; cellA: number; cellB: number; mix: number
}
export type EggFrame = { mainVisible: boolean; mainSx: number; mainSy: number; speaker: { x: number; y: number; r: number }; done: boolean }
export type Egg = { cx: number; cy: number; mainSize: number; update: (dt: number, W: number, H: number, vpw: number, vph: number, time: number) => EggFrame; cancel: () => void; dispose: () => void }

export function createEgg(scene: Scene, m: Mascot, opts: { x: number; y: number; size: number; W: number; H: number; navBottom: number; reduced: boolean }): Egg {
  const { W, H, reduced } = opts
  // a bounded court around Sudo, fully inside the viewport and below the navigation
  const SW = Math.min(W * 0.9, 560)
  // a twin's full height (px): from Sudo's size, bounded by the court's width and the window's height (landscape phones)
  const tS = Math.max(40, Math.min(opts.size * 0.72, SW * 0.24, (H - opts.navBottom - 110) / 3.4))
  const cx = Math.min(W - SW / 2 - 8, Math.max(SW / 2 + 8, opts.x))
  // the stage panel spans the ball's highest arc to just under the court; it stays below the navigation and above the
  // Skip control
  const cy = Math.min(H - tS * 0.95 - 80, Math.max(opts.navBottom + tS * 2.25 + 14, opts.y))
  const groundY = cy + tS * 0.5
  const panelW = SW, panelH = tS * 3.25, panelY = groundY - tS * 1.15
  const D = SW * 0.32
  const netH = tS * 0.95, netW = Math.max(10, tS * 0.16)
  const ballR = Math.max(7, tS * 0.13)
  const said = new Set<string>(), played = new Set<string>()
  const finale = Math.random() < 0.5 ? 'That was a smashing success!' : 'Two Sudos are better than one!'
  const say = (key: string, t: string) => { if (said.has(key)) return; said.add(key); window.dispatchEvent(new CustomEvent('fs:mascot-say', { detail: { k: 'speech', t } })) }
  const once = (key: string, k: Sfx) => { if (played.has(key)) return; played.add(key); playSfx(k) }

  const group = new Group()
  const geos: BufferGeometry[] = [], mats: ShaderMaterial[] = []
  const quad = new PlaneGeometry(1, 1); geos.push(quad)
  const mat = (frag: string, vert = simpleVert) => { const x = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uOpacity: { value: 0 } }, transparent: true, depthWrite: false }); mats.push(x); return x }
  const twins: Twin[] = []
  const baseMat = m.body.material as ShaderMaterial
  if (!reduced) {
    for (let i = 0; i < 2; i++) {
      const tm = baseMat.clone()
      tm.uniforms.uFace!.value = baseMat.uniforms.uFace!.value // share the face atlas (no second upload)
      tm.uniforms.uForm!.value = 1; tm.uniforms.uPower!.value = 1; tm.uniforms.uGlow!.value = 1; tm.uniforms.uPokeAmt!.value = 0; tm.uniforms.uOpacity!.value = 0
      mats.push(tm)
      const body = new Mesh(m.body.geometry, tm) // the same geometry as Sudo (not disposed here)
      body.renderOrder = 8
      const shadowMat = mat(shadowFrag)
      const shadow = new Mesh(quad, shadowMat); shadow.renderOrder = 6.5
      const root = new Group(); root.add(body)
      group.add(shadow, root)
      twins.push({ root, body, mat: tm, shadow, shadowMat, sq: 0, sqV: 0, armL: 0.15, armR: 0.15, armVL: 0, armVR: 0, cellA: CELL.surprised, cellB: CELL.surprised, mix: 1 })
    }
  }
  const netMat = mat(netFrag), lineMat = mat(lineFrag), ringMat = mat(ringFrag), ballShadowMat = mat(shadowFrag)
  const panelMat = mat(panelFrag); panelMat.uniforms.uSize = { value: { x: panelW, y: panelH } }
  const panel = new Mesh(quad, panelMat); panel.renderOrder = 6
  const net = new Mesh(quad, netMat); net.renderOrder = 7.5
  const line = new Mesh(quad, lineMat); line.renderOrder = 6.4
  const ring = new Mesh(quad, ringMat); ring.renderOrder = 9.5
  const ballShadow = new Mesh(quad, ballShadowMat); ballShadow.renderOrder = 6.5
  const ballGeo = new SphereGeometry(1, 28, 18); geos.push(ballGeo)
  const ballMat = mat(ballFrag, ballVert)
  const ball = new Mesh(ballGeo, ballMat); ball.renderOrder = 9
  if (!reduced) group.add(panel, line, net, ballShadow, ball, ring)
  scene.add(group)

  let t = 0, cancelled = false, disposed = false
  let ringAt = -9, ringX = 0, ringY = 0
  const twinX = (i: number) => cx + (i === 0 ? -D : D)
  const hitPoint = (i: number) => ({ x: twinX(i) + (i === 0 ? tS * 0.14 : -tS * 0.14), y: groundY - tS * 1.32 })
  const ballAt = (tt: number): { x: number; y: number; vis: number } => {
    if (tt < 2.55) return { x: hitPoint(0).x, y: hitPoint(0).y, vis: 0 }
    if (tt < HITS[0]!.t) { const k = cl((tt - 2.55) / (HITS[0]!.t - 2.55)); const p = hitPoint(0); return { x: p.x, y: p.y + tS * 0.4 * (1 - k) - Math.sin(k * Math.PI) * tS * 0.25, vis: sm(2.55, 2.7, tt) } }
    for (let k = 0; k < HITS.length; k++) {
      const a = HITS[k]!, b = HITS[k + 1]
      const t1 = b ? b.t : LAND_T
      if (tt < t1) {
        const s = (tt - a.t) / (t1 - a.t)
        const p0 = hitPoint(a.by)
        const p1 = b ? hitPoint(b.by) : { x: cx + D * 0.72, y: groundY - ballR }
        const arc = b ? tS * 1.15 : tS * 0.55
        return { x: p0.x + (p1.x - p0.x) * s, y: p0.y + (p1.y - p0.y) * s - arc * 4 * s * (1 - s), vis: 1 }
      }
    }
    const land = { x: cx + D * 0.72, y: groundY - ballR }
    const b = cl((tt - LAND_T) / 0.45)
    return { x: land.x + tS * 0.3 * b, y: land.y - Math.sin(b * Math.PI) * tS * 0.28, vis: 1 - sm(9.3, 9.6, tt) }
  }
  // per twin: the vertical jump (px), and a squash target
  const jumpOf = (i: number, tt: number) => {
    let j = 0, sqT = 0
    for (const h of HITS) {
      if (h.by !== i) continue
      const a = h.t - 0.22, b = h.t + 0.26
      if (tt > h.t - 0.42 && tt < a) sqT = 0.35 // anticipation: crouch
      if (tt >= a && tt < b) { const k = (tt - a) / (b - a); j = Math.max(j, Math.sin(k * Math.PI) * tS * 0.42); sqT = k < 0.25 ? -0.3 : k > 0.85 ? 0.3 : -0.08 }
    }
    if (i === 1 && tt > 7.72 && tt < 8.14) { const k = (tt - 7.72) / 0.42; j = Math.sin(k * Math.PI) * tS * 0.3; sqT = -0.2 } // the late jump that misses
    if (i === 0 && tt > LAND_T && tt < 9.2) { const k = ((tt - LAND_T) % 0.4) / 0.4; j = Math.sin(k * Math.PI) * tS * 0.22; sqT = k < 0.15 || k > 0.9 ? 0.25 : -0.12 } // celebration hops
    return { j, sqT }
  }
  const exprOf = (i: number, tt: number, bx: number): Expr => {
    if (tt < 2.2) return tt < 1.95 ? 'surprised' : 'happy'
    if (tt > 9.3) return 'love'
    if (tt > LAND_T) return i === 0 ? 'celebrating' : tt < 8.15 ? 'surprised' : tt < 9.0 ? 'dizzy' : 'happy'
    for (const h of HITS) if (h.by === i && tt > h.t - 0.45 && tt < h.t + 0.6) return tt < h.t + 0.12 ? 'focused' : 'happy'
    return bx < twinX(i) ? 'lookL' : 'lookR'
  }
  const W2 = (px: number, w: number, vpw: number) => (px / w - 0.5) * vpw
  const H2 = (py: number, h: number, vph: number) => (0.5 - py / h) * vph

  const update = (dt: number, w: number, h: number, vpw: number, vph: number, time: number): EggFrame => {
    t += dt
    const unit = vpw / w
    const end = reduced ? REDUCED_DURATION : DURATION
    if (cancelled || t >= end) return { mainVisible: true, mainSx: 1, mainSy: 1, speaker: { x: cx, y: cy, r: opts.size * 0.4 }, done: true }
    if (t > 0.15) say('multiply', 'Wait... I’m multiplying?!')
    if (reduced) {
      if (t > 2.4) say('better', 'Two Sudos are better than one!')
      return { mainVisible: true, mainSx: 1, mainSy: 1, speaker: { x: cx, y: cy, r: opts.size * 0.4 }, done: false }
    }
    // the main Sudo: stretches sideways before the split; pops back after the fusion
    const st = sm(1.3, 1.7, t)
    let mainSx = 1 + 0.45 * st, mainSy = 1 - 0.22 * st
    if (t >= 10.2) { const k = cl((t - 10.2) / 0.6); const wob = Math.sin(k * Math.PI * 2.2) * Math.exp(-k * 3) * 0.28; mainSx = 1 - wob * 0.6; mainSy = 1 + wob }
    const mainVisible = t < 1.7 || t >= 10.2
    if (t >= 1.7) once('split', 'split')
    if (t >= 10.2) once('fuse', 'fuse')
    if (t > 1.95) say('double', 'Double the Sudo!')
    if (t > 2.75) say('ready', 'Ready, set, blob!')
    if (t > 5.15) say('nice', 'Nice shot!')
    // twins: position, size, jump, squash, arms, face
    const bp = ballAt(t)
    const split = backOut(cl((t - 1.7) / 0.6)), fuse = sm(9.5, 10.2, t)
    twins.forEach((tw, i) => {
      const sgn = i === 0 ? -1 : 1
      const x = cx + sgn * D * split * (1 - fuse)
      const size = tS * (0.62 + 0.38 * cl((t - 1.7) / 0.35)) * (1 - 0.15 * fuse)
      const { j, sqT } = jumpOf(i, t)
      const yC = groundY - size / 2 - j
      const vis = t >= 1.7 && t < 10.2
      tw.root.visible = vis; tw.shadow.visible = vis
      tw.mat.uniforms.uOpacity!.value = vis ? 1 : 0
      tw.shadowMat.uniforms.uOpacity!.value = vis ? 1 - cl(j / (tS * 0.6)) * 0.6 : 0
      if (!vis) return
      tw.root.position.set(W2(x, w, vpw), H2(yC, h, vph), 0.02 * i)
      tw.root.scale.setScalar((size / 2) * unit)
      tw.root.rotation.set(0, sgn * -0.28 + (t > 9.3 ? sgn * 0.28 * fuse : 0), 0) // turned toward the net (and each other)
      tw.shadow.position.set(W2(x, w, vpw), H2(groundY + 2, h, vph), -0.1)
      tw.shadow.scale.set(size * 1.1 * unit, size * 0.22 * unit, 1)
      // squash and stretch (the same spring as Sudo's)
      const pop = t < 2.3 ? Math.sin(cl((t - 1.7) / 0.6) * Math.PI * 2) * Math.exp(-cl((t - 1.7) / 0.6) * 2.5) * 0.4 : 0
      tw.sqV += (95 * (sqT + pop - tw.sq) - 9 * tw.sqV) * dt; tw.sq = Math.max(-0.6, Math.min(0.9, tw.sq + tw.sqV * dt))
      tw.mat.uniforms.uSquash!.value = tw.sq + Math.sin(time * 4.2 + i) * 0.03
      const lean = tw.mat.uniforms.uLean!.value as { x: number; y: number }; lean.x = 0; lean.y = j > 1 ? -0.1 : 0
      // face
      const e = exprOf(i, t, bp.x)
      const want = CELL[e]
      if (want !== tw.cellB) { tw.cellA = tw.mix > 0.5 ? tw.cellB : tw.cellA; tw.cellB = want; tw.mix = 0 }
      tw.mix = Math.min(1, tw.mix + dt / 0.08)
      ;(tw.mat.uniforms.uCell!.value as { set: (a: number, b: number, c: number) => void }).set(tw.cellA, tw.cellB, tw.mix)
      // arms
      let aL = 0.14 + Math.sin(time * 2.6 + i) * 0.16, aR = 0.14 + Math.sin(time * 2.6 + 1 + i) * 0.16
      if (j > 2) { aL = 1.2; aR = 1.2 }
      if (e === 'happy' || e === 'love') { aL += 0.35; aR += 0.35 }
      if (e === 'celebrating') { aL = 1.15 + Math.sin(time * 16) * 0.2; aR = 1.15 + Math.sin(time * 16 + 1.4) * 0.2 }
      if (e === 'surprised') { aL = 0.95; aR = 0.95 }
      if (e === 'dizzy') { aL = Math.sin(time * 9) * 0.6; aR = -Math.sin(time * 9) * 0.6 }
      tw.armVL += (70 * (aL - tw.armL) - 9 * tw.armVL) * dt; tw.armVR += (70 * (aR - tw.armR) - 9 * tw.armVR) * dt
      tw.armL = Math.max(-0.6, Math.min(1.5, tw.armL + tw.armVL * dt)); tw.armR = Math.max(-0.6, Math.min(1.5, tw.armR + tw.armVR * dt))
      const arm = tw.mat.uniforms.uArm!.value as { x: number; y: number }; arm.x = tw.armL; arm.y = tw.armR
      tw.mat.uniforms.uTime!.value = (tw.mat.uniforms.uTime!.value as number) + dt
    })
    // the stage panel: in with the split, out with the fusion
    panelMat.uniforms.uOpacity!.value = sm(1.2, 1.7, t) * (1 - sm(10.0, 10.7, t))
    panel.visible = (panelMat.uniforms.uOpacity!.value as number) > 0.001
    panel.position.set(W2(cx, w, vpw), H2(panelY, h, vph), -0.4)
    panel.scale.set(panelW * unit, panelH * unit, 1)
    // the court line and the net: rise, then fold away
    const courtIn = backOut(cl((t - 2.0) / 0.6)) * (1 - sm(9.3, 9.7, t))
    lineMat.uniforms.uOpacity!.value = cl(courtIn)
    line.position.set(W2(cx, w, vpw), H2(groundY + 3, h, vph), -0.2)
    line.scale.set((2 * D + tS * 1.4) * unit, 10 * unit, 1)
    netMat.uniforms.uOpacity!.value = cl(courtIn * 1.4)
    net.visible = courtIn > 0.001
    const nh = netH * Math.max(0.001, courtIn)
    net.position.set(W2(cx, w, vpw), H2(groundY - nh / 2, h, vph), -0.05)
    net.scale.set(netW * unit, nh * unit, 1)
    // the ball: a squash on every hit, a spin, a shadow on the court
    let squash = 0
    for (const hh of HITS) {
      if (t >= hh.t && t < hh.t + 0.14) squash = 1 - (t - hh.t) / 0.14
      if (t >= hh.t && ringAt < hh.t) { ringAt = hh.t; const p = hitPoint(hh.by); ringX = p.x; ringY = p.y; once(`hit${hh.t}`, 'hit') }
    }
    if (t >= LAND_T) { if (ringAt < LAND_T) { ringAt = LAND_T; ringX = cx + D * 0.72; ringY = groundY - ballR } once('land', 'land'); if (t < LAND_T + 0.12) squash = 1 - (t - LAND_T) / 0.12 }
    if (t > 8.3) { once('cheer', 'celebrate'); say('better', finale) }
    if (t > 10.35) say('work', 'Okay, back to work!')
    ball.visible = bp.vis > 0.001
    ballMat.uniforms.uOpacity!.value = bp.vis
    ball.position.set(W2(bp.x, w, vpw), H2(bp.y, h, vph), 0.3)
    const pk = t < 2.75 ? backOut(cl((t - 2.55) / 0.3)) : 1
    ball.scale.set(ballR * unit * pk * (1 + 0.25 * squash), ballR * unit * pk * (1 - 0.2 * squash), ballR * unit * pk)
    ball.rotation.set(t * 3.1, t * 4.3, 0)
    ballShadowMat.uniforms.uOpacity!.value = bp.vis * (0.4 + 0.6 * cl(1 - (groundY - bp.y) / (tS * 2)))
    ballShadow.position.set(W2(bp.x, w, vpw), H2(groundY + 2, h, vph), -0.1)
    ballShadow.scale.set(ballR * 2.6 * unit, ballR * 0.6 * unit, 1)
    // the impact ring
    const rk = cl((t - ringAt) / 0.32)
    ring.visible = rk < 1
    ringMat.uniforms.uOpacity!.value = (1 - rk) * 0.8
    ring.position.set(W2(ringX, w, vpw), H2(ringY, h, vph), 0.25)
    ring.scale.setScalar((ballR * 2 + rk * tS * 0.55) * unit)
    // who speaks: Sudo before the split and after the fusion; the winning twin in between
    const speaker = t < 1.7 || t >= 10.2 ? { x: cx, y: cy, r: opts.size * 0.4 } : { x: cx - D, y: groundY - tS * 0.5, r: tS * 0.4 }
    return { mainVisible, mainSx, mainSy, speaker, done: false }
  }
  return {
    cx, cy, mainSize: opts.size,
    update,
    cancel: () => { cancelled = true },
    dispose: () => {
      if (disposed) return
      disposed = true
      group.removeFromParent()
      geos.forEach((g) => g.dispose()); mats.forEach((x) => x.dispose())
    },
  }
}
