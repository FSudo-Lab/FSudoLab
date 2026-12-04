// Sudo: the FSudoLab mascot (proposed, pending company approval), a curious, slightly mischievous lab companion
// made of the same violet jelly as the signature blob. The design is Gio's reference frames (violet-blob-bot-icon), the
// source of truth: a soft gumdrop body with a round bottom, two stubby raised arms, round glossy eyes with catchlights,
// pink blush and a thin smile. Built in Blender from the frames' own shapes (design/blender/sudo_lib.py, study C2,
// make_sudo_asset.py → public/blob/sudo.glb, 12k tris). Drawn here, in the site's one blob canvas:
//   - the body: Sudo's shared material (sudo-look.ts), squash and stretch, drag lean, waving arms, breathing jelly,
//     a soft dent under the pointer, the frames' translucent bubble spots, a twirl and a hop;
//   - the face: an expression sprite atlas (public/blob/sudo-face.webp, 16 cells drawn by the same formulas as the
//     frames), projected onto the front of the dome, crossfading between cells; it powers on pixel block by block;
//   - the aura and the soft shadow (the frames' glow and ground shadow), and a few pixels it plays with;
//   - formation: it fills in where the dust lands (dust.ts), bottom-up; the eyes power on last, then a smile.
import {
  BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial,
  type Texture, TextureLoader, Vector3,
} from 'three'
import { noise } from './shaders'
import { sudoLook } from './sudo-look'

// face cell on the model (from sudo_lib.face_rect_model: reference x ±0.27, y -0.356 .. -0.032, scale 2 / 1.27)
const FACE = { x0: -0.4252, x1: 0.4252, y0: 0.0898, y1: 0.6 }
export const EXPRS = ['neutral', 'lookL', 'lookR', 'lookUp', 'blinkHalf', 'blink', 'happy', 'bigsmile',
  'surprised', 'thinking', 'focused', 'celebrating', 'sleepy', 'dizzy', 'wink', 'love'] as const
export type Expr = (typeof EXPRS)[number]
const CELL: Record<Expr, number> = Object.fromEntries(EXPRS.map((e, i) => [e, i])) as Record<Expr, number>
const PIXELS = 7

const vert = /* glsl */ `
uniform float uTime;
uniform float uSquash;     // + squash, - stretch
uniform vec2 uLean;        // drag lean / wind (object x, y)
uniform vec2 uArm;         // arm raise angles (x: left, y: right), radians
uniform float uBreath;
uniform vec3 uPoke;
uniform float uPokeAmt;
attribute float aForm;
attribute float aArm;      // arm weight, signed by side (-1 left .. +1 right)
varying vec3 vN;
varying vec3 vObj;
varying float vForm;
varying float vFront;
${noise}
void main(){
  vec3 p = position;
  vec3 n = normal;
  vObj = p;
  vForm = aForm;
  // arms: rotate about the shoulder (the stubby hands wave, rise, dangle)
  float w = abs(aArm);
  if (w > 0.0) {
    float side = sign(aArm);
    float th = (side > 0.0 ? uArm.y : -uArm.x) * w;
    vec2 piv = vec2(side * 0.62, -0.02);
    float c = cos(th), s = sin(th);
    vec2 q = p.xy - piv; p.xy = piv + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
  }
  // squash and stretch (volume kept roughly), anchored at the round bottom
  float base = -1.0;
  float sy = 1.0 - uSquash * 0.28, sxz = 1.0 + uSquash * 0.16;
  p.y = base + (p.y - base) * sy;
  p.xz *= sxz;
  // drag lean: the top trails the motion, the base follows
  float t = clamp((p.y + 1.0) * 0.5, 0.0, 1.0);
  p.xy += uLean * t * t * 0.55;
  // breathing jelly
  p += n * (snoise(p * 1.3 + vec3(0.0, uTime * 0.5, uTime * 0.3)) * 0.01 + sin(uTime * 1.7) * 0.005 * uBreath);
  vec3 d = p - uPoke;
  float g = exp(-dot(d, d) / 0.16);
  p -= n * uPokeAmt * 0.12 * g;
  n = normalize(n - d * uPokeAmt * 0.3 * g);
  vFront = n.z;
  vN = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`

