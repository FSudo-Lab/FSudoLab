// The official FSudoLab mark (public/fsudolablogo.webp, 500×500 RGBA), turned into 3D shards that
// assemble back into the exact logo (WEB-03).
//
// Source of truth = the logo's own pixels. Nothing is redrawn:
//   1. The alpha channel is split into Voronoi cells (seeds placed only on opaque pixels).
//   2. Each cell is traced with sub-pixel marching squares on (alpha × cell mask), so outer edges follow
//      the logo's anti-aliased outline and the straight cuts between neighbouring shards meet almost
//      exactly (≈0.005 px). Holes (the node rings) and the diagonal negative space are preserved.
//   3. Each shard is extruded thinly (2.5% of the logo height) with a small bevel, centred on its own
//      centroid, and coloured per vertex from the logo's RGB, so the gradient lands where it belongs.

import * as THREE from 'three'

export type Pt = [number, number]
type Traced = { outer: Pt[]; holes: Pt[][] }
export type LogoShard = { geometry: THREE.BufferGeometry; home: THREE.Vector3; area: number }
export type LogoCheck = { iou: number; logoPixels: number; shardPixels: number; shards: number }
export type LogoShards = { shards: LogoShard[]; height: number; width: number; check?: LogoCheck }

const LOGO_URL = '/fsudolablogo.webp'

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

async function loadPixels(): Promise<{ data: Uint8ClampedArray; w: number; h: number }> {
  const img = new Image()
  img.decoding = 'async'
  img.src = LOGO_URL
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  return { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
}

export async function buildLogoShards(opts: { count: number; height: number; depth: number; check?: boolean }): Promise<LogoShards> {
  const { data, w, h } = await loadPixels()
  const alpha = new Float32Array(w * h)
  let minX = w, minY = h, maxX = 0, maxY = 0
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255
    alpha[i] = a
    if (a >= 0.5) {
      const x = i % w, y = (i / w) | 0
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }

  // Seeds on opaque pixels, kept apart so the shards are similar in size.
  const rand = rng(51203)
  const seeds: Pt[] = []
  const minD = Math.sqrt(((maxX - minX) * (maxY - minY)) / opts.count) * 0.62
  for (let tries = 0; seeds.length < opts.count && tries < 20000; tries++) {
    const x = minX + rand() * (maxX - minX)
    const y = minY + rand() * (maxY - minY)
    if (alpha[(y | 0) * w + (x | 0)] < 0.5) continue
    if (seeds.some(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 < minD * minD)) continue
    seeds.push([x, y])
  }

  // Nearest-seed cell per pixel (only where the logo has any alpha).
  const cell = new Int16Array(w * h).fill(-1)
  const boxes = seeds.map(() => ({ x0: w, y0: h, x1: 0, y1: 0, n: 0 }))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (alpha[i] <= 0.004) continue
      let best = 0, bd = Infinity
      for (let k = 0; k < seeds.length; k++) {
        const d = (seeds[k][0] - x) ** 2 + (seeds[k][1] - y) ** 2
        if (d < bd) { bd = d; best = k }
      }
      cell[i] = best
      const b = boxes[best]
      if (x < b.x0) b.x0 = x
      if (y < b.y0) b.y0 = y
      if (x > b.x1) b.x1 = x
      if (y > b.y1) b.y1 = y
      if (alpha[i] >= 0.5) b.n++
    }
  }

  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const scale = opts.height / (maxY - minY)
  const toWorld = ([x, y]: Pt) => new THREE.Vector2((x - cx) * scale, -(y - cy) * scale)
  const color = new THREE.Color()

  const shards: LogoShard[] = []
  const allTraced: Traced[] = []
  seeds.forEach((_, k) => {
    const b = boxes[k]
    if (b.n < 6) return
    const traced = trace((x, y) => (x < 0 || y < 0 || x >= w || y >= h || cell[y * w + x] !== k ? 0 : alpha[y * w + x]), b.x0 - 1, b.y0 - 1, b.x1 + 1, b.y1 + 1)
    if (!traced.length) return
    allTraced.push(...traced)
    const shapes = traced.map((t) => {
      const s = new THREE.Shape(t.outer.map(toWorld))
      s.holes = t.holes.map((hole) => new THREE.Path(hole.map(toWorld)))
      return s
    })
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: opts.depth,
      bevelEnabled: true,
      bevelThickness: opts.depth * 0.22,
      bevelSize: opts.depth * 0.16,
      bevelSegments: 2,
      curveSegments: 1,
    })
    geo.translate(0, 0, -opts.depth / 2)
    geo.computeBoundingBox()
    const home = geo.boundingBox!.getCenter(new THREE.Vector3())
    home.z = 0
    geo.translate(-home.x, -home.y, 0)
    // Colour every vertex from the logo pixel under it; the thin sides read darker, like a cut edge.
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nor = geo.attributes.normal as THREE.BufferAttribute
    const cols = new Float32Array(pos.count * 3)
    for (let v = 0; v < pos.count; v++) {
      const ix = Math.round((pos.getX(v) + home.x) / scale + cx)
      const iy = Math.round(-(pos.getY(v) + home.y) / scale + cy)
      const px = (Math.min(h - 1, Math.max(0, iy)) * w + Math.min(w - 1, Math.max(0, ix))) * 4
      let r = data[px], g = data[px + 1], bl = data[px + 2]
      if (data[px + 3] < 128) { // just outside the anti-aliased edge: borrow the nearest opaque colour
        const n = nearestOpaque(data, alpha, w, h, ix, iy)
        r = n[0]; g = n[1]; bl = n[2]
      }
      color.setRGB(r / 255, g / 255, bl / 255, THREE.SRGBColorSpace)
      const side = Math.abs(nor.getZ(v)) < 0.6 ? 0.5 : 1
      cols[v * 3] = color.r * side
      cols[v * 3 + 1] = color.g * side
      cols[v * 3 + 2] = color.b * side
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    shards.push({ geometry: geo, home, area: b.n })
  })
  return { shards, height: opts.height, width: (maxX - minX) * scale, check: opts.check ? silhouetteCheck(allTraced, alpha, w, h, shards.length) : undefined }
}

