import type { Opts, Scene } from './types'

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Small seeded random generator, so a scene is painted the same way every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type C2 = CanvasRenderingContext2D

export function surface(w: number, h: number): [HTMLCanvasElement, C2] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return [c, c.getContext('2d')!]
}

/** "#rrggbb" plus alpha. */
export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16)
  const y = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(lerp((x >> s) & 255, (y >> s) & 255, t))
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)
}

export function vertical(c: C2, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1)
  for (const [at, col] of stops) g.addColorStop(at, col)
  return g
}

/** A soft round glow, drawn once and stamped many times. */
export function glowSprite(hex: string, size = 128, core = 0): HTMLCanvasElement {
  const [cv, c] = surface(size, size)
  const r = size / 2
  const g = c.createRadialGradient(r, r, 0, r, r, r)
  if (core) g.addColorStop(0, `rgba(255,255,255,${core})`)
  g.addColorStop(core ? 0.12 : 0, rgba(hex, 0.9))
  g.addColorStop(0.3, rgba(hex, 0.34))
  g.addColorStop(0.6, rgba(hex, 0.09))
  g.addColorStop(1, rgba(hex, 0))
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  return cv
}

export function stamp(c: C2, sprite: CanvasImageSource, x: number, y: number, size: number, alpha = 1): void {
  c.globalAlpha = alpha
  c.drawImage(sprite, x - size / 2, y - size / 2, size, size)
}

export const num = (o: Opts, k: string) => clamp(Number(o[k] ?? 50) / 100)

/**
 * Scenes painted in 2D share a page that is always 900 units tall and as wide as the window needs,
 * so nothing is ever cropped or stretched. `paint` runs on resize, `draw` every frame.
 */
export interface Painter {
  paint(vw: number, layer: (fn: (c: C2) => void, scale?: number) => HTMLCanvasElement): void
  draw(c: C2, t: number, dt: number, o: Opts): void
  pointer?(x: number, y: number): void
  dispose?(): void
}

export const VH = 900

export function scene2d(canvas: HTMLCanvasElement, first: Opts, p: Painter): Scene {
  const c = canvas.getContext('2d', { alpha: false })!
  let o = first
  let k = 1
  return {
    resize(w, h) {
      canvas.width = w
      canvas.height = h
      k = h / VH
      const vw = w / k
      p.paint(vw, (fn, scale = 1) => {
        const [cv, lc] = surface(w * scale, h * scale)
        lc.setTransform(k * scale, 0, 0, k * scale, 0, 0)
        fn(lc)
        return cv
      })
    },
    set: (n) => void (o = n),
    frame(t, dt) {
      c.setTransform(k, 0, 0, k, 0, 0)
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
      p.draw(c, t, dt, o)
    },
    pointer: p.pointer && ((x, y) => p.pointer!(x, y)),
    dispose: () => p.dispose?.()
  }
}

/** Falling snow in three depths. Shared by the winter scenes. */
export function snowfall(seed = 7, max = 420) {
  const r = rng(seed)
  const flakes = Array.from({ length: max }, () => {
    const z = r()
    return { x: r(), y: r(), z, s: 1.4 + z * z * 6.5, v: 26 + z * 74, p: r() * TAU, w: 0.4 + r() * 0.9 }
  })
  const sprite = (() => {
    const [cv, c] = surface(32, 32)
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.45, 'rgba(244,248,255,0.75)')
    g.addColorStop(1, 'rgba(235,243,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
    return cv
  })()
  return (c: C2, vw: number, t: number, dt: number, amount: number, wind: number, alpha = 0.9, far = 0, near = 1) => {
    const n = Math.round(max * amount)
    for (let i = 0; i < n; i++) {
      const f = flakes[i]
      if (f.z < far || f.z > near) continue
      f.y += (f.v * dt) / VH
      f.x += ((wind * (60 + f.z * 150) + Math.sin(t * f.w + f.p) * 14) * dt) / vw
      if (f.y > 1.02) (f.y = -0.02), (f.x = r())
      if (f.x > 1.02) f.x -= 1.04
      else if (f.x < -0.02) f.x += 1.04
      stamp(c, sprite, f.x * vw, f.y * VH, f.s * 2, alpha * (0.35 + f.z * 0.6))
    }
    c.globalAlpha = 1
  }
}
