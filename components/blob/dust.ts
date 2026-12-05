// FSudoLab 0660, Digital Rebirth: the one particle system between the hero blob and Sudo. The grains are born on the
// blob's own surface exactly where its dissolve front passes (the same mask as the blob's shader, shaders.ts
// dissolveMask), lift off along the surface normal, then travel on calm curved paths (one shared arc with a little
// per-grain spread that tightens) onto points of Sudo's surface, each arriving exactly when Sudo's formation reveal
// reaches its vertex. A pure function of the progress p: scrolling back calls the dust home into the blob.
// (The rejected liquid drip is permanently removed; its old renderer survives only in git history and the 0660 checkpoint.)
import { BufferAttribute, BufferGeometry, Matrix4, Points, ShaderMaterial, Vector3 } from 'three'
import { dissolveMask, noise } from './shaders'

/** The rebirth timeline in progress p (BlobScene's playhead): the blob dissolves over DIS0..DIS1, Sudo forms over
 *  FORM0..FORM1 (a vertex with form value f appears at FORM0 + f * (FORM1 - FORM0)). */
export const REBIRTH = { DIS0: 0.03, DIS1: 0.45, FORM0: 0.42, FORM1: 0.8 }

const f2 = (v: number) => v.toFixed(3)
const vert = /* glsl */ `
uniform float uTime;
uniform float uFreq;
uniform float uDistort;
uniform float uP;
uniform float uPx;
uniform mat4 uBlobModel;
uniform mat4 uMascotModel;
uniform vec3 uDisT;
attribute vec3 aDir;      // direction on the blob (its unit sphere)
attribute vec3 aTarget;   // a point on Sudo's surface (its local space)
attribute vec4 aSeed;     // x: spare, y: target form value, z, w: random
varying float vA;
varying float vTint;
varying float vGlim;
${noise}
${dissolveMask}
float cl(float v){ return clamp(v, 0.0, 1.0); }
// the hero blob's radius (shaders.ts radius() at the hero pose)
float blobR(vec3 n){
  float s = snoise(n * uFreq + vec3(0.0, uTime * 0.35, uTime * 0.2));
  return 1.0 + (0.22 * s + 0.95 * smoothstep(0.0, 1.05, s)) * uDistort;
}
void main(){
  float m = fsDissolveMask(aDir, uDisT);
  float s = ${f2(REBIRTH.DIS0)} + cl(m / 1.08) * ${f2(REBIRTH.DIS1 - REBIRTH.DIS0)};   // the front passes here
  float a = ${f2(REBIRTH.FORM0)} + aSeed.y * ${f2(REBIRTH.FORM1 - REBIRTH.FORM0)};      // Sudo's reveal reaches its vertex
  s = min(s, a - 0.12);
  float u = cl((uP - s) / (a - s));
  float e = u * u * (3.0 - 2.0 * u);
  vec3 src = (uBlobModel * vec4(aDir * blobR(aDir), 1.0)).xyz;
  vec3 nW = normalize(mat3(uBlobModel) * aDir);
  vec3 dst = (uMascotModel * vec4(aTarget, 1.0)).xyz;
  float span = length(dst - src);
  // lift off the surface first (the grain keeps the blob's outward motion), then one calm shared arc
  vec3 lift = nW * span * 0.16 * sin(3.14159 * min(1.0, u * 1.6)) * (1.0 - e);
  vec3 side = normalize(cross(dst - src + vec3(1e-4), vec3(0.0, 0.0, 1.0)));
  vec3 c = mix(src, dst, 0.45) + vec3(0.0, span * 0.22, 0.0) + side * (aSeed.z - 0.5) * span * 0.35 + nW * span * 0.12;
  vec3 p = (1.0 - e) * (1.0 - e) * src + 2.0 * e * (1.0 - e) * c + e * e * dst + lift;
  // a faint convergent swirl around Sudo as the grains arrive
  float ang = u * 6.2832 * (0.6 + 0.4 * aSeed.w) + aSeed.z * 6.2832;
  float orbit = sin(3.14159 * pow(u, 0.8)) * span * 0.05;
  p.x += cos(ang) * orbit; p.z += sin(ang) * orbit;
  vA = (uP > s && uP < a) ? smoothstep(0.0, 0.07, u) * (1.0 - smoothstep(0.9, 1.0, u)) : 0.0;
  vTint = aSeed.w;
  vGlim = pow(0.5 + 0.5 * sin(uTime * (7.0 + aSeed.z * 9.0) + aSeed.w * 40.0), 6.0);   // glimmer
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = vA > 0.0 ? (1.6 + 2.0 * aSeed.z) * uPx * (1.0 - 0.3 * u) * (1.0 + vGlim * 0.6) : 0.0;
  gl_Position = projectionMatrix * mv;
}
`
const frag = /* glsl */ `
uniform float uOpacity;
varying float vA;
varying float vTint;
varying float vGlim;
void main(){
  // dust in the blob's and Sudo's violets (royal violet → orchid lavender), glimmering; soft round grains
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0) discard;
  vec3 col = mix(vec3(0.46, 0.27, 0.9), vec3(0.8, 0.66, 1.0), vTint * vTint);
  col = mix(col, vec3(1.0, 0.97, 1.0), vGlim * 0.75);
  gl_FragColor = vec4(col, vA * uOpacity * (1.0 - r * 0.5));
}
`

export type Dust = { points: Points; u: Record<string, { value: unknown }>; dispose: () => void }

/** count: by device tier. targets: mascot vertex positions (local), forms: their form values (0..1). */
export function createDust(count: number, targets: Float32Array, forms: Float32Array, shared: { uTime: { value: number }; uFreq: { value: number }; uDistort: { value: number } }): Dust {
  const nV = forms.length
  const dir = new Float32Array(count * 3), tgt = new Float32Array(count * 3), seed = new Float32Array(count * 4)
  const rnd = (i: number) => ((Math.sin(i * 78.233 + 1.3) * 43758.5453) % 1 + 1) % 1
  for (let i = 0; i < count; i++) {
    const th = rnd(i * 5 + 2) * Math.PI * 2
    const y = rnd(i * 7 + 3) * 2 - 1 // evenly over the whole blob
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    dir.set([Math.cos(th) * rr, y, Math.sin(th) * rr], i * 3)
    const v = Math.floor(rnd(i * 11 + 4) * nV)
    tgt.set([targets[v * 3]!, targets[v * 3 + 1]!, targets[v * 3 + 2]!], i * 3)
    seed.set([0, forms[v]!, rnd(i * 17 + 6), rnd(i * 19 + 7)], i * 4)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)) // positions come from the shader
  geo.setAttribute('aDir', new BufferAttribute(dir, 3))
  geo.setAttribute('aTarget', new BufferAttribute(tgt, 3))
  geo.setAttribute('aSeed', new BufferAttribute(seed, 4))
  const u: Record<string, { value: unknown }> = {
    uTime: shared.uTime, uFreq: shared.uFreq, uDistort: shared.uDistort,
    uP: { value: 0 }, uPx: { value: Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1) }, uOpacity: { value: 1 },
    uBlobModel: { value: new Matrix4() }, uMascotModel: { value: new Matrix4() }, uDisT: { value: new Vector3(0, -1, 0) },
  }
  const mat = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, transparent: true, depthWrite: false, depthTest: false })
  const points = new Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  points.visible = false
  return { points, u, dispose: () => { points.removeFromParent(); geo.dispose(); mat.dispose() } }
}
