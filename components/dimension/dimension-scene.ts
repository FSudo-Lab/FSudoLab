// FSudoLab — Beyond Dimensions. One procedural Three.js world, rendered into one canvas.
//
// The camera travels down a single path. Everything is a pure function of the journey value j (0 → 1),
// which the intro's scrubbed GSAP timeline feeds in, plus a slow clock for living details (veils, dust,
// membrane). Nothing is rebuilt while scrolling; the scene is created once and only re-rendered.
//
//   j 0.00  The unknown        low over a polished graphite plain; monoliths and a horizon arc in violet haze
//   j 0.33  Beyond reality     inside a colossal colonnade of ribbed fins, looking up at its lintels
//   j 0.62  Conquering limits  facing the gateway; three segmented rings have swung into alignment around it
//   j 1.00  Emergence          through the gateway: its membrane opens onto the real website behind the canvas
//
// The gateway membrane writes transparent pixels (NoBlending, premultiplied alpha), so the page under the
// canvas (the FSudoLab hero) is what you see through it. No second canvas; the blob stays on the website.
//
// WEB-03 adds (pure functions of j; the slow clock only drives drift):
//   - organic violet cloud banks behind the architecture (procedural, domain-warped noise billboards)
//   - the official logo, cut into shards traced from its own pixels (logo-geometry.ts): hidden in the haze
//     in chapter 1, resting in the colonnade in chapter 2, converging on curved paths while the rings lock,
//     assembled exactly inside the gateway at j 0.6 (the climax), then leading the way into the portal.

import * as THREE from 'three'
import { buildLogoShards } from './logo-geometry'

/** WEB-05 palette (references, refined in the render): violet = energy, graphite = architecture, champagne = warm light. */
export const PALETTE = { obsidian: '#0B0912', graphite: '#21182F', violet: '#7136D0', lavender: '#B49AF4', champagne: '#E8BC7C', ivory: '#F4EFFA' } as const

export type DimensionTier = 'high' | 'mid' | 'low'
export type DimensionScene = {
  /** j: journey 0..1 · t: clock seconds · aw: awakening 0..1 (0 dark pulse, 1 in the world) · beat: heartbeat 0..1 */
  render(j: number, t: number, aw?: number, beat?: number): void
  resize(w: number, h: number): void
  setDpr(dpr: number): void
  readonly dpr: number
  /** sound-relevant events since the last call (lamp ignitions, shard arrivals, handoff) */
  drainEvents(): { id: string; dir: 1 | -1; pan?: number; i?: number }[]
  /** sRGB 0..1 average colour of the hero blob region the immersion hands off to */
  setImmerseColor(r: number, g: number, b: number): void
  dispose(): void
}

const GATE = new THREE.Vector3(0, 26, -340)
const GATE_R = 24