const frag = /* glsl */ `
uniform sampler2D uFace;
uniform float uOpacity;
uniform float uForm;      // formation: 0 = not there, 1 = whole
uniform vec3 uCell;       // x = cell A, y = cell B, z = mix A → B
uniform float uPower;     // the face powers on block by block (0..1)
uniform float uGlow;      // face brightness (dozing dims it a little)
varying vec3 vN;
varying vec3 vObj;
varying float vForm;
varying float vFront;
${sudoLook}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 cell(float i, vec2 f){
  float cx = mod(i, 4.0), cy = floor(i / 4.0);
  return texture2D(uFace, vec2((cx + f.x) / 4.0, 1.0 - (cy + 1.0 - f.y) / 4.0));
}
void main(){
  if (vForm > uForm) discard;
  vec3 N = normalize(vN);
  vec3 col = sudoShade(N, (vObj.y + 1.0) * 0.5);
  // the frames' translucent bubble spots on the upper right of the dome
  if (vObj.z > 0.0) {
    float b = (1.0 - smoothstep(0.05, 0.075, length(vObj.xy - vec2(0.283, 0.732)))) * 0.14
            + (1.0 - smoothstep(0.028, 0.044, length(vObj.xy - vec2(0.378, 0.512)))) * 0.12
            + (1.0 - smoothstep(0.022, 0.038, length(vObj.xy - vec2(0.441, 0.291)))) * 0.1;
    col = mix(col, vec3(0.933, 0.855, 1.0), clamp(b, 0.0, 0.22));
  }
  // the face sprite, projected onto the front of the dome
  vec2 f = vec2((vObj.x - ${FACE.x0.toFixed(4)}) / ${(FACE.x1 - FACE.x0).toFixed(4)}, (vObj.y - ${FACE.y0.toFixed(4)}) / ${(FACE.y1 - FACE.y0).toFixed(4)});
  float front = smoothstep(0.1, 0.3, vFront) * step(0.0, vObj.z);
  if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0 && front > 0.0 && uPower > 0.0) {
    vec4 a = cell(uCell.x, f), b = cell(uCell.y, f);
    vec4 fc = mix(a, b, uCell.z);
    // power on: blocks light in a shuffled order, the mouth (lower part) last; just-lit blocks flash
    vec2 blk = floor(f * vec2(40.0, 24.0));
    float h = hash(blk) * 0.75 + (f.y < 0.42 ? 0.25 : 0.0);
    float on = step(h, uPower * 1.02);
    float flash = (1.0 - smoothstep(0.0, 0.08, uPower - h)) * on * (1.0 - step(0.999, uPower));
    fc.rgb = mix(fc.rgb, vec3(1.0), flash * 0.6) * uGlow;
    col = mix(col, fc.rgb, fc.a * front * on);
  }
  // the forming edge glows where the dust has just landed
  if (uForm < 0.999) col = mix(col, vec3(0.92, 0.84, 1.0), (1.0 - smoothstep(0.0, 0.035, uForm - vForm)) * 0.85);
  gl_FragColor = vec4(col, uOpacity);
}
`

// the frames' soft violet aura and the ground shadow beneath (one quad behind the body)
const haloVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const haloFrag = /* glsl */ `
uniform float uOpacity;
uniform float uShadow;
uniform float uAura;
varying vec2 vUv;
void main(){
  float r = length(vUv * vec2(0.92, 0.78) - vec2(0.0, 0.05));
  float aura = exp(-max(r - 0.85, 0.0) * 9.0) * smoothstep(0.55, 0.95, r) * 0.2 * uAura;
  vec2 s = (vUv - vec2(0.0, -1.1)) / vec2(0.62, 0.1);
  float sh = exp(-dot(s, s) * 1.7) * 0.3 * uShadow;
  vec3 c = mix(vec3(0.18, 0.063, 0.384), vec3(0.576, 0.353, 0.973), aura / max(aura + sh, 1e-4));
  gl_FragColor = vec4(c, (aura + sh) * uOpacity);
}
`

const pixVert = /* glsl */ `
varying vec3 vN;
void main(){ vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }
`
const pixFrag = /* glsl */ `
uniform float uOpacity;
varying vec3 vN;
${sudoLook}
void main(){ gl_FragColor = vec4(mix(sudoShade(normalize(vN), 0.9), vec3(0.96, 0.92, 1.0), 0.35), uOpacity); }
`

type U = Record<string, { value: unknown }>
export type Mascot = {
  group: Group; body: Mesh; u: U; halo: Mesh; haloU: U; pixels: InstancedMesh; pixU: U
  targets: Float32Array; forms: Float32Array; dispose: () => void
}

