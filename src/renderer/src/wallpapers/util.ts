import type { Opts } from './types'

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

export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16)
  const y = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(lerp((x >> s) & 255, (y >> s) & 255, t))
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)
}

export const num = (o: Opts, k: string) => clamp(Number(o[k] ?? 50) / 100)

/** Scenes measure in units of a page 900 tall, so sizes don't depend on the window. */
export const VH = 900
