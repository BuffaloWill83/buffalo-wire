import { BULBS } from './art/bulbs'
import { brightParts, stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { clamp, lerp, num, surface } from './util'

// Christmas Lights: a photo of coloured bulbs on a brick wall. Every bulb's place is known, so each one can
// be dimmed on its own: a small map says how bright each part of the wall is, blended between nearby bulbs.

const LOOK = `
uniform float glow, amount; uniform vec2 fall;
vec3 look(vec2 s, vec2 p){
  float L = texture(level, p).r*1.25;
  vec3 c = texture(photo, p).rgb, b = texture(bloom, p).rgb;
  // A bulb that is off keeps a little of its colour, lit by the street
  vec3 off = c*vec3(.17,.17,.22)+lum(c)*vec3(.015,.018,.028);
  float snowy = smoothstep(.90,.935,p.y);
  c = mix(off, c*1.12, mix(L, .35+.65*L, snowy)) + b*L*glow;
  float a = snowing(s, fall, amount)+nearSnow(s, fall, amount);
  return c+a*(vec3(.34,.38,.48)+textureLod(bloom,p,2.).rgb*L*1.6);
}`

const W = 160
const H = 90
const NEAR = 6

export function lights(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  const [level, c] = surface(W, H)
  const px = c.createImageData(W, H)
  px.data.fill(255)
  // For every spot on the map: the nearest bulbs and how much each one counts
  const who = new Uint8Array(W * H * NEAR)
  const how = new Float32Array(W * H * NEAR)
  for (let i = 0; i < W * H; i++) {
    const x = ((i % W) + 0.5) / W
    const y = (Math.floor(i / W) + 0.5) / H
    const near = BULBS.map(([bx, by], k) => ({ k, d: ((bx - x) * 16) ** 2 + ((by - y) * 9) ** 2 })).sort((a, b) => a.d - b.d)
    const w = near.slice(0, NEAR).map((n) => 1 / (n.d + 0.004) ** 2)
    const sum = w.reduce((a, b) => a + b, 0)
    for (let j = 0; j < NEAR; j++) (who[i * NEAR + j] = near[j].k), (how[i * NEAR + j] = w[j] / sum)
  }
  const lit = new Float32Array(BULBS.length)
  const rows = Math.max(...BULBS.map((b) => b[2])) + 1
  let fx = 0
  let fy = 0

  return stage(canvas, first, {
    frag: LOOK,
    pictures: { ...pics, bloom: brightParts(pics.photo, 0.5, 9) },
    live: { level },
    each(t, dt, o, set) {
      const T = t * lerp(0.25, 2.6, num(o, 'speed'))
      const on = Math.max(1, Math.round(num(o, 'strings') * (rows - 1)) + 1)
      BULBS.forEach(([x, , row], i) => {
        const ph = (i * 2.399963) % (Math.PI * 2)
        let l = 1
        if (row >= on) l = 0
        else if (o.pattern === 'chase') l = (i + Math.floor(T * 2.4)) % 3 === 0 ? 1.1 : 0.06
        else if (o.pattern === 'breathe') l = 0.12 + 0.95 * (0.5 + 0.5 * Math.sin(T * 1.3 + row * 0.9))
        else if (o.pattern === 'waves') l = 0.06 + Math.pow(0.5 + 0.5 * Math.sin(T * 1.8 - x * 12 + row * 0.8), 2)
        else if (o.pattern !== 'steady') l = clamp(0.72 + 0.62 * Math.sin(T * 1.7 + ph * 5) * Math.sin(T * 0.9 + ph), 0.05, 1.15)
        // Filaments warm up and cool down, they don't snap
        lit[i] += (l - lit[i]) * Math.min(1, dt * 14)
      })
      for (let i = 0; i < W * H; i++) {
        let l = 0
        for (let j = i * NEAR; j < i * NEAR + NEAR; j++) l += lit[who[j]] * how[j]
        px.data[i * 4] = l * 204
      }
      c.putImageData(px, 0, 0)
      fx += dt * 0.012
      fy += dt * 0.085
      set('fall', fx, fy)
      set('amount', num(o, 'snow'))
      set('glow', lerp(0.05, 1.3, num(o, 'glow')))
    }
  })
}