export async function loadMascot(): Promise<Mascot | null> {
  const [{ GLTFLoader }, { MeshoptDecoder }, { RoundedBoxGeometry }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/geometries/RoundedBoxGeometry.js'),
  ])
  const [gltf, faceTex] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/blob/sudo.glb'),
    new TextureLoader().loadAsync('/blob/sudo-face.webp') as Promise<Texture>, // raw sRGB (shaders output sRGB)
  ])
  let src: Mesh | null = null
  gltf.scene.traverse((o) => { if (!src && (o as Mesh).isMesh) src = o as Mesh })
  const g0 = (src as Mesh | null)?.geometry
  if (!g0) return null
  const P = g0.getAttribute('position'), n = P.count
  const pos = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) pos.set([P.getX(v), P.getY(v), P.getZ(v)], v * 3)
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  if (g0.index) geo.setIndex(g0.index)
  geo.computeVertexNormals()
  g0.dispose()
  // formation order per vertex: bottom-up (where the dust arrives) with organic variation; arms last
  const forms = new Float32Array(n), arms = new Float32Array(n)
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3]!, y = pos[v * 3 + 1]!, z = pos[v * 3 + 2]!
    const ax = Math.abs(x)
    const yArm = -0.04 + (ax - 0.55) * 0.36
    const a = Math.min(1, Math.max(0, (ax - 0.64) / 0.2)) * (1 - Math.min(1, Math.max(0, (Math.abs(y - yArm) - 0.22) / 0.16)))
    arms[v] = Math.sign(x) * a * a * (3 - 2 * a)
    const wob = Math.sin(x * 5.1 + z * 3.7) * Math.cos(y * 4.3 - x * 2.1) * 0.5 + 0.5
    forms[v] = Math.min(0.995, Math.max(0, (y + 1) / 2 * 0.7 + wob * 0.22 + Math.abs(arms[v]!) * 0.08))
  }
  geo.setAttribute('aForm', new BufferAttribute(forms, 1))
  geo.setAttribute('aArm', new BufferAttribute(arms, 1))
  const u: U = {
    uTime: { value: 0 }, uSquash: { value: 0 }, uLean: { value: { x: 0, y: 0 } }, uArm: { value: { x: 0.15, y: 0.15 } }, uBreath: { value: 1 },
    uPoke: { value: new Vector3(0, 0, 2) }, uPokeAmt: { value: 0 },
    uFace: { value: faceTex }, uOpacity: { value: 1 }, uForm: { value: 1 }, uCell: { value: new Vector3(0, 0, 0) }, uPower: { value: 1 }, uGlow: { value: 1 },
  }
  const mat = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, transparent: true })
  const body = new Mesh(geo, mat)
  body.renderOrder = 8
  const depthMat = new ShaderMaterial({ vertexShader: vert, fragmentShader: 'uniform float uForm; varying float vForm; void main(){ if (vForm > uForm) discard; gl_FragColor = vec4(0.0); }', uniforms: u, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const depthMesh = new Mesh(geo, depthMat)
  depthMesh.renderOrder = 7
  body.add(depthMesh)
  const haloU: U = { uOpacity: { value: 1 }, uShadow: { value: 1 }, uAura: { value: 1 } }
  const haloGeo = new PlaneGeometry(3.4, 3.0)
  haloGeo.translate(0, -0.1, -1.2)
  const halo = new Mesh(haloGeo, new ShaderMaterial({ vertexShader: haloVert, fragmentShader: haloFrag, uniforms: haloU, transparent: true, depthWrite: false }))
  halo.renderOrder = 6.5
  // the pixels it plays with (Design: a pixel heart; Deliver: a sparkle burst)
  const pixGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.22)
  const pixU: U = { uOpacity: { value: 1 } }
  const pixMat = new ShaderMaterial({ vertexShader: pixVert, fragmentShader: pixFrag, uniforms: pixU, transparent: true })
  const pixels = new InstancedMesh(pixGeo, pixMat, PIXELS)
  pixels.frustumCulled = false
  pixels.renderOrder = 9
  const group = new Group()
  group.add(halo, body, pixels)
  group.visible = false
  return {
    group, body, u, halo, haloU, pixels, pixU, targets: pos, forms,
    dispose: () => { group.removeFromParent(); geo.dispose(); mat.dispose(); depthMat.dispose(); haloGeo.dispose(); (halo.material as ShaderMaterial).dispose(); pixGeo.dispose(); pixMat.dispose(); faceTex.dispose() },
  }
}

