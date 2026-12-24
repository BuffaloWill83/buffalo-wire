import { rng, rgba, surface, TAU, vertical, type C2 } from './util'

// Painted pictures that sit behind the rain. They are only ever seen out of focus, so they are
// built from big shapes and lights.

const W = 1280
const H = 720

function light(c: C2, x: number, y: number, r: number, hex: string, a = 1) {
  c.globalCompositeOperation = 'lighter'
  const g = c.createRadialGradient(x, y, 0, x, y, r * 2.6)
  g.addColorStop(0, rgba(hex, a * 0.5))
  g.addColorStop(1, rgba(hex, 0))
  c.fillStyle = g
  c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6)
  // Lens discs are flat with a slightly brighter rim.
  const d = c.createRadialGradient(x, y, 0, x, y, r)
  d.addColorStop(0, rgba(hex, a * 0.72))
  d.addColorStop(0.82, rgba(hex, a * 0.8))
  d.addColorStop(0.94, rgba(hex, a))
  d.addColorStop(1, rgba(hex, 0))
  c.fillStyle = d
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
  c.globalCompositeOperation = 'source-over'
}

function street(c: C2) {
  const r = rng(41)
  c.fillStyle = vertical(c, 0, H, [[0, '#263a63'], [0.34, '#4a63a0'], [0.52, '#6f7fb0'], [0.56, '#2a3557'], [1, '#141a30']])
  c.fillRect(0, 0, W, H)
  const horizon = 395
  // Building fronts closing in on the far end of the street
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const near = 1 - i / 7
      const x0 = W / 2 + side * (70 + near * near * 640)
      const w = 40 + near * 260
      const top = horizon - (90 + near * 420 + r() * 60)
      c.fillStyle = ['#2b2430', '#33282f', '#231f2e', '#3a2c30'][i % 4]
      c.fillRect(side < 0 ? x0 - w : x0, top, w, H - top)
      // Shop fronts
      const sw = w * 0.8
      const sx = (side < 0 ? x0 - w : x0) + w * 0.1
      const g = c.createLinearGradient(0, horizon - 70 * near, 0, horizon + 60 * near)
      const warm = ['#ffb35c', '#ff8a4a', '#ffd08a', '#7fc4ff'][(i + (side > 0 ? 1 : 0)) % 4]
      g.addColorStop(0, rgba(warm, 0.75))
      g.addColorStop(1, rgba(warm, 0.2))
      c.fillStyle = g
      c.fillRect(sx, horizon - 74 * near - 8, sw, 110 * near + 8)
      for (let k = 0; k < 7; k++) {
        c.fillStyle = rgba(r() < 0.7 ? '#ffc98a' : '#9cc8ff', 0.2 + r() * 0.55)
        c.fillRect(sx + r() * sw * 0.85, top + 30 + r() * (horizon - top - 130 * near), 10 + 22 * near, 14 + 30 * near)
      }
    }
  }
  // Wet road
  c.fillStyle = vertical(c, horizon, H, [[0, '#5a6ba6'], [0.25, '#2b3866'], [1, '#121832']])
  c.beginPath()
  c.moveTo(W / 2 - 80, horizon)
  c.lineTo(W / 2 + 80, horizon)
  c.lineTo(W + 120, H)
  c.lineTo(-120, H)
  c.fill()
  const smear = (x: number, y: number, w: number, h: number, hex: string, a: number) => {
    c.globalCompositeOperation = 'lighter'
    // A long soft streak, brightest near the light it comes from
    c.save()
    c.translate(x, y + h * 0.35)
    c.scale(w * 0.75, h * 0.72)
    const g = c.createRadialGradient(0, -0.35, 0, 0, 0, 1)
    g.addColorStop(0, rgba(hex, a))
    g.addColorStop(0.5, rgba(hex, a * 0.35))
    g.addColorStop(1, rgba(hex, 0))
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
    c.globalCompositeOperation = 'source-over'
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * W
    smear(x, horizon + 30 + r() * 120, 20 + r() * 60, 140 + r() * 190, ['#ff9a45', '#ff5e3a', '#5f9bff', '#ffd27a', '#3fd6c0'][i % 5], 0.26 + r() * 0.4)
  }
  // A dark van, a car and two people under an umbrella give the blur something to hold on to
  c.fillStyle = '#12131d'
  c.beginPath()
  c.roundRect(835, 330, 250, 165, 26)
  c.fill()
  c.fillStyle = '#7f9ed6'
  c.fillRect(868, 345, 184, 44)
  light(c, 862, 445, 17, '#ff4a2a')
  light(c, 1058, 445, 17, '#ff4a2a')
  smear(862, 465, 46, 230, '#ff4a2a', 0.55)
  smear(1058, 465, 46, 230, '#ff4a2a', 0.55)
  c.fillStyle = '#10121c'
  c.beginPath()
  c.ellipse(372, 330, 128, 78, 0, Math.PI, TAU)
  c.fill()
  c.fillRect(332, 330, 40, 210)
  c.fillRect(378, 345, 38, 195)
  c.beginPath()
  c.arc(352, 342, 19, 0, TAU)
  c.arc(396, 352, 17, 0, TAU)
  c.fill()
  // Lights hung down the street
  const cols = ['#ffa726', '#2f8dff', '#ff5a2c', '#ffc44d', '#22c9b6', '#8fb0ff', '#ff8a1f']
  for (let i = 0; i < 74; i++) {
    const d = r()
    const side = r() < 0.5 ? -1 : 1
    const x = W / 2 + side * (26 + d * d * 620) + (r() - 0.5) * 40
    const y = horizon - 22 - d * 250 * r() - 10
    light(c, x, y, 4 + d * 15, cols[Math.floor(r() * cols.length)], 0.4 + r() * 0.5)
  }
  light(c, 1120, 118, 23, '#ffc22e', 0.95)
  light(c, 236, 104, 25, '#ff9a2e', 0.95)
  light(c, 640, 262, 15, '#35e08d', 0.95)
}