/** QA: fill every traced shard outline (holes even-odd) and compare it with the logo's own alpha mask. */
function silhouetteCheck(traced: Traced[], alpha: Float32Array, w: number, h: number, count: number): LogoCheck {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  for (const t of traced) {
    ctx.beginPath()
    for (const loop of [t.outer, ...t.holes]) {
      loop.forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.5, y + 0.5) : ctx.moveTo(x + 0.5, y + 0.5)))
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  const d = ctx.getImageData(0, 0, w, h).data
  let inter = 0, union = 0, logo = 0, shard = 0
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i] >= 0.5, b = d[i * 4 + 3] >= 128
    if (a) logo++
    if (b) shard++
    if (a && b) inter++
    if (a || b) union++
  }
  return { iou: +(inter / Math.max(1, union)).toFixed(4), logoPixels: logo, shardPixels: shard, shards: count }
}

function nearestOpaque(data: Uint8ClampedArray, alpha: Float32Array, w: number, h: number, x: number, y: number): [number, number, number] {
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        if (alpha[yy * w + xx] >= 0.5) { const p = (yy * w + xx) * 4; return [data[p], data[p + 1], data[p + 2]] }
      }
    }
  }
  return [120, 60, 200]
}

// ── Marching squares (sub-pixel, saddle-resolved), loops linked by shared edges ────────────────
const T = 0.5
function trace(a: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number): Traced[] {
  const W = x1 - x0 + 2
  const edgePoint = new Map<number, Pt>()
  const edgeId = (x: number, y: number, vertical: boolean) => 2 * ((y - y0) * W + (x - x0)) + (vertical ? 1 : 0)
  const pointOn = (id: number): Pt => {
    const cached = edgePoint.get(id)
    if (cached) return cached
    const vertical = id % 2 === 1
    const c = (id - (vertical ? 1 : 0)) / 2
    const x = (c % W) + x0
    const y = Math.floor(c / W) + y0
    const a0 = a(x, y)
    const a1 = vertical ? a(x, y + 1) : a(x + 1, y)
    const t = a1 === a0 ? 0.5 : Math.min(1, Math.max(0, (T - a0) / (a1 - a0)))
    const p: Pt = vertical ? [x, y + t] : [x + t, y]
    edgePoint.set(id, p)
    return p
  }
  const nb = new Map<number, number[]>()
  const link = (e1: number, e2: number) => {
    ;(nb.get(e1) ?? nb.set(e1, []).get(e1)!).push(e2)
    ;(nb.get(e2) ?? nb.set(e2, []).get(e2)!).push(e1)
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const v0 = a(x, y), v1 = a(x + 1, y), v2 = a(x + 1, y + 1), v3 = a(x, y + 1)
      const code = ((v0 >= T ? 1 : 0) << 3) | ((v1 >= T ? 1 : 0) << 2) | ((v2 >= T ? 1 : 0) << 1) | (v3 >= T ? 1 : 0)
      if (code === 0 || code === 15) continue
      const top = edgeId(x, y, false), bottom = edgeId(x, y + 1, false), left = edgeId(x, y, true), right = edgeId(x + 1, y, true)
      const centre = (v0 + v1 + v2 + v3) / 4 >= T
      switch (code) {
        case 1: case 14: link(left, bottom); break
        case 2: case 13: link(bottom, right); break
        case 3: case 12: link(left, right); break
        case 4: case 11: link(top, right); break
        case 6: case 9: link(top, bottom); break
        case 7: case 8: link(left, top); break
        case 5: if (centre) { link(left, top); link(bottom, right) } else { link(left, bottom); link(top, right) } break
        case 10: if (centre) { link(left, bottom); link(top, right) } else { link(left, top); link(bottom, right) } break
      }
    }
  }
  const seen = new Set<number>()
  const loops: Pt[][] = []
  for (const start of nb.keys()) {
    if (seen.has(start)) continue
    const loop: Pt[] = []
    let prev = -1, cur: number | undefined = start
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur)
      loop.push(pointOn(cur))
      const n: number[] = nb.get(cur)!
      const next: number | undefined = n[0] !== prev ? n[0] : n[1]
      prev = cur
      cur = next
    }
    if (loop.length >= 6) loops.push(simplifyClosed(loop, 0.3))
  }
  const areas = loops.map((l) => Math.abs(signedArea(l)))
  const depth = loops.map((l, i) => loops.reduce((d, o, j) => (j !== i && areas[j] > areas[i] && inside(l[0], o) ? d + 1 : d), 0))
  const out: Traced[] = []
  const outerIdx: number[] = []
  loops.forEach((l, i) => { if (depth[i] % 2 === 0 && areas[i] > 3) { outerIdx.push(i); out.push({ outer: l, holes: [] }) } })
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 0 || areas[i] <= 1.5) return
    let best = -1
    outerIdx.forEach((oi, k) => { if (inside(l[0], loops[oi]) && (best < 0 || areas[oi] < areas[outerIdx[best]])) best = k })
    if (best >= 0) out[best].holes.push(l)
  })
  return out
}

