// Crisp 3D icons for the contact section: question mark, email, send, speech bubble (WEB-06.4: was a check mark).
// Each is a flat outline extruded into a thick tile with rounded (bevelled) edges, in the same
// coordinates as iconS / iconD in shaders.ts, so the raised detail on the front face lines up.

import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector2 } from 'three'

type P = [number, number]

/** Outline of a thick stroke along a polyline: round caps, mitred joins. */
function strokeShape(points: P[], w: number): Shape {
  const pts = points.map(([x, y]) => new Vector2(x, y))
  const n = pts.length
  const normals = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]!
    const b = pts[Math.min(n - 1, i + 1)]!
    const d = b.clone().sub(a).normalize()
    return new Vector2(-d.y, d.x)
  })
  const left: Vector2[] = []
  const right: Vector2[] = []
  for (let i = 0; i < n; i++) {
    let m = normals[i]!.clone()
    let len = w
    if (i > 0 && i < n - 1) {
      // Mitre: keep the stroke the same width through the corner.
      const prev = pts[i]!.clone().sub(pts[i - 1]!).normalize()
      const pn = new Vector2(-prev.y, prev.x)
      const cos = Math.max(0.35, m.dot(pn))
      len = w / cos
    }
    m = m.multiplyScalar(len)
    left.push(pts[i]!.clone().add(m))
    right.push(pts[i]!.clone().sub(m))
  }
  const cap = (c: Vector2, from: Vector2, out: Vector2[]) => {
    const a0 = Math.atan2(from.y - c.y, from.x - c.x)
    for (let k = 1; k < 12; k++) {
      const a = a0 - (Math.PI * k) / 12
      out.push(new Vector2(c.x + Math.cos(a) * w, c.y + Math.sin(a) * w))
    }
  }
  const outline: Vector2[] = [...left]
  cap(pts[n - 1]!, left[n - 1]!, outline)
  outline.push(...right.reverse())
  cap(pts[0]!, right[right.length - 1]!, outline)
  return new Shape(outline)
}

function roundedRect(hw: number, hh: number, r: number): Shape {
  const s = new Shape()
  s.moveTo(-hw + r, -hh)
  s.lineTo(hw - r, -hh)
  s.quadraticCurveTo(hw, -hh, hw, -hh + r)
  s.lineTo(hw, hh - r)
  s.quadraticCurveTo(hw, hh, hw - r, hh)
  s.lineTo(-hw + r, hh)
  s.quadraticCurveTo(-hw, hh, -hw, hh - r)
  s.lineTo(-hw, -hh + r)
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh)
  return s
}

function circle(cx: number, cy: number, r: number): Shape {
  const s = new Shape()
  s.absarc(cx, cy, r, 0, Math.PI * 2, false)
  return s
}

const BEVEL = 0.07 // bevel grows the outline by this much, so outlines are drawn this much smaller

function questionMark(): Shape[] {
  // Same geometry as sdQuestion (which is evaluated at p * 0.9, hence the 1/0.9 scale).
  const k = 1 / 0.9
  const c: P = [0, 0.34]
  const R = 0.34
  const pts: P[] = []
  for (let a = 170; a >= -70; a -= 6) {
    const r = (a * Math.PI) / 180
    pts.push([(c[0] + R * Math.cos(r)) * k, (c[1] + R * Math.sin(r)) * k])
  }
  pts.push([0.0 * k, -0.14 * k], [0.0 * k, -0.3 * k])
  return [strokeShape(pts, 0.15 * k - BEVEL), circle(0, -0.62 * k, 0.17 * k - BEVEL)]
}

function envelope(): Shape[] {
  return [roundedRect(0.95 - BEVEL, 0.66 - BEVEL, 0.12)]
}

// Sudo pass: a real folded paper plane (not a flat triangle): two wing panels meeting on a sharp centre crease in a V
// (dihedral), each wing folded once more so its facets catch light differently, a narrow keel under the crease, and a
// pointed nose. Built flat-shaded (non-indexed, one normal per facet), with a thin back face so it reads from any side.
// Nose along +x; BlobScene flies it at a dynamic 3/4 angle with a bob and a tilt.
function paperPlane(): BufferGeometry {
  const N = [1.05, 0.02, 0], T = [-0.9, 0.0, 0]                     // nose, tail end of the centre crease
  const WL = [-1.0, 0.44, 0.62], WR = [-1.0, 0.44, -0.62]            // wing tips (raised: a clear V dihedral)
  const FL = [-0.97, 0.12, 0.28], FR = [-0.97, 0.12, -0.28]          // the second fold on each wing (a valley)
  const K = [-0.9, -0.36, 0], KN = [0.32, -0.02, 0]                  // the keel under the crease
  const tris: number[][][] = [
    [N, FL, T], [N, WL, FL],         // left wing: inner panel, outer panel
    [N, T, FR], [N, FR, WR],         // right wing
    [KN, T, K],                      // keel (left face)
  ]
  const thick = 0.018
  const pos: number[] = []
  for (const t of tris) {
    const [a, b, c] = t as [number[], number[], number[]]
    // facet normal (for the back face offset)
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1
    const o = n.map((q) => (q / l) * thick)
    pos.push(...a, ...b, ...c)
    pos.push(...[a, c, b].flatMap((q) => [q[0]! - o[0]!, q[1]! - o[1]!, q[2]! - o[2]!]))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

function bubble(): Shape[] {
  // One outline (rounded box with its tail drawn into the path, so no faces overlap); same as sdBubble in shaders.ts.
  const hw = 0.92 - BEVEL, hh = 0.6 - BEVEL, r = 0.3, cy = 0.12, by = cy - hh, ty = cy + hh
  const s = new Shape()
  s.moveTo(-hw + r, by)
  s.lineTo(-0.5, by)
  s.lineTo(-0.66 + BEVEL * 0.4, -0.84 + BEVEL)
  s.lineTo(-0.18, by)
  s.lineTo(hw - r, by)
  s.quadraticCurveTo(hw, by, hw, by + r)
  s.lineTo(hw, ty - r)
  s.quadraticCurveTo(hw, ty, hw - r, ty)
  s.lineTo(-hw + r, ty)
  s.quadraticCurveTo(-hw, ty, -hw, ty - r)
  s.lineTo(-hw, by + r)
  s.quadraticCurveTo(-hw, by, -hw + r, by)
  return [s]
}

const DEPTH = 0.42

/** The four icon geometries, in the order the shader uses: question, email, send (the paper plane), speech bubble. */
export function buildIconGeometries(): BufferGeometry[] {
  return [questionMark(), envelope(), null, bubble()].map((shapes) => {
    if (!shapes) return paperPlane()
    const g = new ExtrudeGeometry(shapes, {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: BEVEL,
      bevelSegments: 6,
      curveSegments: 24,
    })
    g.translate(0, 0, -DEPTH / 2)
    return g
  })
}
