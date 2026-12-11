// FSudoLab — Beyond Dimensions, WEB-09: zero-freeze 2D-canvas frame player for the Blender-rendered intro.
//
// Key anti-freeze design:
//   - Compact progressive bundles: 76 frames desktop (~2.7 MB, 4 chunks) / 51 frames mobile (~0.96 MB, 3 chunks).
//   - Full-set decoded cache (zero LRU eviction): every frame is pre-decoded gently 1 at a time in idle slices
//     at display-matched resolution (960x540 desktop / 405x720 mobile) and paused while actively scrolling,
//     so scrolling hits already-decoded ImageBitmaps with 0 decode stalls.
//   - Smooth 2-frame crossfade when neighbouring bitmaps are ready, plus dirty-checked rendering (0% work when idle).
//   - Lightweight offscreen 2D Awakening veil (< 0.2 ms/frame). Reduced motion loads only 1 still (~40 KB).

import type { DimensionScene, DimensionTier } from './dimension-scene'

type PackRow = { f: number; u: number; j: number; p: number; c: number; o: number; l: number }
type PackChunk = { file: string; bytes: number; count: number }
type Ev = { id: string; dir: 1 | -1; j: number; frame: number; pan: number; i: number }
type PackManifest = {
  version: number
  set: string
  width: number
  height: number
  frames: number
  still: string
  chunks: PackChunk[]
  rows: PackRow[]
  events: Ev[]
}

/** Bump when frames or bundles are rebuilt. */
export const FRAMES_VERSION = 3