function signedArea(l: Pt[]) {
  let s = 0
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += (l[j][0] - l[i][0]) * (l[j][1] + l[i][1])
  return s / 2
}
function inside([px, py]: Pt, poly: Pt[]) {
  let r = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) r = !r
  }
  return r
}
function simplifyClosed(points: Pt[], eps: number): Pt[] {
  let far = 0, best = 0
  for (let i = 1; i < points.length; i++) {
    const d = (points[i][0] - points[0][0]) ** 2 + (points[i][1] - points[0][1]) ** 2
    if (d > best) { best = d; far = i }
  }
  const a = rdp(points.slice(0, far + 1), eps)
  const b = rdp([...points.slice(far), points[0]], eps)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}
function rdp(points: Pt[], eps: number): Pt[] {
  if (points.length < 3) return points
  const [x1, y1] = points[0], [x2, y2] = points[points.length - 1]
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1
  let index = 0, max = 0
  for (let i = 1; i < points.length - 1; i++) {
    const d = Math.abs(dy * points[i][0] - dx * points[i][1] + x2 * y1 - y2 * x1) / len
    if (d > max) { max = d; index = i }
  }
  if (max <= eps) return [points[0], points[points.length - 1]]
  const l = rdp(points.slice(0, index + 1), eps), r = rdp(points.slice(index), eps)
  return [...l.slice(0, -1), ...r]
}
