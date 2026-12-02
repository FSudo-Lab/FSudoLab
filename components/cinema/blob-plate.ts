// The signature FSudoLab blob, exactly as shipped on the current site: the same 120 WebP
// frames (public/FSudoLabBackground), the same 30 fps ping-pong order. Only the drawing
// surface changes, from a React-state <img> swap to a canvas, so it costs no re-renders.

const FRAME_COUNT = 120
const FRAME_MS = 1000 / 30

export const frameUrl = (frame: number) => {
  const timestamp = ((frame - 1) / 30).toFixed(2)
  return `/FSudoLabBackground/frame_${String(frame).padStart(4, '0')}_${timestamp}s.webp`
}

const FRAME_ASPECT = 16 / 9
/** Where the 16:9 plate sits in a viewport (CSS px). Landscape: cover, centred.
 *  Portrait: 1.7x the width, anchored top-left, so the blob's whole silhouette reads. */
export function plateRect(viewW: number, viewH: number) {
  const va = viewW / viewH
  if (va < 0.9) {
    const dw = viewW * 1.7
    return { dx: 0, dy: 0, dw, dh: dw / FRAME_ASPECT, portrait: true }
  }
  if (va > FRAME_ASPECT) {
    const dh = viewW / FRAME_ASPECT
    return { dx: 0, dy: (viewH - dh) / 2, dw: viewW, dh, portrait: false }
  }
  const dw = viewH * FRAME_ASPECT
  return { dx: (viewW - dw) / 2, dy: 0, dw, dh: viewH, portrait: false }
}

export type BlobPlate = {
  /** advance the ping-pong clock and redraw if the frame changed */
  tick: (now: number) => void
  resize: (width: number, height: number) => void
  setAnimated: (on: boolean) => void
  dispose: () => void
}

export function createBlobPlate(canvas: HTMLCanvasElement, opts: { animated: boolean; onPlateColor?: (css: string) => void }): BlobPlate {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const frames: HTMLImageElement[] = []
  let loaded = 0
  let allLoaded = false
  let current = 1
  let direction = 1
  let last = 0
  let dirty = true
  let animated = opts.animated
  let disposed = false
  let cssW = 1
  let cssH = 1
  let plateColor = 'rgb(241 240 237)'
  let plateClear = 'rgb(241 240 237 / 0)'

  // The off-white the blob was rendered on, sampled from the frame's own bottom-right edge.
  const samplePlate = (img: HTMLImageElement) => {
    const c = document.createElement('canvas')
    c.width = 64; c.height = 36
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(img, 0, 0, 64, 36)
    const d = x.getImageData(40, 34, 22, 2).data
    let r = 0, g = 0, b = 0
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] }
    const n = d.length / 4
    const rgb = `${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)}`
    plateColor = `rgb(${rgb})`
    plateClear = `rgb(${rgb} / 0)`
    opts.onPlateColor?.(plateColor)
  }

  const load = (index: number) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (disposed) return
      loaded++
      if (index === 0) { dirty = true; samplePlate(img) }
      if (loaded === FRAME_COUNT) allLoaded = true
    }
    // a missing frame must not stop the loop forever; draw() skips frames that failed
    img.onerror = () => { if (!disposed && ++loaded === FRAME_COUNT) allLoaded = true }
    img.src = frameUrl(index + 1)
    frames[index] = img
  }
  // first frame first, then the rest (reduced motion only ever shows frame 1)
  load(0)
  if (opts.animated) for (let i = 1; i < FRAME_COUNT; i++) load(i)

  const draw = () => {
    const img = frames[current - 1]
    if (!img || !img.complete || !img.naturalWidth) return false
    const k = canvas.width / cssW
    const r = plateRect(cssW, cssH)
    const dx = r.dx * k, dy = r.dy * k, dw = r.dw * k, dh = r.dh * k
    if (r.portrait) {
      ctx.fillStyle = plateColor
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, dx, dy, dw, dh)
    if (r.portrait) {
      // soften the frame's lower edge into the sampled plate colour
      const g = ctx.createLinearGradient(0, dy + dh * 0.8, 0, dy + dh)
      g.addColorStop(0, plateClear)
      g.addColorStop(1, plateColor)
      ctx.fillStyle = g
      ctx.fillRect(0, dy + dh * 0.8, canvas.width, dh * 0.2 + 1)
    }
    return true
  }

  return {
    tick(now) {
      if (animated && allLoaded && now - last >= FRAME_MS) {
        last = now
        if (current === FRAME_COUNT) direction = -1
        if (current === 1) direction = 1
        current += direction
        dirty = true
      }
      if (dirty && draw()) dirty = false
    },
    resize(width, height) {
      cssW = Math.max(1, width)
      cssH = Math.max(1, height)
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
      dirty = true
    },
    setAnimated(on) { animated = on },
    dispose() {
      disposed = true
      frames.forEach((f) => { f.onload = null; f.onerror = null })
    },
  }
}
