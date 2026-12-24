import type { Opts, Scene } from './types'
import { clamp, glowSprite, lerp, mix, num, rgba, rng, scene2d, stamp, surface, TAU, vertical, VH, type C2 } from './util'

// Firework Night: shells over a town by the water. Sparks leave trails on their own see-through sheet,
// which fades a little every frame; the lake shows the same sheet upside down.

const PAIRS: [string, string][] = [['#ffcf6b', '#ff8a2a'], ['#ff5d8f', '#ffc2d6'], ['#5cc8ff', '#c8efff'], ['#8dff9e', '#fff3a6'], ['#c58bff', '#ff8ad8'], ['#ff5a47', '#ffd36b'], ['#ffe9b8', '#9fc4ff'], ['#ffb03a', '#ffe08a'], ['#3fe0c5', '#b9fff0']]
type Kind = 'peony' | 'willow' | 'ring' | 'palm' | 'crackle' | 'double'
const KINDS: Kind[] = ['peony', 'willow', 'ring', 'palm', 'crackle', 'double', 'peony', 'willow']

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; w: number; drag: number; grav: number; crackle: boolean }
interface Shell { x: number; y: number; vy: number; vx: number; top: number; kind: Kind; pair: [string, string]; size: number }

const SHORE = 690

export function fireworks(canvas: HTMLCanvasElement, first: Opts): Scene {
  let vw = 1600
  let sky!: HTMLCanvasElement
  let land!: HTMLCanvasElement
  let sheet!: HTMLCanvasElement
  let s!: C2
  let sparks: Spark[] = []
  let shells: Shell[] = []
  let flashes: { x: number; y: number; col: string; a: number; r: number }[] = []
  let smoke: { x: number; y: number; a: number; r: number }[] = []
  let next = 0.2
  let unfaded = 0
  let odd = false
  const R = Math.random
  const halos = new Map(PAIRS.flat().map((c) => [c, glowSprite(c, 128)]))
  const smokeS = glowSprite('#8f9ab8', 128)

  const burst = (h: Shell) => {
    const [a, b] = h.pair
    const n = Math.round({ peony: 140, willow: 110, ring: 72, palm: 30, crackle: 100, double: 150 }[h.kind] * lerp(0.7, 1.25, h.size))
    const power = lerp(260, 560, h.size) * (h.kind === 'willow' ? 0.8 : 1)
    const tilt = R() * TAU
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + R() * 0.12
      let v = power * (h.kind === 'ring' ? 0.82 : h.kind === 'palm' ? 0.75 + R() * 0.25 : Math.sqrt(R()) * 0.96 + 0.05)
      let vx = Math.cos(ang) * v
      let vy = Math.sin(ang) * v
      if (h.kind === 'ring') (vy *= 0.42), ([vx, vy] = [vx * Math.cos(tilt) - vy * Math.sin(tilt), vx * Math.sin(tilt) + vy * Math.cos(tilt)])
      const inner = h.kind === 'double' && i % 2 === 0
      if (inner) (v *= 0.5), (vx *= 0.45), (vy *= 0.45)
      const life = { peony: 1.7, willow: 3.1, ring: 1.6, palm: 2.3, crackle: 1.9, double: 1.8 }[h.kind] * (0.75 + R() * 0.4)
      sparks.push({ x: h.x, y: h.y, vx, vy, life, max: life, col: inner || (h.kind === 'peony' && i % 5 === 0) ? b : a, w: h.kind === 'palm' ? 5 : h.kind === 'willow' ? 2.4 : 3, drag: h.kind === 'willow' ? 1.5 : 1.25, grav: h.kind === 'willow' ? 62 : h.kind === 'palm' ? 88 : 48, crackle: h.kind === 'crackle' })
    }
    flashes.push({ x: h.x, y: h.y, col: a, a: 1, r: lerp(520, 900, h.size) })
    for (let i = 0; i < 4; i++) smoke.push({ x: h.x + (R() - 0.5) * 120, y: h.y + (R() - 0.5) * 100, a: 0.13, r: 150 + R() * 120 })
  }

  return scene2d(canvas, first, {
    paint(w, layer) {
      vw = w
      const r = rng(31)
      sky = layer((c) => {
        c.fillStyle = vertical(c, 0, SHORE, [[0, '#04060f'], [0.55, '#0a1026'], [0.86, '#1b1d3c'], [1, '#34294a']])
        c.fillRect(0, 0, w, VH)
        for (let i = 0; i < 260; i++) {
          c.fillStyle = `rgba(214,224,255,${0.1 + r() * r() * 0.8})`
          const z = 0.7 + r() * 1.3
          c.fillRect(r() * w, r() * SHORE * 0.8, z, z)
        }
      })
      land = layer((c) => {
        const hill = (y: number, amp: number, col: string, seed: number) => {
          c.fillStyle = col
          c.beginPath()
          c.moveTo(0, SHORE)
          for (let x = 0; x <= w + 10; x += 10) c.lineTo(x, y - Math.abs(Math.sin(x * 0.0021 + seed)) * amp - Math.sin(x * 0.0093 + seed) * amp * 0.14)
          c.lineTo(w + 10, SHORE)
          c.fill()
        }
        hill(664, 96, '#10142b', 2)
        hill(676, 46, '#0b0e20', 5)
        // The town along the shore
        let x = w * 0.08
        while (x < w * 0.95) {
          const bw = 18 + r() * 40
          const bh = 14 + r() * 46 * (0.5 + Math.sin((x / w) * Math.PI))
          c.fillStyle = '#080a17'
          c.fillRect(x, SHORE - bh, bw, bh)
          if (r() < 0.55) {
            c.beginPath()
            c.moveTo(x - 3, SHORE - bh)
            c.lineTo(x + bw / 2, SHORE - bh - 13)
            c.lineTo(x + bw + 3, SHORE - bh)
            c.fill()
          }
          for (let yy = SHORE - bh + 5; yy < SHORE - 6; yy += 9) for (let xx = x + 4; xx < x + bw - 5; xx += 8) if (r() < 0.42) (c.fillStyle = rgba(r() < 0.8 ? '#ffc777' : '#bcd6ff', 0.5 + r() * 0.5)), c.fillRect(xx, yy, 3, 4)
          x += bw + r() * 12
        }
        // Church tower
        const cx = w * 0.62
        c.fillStyle = '#080a17'
        c.fillRect(cx, SHORE - 92, 20, 92)
        c.beginPath()
        c.moveTo(cx - 3, SHORE - 92)
        c.lineTo(cx + 10, SHORE - 146)
        c.lineTo(cx + 23, SHORE - 92)
        c.fill()
      })
      ;[sheet, s] = surface(Math.round(w * 0.8), Math.round(SHORE * 0.8))
      s.scale(sheet.width / w, sheet.height / SHORE)
      s.lineCap = 'round'
    },
    draw(c, t, dt, o) {
      const often = num(o, 'often')
      const size = num(o, 'size')
      const speed = lerp(0.45, 1.5, num(o, 'speed'))
      dt *= speed
      next -= dt
      if (next <= 0 && often > 0) {
        next = lerp(4, 0.18, Math.sqrt(often)) * (0.4 + R() * 1.1)
        const vyTop = lerp(110, 330, R())
        const launch = SHORE - 6
        shells.push({ x: vw * (0.12 + R() * 0.76), y: launch, vx: (R() - 0.5) * 50, vy: -Math.sqrt(2 * 235 * (launch - vyTop)), top: vyTop, kind: KINDS[Math.floor(R() * KINDS.length)], pair: PAIRS[Math.floor(R() * PAIRS.length)], size: clamp(size * (0.65 + R() * 0.6)) })
      }
      // Fade the old trails, then add this frame's
      // (in every second frame: bigger steps leave no faint ghosts behind in 8-bit colour)
      unfaded += dt
      s.globalAlpha = 1
      if ((odd = !odd)) {
        s.globalCompositeOperation = 'destination-out'
        s.fillStyle = `rgba(0,0,0,${1 - Math.exp(-unfaded * lerp(8, 1.7, num(o, 'trails')))})`
        s.fillRect(0, 0, vw, SHORE)
        unfaded = 0
      }
      s.globalCompositeOperation = 'lighter'
      shells = shells.filter((h) => {
        const x = h.x
        const y = h.y
        h.vy += 235 * dt
        h.x += h.vx * dt
        h.y += h.vy * dt
        s.strokeStyle = 'rgba(255,214,150,0.75)'
        s.lineWidth = 2.4
        s.beginPath()
        s.moveTo(x, y)
        s.lineTo(h.x, h.y)
        s.stroke()
        if (h.vy < -24) return true
        burst(h)
        return false
      })
      sparks = sparks.filter((p) => {
        const x = p.x
        const y = p.y
        const d = Math.exp(-p.drag * dt)
        p.vx *= d
        p.vy = p.vy * d + p.grav * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.life -= dt
        if (p.life <= 0 || p.y > SHORE) return false
        const k = p.life / p.max
        // White-hot at first, then its colour, then an ember
        const col = k > 0.86 ? mix(p.col, '#ffffff', (k - 0.86) * 5) : k < 0.3 ? mix('#7a2a10', p.col, k / 0.3) : p.col
        s.strokeStyle = col
        s.globalAlpha = p.crackle && k < 0.55 ? (R() < 0.35 ? 1 : 0.08) : clamp(k * 1.6)
        s.lineWidth = p.w * (0.5 + k * 0.6)
        s.beginPath()
        s.moveTo(x, y)
        s.lineTo(p.x, p.y + 0.1)
        s.stroke()
        return true
      })
      s.globalAlpha = 1

      c.drawImage(sky, 0, 0, vw, VH)
      c.globalCompositeOperation = 'lighter'
      smoke = smoke.filter((m) => (m.a -= dt * 0.022) > 0)
      for (const m of smoke) {
        m.x += dt * 9
        m.r += dt * 16
        stamp(c, smokeS, m.x, m.y, m.r * 2, m.a * 0.6)
      }
      flashes = flashes.filter((f) => (f.a -= dt * 1.15) > 0)
      for (const f of flashes) stamp(c, halos.get(f.col)!, f.x, f.y, f.r * 1.7, f.a * f.a * 0.42)
      c.globalAlpha = 1
      c.drawImage(sheet, 0, 0, vw, SHORE)
      c.globalCompositeOperation = 'source-over'
      c.drawImage(land, 0, 0, vw, VH)
      // Bursts light the rooftops from above
      c.globalCompositeOperation = 'lighter'
      for (const f of flashes) (c.globalAlpha = f.a * f.a * 0.16), c.drawImage(halos.get(f.col)!, f.x - 420, SHORE - 110, 840, 150)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1

      // The lake: the picture above, upside down, in rippling slices
      const deep = VH - SHORE
      c.fillStyle = '#070a18'
      c.fillRect(0, SHORE, vw, deep)
      const k = canvas.height / VH
      const slice = 5
      for (let y = 0; y < deep; y += slice) {
        const src = SHORE - 2 - (y + slice) * (SHORE / deep) * 0.94
        if (src < 0) break
        const u = y / deep
        const dx = Math.sin(y * 0.33 + t * 1.5) * (1.5 + u * 9) + Math.sin(y * 0.12 - t * 0.9) * u * 10
        c.globalAlpha = lerp(0.66, 0.34, u)
        c.drawImage(canvas, 0, src * k, canvas.width, slice * (SHORE / deep) * 0.94 * k, dx, SHORE + y, vw, slice + 0.6)
      }
      c.globalAlpha = 1
      c.fillStyle = vertical(c, SHORE, VH, [[0, 'rgba(150,140,190,0.2)'], [0.05, 'rgba(10,14,34,0)'], [1, 'rgba(4,6,16,0.5)']])
      c.fillRect(0, SHORE, vw, deep)
    }
  })
}