export type FramePlayerOptions = { tier: DimensionTier; forceDpr?: number; reduced?: boolean; set?: 'desktop' | 'mobile' }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export async function createFramePlayer(canvas: HTMLCanvasElement, opts: FramePlayerOptions): Promise<DimensionScene> {
  const portrait = typeof window !== 'undefined' && (window.innerWidth / Math.max(1, window.innerHeight) < 1 || window.innerWidth < 768)
  const set = opts.set ?? (portrait ? 'mobile' : 'desktop')
  const base = `/intro/${set}/`
  const abort = new AbortController()

  const res = await fetch(`${base}pack.json?v=${FRAMES_VERSION}`, { signal: abort.signal })
  if (!res.ok) throw new Error(`intro pack ${res.status}`)
  const man = (await res.json()) as PackManifest
  const rows = man.rows
  const N = rows.length
  const J = rows.map((r) => r.j)

  const ctx = canvas.getContext('2d', { alpha: true })
  if (!ctx) throw new Error('no 2D canvas')

  // Decode target dimensions: slightly scaled down to cut decode time & RAM by ~55% while staying sharp.
  const decW = set === 'mobile' ? Math.min(man.width, 405) : Math.min(man.width, 960)
  const decH = Math.round((decW / man.width) * man.height)
  const bmOpts: ImageBitmapOptions = {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    imageOrientation: 'none',
    resizeWidth: decW,
    resizeHeight: decH,
    resizeQuality: 'medium',
  }

  // Tiny offscreen canvas for the soft Awakening veil (< 0.2 ms/frame).
  const veilCanvas = document.createElement('canvas')
  veilCanvas.width = 256
  veilCanvas.height = 144
  const vctx = veilCanvas.getContext('2d', { alpha: true })

  // ── Chunk storage & full-set ImageBitmap cache (no eviction churn) ──
  const chunks: (Uint8Array | null)[] = new Array(man.chunks.length).fill(null)
  const bitmaps: (ImageBitmap | null)[] = new Array(N).fill(null)
  let decodedCount = 0
  let totalBytesLoaded = 0
  let chunksLoaded = 0
  let disposed = false
  let decodingNow = false
  let lastScrollAt = 0
  let idleTimer = 0
  let wantRedraw: (() => void) | null = null

  const decodeOne = async (i: number): Promise<boolean> => {
    if (disposed || bitmaps[i] || decodingNow) return false
    const row = rows[i]
    if (!row) return false
    const buf = chunks[row.c]
    if (!buf) return false
    decodingNow = true
    try {
      const blob = new Blob([buf.subarray(row.o, row.o + row.l)], { type: 'image/webp' })
      const bm = await createImageBitmap(blob, bmOpts)
      if (disposed) { bm.close(); return false }
      bitmaps[i] = bm
      decodedCount++
      return true
    } catch {
      return false
    } finally {
      decodingNow = false
    }
  }

  // Gentle 1-at-a-time background pre-decoder: decodes chunk 0 first (coarse pass across whole journey),
  // then fills in remaining frames during idle slices — yields between frames and pauses while scrolling.
  const predecodeOrder: number[] = []
  for (let c = 0; c < man.chunks.length; c++) {
    for (let i = 0; i < N; i++) {
      if (rows[i]!.c === c) predecodeOrder.push(i)
    }
  }
  let preIdx = 0
  let priorityIdx = -1

  const schedulePredecode = () => {
    if (disposed || opts.reduced || idleTimer) return
    if (decodedCount >= N && priorityIdx < 0) return
    const delay = performance.now() - lastScrollAt < 140 ? 90 : 12
    idleTimer = window.setTimeout(async () => {
      idleTimer = 0
      if (disposed) return
      // If a specific frame is urgently needed by current scroll position, decode it first
      let target = -1
      if (priorityIdx >= 0 && !bitmaps[priorityIdx] && chunks[rows[priorityIdx]!.c]) {
        target = priorityIdx
        priorityIdx = -1
      } else if (performance.now() - lastScrollAt >= 120) {
        // Otherwise pick the next available frame in chunk order
        while (preIdx < predecodeOrder.length) {
          const cand = predecodeOrder[preIdx]!
          if (bitmaps[cand]) { preIdx++; continue }
          if (chunks[rows[cand]!.c]) { target = cand; preIdx++; break }
          break // wait for next chunk to finish downloading
        }
      }
      if (target >= 0) {
        const ok = await decodeOne(target)
        if (ok && target === lastNeededIdx) wantRedraw?.()
      }
      if (!disposed && decodedCount < N) schedulePredecode()
    }, delay)
  }

  const fetchChunk = async (cIdx: number) => {
    if (chunks[cIdx] || disposed) return
    const meta = man.chunks[cIdx]
    if (!meta) return
    const r = await fetch(`${base}${meta.file}?v=${FRAMES_VERSION}`, { signal: abort.signal })
    if (!r.ok) throw new Error(`chunk ${cIdx} ${r.status}`)
    const ab = await r.arrayBuffer()
    if (disposed) return
    chunks[cIdx] = new Uint8Array(ab)
    totalBytesLoaded += ab.byteLength
    chunksLoaded++
    schedulePredecode()
  }

  const nearestRow = (j: number) => {
    let k = 0
    while (k < N - 1 && J[k + 1]! <= j) k++
    return j - J[k]! > J[Math.min(N - 1, k + 1)]! - j ? Math.min(N - 1, k + 1) : k
  }
  const stillIdx = nearestRow(0.62)

  if (opts.reduced) {
    const r = await fetch(`${base}${man.still}?v=${FRAMES_VERSION}`, { signal: abort.signal })
    if (!r.ok) throw new Error(`still ${r.status}`)
    const blob = await r.blob()
    totalBytesLoaded = blob.size
    const bm = await createImageBitmap(blob, bmOpts)
    if (disposed) { bm.close(); throw new Error('disposed') }
    bitmaps[stillIdx] = bm
    decodedCount = 1
  } else {
    // Fetch chunk 0 (coarse pass) and decode frame 0 immediately for instant first paint.
    await fetchChunk(0)
    await decodeOne(0)
    schedulePredecode()
    // Stream remaining 2-3 chunks sequentially/lightly in the background.
    void (async () => {
      for (let c = 1; c < man.chunks.length && !disposed; c++) {
        try { await fetchChunk(c) } catch { if (abort.signal.aborted) return }
      }
    })()
  }

  // ── Viewport & state ──
  const maxDpr = opts.forceDpr ?? 1
  let dpr = opts.forceDpr ?? Math.min(window.devicePixelRatio || 1, maxDpr)
  let cssW = 1, cssH = 1
  let W = 1, H = 1
  let lastFrameIdx = -1
  let lastNeededIdx = 0
  let lastEvJ = -1
  let dirty = true
  let lastDrawSig = ''
  const events: { id: string; dir: 1 | -1; pan?: number; i?: number }[] = []
  const imCol = [88, 53, 125]
  let lastArgs: [number, number, number, number] = [0, 0, 1, 0]

  const frameAt = (j: number) => {
    if (j <= J[0]!) return 0
    if (j >= J[N - 1]!) return N - 1
    let lo = 0, hi = N - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (J[m]! <= j) lo = m; else hi = m }
    return lo + (j - J[lo]!) / Math.max(1e-9, J[hi]! - J[lo]!)
  }

  const pickDecoded = (i: number) => {
    if (bitmaps[i]) return i
    if (chunks[rows[i]!.c]) {
      priorityIdx = i
      schedulePredecode()
    }
    for (let d = 1; d < N; d++) {
      if (i - d >= 0 && bitmaps[i - d]) return i - d
      if (i + d < N && bitmaps[i + d]) return i + d
    }
    return -1
  }

  const drawCover = (bm: ImageBitmap, alpha = 1) => {
    const fa = bm.width / bm.height
    const ca = W / H
    let sx = 0, sy = 0, sw = bm.width, sh = bm.height
    if (ca > fa) {
      sh = bm.width / ca
      sy = (bm.height - sh) * 0.5
    } else {
      sw = bm.height * ca
      sx = (bm.width - sw) * 0.5
    }
    if (alpha < 0.999) ctx.globalAlpha = alpha
    ctx.drawImage(bm, sx, sy, sw, sh, 0, 0, W, H)
    if (alpha < 0.999) ctx.globalAlpha = 1
  }

  const drawVeil = (grow: number, open: number, veilFade: number, beat: number, t: number) => {
    if (!vctx) return
    const vw = veilCanvas.width
    const vh = veilCanvas.height
    const cx = vw * 0.5
    const cy = vh * 0.5
    const cover = Math.hypot(cx, cy) * 1.18

    vctx.globalCompositeOperation = 'source-over'
    vctx.clearRect(0, 0, vw, vh)

    vctx.fillStyle = `rgba(2, 1, 4, ${veilFade.toFixed(3)})`
    vctx.fillRect(0, 0, vw, vh)

    const b = beat * (1 - grow)
    if (b > 0.005 || grow < 0.2) {
      const glowR = Math.min(vw, vh) * (0.28 + 0.14 * b)
      const g = vctx.createRadialGradient(cx, cy, 0, cx, cy, glowR)
      const a0 = Math.min(1, (0.14 + 0.42 * b) * veilFade)
      g.addColorStop(0, `rgba(120, 56, 224, ${a0.toFixed(3)})`)
      g.addColorStop(0.5, `rgba(74, 30, 168, ${(a0 * 0.4).toFixed(3)})`)
      g.addColorStop(1, 'rgba(20, 8, 46, 0)')
      vctx.fillStyle = g
      vctx.fillRect(0, 0, vw, vh)
    }

    if (grow > 0.005) {
      const wobble = 1 + 0.04 * Math.sin(t * 1.7) * (1 - 0.6 * grow)
      const orbR = Math.max(1, grow * cover * wobble)
      const og = vctx.createRadialGradient(cx, cy, 0, cx, cy, orbR)
      const oa = Math.min(1, smooth(0, 0.06, grow) * veilFade)
      og.addColorStop(0, `rgba(75, 42, 115, ${oa.toFixed(3)})`)
      og.addColorStop(0.55, `rgba(53, 32, 95, ${oa.toFixed(3)})`)
      og.addColorStop(0.92, `rgba(31, 22, 65, ${(oa * 0.92).toFixed(3)})`)
      og.addColorStop(1, 'rgba(31, 22, 65, 0)')
      vctx.fillStyle = og
      vctx.beginPath()
      vctx.arc(cx, cy, orbR, 0, Math.PI * 2)
      vctx.fill()
    }

    if (open > 0.005) {
      const holeR = Math.max(1, open * cover * 1.15)
      vctx.globalCompositeOperation = 'destination-out'
      const hg = vctx.createRadialGradient(cx, cy, Math.max(0, holeR * 0.72), cx, cy, holeR)
      hg.addColorStop(0, 'rgba(0, 0, 0, 1)')
      hg.addColorStop(1, 'rgba(0, 0, 0, 0)')
      vctx.fillStyle = hg
      vctx.beginPath()
      vctx.arc(cx, cy, holeR, 0, Math.PI * 2)
      vctx.fill()

      const rimAlpha = smooth(0, 0.08, open) * (1 - smooth(0.85, 1, open)) * 0.55 * veilFade
      if (rimAlpha > 0.005) {
        vctx.globalCompositeOperation = 'lighter'
        const rg = vctx.createRadialGradient(cx, cy, Math.max(0, holeR * 0.78), cx, cy, holeR * 1.08)
        rg.addColorStop(0, 'rgba(181, 153, 245, 0)')
        rg.addColorStop(0.55, `rgba(181, 153, 245, ${rimAlpha.toFixed(3)})`)
        rg.addColorStop(1, 'rgba(181, 153, 245, 0)')
        vctx.fillStyle = rg
        vctx.beginPath()
        vctx.arc(cx, cy, holeR * 1.08, 0, Math.PI * 2)
        vctx.fill()
      }
    }

    ctx.drawImage(veilCanvas, 0, 0, W, H)
  }

  const draw = (j: number, t: number, aw: number, beat: number) => {
    if (j !== lastArgs[0] || aw !== lastArgs[2]) lastScrollAt = performance.now()
    lastArgs = [j, t, aw, beat]

    const u = aw * 2.4
    const grow = smooth(0.06, 0.92, u)
    const open = smooth(1.0, 2.15, u)
    const veilFade = 1 - smooth(2.05, 2.35, u)
    const drawWorld = u > 0.96

    const fExact = opts.reduced ? stillIdx : frameAt(j)
    const i0 = Math.floor(fExact)
    const mix = fExact - i0
    lastNeededIdx = Math.round(fExact)

    const a = drawWorld ? pickDecoded(i0) : -1
    const b = drawWorld && mix > 0.04 && i0 + 1 < N && bitmaps[i0 + 1] ? i0 + 1 : -1
    const useMix = a === i0 && b === i0 + 1 ? mix : 0

    const matte = smooth(0.86, 0.9, j)
    const veilOn = veilFade >= 0.002

    const sig = veilOn
      ? `v:${a}:${useMix.toFixed(2)}:${grow.toFixed(3)}:${open.toFixed(3)}:${veilFade.toFixed(3)}:${beat.toFixed(2)}:${W}x${H}`
      : `w:${a}:${b}:${useMix.toFixed(2)}:${matte.toFixed(2)}:${W}x${H}`

    if (dirty || sig !== lastDrawSig) {
      dirty = false
      lastDrawSig = sig
      lastFrameIdx = a

      ctx.clearRect(0, 0, W, H)
      if (drawWorld && a >= 0) {
        const bmA = bitmaps[a]
        if (bmA) drawCover(bmA, 1)
        if (useMix > 0.04 && b >= 0) {
          const bmB = bitmaps[b]
          if (bmB) drawCover(bmB, useMix)
        }
        if (matte > 0.005) {
          ctx.fillStyle = `rgba(${imCol[0]}, ${imCol[1]}, ${imCol[2]}, ${(matte * 0.45).toFixed(3)})`
          ctx.fillRect(0, 0, W, H)
        }
      }
      if (veilOn) {
        drawVeil(grow, open, veilFade, beat, t)
      }
    }

    // Sound events (lamps, shards) crossed since the last call
    if (lastEvJ < 0) lastEvJ = j
    if (j !== lastEvJ) {
      const fwd = j > lastEvJ
      for (const e of man.events) {
        if (fwd && e.dir === 1 && e.j > lastEvJ && e.j <= j) events.push({ id: e.id, dir: 1, pan: e.pan, i: e.i })
        else if (!fwd && e.dir === -1 && e.j < lastEvJ && e.j >= j) events.push({ id: e.id, dir: -1, pan: e.pan, i: e.i })
      }
      lastEvJ = j
    }
  }

  let redrawQueued = false
  wantRedraw = () => {
    if (redrawQueued || disposed) return
    redrawQueued = true
    requestAnimationFrame(() => {
      redrawQueued = false
      if (!disposed) {
        dirty = true
        draw(lastArgs[0], lastArgs[1], lastArgs[2], lastArgs[3])
      }
    })
  }

  const applySize = () => {
    const texel = Math.min(decW / Math.max(1, cssW), decH / Math.max(1, cssH))
    const s = Math.max(0.5, Math.min(dpr, texel))
    const nW = Math.max(1, Math.round(cssW * s))
    const nH = Math.max(1, Math.round(cssH * s))
    if (Math.abs(nW - W) < 2 && Math.abs(nH - H) < H * 0.15) return
    W = nW
    H = nH
    canvas.width = W
    canvas.height = H
    const aspect = W / Math.max(1, H)
    veilCanvas.width = aspect >= 1 ? 256 : 144
    veilCanvas.height = Math.max(64, Math.round(veilCanvas.width / aspect))
    dirty = true
  }

  const player: DimensionScene = {
    get dpr() { return dpr },
    render(j, t, aw = 1, beat = 0) { draw(j, t, aw, beat) },
    resize(w, h) {
      cssW = w
      cssH = h
      applySize()
    },
    setDpr(next) {
      const clamped = Math.max(0.6, Math.min(next, maxDpr))
      if (Math.abs(clamped - dpr) < 0.05) return
      dpr = clamped
      applySize()
    },
    drainEvents() { return events.splice(0, events.length) },
    setImmerseColor(r, g, b) {
      imCol[0] = Math.round(r * 255)
      imCol[1] = Math.round(g * 255)
      imCol[2] = Math.round(b * 255)
    },
    dispose() {
      disposed = true
      abort.abort()
      window.clearTimeout(idleTimer)
      for (let i = 0; i < N; i++) { bitmaps[i]?.close(); bitmaps[i] = null }
      chunks.fill(null)
      veilCanvas.width = 0
      veilCanvas.height = 0
    },
  }

  ;(window as Window & { __fsFrames?: unknown }).__fsFrames = {
    set,
    frames: N,
    chunks: man.chunks.length,
    chunksLoaded: () => chunksLoaded,
    decoded: () => decodedCount,
    bytes: () => totalBytesLoaded,
    shown: () => lastFrameIdx,
  }

  return player
}