// ── behaviour ────────────────────────────────────────────────────────────────────────────────────────────────────
export type Ctx = 'none' | 'about' | 'discover' | 'design' | 'deliver' | 'products' | 'collab' | 'testimonials' | 'contact' | 'other'
export type Action = 'look' | 'stretch' | 'yawn' | 'poke' | 'peek' | 'wave' | 'greet' | 'celebrate' | 'land' | 'dizzy' | 'pickup' | 'tap' | 'experiment' | 'nod' | 'doze' | 'wake' | 'idea' | 'twirl' | 'home' | 'clock' | 'shh' | 'cards'
export type Frame = {
  dt: number; time: number; reduced: boolean
  form: number                      // formation progress 0..1 (1 = formed)
  ctx: Ctx
  pointer: { x: number; y: number } | null // local units relative to the centre (half-height 1)
  dragging: boolean; vel: { x: number; y: number }; speed: number // local units/s
  tap: boolean; landed: boolean; flungHard: boolean; activity: boolean // the visitor did something (wake)
  lookAt: { x: number; y: number } | null // something to glance at (Contact icon), local units
  idleOk: boolean
  twirl: boolean                    // start a full twirl (docking into Process, arriving home)
  hop: boolean                      // a small hop (undocking)
  flying: number                    // 0..1 travelling under its own power (jetpack): a lean and a stretch
  docked: boolean                   // resting in a section slot (a soft ground shadow)
  product: string                   // Products: the product in focus ('juant' | 'hear' | 'meetasco')
}
export type State = {
  blinkT: number; nextBlink: number; act: Action | null; actT: number; last: Action | null; idleT: number
  sq: number; sqV: number; leanX: number; leanY: number
  armL: number; armR: number; armVL: number; armVR: number
  quiet: number; dizzyT: number; landT: number; tapT: number; pickT: number; celebrateT: number; spinT: number; hopT: number
  lastCtx: Ctx; ctxT: number; tilt: number; turn: number; nod: number
  cellA: number; cellB: number; cellMix: number; shadow: number; lastProduct: string
}
export const newState = (): State => ({
  blinkT: 0, nextBlink: 2.8, act: null, actT: 9, last: null, idleT: 6, sq: 0, sqV: 0, leanX: 0, leanY: 0,
  armL: 0.15, armR: 0.15, armVL: 0, armVR: 0,
  quiet: 0, dizzyT: 9, landT: 9, tapT: 9, pickT: 9, celebrateT: 9, spinT: 9, hopT: 9, lastCtx: 'none', ctxT: 0, tilt: 0, turn: 0, nod: 0,
  cellA: 0, cellB: 0, cellMix: 1, shadow: 0, lastProduct: '',
})
const IDLE: Action[] = ['look', 'stretch', 'yawn', 'poke', 'peek', 'wave']
const cl = (v: number) => Math.min(1, Math.max(0, v))
const sm = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const M4 = new Matrix4(), Q = new Quaternion(), V = new Vector3(), SC = new Vector3(), E3 = new Vector3()
// review only: ?sudoface=<expression> holds one expression (for the expression sheet); absent otherwise
let forcedFace: Expr | null | undefined
const readForced = (): Expr | null => {
  if (forcedFace === undefined) { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sudoface'); forcedFace = q && (EXPRS as readonly string[]).includes(q) ? (q as Expr) : null }
  return forcedFace
}
export const SPIN_TIME = 0.95

/** Expressions, deformation, arms, pixels. Returns an action that just started (for the bubbles), or null. */
export function updateMascot(m: Mascot, S: State, f: Frame): Action | null {
  const { dt, reduced } = f
  const u = m.u
  let started: Action | null = null
  const formed = f.form >= 0.999
  // ── formation: the body fills in where the dust lands; the eyes power on last, then a small elastic landing
  u.uForm!.value = reduced ? (f.form > 0.5 ? 1 : 0) : cl((f.form - 0.7) / 0.23) * 1.0 + (f.form >= 0.93 ? 1 : 0)
  u.uPower!.value = reduced ? (f.form > 0.5 ? 1 : 0) : cl((f.form - 0.93) / 0.06)
  const landing = reduced || f.form < 0.93 ? 0 : Math.sin(cl((f.form - 0.93) / 0.07) * Math.PI * 2.2) * Math.exp(-cl((f.form - 0.93) / 0.07) * 3) * 0.6
  // ── context change: a fitting reaction once per entry
  if (formed && f.ctx !== S.lastCtx) {
    S.lastCtx = f.ctx; S.ctxT = 0
    if (!reduced) {
      if (f.ctx === 'about') { S.act = 'greet'; S.actT = 0; started = 'greet' }
      else if (f.ctx === 'discover') { S.act = 'idea'; S.actT = 0; started = 'idea' }
      else if (f.ctx === 'design') { S.act = 'experiment'; S.actT = 0; started = 'experiment' }
      else if (f.ctx === 'deliver') { S.celebrateT = 0; started = 'celebrate'; S.sqV -= 3 }
      else if (f.ctx === 'collab' || f.ctx === 'testimonials') { S.act = 'nod'; S.actT = 0; started = 'nod' }
    }
    if (f.ctx !== 'products') S.lastProduct = ''
  }
  // Products: a small gesture for the product in focus (a clock glance, a secret-keeper "shh", tiny task cards)
  if (formed && !reduced && f.ctx === 'products' && f.product && f.product !== S.lastProduct) {
    S.lastProduct = f.product
    const g: Action = f.product === 'juant' ? 'clock' : f.product === 'hear' ? 'shh' : 'cards'
    S.act = g; S.actT = 0; started = started ?? g
  }
  S.ctxT += dt
  if (f.twirl && !reduced) { S.spinT = 0; started = started ?? 'twirl' }
  if (f.hop && !reduced) { S.hopT = 0; S.sqV += 3 }
  // ── the visitor
  if (f.activity) { if (S.quiet > 60) started = started ?? 'wake'; S.quiet = 0 } else S.quiet += dt
  const dozing = !reduced && S.quiet > 60 && formed && !f.dragging
  if (f.tap) { S.tapT = 0; S.sqV += 4.5; started = 'tap' }
  if (f.dragging && S.pickT > 5) { S.pickT = 0; S.sqV -= 3; started = 'pickup' }
  if (!f.dragging) S.pickT = Math.max(S.pickT, 5.01); else S.pickT = Math.min(S.pickT, 5)
  if (f.landed) { S.landT = 0; S.sqV += 6; started = f.flungHard ? 'dizzy' : 'land'; if (f.flungHard) S.dizzyT = 0 }
  S.tapT += dt; S.landT += dt; S.dizzyT += dt; S.celebrateT += dt; S.actT += dt; S.spinT += dt; S.hopT += dt
  if (f.dragging) S.pickT += dt
  // ── idle actions: every ~10–20 s, never the same twice in a row
  S.idleT -= dt
  const busy = f.dragging || S.tapT < 1.2 || S.landT < 1.4 || S.celebrateT < 1.6 || S.actT < 2.6 || dozing || S.spinT < SPIN_TIME
  if (!f.idleOk || reduced || !formed) S.idleT = Math.max(S.idleT, 5)
  else if (S.idleT <= 0 && !busy) {
    const pool = IDLE.filter((k) => k !== S.last)
    const k = pool[Math.floor(((f.time * 7.31) % 1) * pool.length)]!
    S.act = k; S.last = k; S.actT = 0; started = k
    S.idleT = 10 + ((f.time * 3.77) % 1) * 10
    if (k === 'stretch') S.sqV -= 4
  }
  const act = S.actT < 2.6 ? S.act : null

  // ── expression (a cell of the face atlas)
  const p = f.dragging ? null : f.pointer
  const dist = p ? Math.hypot(p.x, p.y) : 9
  let expr: Expr = 'neutral'
  let lookX = 0, lookY = 0
  if (p && dist < 5) { lookX = p.x; lookY = p.y }                        // notices the cursor; eyes follow
  if (f.lookAt && !p) { lookX = f.lookAt.x; lookY = f.lookAt.y }         // Contact: glances at the symbol
  if (f.ctx === 'deliver') expr = 'happy'
  if (f.ctx === 'collab' || f.ctx === 'testimonials') expr = S.ctxT < 3 ? 'happy' : 'neutral'
  if (act === 'idea' || (f.ctx === 'discover' && S.ctxT < 4)) expr = 'thinking'
  if (act === 'experiment') expr = S.actT < 1.5 ? 'focused' : 'love'
  if (act === 'greet' || act === 'wave') expr = 'bigsmile'
  if (act === 'look') { lookX = Math.sin(S.actT * 2.4) * 1.5; lookY = 0 }
  if (act === 'peek') { lookX = 1.5; lookY = 0.2; expr = 'focused' }
  if (act === 'yawn') expr = S.actT < 1.4 ? 'surprised' : 'sleepy'
  if (act === 'poke') expr = 'wink'
  if (act === 'nod') expr = 'happy'
  if (act === 'clock') { expr = S.actT < 1.6 ? 'lookUp' : 'happy' }
  if (act === 'shh') expr = 'wink'
  if (act === 'cards') expr = S.actT < 1.4 ? 'focused' : 'happy'
  if (dist < 0.9) expr = 'happy'                                         // hovered
  if (S.tapT < 1.0) expr = 'bigsmile'
  if (f.dragging) expr = f.speed > 2.4 ? 'surprised' : 'happy'           // picked up / wind-swept
  if (S.spinT < SPIN_TIME) expr = 'happy'
  if (S.landT < 0.25) expr = 'blink'
  if (S.dizzyT < 1.4) expr = 'dizzy'
  if (S.celebrateT < 1.6) expr = 'celebrating'
  if (dozing) expr = 'sleepy'
  if (f.form < 0.999 && f.form >= 0.93) expr = f.form < 0.975 ? 'neutral' : 'happy' // eyes on, then a smile
  // glances: the atlas has looking-left, -right and -up cells
  if (expr === 'neutral' && !reduced) {
    if (lookY > 0.9 && Math.abs(lookX) < 1.2) expr = 'lookUp'
    else if (lookX < -0.55) expr = 'lookL'
    else if (lookX > 0.55) expr = 'lookR'
  }
  // natural, irregular blinks (half-closed → happy-closed → half)
  S.blinkT += dt
  if (S.blinkT > S.nextBlink) { S.blinkT = 0; S.nextBlink = 2 + ((S.nextBlink * 7.31 + f.time) % 3.6) }
  let quick = false
  if (!reduced && S.blinkT < 0.16 && (expr === 'neutral' || expr === 'lookL' || expr === 'lookR' || expr === 'focused')) {
    expr = S.blinkT < 0.045 || S.blinkT > 0.115 ? 'blinkHalf' : 'blink'; quick = true
  }
  const forced = readForced()
  if (forced) expr = forced
  const want = CELL[expr]
  if (want !== S.cellB) { S.cellA = S.cellMix > 0.5 ? S.cellB : S.cellA; S.cellB = want; S.cellMix = 0 }
  S.cellMix = Math.min(1, S.cellMix + dt / (quick || reduced ? 0.03 : 0.08))
  ;(u.uCell!.value as Vector3).set(S.cellA, S.cellB, S.cellMix)
  u.uGlow!.value = dozing ? 0.82 : 1

  // ── body: springs (squash/stretch), lean into travel, breathing
  const idleBreath = reduced ? 0 : Math.sin(f.time * 4.2 - 0.25) * 0.035      // the frames' gentle squash loop
  const spin = S.spinT < SPIN_TIME ? S.spinT / SPIN_TIME : 1
  const spinSq = spin < 1 ? -Math.sin(spin * Math.PI) * 0.3 : 0
  const target = (f.dragging ? -Math.min(0.5, f.speed * 0.08) : dist < 0.9 ? 0.12 : 0) + landing - f.flying * 0.18 + spinSq
  S.sqV += (95 * (target - S.sq) - 9 * S.sqV) * dt
  S.sq = reduced ? 0 : Math.max(-0.6, Math.min(0.9, S.sq + S.sqV * dt))
  u.uSquash!.value = S.sq + idleBreath
  const moving = f.dragging || f.flying > 0.05
  const lx = moving ? Math.max(-0.6, Math.min(0.6, -f.vel.x * 0.06)) : 0
  const ly = moving ? Math.max(-0.4, Math.min(0.5, -f.vel.y * 0.05 - (f.dragging ? 0.12 : 0))) : 0
  S.leanX += (lx - S.leanX) * (1 - Math.exp(-10 * dt)); S.leanY += (ly - S.leanY) * (1 - Math.exp(-10 * dt))
  ;(u.uLean!.value as { x: number; y: number }).x = reduced ? 0 : S.leanX
  ;(u.uLean!.value as { x: number; y: number }).y = reduced ? 0 : S.leanY
  // ── arms: the frames' wave at rest, raised when happy, a big wave to greet, up to dangle, trailing in the wind
  let aL = 0.14 + Math.sin(f.time * 2.6 + 0.2) * 0.16, aR = 0.14 + Math.sin(f.time * 2.6 + 1.0) * 0.16
  if (expr === 'happy' || expr === 'bigsmile' || expr === 'love') { aL += 0.35; aR += 0.35 }
  if (act === 'greet' || act === 'wave') { aR = 1.0 + Math.sin(f.time * 13) * 0.45 }
  if (expr === 'celebrating') { aL = 1.15 + Math.sin(f.time * 16) * 0.2; aR = 1.15 + Math.sin(f.time * 16 + 1.4) * 0.2 }
  if (expr === 'thinking') { aR = 0.85; aL = 0.05 }
  if (act === 'shh' && S.actT < 2.2) { aR = 1.05 + Math.sin(f.time * 3) * 0.05; aL = 0.0 } // a hand raised to the mouth: shh
  if (act === 'clock' && S.actT < 2.2) { aL = 0.9; aR = 0.2 }
  if (expr === 'surprised') { aL = 0.95; aR = 0.95 }
  if (act === 'stretch' && S.actT < 1.4) { aL = 1.3; aR = 1.3 }
  if (dozing || expr === 'sleepy') { aL = -0.32; aR = -0.32 }
  if (S.dizzyT < 1.4) { aL = Math.sin(f.time * 9) * 0.6; aR = -Math.sin(f.time * 9) * 0.6 }
  if (f.dragging) { aL = 0.95 - f.vel.x * 0.08; aR = 0.95 + f.vel.x * 0.08; if (S.pickT < 0.5) { aL += Math.sin(f.time * 30) * 0.3; aR -= Math.sin(f.time * 30) * 0.3 } }
  else if (f.flying > 0.05) { aL = 0.5 - f.vel.x * 0.05; aR = 0.5 + f.vel.x * 0.05 }
  S.armVL += (70 * (aL - S.armL) - 9 * S.armVL) * dt; S.armVR += (70 * (aR - S.armR) - 9 * S.armVR) * dt
  S.armL = Math.max(-0.6, Math.min(1.5, S.armL + S.armVL * dt)); S.armR = Math.max(-0.6, Math.min(1.5, S.armR + S.armVR * dt))
  ;(u.uArm!.value as { x: number; y: number }).x = reduced ? 0.15 : S.armL
  ;(u.uArm!.value as { x: number; y: number }).y = reduced ? 0.15 : S.armR
  u.uBreath!.value = dozing ? 2.2 : 1
  u.uTime!.value = (u.uTime!.value as number) + (reduced ? 0 : dt * (dozing ? 0.5 : 1))
  // hover dent
  if (p && !reduced && dist < 1.8) { const l = Math.hypot(p.x, p.y); (u.uPoke!.value as Vector3).set(l < 1 ? p.x : p.x / l, l < 1 ? p.y : p.y / l, l < 1 ? Math.sqrt(1 - Math.min(1, l * l)) : 0.3) }
  const pk = p && !reduced ? cl((1.4 - dist) / 1.0) * 0.6 : 0
  u.uPokeAmt!.value = (u.uPokeAmt!.value as number) + (pk - (u.uPokeAmt!.value as number)) * (1 - Math.exp(-7 * dt))
  // head: a tilt toward the pointer, a shake-off after landing, a nod, a turn, the twirl, a bob and hops
  const tilt = reduced ? 0 : (p ? Math.max(-1, Math.min(1, -p.x)) * 0.08 : 0) + (S.landT < 1 && S.landT > 0.35 ? Math.sin(S.landT * 28) * 0.12 * (1 - S.landT) : 0) + (act === 'look' ? Math.sin(S.actT * 2.4) * 0.06 : 0)
  const turn = reduced ? 0 : (p ? Math.max(-1, Math.min(1, p.x)) * 0.25 : 0) + (act === 'look' ? Math.sin(S.actT * 2.4) * 0.3 : 0) + (f.lookAt ? Math.sign(f.lookAt.x) * 0.25 : 0)
  S.tilt += (tilt - S.tilt) * (1 - Math.exp(-8 * dt)); S.turn += (turn - S.turn) * (1 - Math.exp(-4 * dt))
  S.nod = !reduced && act === 'nod' && S.actT < 1.3 ? Math.sin(S.actT * 10) * 0.14 * (1 - S.actT / 1.3) : 0
  const spinY = spin < 1 ? (spin * spin * (3 - 2 * spin)) * Math.PI * 2 : 0
  const hop = reduced ? 0 : (S.celebrateT < 0.8 ? Math.sin((S.celebrateT / 0.8) * Math.PI) * 0.35 : 0) + (S.tapT < 0.5 ? Math.sin((S.tapT / 0.5) * Math.PI) * 0.12 : 0)
    + (S.hopT < 0.55 ? Math.sin((S.hopT / 0.55) * Math.PI) * 0.4 : 0) + (spin < 1 ? Math.sin(spin * Math.PI) * 0.25 : 0)
  const bob = reduced || f.dragging ? 0 : Math.sin(f.time * (dozing ? 0.8 : 1.6)) * 0.03
  m.body.position.set(0, hop + bob, 0)
  m.body.rotation.set(S.nod, S.turn + spinY, S.tilt)
  // aura and shadow: a soft shadow only while resting in a slot (not while flying)
  S.shadow += ((f.docked && !moving ? 1 : 0.25) - S.shadow) * (1 - Math.exp(-5 * dt))
  m.haloU.uShadow!.value = S.shadow * (1 - Math.min(1, hop * 1.5))
  m.haloU.uAura!.value = cl((f.form - 0.9) / 0.1)

  // ── the pixels
  const exp = act === 'experiment' ? S.actT : 9, cel = S.celebrateT
  for (let i = 0; i < PIXELS; i++) {
    let s = 0, x = 0, y = 0, z = 0.4
    const a = (i / PIXELS) * Math.PI * 2
    if (exp < 2.6 && !reduced) { // Design: pulls a few pixels out of the air, arranges them into a tiny heart, lets them go
      const t = exp / 2.6
      const heart = [[-0.12, 0.08], [0.12, 0.08], [-0.24, 0], [0, -0.0], [0.24, 0], [-0.12, -0.12], [0.12, -0.12]][i]!
      const loose = [Math.cos(a) * 0.9, 0.9 + Math.sin(a) * 0.4]
      const k = sm(0.15, 0.55, t) * (1 - sm(0.85, 1, t))
      x = 1.2 + loose[0]! * (1 - k) * 0.6 + heart[0]! * k * 1.4; y = 0.9 + (loose[1]! - 0.9) * (1 - k) + heart[1]! * k * 1.4
      s = 0.08 * sm(0, 0.15, t) * (1 - sm(0.9, 1, t))
    } else if ((act === 'clock' || act === 'cards') && !reduced) { // Products: a pixel clock face / tiny task cards
      const t = S.actT / 2.6, k = sm(0, 0.18, t) * (1 - sm(0.82, 1, t))
      if (act === 'clock') { // six pixels on a ring and one sweeping hand
        const ang = i < 6 ? (i / 6) * Math.PI * 2 : -S.actT * 2.4 + Math.PI / 2
        const rr = i < 6 ? 0.42 : 0.24
        x = 1.15 + Math.cos(ang) * rr; y = 1.0 + Math.sin(ang) * rr; s = 0.06 * k
      } else { // three little cards being arranged into a column
        const row = i % 3, col = Math.floor(i / 3)
        const tx2 = 1.05 + col * 0.26, ty2 = 1.15 - row * 0.2
        const loose = sm(0.1, 0.5, t)
        x = tx2 + (1 - loose) * Math.cos(i * 2.1) * 0.4; y = ty2 + (1 - loose) * Math.sin(i * 1.7) * 0.3; s = (i < 6 ? 0.07 : 0) * k
      }
    } else if (cel < 1.6 && !reduced) { // Deliver: a small sparkle burst
      const t = cel / 1.6
      x = Math.cos(a) * (0.7 + t * 1.0); y = 0.4 + Math.sin(a) * (0.7 + t * 1.0) * 0.8
      s = 0.07 * (1 - t)
    }
    Q.setFromAxisAngle(E3.set(1, 1, 0).normalize(), f.time * 2 + i)
    M4.compose(V.set(x, y, z), Q, SC.setScalar(s))
    m.pixels.setMatrixAt(i, M4)
  }
  m.pixels.instanceMatrix.needsUpdate = true
  return started
}