function woods(c: C2) {
  const r = rng(12)
  c.fillStyle = vertical(c, 0, H, [[0, '#7f97a0'], [0.4, '#a9bab9'], [0.62, '#6f8580'], [1, '#1f2e2b']])
  c.fillRect(0, 0, W, H)
  const ranks: [number, string, number][] = [[330, '#7e9594', 26], [400, '#587270', 20], [480, '#36504c', 15], [600, '#1b302c', 10]]
  for (const [base, col, n] of ranks) {
    c.fillStyle = col
    for (let i = 0; i < n; i++) {
      const x = ((i + r() * 0.9) / n) * (W + 160) - 80
      const h = (base - 90) * (0.6 + r() * 0.55)
      const w = h * 0.34
      for (let k = 0; k < 6; k++) {
        const y = base + 40 - h + (h * k) / 6
        const ww = w * (0.25 + (k / 6) * 0.8)
        c.beginPath()
        c.moveTo(x, y - h * 0.09)
        c.lineTo(x + ww / 2, y + h * 0.2)
        c.lineTo(x - ww / 2, y + h * 0.2)
        c.fill()
      }
    }
    c.fillRect(0, base + 20, W, H)
  }
  // A cabin with its lamp on, and its light on the wet path
  c.fillStyle = '#14201e'
  c.beginPath()
  c.moveTo(790, 440)
  c.lineTo(890, 372)
  c.lineTo(990, 440)
  c.lineTo(990, 540)
  c.lineTo(790, 540)
  c.fill()
  for (const x of [830, 925]) {
    c.fillStyle = '#ffbe63'
    c.fillRect(x, 458, 34, 40)
    light(c, x + 17, 478, 24, '#ffae4a', 0.5)
  }
  c.fillStyle = vertical(c, 540, H, [[0, 'rgba(255,180,90,0.55)'], [1, 'rgba(255,180,90,0)']])
  c.beginPath()
  c.moveTo(830, 540)
  c.lineTo(950, 540)
  c.lineTo(1010, H)
  c.lineTo(640, H)
  c.fill()
}

export function paintBackdrop(id: string): HTMLCanvasElement {
  const [cv, c] = surface(W, H)
  ;(id === 'woods' ? woods : street)(c)
  return cv
}
