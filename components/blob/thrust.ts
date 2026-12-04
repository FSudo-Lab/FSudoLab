// Sudo's jetpack thrust (replaces the WEB-06.4 cloud puffs): a soft, flickering violet-to-white exhaust glow at the
// base, and a thin tapering streak of fine glowing particles left along the path. Length, brightness and count scale
// with speed; slow moves leave only a faint shimmer. One fixed pool; particle motion is computed on the GPU from each
// particle's birth (the CPU writes a slot only when a particle is born), no per-frame allocation.
import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, Points, ShaderMaterial } from 'three'

const N = 520

const pVert = /* glsl */ `
attribute vec3 aV;
attribute vec3 aMeta;     // x = birth time, y = life (s), z = size (px at birth)
uniform float uNow;
uniform float uPx;
varying float vT;
void main(){
  float age = uNow - aMeta.x;
  vT = aMeta.y > 0.0 ? age / aMeta.y : 1.0;
  vec3 p = position + aV * age * (1.0 - 0.45 * vT);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = vT >= 1.0 || vT < 0.0 ? 0.0 : aMeta.z * uPx * (1.0 - vT * 0.8);
  gl_Position = projectionMatrix * mv;
}
`
const pFrag = /* glsl */ `
varying float vT;
void main(){
  // a glowing grain: a white-hot core inside a violet halo (reads on the ivory page and on the dark sections)
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;
  float halo = exp(-r * r * 3.2);
  float core = 1.0 - smoothstep(0.0, 0.42, r);
  vec3 col = mix(vec3(0.55, 0.34, 0.98), vec3(1.0, 0.98, 1.0), core * (1.0 - vT * 0.7));
  float a = (halo * 0.7 + core * 0.6) * pow(1.0 - vT, 1.4);
  gl_FragColor = vec4(col, min(1.0, a));
}
`
const fVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const fFrag = /* glsl */ `
uniform float uTime;
uniform float uAmt;       // 0..1 thrust
varying vec2 vUv;
void main(){
  // a soft exhaust glow: the nozzle at v = 0, fading along the plume; a white core that flickers
  float v = vUv.y, x = (vUv.x - 0.5) * 2.0;
  float flick = 0.85 + 0.15 * sin(uTime * 41.0) * sin(uTime * 23.0 + 1.3);
  float len = mix(0.35, 1.0, uAmt) * flick;
  float w = mix(0.62, 0.18, clamp(v / len, 0.0, 1.0));
  float plume = exp(-(x * x) / (w * w) * 2.2) * exp(-v / (len * 0.42)) * smoothstep(-0.02, 0.05, v);
  float core = exp(-(x * x) / (w * w) * 9.0) * exp(-v / (len * 0.16));
  vec3 col = mix(vec3(0.6, 0.4, 1.0), vec3(1.0, 0.98, 1.0), clamp(core * 1.4, 0.0, 1.0));
  float a = (plume * 0.75 + core * 0.6) * mix(0.45, 1.0, uAmt);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}
`

export type Thrust = {
  group: Group
  /** Emit along the segment (x0,y0)→(x1,y1) (world), opposite to travel (dx,dy unit), at speed s (0..1). */
  trail: (x0: number, y0: number, x1: number, y1: number, dx: number, dy: number, s: number, size: number, unit: number, now: number) => void
  /** The exhaust glow: base position, the direction it points (radians), its size (world) and amount (0..1). */
  flame: (x: number, y: number, angle: number, size: number, amt: number, time: number) => void
  update: (now: number) => boolean
  dispose: () => void
}

export function createThrust(px: number): Thrust {
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), meta = new Float32Array(N * 3)
  const geo = new BufferGeometry()
  const aP = new BufferAttribute(pos, 3), aV = new BufferAttribute(vel, 3), aM = new BufferAttribute(meta, 3)
  geo.setAttribute('position', aP); geo.setAttribute('aV', aV); geo.setAttribute('aMeta', aM)
  const pu = { uNow: { value: 0 }, uPx: { value: px } }
  const points = new Points(geo, new ShaderMaterial({ vertexShader: pVert, fragmentShader: pFrag, uniforms: pu, transparent: true, depthWrite: false, depthTest: false }))
  points.frustumCulled = false
  points.renderOrder = 7.5
  const fu = { uTime: { value: 0 }, uAmt: { value: 0 } }
  const fGeo = new PlaneGeometry(1, 1); fGeo.translate(0, 0.5, 0) // pivot at the nozzle
  const flameMesh = new Mesh(fGeo, new ShaderMaterial({ vertexShader: fVert, fragmentShader: fFrag, uniforms: fu, transparent: true, depthWrite: false, depthTest: false }))
  flameMesh.renderOrder = 7.6
  flameMesh.visible = false
  const group = new Group()
  group.add(points, flameMesh)
  let head = 0, lastBirth = -1e9, acc = 0
  const rnd = () => Math.random()
  return {
    group,
    trail(x0, y0, x1, y1, dx, dy, s, size, unit, now) {
      // count with speed: a dense, bright streak when fast; a faint shimmer when slow
      acc += 0.4 + s * 12
      let n = Math.floor(acc); acc -= n
      n = Math.min(n, 18)
      for (let k = 0; k < n; k++) {
        const i = head; head = (head + 1) % N
        const t = (k + rnd()) / Math.max(1, n)
        const j = (rnd() - 0.5) * size * (0.1 + 0.25 * (1 - s))
        pos[i * 3] = x0 + (x1 - x0) * t - dy * j; pos[i * 3 + 1] = y0 + (y1 - y0) * t + dx * j; pos[i * 3 + 2] = -0.2
        const sp = (30 + 90 * s) * unit
        vel[i * 3] = dx * sp * (0.5 + rnd() * 0.5) + (rnd() - 0.5) * 24 * unit; vel[i * 3 + 1] = dy * sp * (0.5 + rnd() * 0.5) + (rnd() - 0.5) * 24 * unit; vel[i * 3 + 2] = 0
        meta[i * 3] = now; meta[i * 3 + 1] = 0.25 + s * 0.45 + rnd() * 0.12; meta[i * 3 + 2] = (2.5 + s * 7.5) * (0.6 + rnd() * 0.6)
      }
      if (n > 0) { aP.needsUpdate = true; aV.needsUpdate = true; aM.needsUpdate = true; lastBirth = now }
    },
    flame(x, y, angle, size, amt, time) {
      flameMesh.visible = amt > 0.01
      if (!flameMesh.visible) return
      flameMesh.position.set(x, y, -0.25)
      flameMesh.rotation.set(0, 0, angle - Math.PI / 2)
      flameMesh.scale.set(size * 0.7, size * (0.7 + amt * 1.5), 1)
      fu.uAmt.value = amt; fu.uTime.value = time
    },
    update(now) {
      pu.uNow.value = now
      return now - lastBirth < 1.2 || flameMesh.visible
    },
    dispose() { group.removeFromParent(); geo.dispose(); (points.material as ShaderMaterial).dispose(); fGeo.dispose(); (flameMesh.material as ShaderMaterial).dispose() },
  }
}
