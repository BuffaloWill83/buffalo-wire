import type { Opts, Scene } from './types'
import { clamp, glowSprite, lerp, mix, num, rgba, rng, scene2d, snowfall, stamp, surface, TAU, type C2 } from './util'

// Christmas Lights: strings of old-fashioned coloured bulbs on a brick wall, with snow settling below.

const BULBS = ['#ff3b30', '#33d15b', '#2f7bff', '#ffc531', '#ff7a1a']

interface Bulb { x: number; y: number; a: number; col: number; row: number; i: number; ph: number }

export function lights(canvas: HTMLCanvasElement, first: Opts): Scene {
  let wall!: HTMLCanvasElement
  let snowbank!: HTMLCanvasElement
  let bulbs: Bulb[] = []
  let vw = 1600
  const halo = BULBS.map((c) => glowSprite(c, 160))
  const body = BULBS.map((c) => bulbArt(c, true))
  const dull = BULBS.map((c) => bulbArt(c, false))
  const snow = snowfall(3, 260)

  return scene2d(canvas, first, {
    paint(w, layer) {
      vw = w
      const r = rng(11)
      bulbs = []
      const wires: [number, number, number, number, number][] = []
      const rows = [120, 290, 455, 620]
      rows.forEach((y0, row) => {
        const step = 330 + row * 24
        let x = -140 - row * 90
        let i = 0
        let ya = y0 + (r() - 0.5) * 46
        while (x < w + 100) {
          const nx = x + step * (0.85 + r() * 0.3)
          const yb = y0 + (r() - 0.5) * 46
          const sag = 62 + r() * 44
          wires.push([x, ya, nx, sag, yb])
          const n = Math.round((nx - x) / 56)
          for (let k = 0; k < n; k++) {
            const u = (k + 0.5) / n
            bulbs.push({ x: lerp(x, nx, u), y: lerp(ya, yb, u) + sag * 4 * u * (1 - u), a: (r() - 0.5) * 0.7 + (0.5 - u) * 0.5, col: i % BULBS.length, row, i, ph: r() * TAU })
            i++
          }
          x = nx
          ya = yb
        }
      })
      wall = layer((c) => {
        c.fillStyle = '#17100f'
        c.fillRect(0, 0, w, 900)
        const bw = 92
        const bh = 34
        for (let row = 0; row < 900 / bh + 1; row++)
          for (let x = -bw + (row % 2) * (bw / 2); x < w; x += bw) {
            const v = r()
            const base = mix(['#5a2c22', '#4c2620', '#63352a', '#41221e', '#573129'][Math.floor(r() * 5)], '#120b0b', 0.18 + v * 0.3)
            const X = x + 2 + r() * 2
            const Y = row * bh + 2 + r() * 1.5
            const W = bw - 5 - r() * 3
            const H = bh - 5 - r() * 2
            c.fillStyle = base
            c.beginPath()
            c.roundRect(X, Y, W, H, 3 + r() * 3)
            c.fill()
            c.fillStyle = 'rgba(255,214,190,0.07)'
            c.fillRect(X + 2, Y + 1, W - 4, 2)
            c.fillStyle = 'rgba(0,0,0,0.28)'
            c.fillRect(X + 2, Y + H - 4, W - 3, 4)
            for (let k = 0; k < 9; k++) {
              c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,205,180,0.05)'
              c.fillRect(X + r() * W, Y + r() * H, 2 + r() * 9, 1 + r() * 3)
            }
          }
        // Night falls off towards the corners
        const g = c.createRadialGradient(w / 2, 400, 200, w / 2, 430, w * 0.7)
        g.addColorStop(0, 'rgba(8,6,14,0.12)')
        g.addColorStop(1, 'rgba(4,4,12,0.78)')
        c.fillStyle = g
        c.fillRect(0, 0, w, 900)
        // Wire: shadow first, then two twisted strands
        for (const [x, ya, nx, sag, yb] of wires) {
          const path = (dx: number, dy: number) => {
            c.beginPath()
            for (let k = 0; k <= 40; k++) {
              const u = k / 40
              c.lineTo(lerp(x, nx, u) + dx, lerp(ya, yb, u) + sag * 4 * u * (1 - u) + dy + Math.sin(k * 1.9) * 1.2)
            }
            c.stroke()
          }
          c.lineCap = 'round'
          c.strokeStyle = 'rgba(0,0,0,0.42)'
          c.lineWidth = 6
          path(7, 9)
          c.strokeStyle = '#0c2016'
          c.lineWidth = 4.5
          path(0, 0)
          c.strokeStyle = '#1f4a33'
          c.lineWidth = 1.6
          path(-0.8, -1.2)
          c.fillStyle = '#8d8f96'
          c.beginPath()
          c.arc(x, ya, 5, 0, TAU)
          c.fill()
        }
      })
      snowbank = layer((c) => {
        const drift = (y: number, amp: number, top: string, low: string, seed: number) => {
          const g = c.createLinearGradient(0, y - amp, 0, 900)
          g.addColorStop(0, top)
          g.addColorStop(1, low)
          c.fillStyle = g
          c.beginPath()
          c.moveTo(0, 900)
          for (let x = 0; x <= w + 20; x += 20) c.lineTo(x, y + Math.sin(x * 0.0042 + seed) * amp + Math.sin(x * 0.011 + seed * 3) * amp * 0.35)
          c.lineTo(w + 20, 900)
          c.fill()
        }
        drift(812, 20, '#6f7ea6', '#2f3a5c', 1)
        drift(846, 16, '#a9b8d8', '#4b5a82', 4)
        for (let k = 0; k < 160; k++) {
          c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.6})`
          c.fillRect(r() * w, 835 + r() * 65, 1.6, 1.6)
        }
      })
    },
    draw(c, t, dt, o) {
      const speed = lerp(0.25, 2.6, num(o, 'speed'))
      const glow = lerp(0.35, 1.25, num(o, 'glow'))
      const rows = Math.max(1, Math.round(num(o, 'strings') * 3) + 1)
      const T = t * speed
      c.drawImage(wall, 0, 0, vw, 900)
      const level = (b: Bulb): number => {
        switch (o.pattern) {
          case 'steady': return 1
          case 'chase': return (b.i + Math.floor(T * 2.4)) % 3 === 0 ? 1 : 0.1
          case 'breathe': return 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(T * 1.3 + b.row * 0.9))
          case 'waves': return 0.12 + 0.88 * Math.pow(0.5 + 0.5 * Math.sin(T * 1.8 - b.x * 0.008 + b.row * 0.8), 2)
          default: return clamp(0.72 + 0.5 * Math.sin(T * 1.7 + b.ph * 5) * Math.sin(T * 0.9 + b.ph), 0.06, 1)
        }
      }
      const live = bulbs.filter((b) => b.row < rows).map((b) => ({ b, l: level(b) }))
      c.globalCompositeOperation = 'lighter'
      for (const { b, l } of live) stamp(c, halo[b.col], b.x, b.y + 12, 250, l * 0.46 * glow)
      c.globalCompositeOperation = 'source-over'
      for (const { b, l } of live) {
        c.save()
        c.translate(b.x, b.y)
        c.rotate(b.a + Math.sin(t * 0.9 + b.ph) * 0.03)
        c.globalAlpha = 1
        c.drawImage(dull[b.col], -20, -10, 40, 60)
        c.globalAlpha = l
        c.drawImage(body[b.col], -20, -10, 40, 60)
        c.restore()
      }
      c.globalCompositeOperation = 'lighter'
      for (const { b, l } of live) stamp(c, halo[b.col], b.x, b.y + 20, 74, l * 0.75 * glow)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
      c.drawImage(snowbank, 0, 0, vw, 900)
      // The lowest string colours the snow
      c.globalCompositeOperation = 'lighter'
      for (const { b, l } of live) if (b.row === rows - 1) (c.globalAlpha = l * 0.2 * glow), c.drawImage(halo[b.col], b.x - 110, 815, 220, 70)
      c.globalCompositeOperation = 'source-over'
      if (num(o, 'snow') > 0) snow(c, vw, t, dt, num(o, 'snow'), 0.12)
    }
  })
}

function bulbArt(col: string, lit: boolean): HTMLCanvasElement {
  const [cv, c]: [HTMLCanvasElement, C2] = surface(120, 180)
  c.scale(3, 3)
  const shape = () => {
    c.beginPath()
    c.moveTo(14.5, 17)
    c.bezierCurveTo(8, 25, 9.5, 38, 20, 49)
    c.bezierCurveTo(30.5, 38, 32, 25, 25.5, 17)
    c.closePath()
  }
  const g = c.createRadialGradient(20, 29, 1, 20, 30, 20)
  if (lit) {
    g.addColorStop(0, '#fffdf2')
    g.addColorStop(0.28, mix(col, '#ffffff', 0.55))
    g.addColorStop(0.7, col)
    g.addColorStop(1, mix(col, '#000000', 0.18))
  } else {
    g.addColorStop(0, mix(col, '#1a1010', 0.45))
    g.addColorStop(1, mix(col, '#0a0608', 0.74))
  }
  c.fillStyle = g
  shape()
  c.fill()
  c.fillStyle = rgba('#ffffff', lit ? 0.6 : 0.26)
  c.beginPath()
  c.ellipse(15.6, 26, 1.7, 5, 0.25, 0, TAU)
  c.fill()
  c.fillStyle = '#123323'
  c.beginPath()
  c.roundRect(13.5, 5, 13, 13, 2.5)
  c.fill()
  c.fillStyle = '#2b5f45'
  for (let k = 0; k < 3; k++) c.fillRect(14.5, 7.5 + k * 3.4, 11, 1)
  return cv
}