// Deterministic randomness, so the world is the same on every visit.
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
`

// ── Camera path: keys in journey time ───────────────────────────────────────────────────────
const KEY_J = [0, 0.16, 0.33, 0.47, 0.62, 0.78, 0.87, 1]
const KEY_POS = [
  [0, 5.2, 46], [2.5, 7.5, 6], [0, 12, -72], [-3.5, 18, -158], [0, 24, -222], [0, 25.4, -300], [0, 26, -337.6], [0, 26, -338.8],
].map(([x, y, z]) => new THREE.Vector3(x, y, z))
const KEY_TGT = [
  [0, 17, -170], [-2, 22, -160], [0, 40, -230], [1, 30, -300], [0, 8, -340], [0, 25, -345], [0, 26, -380], [0, 26, -400],
].map(([x, y, z]) => new THREE.Vector3(x, y, z))
const KEY_FOV = [48, 52, 60, 55, 46, 50, 58, 62]

function keyed(j: number) {
  const n = KEY_J.length
  let i = 0
  while (i < n - 2 && j > KEY_J[i + 1]) i++
  const u = Math.min(1, Math.max(0, (j - KEY_J[i]) / (KEY_J[i + 1] - KEY_J[i])))
  return { t: (i + u) / (n - 1), i, u }
}

export type DimensionOptions = { tier: DimensionTier; clouds?: boolean; fragments?: boolean; forceDpr?: number; check?: boolean }

export async function createDimensionScene(canvas: HTMLCanvasElement, opts: DimensionOptions): Promise<DimensionScene> {
  const { tier } = opts
  const low = tier === 'low'
  const maxDpr = opts.forceDpr ?? (tier === 'high' ? 1.5 : tier === 'mid' ? 1.25 : 1)
  let dpr = opts.forceDpr ?? Math.min(window.devicePixelRatio || 1, maxDpr)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(dpr)
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(new THREE.Color('#1c1533'), 0.0058)
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 3200)

  const disposables: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const rand = rng(20261203)

  // ── Environment: a violet horizon for reflections on graphite and metal ───────────────────
  const envScene = new THREE.Scene()
  const envMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(vec3(0.26, 0.14, 0.52), vec3(0.025, 0.02, 0.05), smoothstep(0.0, 0.3, h));
        col = mix(col, vec3(0.01, 0.01, 0.015), smoothstep(0.0, -0.25, h));
        col += vec3(1.4, 1.0, 2.2) * pow(max(dot(d, normalize(vec3(0.0, 0.05, -1.0))), 0.0), 40.0);
        col += vec3(0.5, 0.45, 0.8) * pow(max(h, 0.0), 6.0) * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }))
  envScene.add(new THREE.Mesh(keep(new THREE.SphereGeometry(100, 32, 16)), envMat))
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = keep(pmrem.fromScene(envScene, 0, 0.1, 400).texture)
  pmrem.dispose()
  scene.environment = envTex

  // ── Sky: graphite zenith, violet horizon band, the gateway's glow, slow high veils (no stars) ──
  const skyMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform float uTime;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 horizon = vec3(0.12, 0.062, 0.235);
        vec3 mid = vec3(0.032, 0.02, 0.066);
        vec3 zenith = vec3(0.010, 0.009, 0.020);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.16, h));
        col = mix(col, zenith, smoothstep(0.14, 0.75, h));
        float g = max(dot(d, normalize(vec3(0.0, 0.035, -1.0))), 0.0);
        col += vec3(0.62, 0.42, 1.0) * pow(g, 90.0) * 1.2;
        col += vec3(0.40, 0.22, 0.82) * pow(g, 9.0) * 0.26;
        vec2 q = d.xz / max(h + 0.22, 0.06);
        float n = fbm(q * 0.85 + vec2(uTime * 0.006, uTime * 0.003));
        float veil = smoothstep(0.48, 0.86, n) * smoothstep(0.03, 0.3, h) * (1.0 - smoothstep(0.45, 0.95, h));
        col += vec3(0.20, 0.08, 0.36) * veil * 0.55;
        col = mix(col, vec3(0.007, 0.006, 0.012), smoothstep(0.0, -0.08, h));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1500, 48, 24)), skyMat)
  sky.renderOrder = -10
  sky.frustumCulled = false
  scene.add(sky)

  // ── Lights ──────────────────────────────────────────────────────────────────────────────────
  scene.add(new THREE.HemisphereLight(0x2c2142, 0x050408, 0.5))
  const rim = new THREE.DirectionalLight(0x9a73ff, 2.4)
  rim.position.set(30, 70, -460)
  rim.target.position.set(0, 0, 0)
  scene.add(rim, rim.target)
  const top = new THREE.DirectionalLight(0xe8bc7c, 0.8) // champagne key: warm edges against the violet energy
  top.position.set(-40, 200, -60)
  scene.add(top)
  const fill = new THREE.DirectionalLight(0x8f7ad6, 0.22)
  fill.position.set(-60, 20, 120)
  scene.add(fill)
  const gateLight = new THREE.PointLight(0xb08cff, 5200, 0, 1.75)
  gateLight.position.copy(GATE).add(new THREE.Vector3(0, -6, 6))
  scene.add(gateLight)

  // ── Materials ───────────────────────────────────────────────────────────────────────────────
  const graphite = keep(new THREE.MeshStandardMaterial({ color: 0x1d1825, metalness: 0.58, roughness: 0.36, envMapIntensity: 0.8 }))
  const graphiteDark = keep(new THREE.MeshStandardMaterial({ color: 0x0f0c14, metalness: 0.5, roughness: 0.5, envMapIntensity: 0.6 }))
  const ringMetal = keep(new THREE.MeshStandardMaterial({ color: 0x1d1829, metalness: 0.78, roughness: 0.32, envMapIntensity: 1.0 }))
  const gateMetal = keep(new THREE.MeshStandardMaterial({ color: 0x2c2536, metalness: 0.9, roughness: 0.2, envMapIntensity: 1.3 }))
  const seamMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })) // lamp strips: per-instance colour
  const champMat = keep(new THREE.MeshBasicMaterial({ color: 0xe8bc7c, toneMapped: false }))
  const ringStripMat = keep(new THREE.MeshBasicMaterial({ color: 0xb595ff, toneMapped: false }))
  const rimMat = keep(new THREE.MeshBasicMaterial({ color: 0xeee2ff, toneMapped: false, fog: false }))

  const unitBox = keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0))
  const centredBox = keep(new THREE.BoxGeometry(1, 1, 1))
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { p: THREE.Vector3; s: THREE.Vector3; r?: THREE.Euler }[]) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length)
    list.forEach((it, i) => {
      q.setFromEuler(it.r ?? new THREE.Euler())
      m4.compose(it.p, q, it.s)
      mesh.setMatrixAt(i, m4)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    return mesh
  }

  // ── Floor: polished graphite that mirrors the violet horizon ───────────────────────────────
  const floorMat = keep(new THREE.MeshStandardMaterial({ color: 0x0b0912, metalness: 0.9, roughness: 0.28, envMapIntensity: 0.75 }))
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(5000, 5000)), floorMat)
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)

  // ── Chapter 1: monoliths and horizon arcs, receding into haze ─────────────────────────────
  const monoliths: { p: THREE.Vector3; s: THREE.Vector3; r?: THREE.Euler }[] = []
  const caps: typeof monoliths = []
  const count = low ? 46 : 84
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1
    const z = 80 - rand() * 760
    const near = z > -280
    const x = side * ((near ? 48 : 40) + Math.pow(rand(), 1.3) * 380)
    const far = Math.min(1, Math.abs(x) / 400 + Math.max(0, -z - 200) / 600)
    const h = 34 + rand() * 90 + far * 140
    const w = 4 + rand() * 11
    const d = 4 + rand() * 10
    const ry = (rand() - 0.5) * 0.7
    monoliths.push({ p: new THREE.Vector3(x, -2, z), s: new THREE.Vector3(w, h, d), r: new THREE.Euler(0, ry, 0) })
    if (rand() > 0.45) caps.push({ p: new THREE.Vector3(x, h - 2, z), s: new THREE.Vector3(w * 0.62, 4 + rand() * 18, d * 0.62), r: new THREE.Euler(0, ry, 0) })
  }
  scene.add(instanced(unitBox, graphite, monoliths), instanced(unitBox, graphite, caps))

  const arcGeo = keep(new THREE.TorusGeometry(330, 7, 4, low ? 96 : 180, Math.PI))
  const arc = new THREE.Mesh(arcGeo, graphiteDark)
  arc.position.set(0, -2, -900)
  scene.add(arc)
  const arc2 = new THREE.Mesh(keep(new THREE.TorusGeometry(170, 4, 4, low ? 64 : 120, Math.PI)), graphiteDark)
  arc2.position.set(-330, -2, -640)
  arc2.rotation.y = 0.75
  const arc3 = arc2.clone()
  arc3.position.set(360, -2, -560)
  arc3.rotation.y = -0.62
  arc3.scale.setScalar(0.8)
  scene.add(arc2, arc3)

  // ── Chapter 2: the colonnade (ribbed fins, glowing seams, lintels, plinths) ───────────────
  const pillars: typeof monoliths = []
  const seams: typeof monoliths = []
  const lintels: typeof monoliths = []
  const plinths: typeof monoliths = []
  const ROWS = low ? 11 : 15
  const rowZ: number[] = []
  for (let i = 0; i < ROWS; i++) {
    const z = -34 - i * 13.5
    rowZ.push(z)
    const h = 66 + Math.sin(i * 0.9) * 6 + i * 1.1
    for (const side of [-1, 1]) {
      const x = side * (17.5 + Math.sin(i * 0.5) * 0.6)
      pillars.push({ p: new THREE.Vector3(x, 0, z), s: new THREE.Vector3(3.2, h, 9.5) })
      // fin ribs on the outer face give the slabs their engineered profile
      pillars.push({ p: new THREE.Vector3(x + side * 2.1, 0, z), s: new THREE.Vector3(1.0, h * 0.94, 5.2) })
      seams.push({ p: new THREE.Vector3(x - side * 1.68, 1.5, z - 2.4), s: new THREE.Vector3(0.3, h * 0.86, 0.3) })
      seams.push({ p: new THREE.Vector3(x - side * 1.68, 1.5, z + 2.4), s: new THREE.Vector3(0.3, h * 0.55, 0.3) })
    }
    if (i % 2 === 0) lintels.push({ p: new THREE.Vector3(0, h + 1, z), s: new THREE.Vector3(39, 2.6, 4.2) })
    else lintels.push({ p: new THREE.Vector3(0, h + 9, z), s: new THREE.Vector3(39, 1.2, 2.2) })
  }
  plinths.push({ p: new THREE.Vector3(-17.5, 0, -34 - (ROWS - 1) * 6.75), s: new THREE.Vector3(7, 1.4, ROWS * 13.5 + 8) })
  plinths.push({ p: new THREE.Vector3(17.5, 0, -34 - (ROWS - 1) * 6.75), s: new THREE.Vector3(7, 1.4, ROWS * 13.5 + 8) })
  // WEB-05: the seams are the colonnade's lamps (4 strips per row), coloured per instance as they react.
  const lampStrips = instanced(unitBox, seamMat, seams)
  for (let k = 0; k < seams.length; k++) lampStrips.setColorAt(k, new THREE.Color('#2a2236'))
  // Warm pools of light on the polished floor beside each row (additive, no real light needed).
  const poolTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.45, 'rgba(255,255,255,0.35)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 64)
    return keep(new THREE.CanvasTexture(c))
  })()
  const poolMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  const poolGeo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, rowZ.length * 2)
  rowZ.forEach((z, i) => {
    for (const [k, side] of [[0, -1], [1, 1]] as const) {
      m4.compose(new THREE.Vector3(side * 12.8, 0.07, z), new THREE.Quaternion(), new THREE.Vector3(6.5, 1, 24))
      pools.setMatrixAt(i * 2 + k, m4)
      pools.setColorAt(i * 2 + k, new THREE.Color(0, 0, 0))
    }
  })
  pools.instanceMatrix.needsUpdate = true
  pools.computeBoundingSphere()
  scene.add(pools)
  scene.add(instanced(unitBox, graphite, pillars), lampStrips, instanced(unitBox, graphite, lintels), instanced(unitBox, graphiteDark, plinths))

  // ── Chapter 3: the gateway, its stairs, and three segmented rings ──────────────────────────
  const gate = new THREE.Group()
  gate.position.copy(GATE)
  scene.add(gate)
  const gateRing = new THREE.Mesh(keep(new THREE.TorusGeometry(GATE_R, 1.9, 4, 160)), gateMetal)
  gateRing.rotation.z = Math.PI / 4
  const gateRim = new THREE.Mesh(keep(new THREE.TorusGeometry(GATE_R - 1.55, 0.2, 8, 200)), rimMat)
  const gateOuter = new THREE.Mesh(keep(new THREE.TorusGeometry(GATE_R + 3.4, 0.7, 4, 160)), gateMetal)
  gate.add(gateRing, gateRim, gateOuter)
  // A round, polished dais under the gateway, with a thin lit edge.
  const dais = new THREE.Mesh(keep(new THREE.CylinderGeometry(40, 41.5, 1.4, 128)), gateMetal)
  dais.position.set(0, 0.7, GATE.z)
  const daisEdge = new THREE.Mesh(keep(new THREE.TorusGeometry(40.2, 0.16, 6, 200)), champMat)
  daisEdge.rotation.x = Math.PI / 2
  daisEdge.position.set(0, 1.42, GATE.z)
  scene.add(dais, daisEdge)

  // Membrane: luminous until the very end, then it opens from the centre onto the page behind.
  const membraneMat = keep(new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uHeat: { value: 0 }, uFar: { value: 0 }, uImmerse: { value: 0 }, uMatte: { value: 0 }, uView: { value: 1 }, uImCol: { value: new THREE.Vector3(0.345, 0.208, 0.49) } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime, uOpen, uHeat, uFar, uImmerse, uMatte, uView; uniform vec3 uImCol;
      ${NOISE}
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        // A slow vortex: rotate the plane more toward the centre (seamless, no angle wrap).
        float tw = uTime * 0.1 + (1.0 - r) * 2.4;
        vec2 q = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p;
        float sw = fbm(q * 2.1 + vec2(0.0, uTime * 0.04));
        float sw2 = fbm(q * 4.6 - vec2(uTime * 0.05, 0.0) + 4.0);
        vec3 deep = vec3(0.10, 0.04, 0.26), vio = vec3(0.50, 0.30, 1.0), core = vec3(1.0, 0.94, 1.0);
        vec3 col = mix(deep, vio, smoothstep(0.25, 0.85, sw));
        col += vio * smoothstep(0.55, 0.95, sw2) * 0.35;
        col = mix(col, core, smoothstep(0.55, 0.0, r) * (0.22 + 0.6 * uHeat));
        col += vio * pow(r, 7.0) * 1.3;
        float R = uOpen * 1.18;
        float alpha = smoothstep(R - 0.22, R, r);
        col += core * (1.0 - smoothstep(0.0, 0.2, abs(r - R))) * step(0.001, uOpen) * 0.9;
        // Seen from far away, the membrane is only a glow in the haze.
        col = mix(col, vec3(0.16, 0.10, 0.34) + vio * 0.25 * (1.0 - r), uFar);
        gl_FragColor = vec4(col * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // WEB-05.1 immersion: seen from inside, the energy becomes a living, glossy fluid surface whose shading
        // follows the original blob (the team shader's measured plum -> violet -> mauve ramp, its upper-right
        // wrap light), turning velvet and taking the hero frames' own tone before the hand-off.
        if (uImmerse > 0.001) {
          vec2 sp = mix(p * 3.0, p / max(uView, 0.004) * 0.9, uImmerse);
          float rot = uTime * 0.04;
          sp = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * sp;
          vec2 wv = vec2(fbm(sp * 0.55 + uTime * 0.06), fbm(sp * 0.55 + 5.2 - uTime * 0.05));
          float fq = mix(0.36, 0.2, uMatte); // broader, calmer lobes as it becomes the blob's velvet
          float hgt = fbm(sp * fq + wv * 1.2 + uTime * 0.035);
          float hx = fbm((sp + vec2(0.05, 0.0)) * fq + wv * 1.2 + uTime * 0.035) - hgt;
          float hy = fbm((sp + vec2(0.0, 0.05)) * fq + wv * 1.2 + uTime * 0.035) - hgt;
          float ns = mix(11.0, 4.0, uMatte);
          vec3 N = normalize(vec3(-hx * ns, -hy * ns, 1.0));
          vec3 L = normalize(vec3(0.75, 0.6, 0.28));
          float wrap = clamp((dot(N, L) + 0.45) / 1.45, 0.0, 1.0);
          wrap = wrap * wrap * (3.0 - 2.0 * wrap);
          float lit = clamp(0.2 + wrap * 0.85 + hgt * 0.1, 0.0, 1.0);
          lit = mix(lit, 0.42, uMatte * 0.45);
          vec3 navy = vec3(0.170, 0.108, 0.281), indigo = vec3(0.236, 0.139, 0.344), violet = vec3(0.345, 0.208, 0.490);
          vec3 orchid = vec3(0.557, 0.338, 0.622), mauve = vec3(0.710, 0.535, 0.721);
          vec3 c = mix(navy, indigo, smoothstep(0.0, 0.25, lit));
          c = mix(c, violet, smoothstep(0.2, 0.5, lit));
          c = mix(c, orchid, smoothstep(0.5, 0.88, lit));
          c = mix(c, mauve, smoothstep(0.86, 1.0, lit) * 0.55);
          vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
          c += vec3(1.0, 0.95, 0.98) * pow(max(dot(N, Hh), 0.0), 36.0) * 0.32 * (1.0 - uMatte);
          c *= mix(vec3(1.0), uImCol / vec3(0.345, 0.208, 0.49), uMatte);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, c, uImmerse);
        }
      }`,
  }))
  const membrane = new THREE.Mesh(keep(new THREE.CircleGeometry(GATE_R - 1.4, 128)), membraneMat)
  gate.add(membrane)

  type Ring = { group: THREE.Group; mis: THREE.Quaternion; offset: THREE.Vector3; dir: number }
  const rings: Ring[] = []
  ;[
    { r: 36, n: low ? 40 : 60, mis: new THREE.Euler(1.35, 0.6, 0.2), off: new THREE.Vector3(-150, 120, -90), dir: 1 },
    { r: 50, n: low ? 52 : 80, mis: new THREE.Euler(-1.2, -1.0, 0.9), off: new THREE.Vector3(170, 70, -160), dir: -1 },
    { r: 67, n: low ? 64 : 104, mis: new THREE.Euler(0.5, 1.45, -0.6), off: new THREE.Vector3(30, 210, -260), dir: 1 },
  ].forEach(({ r, n, mis, off, dir }) => {
    const blocks: typeof monoliths = []
    const strips: typeof monoliths = []
    const arcLen = (Math.PI * 2 * r) / n
    for (let i = 0; i < n; i++) {
      if (i % 9 === 4) continue // engineered gaps: the rings read as assembled segments
      const th = (i / n) * Math.PI * 2
      const e = new THREE.Euler(0, 0, th + Math.PI / 2)
      blocks.push({ p: new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * r, 0), s: new THREE.Vector3(arcLen * 0.94, 1.5, 7.5), r: e })
      strips.push({ p: new THREE.Vector3(Math.cos(th) * (r - 0.95), Math.sin(th) * (r - 0.95), 3.9), s: new THREE.Vector3(arcLen * 0.9, 0.14, 0.14), r: e })
    }
    const group = new THREE.Group()
    group.add(instanced(centredBox, ringMetal, blocks), instanced(centredBox, ringStripMat, strips))
    scene.add(group)
    rings.push({ group, mis: new THREE.Quaternion().setFromEuler(mis), offset: off, dir })
  })

  // ── Light and atmosphere (additive, no depth writes) ──────────────────────────────────────
  const additive = (frag: string, uniforms: Record<string, THREE.IUniform>, vert?: string) =>
    keep(new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: vert ?? /* glsl */ `
        varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: frag,
    }))

  // Volumetric spill out of the gateway toward the visitor.
  const spillMat = additive(/* glsl */ `
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; uniform float uI;
    void main(){
      float f = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.6);
      float a = f * pow(vUv.y, 2.2) * uI;
      gl_FragColor = vec4(vec3(0.55, 0.38, 1.0) * a, a);
    }`, { uI: { value: 0.12 } })
  const spill = new THREE.Mesh(keep(new THREE.CylinderGeometry(GATE_R - 1, 46, 170, 64, 1, true)), spillMat)
  spill.rotation.x = -Math.PI / 2
  spill.position.copy(GATE).add(new THREE.Vector3(0, 0, 85))
  scene.add(spill)

  // Shafts falling between the colonnade's lintels.
  const shaftMat = additive(/* glsl */ `
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; uniform float uI;
    void main(){
      float f = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.0);
      float a = f * smoothstep(0.0, 0.35, vUv.y) * (0.35 + 0.65 * vUv.y) * uI;
      gl_FragColor = vec4(vec3(0.62, 0.52, 1.0) * a, a);
    }`, { uI: { value: 0.07 } })
  const shaftGeo = keep(new THREE.CylinderGeometry(2.6, 6.5, 110, 24, 1, true))
  for (let i = 0; i < (low ? 3 : 6); i++) {
    const sh = new THREE.Mesh(shaftGeo, shaftMat)
    sh.position.set((i % 2 ? 1 : -1) * (4 + rand() * 7), 52, -60 - i * 30)
    sh.rotation.z = (i % 2 ? -1 : 1) * 0.12
    sh.rotation.x = 0.08
    scene.add(sh)
  }

  // Ground mist and the gateway's reflection on the polished floor.
  const mistMat = additive(/* glsl */ `
    varying vec2 vUv; varying vec3 vW; uniform float uTime;
    ${NOISE}
    void main(){
      float n = fbm(vW.xz * 0.012 + vec2(uTime * 0.012, -uTime * 0.02));
      float d = length(vW.xz - cameraPosition.xz);
      float a = smoothstep(0.35, 0.85, n) * smoothstep(520.0, 80.0, d) * smoothstep(4.0, 30.0, d) * 0.11;
      gl_FragColor = vec4(vec3(0.42, 0.28, 0.78) * a, a);
    }`, { uTime: { value: 0 } })
  const mistGeo = keep(new THREE.PlaneGeometry(1600, 1600))
  for (const y of low ? [2.2] : [1.4, 5.5]) {
    const mist = new THREE.Mesh(mistGeo, mistMat)
    mist.rotation.x = -Math.PI / 2
    mist.position.set(0, y, -300)
    scene.add(mist)
  }
  const reflMat = additive(/* glsl */ `
    varying vec2 vUv; varying vec3 vW; uniform float uTime, uI;
    ${NOISE}
    void main(){
      float x = abs(vUv.x - 0.5) * 2.0;
      float along = vUv.y;
      float rip = 0.75 + 0.25 * noise(vec2(vW.z * 0.08 - uTime * 0.6, vW.x * 0.3));
      float a = exp(-x * x * 7.0) * pow(along, 1.8) * rip * uI;
      gl_FragColor = vec4(vec3(0.66, 0.5, 1.0) * a, a);
    }`, { uTime: { value: 0 }, uI: { value: 0.2 } })
  const refl = new THREE.Mesh(keep(new THREE.PlaneGeometry(34, 330)), reflMat)
  refl.rotation.x = -Math.PI / 2
  refl.position.set(0, 0.06, GATE.z + 165)
  scene.add(refl)
  // A faint path of light down the colonnade, leading to the gateway.
  const pathMat = additive(/* glsl */ `
    varying vec2 vUv; uniform float uI;
    void main(){
      float x = abs(vUv.x - 0.5) * 2.0;
      float a = (1.0 - smoothstep(0.0, 1.0, x)) * (0.25 + 0.75 * vUv.y) * uI;
      gl_FragColor = vec4(vec3(0.55, 0.42, 1.0) * a, a);
    }`, { uI: { value: 0.045 } })
  const path = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 380)), pathMat)
  path.rotation.x = -Math.PI / 2
  path.position.set(0, 0.04, -140)
  scene.add(path)

  // Sparse drifting dust near the camera's path (a few hundred motes, never a starfield).
  let dustMat: THREE.ShaderMaterial | null = null
  if (!low) {
    const N = tier === 'high' ? 700 : 380
    const pos = new Float32Array(N * 3)
    const seed = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rand() - 0.5) * 110
      pos[i * 3 + 1] = 1 + rand() * 60
      pos[i * 3 + 2] = 60 - rand() * 420
      seed[i] = rand()
    }
    const g = keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    dustMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uPx; varying float vA;
        void main(){
          vec3 p = position;
          p.y += sin(uTime * 0.12 + aSeed * 6.283) * 1.6;
          p.x += cos(uTime * 0.09 + aSeed * 12.0) * 1.2;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (0.8 + aSeed * 1.4) * (70.0 / max(-mv.z, 1.0));
          vA = smoothstep(240.0, 25.0, -mv.z) * smoothstep(1.0, 5.0, -mv.z) * (0.4 + 0.6 * aSeed);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * 0.55; gl_FragColor = vec4(vec3(0.78, 0.66, 1.0) * a, a); }`,
    }))
    const dust = new THREE.Points(g, dustMat)
    dust.frustumCulled = false
    scene.add(dust)
  }

  // ── WEB-03: organic violet cloud banks behind the architecture ────────────────────────────
  // Large soft billboards far behind the monoliths (depth-tested, so the architecture stays in front).
  // Each is domain-warped fbm, lit from below, drifting very slowly; real 3D positions give natural
  // parallax as the camera travels.
  const clouds: THREE.Mesh[] = []
  if (opts.clouds !== false) {
    const cloudGeo = keep(new THREE.PlaneGeometry(1, 1))
    const cloudBase = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uSeed: { value: 0 }, uAlpha: { value: 0.5 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform float uTime, uSeed, uAlpha;
        ${NOISE}
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p * vec2(1.0, 1.55));
          vec2 q = vUv * 2.6 + uSeed * 7.3;
          vec2 w = vec2(fbm(q + vec2(uTime * 0.011, 0.0)), fbm(q + vec2(3.1, -uTime * 0.009)));
          float n = fbm(q * 1.15 + w * 1.7 + vec2(uTime * 0.005, uTime * 0.002));
          float body = smoothstep(0.36, 0.76, n) * smoothstep(1.0, 0.28, r);
          float rim = smoothstep(0.5, 0.92, fbm(q * 2.2 + w * 2.3 - uTime * 0.004));
          vec3 deep = vec3(0.075, 0.045, 0.16), lit = vec3(0.46, 0.33, 0.90);
          vec3 col = mix(deep, lit, clamp(rim * 0.55 + (1.0 - vUv.y) * 0.3, 0.0, 1.0));
          gl_FragColor = vec4(col, body * uAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const layout: [number, number, number, number, number, number][] = [
      // x, y, z, width, height, alpha
      // high banks above the monolith skyline, one low bank seen through the colonnade, side banks
      [-330, 330, -820, 820, 300, 0.85], [300, 300, -900, 900, 320, 0.8], [10, 70, -720, 620, 230, 0.7],
      [20, 430, -1050, 1200, 420, 0.6], [-560, 230, -560, 600, 260, 0.75], [560, 250, -520, 620, 260, 0.75], [120, 360, -560, 700, 260, 0.5],
    ]
    for (const [i, [x, y, z, cw, ch, a]] of layout.slice(0, low ? 3 : layout.length).entries()) {
      const m = keep(cloudBase.clone())
      m.uniforms.uSeed.value = i * 1.37 + 0.4
      m.uniforms.uAlpha.value = a
      const mesh = new THREE.Mesh(cloudGeo, m)
      mesh.position.set(x, y, z)
      mesh.scale.set(cw, ch, 1)
      mesh.renderOrder = -5
      scene.add(mesh)
      clouds.push(mesh)
    }
    cloudBase.dispose()
  }

  // ── WEB-03: the official logo, assembled from shards traced from its own pixels ─────────────
  const LOGO_H = 27
  const LOGO_HOME = GATE.clone().add(new THREE.Vector3(0, 0.5, 4.5))
  const glowU = { value: 0.1 }
  const fogMulU = { value: 1 }
  const logoMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.34, envMapIntensity: 0.95 }))
  logoMat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glowU
    sh.uniforms.uFogMul = fogMulU
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform float uFogMul;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * uGlow;')
      .replace('#include <fog_fragment>', [
        '#ifdef USE_FOG',
        '  float fogFactor = (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * uFogMul;',
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);',
        '#endif',
      ].join('\n'))
  }
  type Shard = { mesh: THREE.Mesh; home: THREE.Vector3; S: THREE.Vector3; C: THREE.Vector3; Sq: THREE.Quaternion; axis: THREE.Vector3; spin: number; a: number; b: number; phase: number }
  const shards: Shard[] = []
  if (opts.fragments !== false) {
    try {
      const built = await buildLogoShards({ count: low ? 9 : 14, height: LOGO_H, depth: LOGO_H * 0.025, check: opts.check })
      if (opts.check) (window as Window & { __fsLogoCheck?: unknown }).__fsLogoCheck = built.check
      const fr = rng(7311)
      built.shards.forEach((sh, i) => {
        keep(sh.geometry)
        const side = i % 2 ? 1 : -1
        // Intentional resting places along the colonnade, both sides, rising toward the far end.
        const S = new THREE.Vector3(side * (5 + fr() * 7), 26 + fr() * 24, -92 - (i / built.shards.length) * 165 - fr() * 10)
        const F = LOGO_HOME.clone().add(sh.home)
        const mid = S.clone().lerp(F, 0.5)
        const out = new THREE.Vector2(mid.x, mid.y - GATE.y).normalize().multiplyScalar(14)
        const C = mid.add(new THREE.Vector3(out.x, out.y + 8, 0))
        const Sq = new THREE.Quaternion().setFromEuler(new THREE.Euler((fr() - 0.5) * 2.6, (fr() - 0.5) * 2.6, (fr() - 0.5) * 2.2))
        const mesh = new THREE.Mesh(sh.geometry, logoMat)
        scene.add(mesh)
        shards.push({ mesh, home: sh.home, S, C, Sq, axis: new THREE.Vector3(fr() - 0.5, fr() - 0.5, fr() - 0.5).normalize(), spin: 0.8 + fr() * 1.6, a: 0, b: 0, phase: fr() * 6.28 })
      })
      // They rest through chapter 2 (until j 0.3); farther shards set off first; all are home by j 0.6, as the rings lock.
      const order = shards.map((sh, i) => ({ i, d: sh.S.distanceTo(LOGO_HOME) })).sort((x, y) => y.d - x.d)
      order.forEach(({ i }, rank) => {
        shards[i].a = 0.3 + 0.12 * (rank / Math.max(1, order.length - 1))
        shards[i].b = Math.min(0.6, shards[i].a + 0.2 + 0.03 * fr())
      })
    } catch { /* the logo is an enhancement: the world still renders without it */ }
  }
  const keyLight = new THREE.SpotLight(0xe8bc7c, 0, 0, 0.2, 0.75, 2)
  keyLight.position.copy(LOGO_HOME).add(new THREE.Vector3(-46, 64, 120))
  keyLight.target.position.copy(LOGO_HOME)
  scene.add(keyLight, keyLight.target)
  if (opts.check) {
    // QA probe: exact shard transforms and their assembled targets (to verify determinism and assembly).
    ;(window as Window & { __fsDimProbe?: unknown }).__fsDimProbe = {
      shards: () => shards.map((sh) => ({ p: sh.mesh.position.toArray(), q: sh.mesh.quaternion.toArray(), s: sh.mesh.scale.x, home: sh.home.toArray() })),
      logoHome: LOGO_HOME.toArray(),
      info: () => ({ ...renderer.info.render, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length }),
    }
  }
  const qId = new THREE.Quaternion()
  const qSpin = new THREE.Quaternion()
  const tmp = new THREE.Vector3()
  const logoPos = new THREE.Vector3()

  // ── WEB-04: Chapter 00, The Awakening (an eye pass drawn by the same renderer) ─────────────
  // A full-screen procedural shader over the world: pitch black with the violet heartbeat glow; an almond
  // aperture opens on a violet iris (radial fibres, crypts, collarette, limbal ring, dark sclera, corneal
  // highlights). The camera then pushes into the pupil, which becomes a window: through it the world camera
  // pulls back out of the colonnade, whose converging perspective continues the iris's radial fibres, and the
  // pupil's reflected glow becomes the gateway's glow at the vanishing point.
  const eyeScene = new THREE.Scene()
  const eyeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const eyeMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uZoom: { value: 1 }, uHole: { value: 0 }, uFade: { value: 1 }, uBeat: { value: 0 }, uAspect: { value: 1 }, uFit: { value: 1 }, uDive: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime, uOpen, uZoom, uHole, uFade, uBeat, uAspect, uFit, uDive;
      ${NOISE}
      float ring(float a, float r, float k){ return noise(vec2(cos(a), sin(a)) * k + vec2(r * 1.3, -r * 0.7)); }
      float irisGlowNear(float r){ return exp(-pow(max(0.0, r - 1.0) / 0.18, 2.0)); }
      void main(){
        vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
        // narrow screens fit the whole almond; the fit relaxes during the dive so the pupil still fills the view
        vec2 p = q / (0.36 * uZoom * mix(uFit, 1.0, uDive));
        float r = length(p), a = atan(p.y, p.x);
        float b = uBeat;

        // darkness and the heartbeat: an organic violet glow that swells with each beat
        float gr = length(q);
        float wob = fbm(q * 2.6 + vec2(uTime * 0.12, -uTime * 0.07));
        float glow = exp(-gr * gr * (15.0 - 4.5 * b)) * (0.035 + 0.17 * b) * (0.7 + 0.6 * wob);
        vec3 col = vec3(0.30, 0.09, 0.76) * glow;

        // eyelid aperture (almond)
        float x = p.x / 1.9;
        float lid = uOpen * 1.06 * pow(max(0.0, 1.0 - x * x), 0.72);
        float inside = smoothstep(lid + 0.04, lid - 0.04, abs(p.y)) * step(abs(x), 1.0) * smoothstep(0.0, 0.06, uOpen);

        // iris
        float Rp = 0.33 - 0.035 * b * uOpen;
        float fib = ring(a, r, 30.0) * 0.55 + ring(a, r * 2.2, 66.0) * 0.45;
        float crypt = smoothstep(0.6, 0.82, fbm(vec2(cos(a), sin(a)) * 5.0 + r * 3.2));
        vec3 outer = vec3(0.12, 0.04, 0.30), mid = vec3(0.44, 0.18, 0.90), inner = vec3(0.84, 0.62, 1.0);
        vec3 iris = mix(inner, mid, smoothstep(Rp, Rp + 0.34, r));
        iris = mix(iris, outer, smoothstep(0.55, 1.0, r));
        iris *= 0.5 + 0.8 * fib;
        iris *= 1.0 - 0.35 * crypt * smoothstep(0.48, 0.74, r);
        iris += vec3(0.62, 0.36, 1.0) * 0.22 * exp(-pow((r - 0.55) / 0.05, 2.0)) * fib;
        iris *= mix(1.0, 0.22, smoothstep(0.86, 1.0, r));
        iris *= 0.88 + 0.24 * b;
        float lidT = abs(p.y) / max(lid, 0.001);
        vec3 sclera = vec3(0.016, 0.010, 0.034) * (1.3 - 0.8 * x * x) * (1.0 - 0.5 * lidT * lidT) + vec3(0.06, 0.03, 0.14) * 0.12 * irisGlowNear(r);
        float irisMask = smoothstep(1.02, 0.98, r);
        vec3 eye = mix(sclera, iris, irisMask);
        // pupil: deep, holding a faint far reflection (the gateway's glow)
        float pupil = smoothstep(Rp + 0.015, Rp - 0.01, r);
        vec3 deep = vec3(0.008, 0.004, 0.018) + vec3(0.55, 0.38, 1.0) * 0.22 * exp(-r * r * 140.0);
        eye = mix(eye, deep, pupil);
        // cornea: dome shading, two controlled highlights, a soft lid shadow
        float dome = sqrt(max(0.0, 1.0 - min(1.0, r * r)));
        eye *= 0.72 + 0.38 * dome;
        eye *= 1.0 - 0.4 * smoothstep(0.55, 1.0, lidT) * step(0.0, p.y);
        vec2 h1 = p - vec2(-0.34, 0.38);
        vec2 h2 = (p - vec2(0.4, -0.3)) * vec2(1.0, 1.8);
        eye += vec3(0.95, 0.92, 1.0) * (exp(-dot(h1, h1) * 85.0) * 0.85 + exp(-dot(h2, h2) * 55.0) * 0.22) * irisMask;
        col = mix(col, eye, inside);
        // a thin violet rim light along the lids
        col += vec3(0.55, 0.34, 1.0) * 0.2 * exp(-pow((abs(p.y) - lid) / 0.022, 2.0)) * step(abs(x), 1.0) * smoothstep(0.0, 0.1, uOpen);

        // the pupil becomes a window into the dimension (premultiplied output: alpha 0 shows the world)
        float alpha = 1.0 - uHole * smoothstep(Rp + 0.01, Rp - 0.05, r) * inside;
        alpha *= uFade;
        gl_FragColor = vec4(col * uFade, alpha);
        #include <colorspace_fragment>
      }`,
  }))
  eyeMat.blending = THREE.CustomBlending
  eyeMat.blendSrc = THREE.OneFactor
  eyeMat.blendDst = THREE.OneMinusSrcAlphaFactor
  eyeMat.blendSrcAlpha = THREE.OneFactor
  eyeMat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
  const eyeQuad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), eyeMat)
  eyeQuad.frustumCulled = false
  eyeScene.add(eyeQuad)
  // Where the world camera starts during the awakening: inside the colonnade, then it pulls back out.
  const PRE_POS = new THREE.Vector3(0, 10, -26)
  renderer.autoClear = false

  // ── WEB-05: reactive lamp lighting (a few real lights follow the most active rows) ─────────
  const lampLights = [0, 1, 2].map(() => {
    const l = new THREE.PointLight(0xe8bc7c, 0, 54, 2)
    scene.add(l)
    return l
  })
  const lampAct = rowZ.map(() => 0)
  const lampOn = rowZ.map(() => false)
  const lampCol = new THREE.Color()
  const CHAMP = new THREE.Color('#E8BC7C')
  const LAMP_DIM = new THREE.Color('#2a2236')

  let lastJ = 0
  type FxEvent = { id: string; dir: 1 | -1; pan?: number; i?: number }
  const events: FxEvent[] = []
  const shardHome = shards.map(() => false)

  // ── Per-frame state ──────────────────────────────────────────────────────────────────────────
  const posCurve = new THREE.CatmullRomCurve3(KEY_POS, false, 'centripetal')
  const tgtCurve = new THREE.CatmullRomCurve3(KEY_TGT, false, 'centripetal')
  const camPos = new THREE.Vector3()
  const camTgt = new THREE.Vector3()
  const aligned = new THREE.Quaternion()
  const zAxis = new THREE.Vector3(0, 0, 1)
  let aspect = 1

  // Compile every shader now, during the dark opening, so the first frame through the pupil does not stall.
  renderer.compile(scene, camera)
  renderer.compile(eyeScene, eyeCam)

  const scene3d: DimensionScene = {
    get dpr() { return dpr },
    render(j, t, aw = 1, beat = 0) {
      // Awakening phases (u in timeline units, 0..2.4): eye opens, the camera dives into the pupil,
      // the pupil opens onto the world while the world camera pulls back, the eye overlay dissolves.
      const u = aw * 2.4
      const eyeOpen = smooth(0.08, 0.85, u)
      const dive = smooth(0.85, 2.25, u)
      const hole = smooth(0.95, 1.3, u)
      const eyeFade = 1 - smooth(1.95, 2.35, u)
      const drawWorld = u > 0.94
      const k = keyed(j)
      posCurve.getPoint(k.t, camPos)
      tgtCurve.getPoint(k.t, camTgt)
      const pre = 1 - smooth(0.95, 2.4, u)
      if (pre > 0) camPos.lerp(PRE_POS, pre * pre * (3 - 2 * pre))
      // A slow, living drift so the resting compositions breathe; it fades out as the camera commits.
      const life = 1 - smooth(0.62, 0.8, j)
      camPos.x += Math.sin(t * 0.13) * 0.7 * life
      camPos.y += Math.sin(t * 0.17 + 1.3) * 0.35 * life
      camera.position.copy(camPos)
      camera.lookAt(camTgt)
      camera.rotateZ(Math.sin(j * Math.PI * 2.2) * 0.035 * (1 - smooth(0.55, 0.72, j)))
      const baseFov = THREE.MathUtils.lerp(KEY_FOV[k.i], KEY_FOV[k.i + 1], k.u * k.u * (3 - 2 * k.u))
      const fov = baseFov * (aspect < 1 ? Math.min(1.55, Math.pow(1 / aspect, 0.6)) : 1)
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
      sky.position.copy(camPos)

      // The rings swing out of their scattered orbits and lock around the gateway.
      const align = smooth(0.34, 0.6, j)
      rings.forEach((ring, i) => {
        aligned.setFromAxisAngle(zAxis, t * 0.035 * ring.dir + i * 0.4)
        ring.group.quaternion.copy(ring.mis).slerp(aligned, align)
        v.copy(ring.offset).multiplyScalar(1 - align)
        ring.group.position.copy(GATE).add(v)
      })
      gateRing.rotation.y = Math.sin(t * 0.2) * 0.02

      const immerse = smooth(0.8, 0.88, j)
      const heat = (0.25 * smooth(0.6, 0.7, j) + 0.55 * smooth(0.7, 0.84, j)) * (1 - immerse)
      membraneMat.uniforms.uTime.value = t
      membraneMat.uniforms.uHeat.value = Math.min(1, heat)
      membraneMat.uniforms.uOpen.value = 0
      membraneMat.uniforms.uImmerse.value = immerse
      membraneMat.uniforms.uMatte.value = smooth(0.86, 0.9, j)
      // visible half-height of the membrane in its own uv units (for screen-scaled immersion detail)
      membraneMat.uniforms.uView.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(0.05, camPos.z - GATE.z) / (GATE_R - 1.4)
      membraneMat.uniforms.uFar.value = 0.85 * smooth(150, 330, camPos.distanceTo(GATE))
      gateLight.intensity = (3200 + 4200 * smooth(0.35, 0.62, j) + 2600 * smooth(0.7, 0.84, j)) * (1 - smooth(0.86, 0.9, j))
      spillMat.uniforms.uI.value = 0.07 + 0.11 * smooth(0.45, 0.66, j)
      reflMat.uniforms.uI.value = 0.14 + 0.2 * smooth(0.4, 0.62, j)
      reflMat.uniforms.uTime.value = t
      mistMat.uniforms.uTime.value = t
      skyMat.uniforms.uTime.value = t
      if (dustMat) {
        dustMat.uniforms.uTime.value = t
        dustMat.uniforms.uPx.value = dpr
      }
      for (const c of clouds) {
        c.lookAt(camPos.x, c.position.y, camPos.z)
        ;(c.material as THREE.ShaderMaterial).uniforms.uTime.value = t
      }

      // Logo formation. Home: centred in the gateway, just in front of the membrane. After the climax it
      // glides back through the membrane (which hides it), leading the way into the portal.
      // After the recognition moment the F dissolves into the energy as the camera approaches: it sinks
      // through the membrane (which hides it), glowing as it goes.
      const sink = smooth(0.66, 0.8, j)
      const ab = sink * sink * (3 - 2 * sink)
      logoPos.copy(LOGO_HOME)
      logoPos.z -= ab * 14
      for (const sh of shards) {
        const u = smooth(sh.a, sh.b, j)
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
        const F = tmp.copy(logoPos).add(sh.home)
        // Quadratic Bezier: rest -> swing out around the gateway axis -> exact home.
        const k0 = (1 - e) * (1 - e), k1 = 2 * e * (1 - e), k2 = e * e
        sh.mesh.position.set(
          sh.S.x * k0 + sh.C.x * k1 + F.x * k2,
          sh.S.y * k0 + sh.C.y * k1 + F.y * k2 + Math.sin(t * 0.55 + sh.phase) * 0.45 * (1 - e),
          sh.S.z * k0 + sh.C.z * k1 + F.z * k2,
        )
        // Orientation: scattered -> aligned; the residual spin is a function of scroll and dies out.
        qSpin.setFromAxisAngle(sh.axis, (1 - e) * (1 - e) * sh.spin * (1 + j * 3))
        sh.mesh.quaternion.copy(sh.Sq).multiply(qSpin).slerp(qId, smooth(0, 1, e))
        // metallic alignment ticks: one per shard as it locks home (hysteresis, direction-aware)
        const home = e > 0.985
        if (home !== shardHome[shards.indexOf(sh)]) {
          shardHome[shards.indexOf(sh)] = home
          if (j > 0.25 && j < 0.66) events.push({ id: 'shard', dir: home ? 1 : -1, pan: Math.max(-1, Math.min(1, sh.home.x / 14)), i: shards.indexOf(sh) })
        }
        // Chapter 1 keeps them as tiny distant specks; they reach full size as the camera enters the colonnade.
        sh.mesh.scale.setScalar(0.22 + 0.78 * smooth(0.06, 0.26, j))
        sh.mesh.visible = sink < 0.995
      }
      const assembled = smooth(0.56, 0.6, j)
      const accent = assembled * (1 - smooth(0.64, 0.76, j))
      glowU.value = 0.08 + 0.32 * accent + 0.08 * assembled + 0.7 * ab
      fogMulU.value = 1 - 0.88 * smooth(0.42, 0.6, j)
      keyLight.intensity = 90000 * smooth(0.48, 0.6, j) * (1 - smooth(0.68, 0.78, j))
      spillMat.uniforms.uI.value *= 1 - smooth(0.8, 0.88, j)
      // Reactive lamps: each row wakes as the camera approaches and settles once passed (pure function of the camera).
      const dir: 1 | -1 = j >= lastJ ? 1 : -1
      const lampGate = smooth(0.02, 0.08, j) // dark during the awakening
      let lampSum = 0
      rowZ.forEach((z, i) => {
        const dz = camPos.z - z
        const a = (dz >= 0 ? smooth(64, 14, dz) : 0.3 + 0.7 * smooth(-26, 0, dz)) * lampGate * (1 - smooth(0.7, 0.86, j))
        lampAct[i] = a
        lampSum += a
        lampCol.copy(LAMP_DIM).lerp(CHAMP, Math.min(1, a * 1.1)).multiplyScalar(0.35 + 1.25 * a)
        for (let k = 0; k < 4; k++) lampStrips.setColorAt(i * 4 + k, lampCol)
        lampCol.copy(CHAMP).multiplyScalar(0.28 * a)
        pools.setColorAt(i * 2, lampCol)
        pools.setColorAt(i * 2 + 1, lampCol)
        const on = lampOn[i] ? a > 0.38 : a > 0.62
        if (on !== lampOn[i]) {
          lampOn[i] = on
          if (j > 0.04 && dir === (on ? 1 : -1)) events.push({ id: 'lamp', dir, pan: i % 2 ? 0.45 : -0.45, i })
        }
      })
      if (lampStrips.instanceColor) lampStrips.instanceColor.needsUpdate = true
      if (pools.instanceColor) pools.instanceColor.needsUpdate = true
      // the three real lights sit on the three most active rows
      const best = rowZ.map((z, i) => i).sort((x, y) => lampAct[y] - lampAct[x]).slice(0, 3)
      lampLights.forEach((l, n) => {
        const i = best[n]
        l.position.set(0, 9, rowZ[i])
        l.intensity = 1700 * lampAct[i]
      })
      void lampSum

      lastJ = j

      renderer.clear()
      if (drawWorld) renderer.render(scene, camera)
      if (eyeFade > 0.001) {
        eyeMat.uniforms.uTime.value = t
        eyeMat.uniforms.uOpen.value = eyeOpen
        eyeMat.uniforms.uZoom.value = 1 + 10 * Math.pow(dive, 1.7)
        eyeMat.uniforms.uDive.value = dive
        eyeMat.uniforms.uHole.value = hole
        eyeMat.uniforms.uFade.value = eyeFade
        eyeMat.uniforms.uBeat.value = beat * (1 - dive)
        renderer.render(eyeScene, eyeCam)
      }
    },
    resize(w, h) {
      aspect = w / Math.max(1, h)
      camera.aspect = aspect
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      eyeMat.uniforms.uAspect.value = aspect
      eyeMat.uniforms.uFit.value = Math.min(1, aspect / 1.5)
    },
    setDpr(next) {
      dpr = Math.max(0.6, Math.min(next, maxDpr))
      renderer.setPixelRatio(dpr)
    },
    drainEvents() {
      return events.splice(0, events.length)
    },
    setImmerseColor(r, g, b) {
      membraneMat.uniforms.uImCol.value.set(r, g, b)
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
      scene.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
      })
      renderer.dispose()
    },
  }
  return scene3d
}
