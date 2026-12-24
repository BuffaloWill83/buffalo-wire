import type { Opts, Scene } from './types'
import { lerp, mix, num, rgba, rng, surface, TAU, type C2 } from './util'

// Neon City: pixel art, painted at about a third of the window's size and scaled up with hard edges.
// Everything still is painted once; each frame only adds signs, windows, traffic, rain and the reflection.

const FONT: Record<string, string> = {
  A: '0111010001111111000110001', B: '1111010001111101000111110', C: '0111110000100001000001111', D: '1111010001100011000111110', E: '1111110000111101000011111',
  F: '1111110000111101000010000', G: '0111110000101111000101111', H: '1000110001111111000110001', I: '1111100100001000010011111', L: '1000010000100001000011111',
  M: '1000111011101011000110001', N: '1000111001101011001110001', O: '0111010001100011000101110', P: '1111010001111101000010000', R: '1111010001111101001010001',
  S: '0111110000011100000111110', T: '1111100100001000010000100', U: '1000110001100011000101110', W: '1000110001101011101110001', '2': '1111000001011101000011111', '4': '1001010010111110001000010'
}
// A buffalo, for the sign on the corner building
const BUFFALO = [
  '......xxxxx...........', '....xxx...xxxx........', '...xx........xxxxx....', '.x.x.............xxx..', '.xxx...............xx.', '.xx.................xx',
  '.x...................x', 'xx.x.................x', 'x....................x', 'x....xx..........x...x', 'xx..xxx.........xx..xx', '.x..x.xx.xxxxxxxx.x.x.',
  '.xxxx..x.x......x.x.x.', '...x...x.x......x.x.x.', '.......xxx......xxx...'
]

interface Sign { x: number; y: number; w: number; h: number; col: string; text: string; vertical: boolean; kind: 'text' | 'buffalo' | 'bars' | 'ring'; phase: number; flaky: boolean }
interface Win { x: number; y: number; w: number; h: number; col: string; at: number }

const COLS = ['#ff3fa4', '#27e0ff', '#a96bff', '#ff8a3c', '#4dffb8', '#ffe45c']

export function neon(canvas: HTMLCanvasElement, first: Opts): Scene {
  let o = first
  const c = canvas.getContext('2d', { alpha: false })!
  let W = 480
  let H = 270
  let ground = 200
  let rail = 120
  let back!: HTMLCanvasElement
  let front!: HTMLCanvasElement
  let above!: HTMLCanvasElement
  let ac!: C2
  let signs: Sign[] = []
  let wins: Win[] = []
  let halos = new Map<string, HTMLCanvasElement>()
  let drops: { x: number; y: number; v: number; l: number }[] = []
  let splash: { x: number; y: number; a: number }[] = []
  let flyers: { x: number; y: number; v: number; col: string; z: number }[] = []
  let cars: { x: number; v: number; col: string; lane: number }[] = []
  let steam: { x: number; y: number; a: number; r: number }[] = []
  let train = -400
  let trainWait = 3
  const R = rng(99)

  const px = (g: C2, x: number, y: number, w: number, h: number, col: string) => ((g.fillStyle = col), g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)))
  const word = (g: C2, s: string, x: number, y: number, col: string, vertical = false) => {
    g.fillStyle = col
    ;[...s].forEach((ch, i) => {
      const bits = (FONT[ch] ?? '')
      for (let k = 0; k < 25; k++) if (bits[k] === '1') g.fillRect(x + (vertical ? 0 : i * 6) + (k % 5), y + (vertical ? i * 7 : 0) + Math.floor(k / 5), 1, 1)
    })
  }
  const halo = (col: string) => {
    let s = halos.get(col)
    if (!s) {
      const [cv, g] = surface(64, 64)
      // Stepped rings instead of a smooth fade keep the glow in the pixel style
      for (let i = 14; i > 0; i--) {
        g.fillStyle = rgba(col, 0.028)
        g.beginPath()
        g.arc(32, 32, (i / 14) * 32, 0, TAU)
        g.fill()
      }
      halos.set(col, (s = cv))
    }
    return s
  }

  function paint() {
    const r = rng(2077)
    ;[back] = surface(W, H)
    ;[front] = surface(W, H)
    ;[above, ac] = surface(W, H)
    signs = []
    wins = []
    ground = Math.round(H * 0.755)
    rail = Math.round(H * 0.49)
    const b = back.getContext('2d')!
    const f = front.getContext('2d')!
    // Sky in flat bands with dithered joins
    const sky = ['#0b0a24', '#110e33', '#1a1246', '#2a1659', '#431c6c', '#64237a', '#8a2d80', '#ad3b7f']
    const bh = ground / sky.length
    sky.forEach((col, i) => {
      px(b, 0, i * bh, W, bh + 1, col)
      if (i) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) if ((x + k * 2) % (2 + k * 2) === 0) px(b, x, i * bh + k, 1, 1, sky[i - 1])
    })
    for (let i = 0; i < W / 7; i++) px(b, r() * W, r() * ground * 0.4, 1, 1, rgba('#cfd4ff', 0.25 + r() * 0.6))
    // Moon behind haze
    const mxp = Math.round(W * 0.68)
    for (let y = -17; y <= 17; y++) {
      const half = Math.round(Math.sqrt(17 * 17 - y * y))
      px(b, mxp - half, 44 + y, half * 2, 1, y % 5 === 3 && y > 2 ? '#a34a92' : mix('#ffd9c2', '#ff8fb0', (y + 17) / 34))
    }

    const windows = (g: C2, x: number, y: number, w: number, h: number, cols: string[], lit: number, live: boolean, sx = 4, sy = 6, ww = 2, wh = 3) => {
      for (let yy = y + 5; yy < y + h - 4; yy += sy)
        for (let xx = x + 3; xx < x + w - ww - 1; xx += sx) {
          const on = r() < lit
          const col = cols[Math.floor(r() * cols.length)]
          px(g, xx, yy, ww, wh, on ? col : rgba('#000000', 0.28))
          if (live && r() < 0.06) wins.push({ x: xx, y: yy, w: ww, h: wh, col, at: r() * 40 })
        }
    }
    const row = (g: C2, body: string[], min: number, max: number, wmin: number, wmax: number, lit: number, cols: string[], live: boolean, gap: number, edge: string) => {
      let x = -10
      const out: { x: number; w: number; top: number }[] = []
      while (x < W + 10) {
        const w = Math.round(wmin + r() * (wmax - wmin))
        const h = Math.round(min + r() * (max - min))
        const top = ground - h
        const col = body[Math.floor(r() * body.length)]
        px(g, x, top, w, h, col)
        px(g, x, top, 1, h, edge)
        px(g, x + w - 2, top, 2, h, rgba('#000000', 0.25))
        // Roof clutter
        if (r() < 0.6) px(g, x + 4 + r() * (w * 0.4), top - 5, w * 0.3, 5, col)
        if (r() < 0.55) {
          const ax = x + 3 + r() * (w - 6)
          const ah = 8 + r() * 16
          px(g, ax, top - ah, 1, ah, col)
          wins.push({ x: Math.round(ax), y: Math.round(top - ah - 1), w: 1, h: 1, col: '#ff4b5c', at: -1 - r() * 2 })
        }
        windows(g, x, top, w, h, cols, lit, live)
        out.push({ x, w, top })
        x += w + Math.round(r() * gap)
      }
      return out
    }
    row(b, ['#3a1d63', '#331a5c'], H * 0.32, H * 0.56, 16, 34, 0.3, ['#7e4aa8', '#a45bb0', '#5f58b8'], false, 3, '#4a2776')
    // Haze between the rows
    b.fillStyle = rgba('#c0448e', 0.14)
    b.fillRect(0, ground - H * 0.3, W, H * 0.3)
    row(b, ['#1f1548', '#241750', '#1a1342'], H * 0.26, H * 0.6, 24, 46, 0.42, ['#ffb56b', '#4fc9e8', '#d85fc0', '#8a7bff', '#ffd98a'], true, 7, '#372468')
    b.fillStyle = rgba('#7a2f8f', 0.12)
    b.fillRect(0, ground - H * 0.2, W, H * 0.2)

    // Front row, with gaps so the city shows through
    const names = ['HOTEL', 'ARCADE', 'NEWS', 'DINER', 'RADIO', 'WIRE', 'CLUB', '24H', 'OPEN', 'TEA', 'BAR', 'MUSIC'].filter((n) => [...n].every((ch) => FONT[ch]))
    let x = -14
    let i = 0
    while (x < W) {
      const w = Math.round(52 + r() * 44)
      const h = Math.round(H * (0.42 + r() * 0.3) * (i % 3 === 1 ? 0.62 : 1))
      const top = ground - h
      const col = ['#120e2c', '#171032', '#0f1230', '#1b0f30'][i % 4]
      px(f, x, top, w, h, col)
      px(f, x, top, w, 2, '#33265c')
      px(f, x, top, 1, h, '#33265c')
      windows(f, x + 2, top + 4, w - 4, h - 38, ['#ffc36e', '#ff9d5c', '#5fd8f0', '#f078c8', '#ffe2a0'], 0.34, true, 8, 10, 4, 5)
      // Air units, pipes and a lit shop front
      for (let k = 0; k < 3; k++) (px(f, x + 4 + r() * (w - 14), top + 14 + r() * (h - 66), 6, 4, '#2b2450'), px(f, x + w - 4 - k * 2, top + 6, 1, h - 30, '#241c44'))
      const shop = COLS[Math.floor(r() * COLS.length)]
      px(f, x + 4, ground - 24, w - 8, 20, mix(shop, '#1a1030', 0.45))
      px(f, x + 6, ground - 21, w - 12, 13, mix(shop, '#fff1d8', 0.45))
      for (let k = x + 6; k < x + w - 8; k += 9) px(f, k, ground - 21, 1, 17, '#1a1030')
      for (let k = 0; k < 4; k++) px(f, x + 8 + r() * (w - 20), ground - 14 + r() * 3, 3 + r() * 4, 6, mix(shop, '#1a1030', 0.6 + r() * 0.3))
      for (let k = x + 3; k < x + w - 4; k += 4) px(f, k, ground - 27, 4, 4, (k >> 2) % 2 ? shop : '#f4e8ff')
      // Signs
      const name = names[(i * 5 + 1) % names.length]
      const col1 = COLS[(i * 2 + 1) % COLS.length]
      if (i === 2) signs.push({ x: x + Math.round(w / 2) - 14, y: top - 22, w: 28, h: 21, col: '#ff8a3c', text: '', vertical: false, kind: 'buffalo', phase: r() * 9, flaky: false })
      else if (i % 4 === 0) signs.push({ x: x + w - 26, y: top + 16, w: 24, h: 24, col: col1, text: '', vertical: false, kind: 'ring', phase: r() * 9, flaky: false })
      if (h > H * 0.36) signs.push({ x: x + w - 3, y: top + (i % 4 === 0 ? 46 : 12), w: 9, h: name.length * 7 + 3, col: col1, text: name, vertical: true, kind: 'text', phase: r() * 9, flaky: r() < 0.35 })
      const other = names[(i * 7 + 4) % names.length]
      signs.push({ x: x + 6, y: ground - 40, w: other.length * 6 + 3, h: 9, col: COLS[(i * 3 + 2) % COLS.length], text: other, vertical: false, kind: 'text', phase: r() * 9, flaky: r() < 0.2 })
      if (r() < 0.6) signs.push({ x: x + 5, y: top + 6, w: 14, h: 18, col: COLS[(i + 4) % COLS.length], text: '', vertical: false, kind: 'bars', phase: r() * 9, flaky: false })
      x += w + Math.round(4 + r() * 26)
      i++
    }
    // Pavement
    px(f, 0, ground - 4, W, 4, '#2a2148')
    px(f, 0, ground - 4, W, 1, '#4b3a78')

    const n = Math.round((W * H) / 620)
    drops = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, v: 190 + R() * 150, l: 3 + R() * 5 }))
    flyers = Array.from({ length: 7 }, () => ({ x: R() * W, y: 18 + R() * (rail - 40), v: (R() < 0.5 ? -1 : 1) * (9 + R() * 22), col: R() < 0.5 ? '#ff5a6e' : '#8fe8ff', z: R() }))
    cars = Array.from({ length: Math.ceil(W / 130) }, (_, k) => ({ x: R() * W, v: (k % 2 ? -1 : 1) * (34 + R() * 26), col: ['#e2476a', '#3b7de0', '#e0b13b', '#7a5be0', '#d9dbea'][k % 5], lane: k % 2 }))
    steam = []
  }

  const drawSign = (g: C2, s: Sign, t: number, glow: number) => {
    let on = 1
    if (s.flaky) {
      const k = (t * 0.7 + s.phase) % 7
      if (k < 0.5 && Math.sin(t * 60 + s.phase) > -0.2) on = 0.15
    }
    g.fillStyle = '#0a0820'
    if (s.kind === 'text') g.fillRect(s.x, s.y, s.w, s.h)
    if (glow > 0 && on > 0.5) {
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha = glow
      const w = s.w + 44
      const h = s.h + 44
      g.drawImage(halo(s.col), s.x - 22, s.y - 22, w, h)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
    }
    const hot = on > 0.5 ? mix(s.col, '#ffffff', 0.45) : mix(s.col, '#0a0820', 0.7)
    const base = on > 0.5 ? s.col : mix(s.col, '#0a0820', 0.75)
    if (s.kind === 'text') {
      g.strokeStyle = base
      g.lineWidth = 1
      g.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1)
      word(g, s.text, s.x + 2, s.y + 2, hot, s.vertical)
    } else if (s.kind === 'buffalo') {
      const blink = Math.floor(t * 1.2 + s.phase) % 6 === 0
      BUFFALO.forEach((line, y) => [...line].forEach((ch, xx) => ch === 'x' && px(g, s.x + 3 + xx, s.y + 2 + y, 1, 1, blink ? mix(s.col, '#0a0820', 0.5) : hot)))
      px(g, s.x + 2, s.y + 19, 24, 1, '#27e0ff')
      px(g, s.x + 5, s.y + 20, 1, 3, '#241c44')
      px(g, s.x + 22, s.y + 20, 1, 3, '#241c44')
    } else if (s.kind === 'bars') {
      px(g, s.x, s.y, s.w, s.h, '#0a0820')
      for (let k = 0; k < 5; k++) {
        const h = 2 + Math.round((Math.sin(t * (1.6 + k * 0.4) + s.phase + k) * 0.5 + 0.5) * (s.h - 5))
        px(g, s.x + 2 + k * 2, s.y + s.h - 1 - h, 1, h, k % 2 ? base : hot)
      }
    } else {
      // Rings that light from the middle outwards
      px(g, s.x, s.y, s.w, s.h, mix(s.col, '#0a0820', 0.72))
      const step = Math.floor(t * 2 + s.phase) % 5
      for (let k = 1; k < 5; k++) {
        g.strokeStyle = k === step ? hot : mix(s.col, '#0a0820', 0.35)
        g.strokeRect(s.x + s.w / 2 - k * 2.5 + 0.5, s.y + s.h / 2 - k * 2.5 + 0.5, k * 5 - 1, k * 5 - 1)
      }
    }
  }

  return {
    resize(w, h) {
      W = canvas.width = w
      H = canvas.height = h
      halos = new Map()
      paint()
    },
    set: (n) => void (o = n),
    frame(t, dt) {
      const speed = lerp(0.3, 1.8, num(o, 'speed'))
      const glow = num(o, 'glow') * 1.7
      const wet = num(o, 'rain')
      const traffic = num(o, 'traffic')
      dt *= speed
      ac.imageSmoothingEnabled = false
      ac.drawImage(back, 0, 0)
      // Flying traffic between the towers
      flyers.slice(0, Math.round(traffic * flyers.length)).forEach((f) => {
        f.x += f.v * dt
        if (f.x > W + 12) f.x = -12
        if (f.x < -12) f.x = W + 12
        const d = f.v > 0 ? 1 : -1
        const y = Math.round(f.y + Math.sin(t * 0.8 + f.z * 9) * 1.5)
        px(ac, f.x - 3, y, 7, 2, '#0d0a22')
        px(ac, f.x - 1, y - 1, 3, 1, '#2f2660')
        px(ac, f.x + d * 3, y, 1, 1, '#fff6d0')
        px(ac, f.x - d * 3, y, 1, 1, f.col)
        for (let k = 1; k < 6; k++) px(ac, f.x - d * (3 + k * 2), y, 1, 1, rgba(f.col, 0.4 - k * 0.07))
      })
      // Elevated railway behind the front buildings
      px(ac, 0, rail, W, 3, '#0c0920')
      px(ac, 0, rail, W, 1, '#3d2d6c')
      for (let x = 18; x < W; x += 64) px(ac, x, rail + 3, 4, ground - rail, '#0c0920')
      if (traffic > 0.05) {
        trainWait -= dt
        if (trainWait < 0) train += 120 * dt
        if (train > W + 20) (train = -300), (trainWait = 9 - traffic * 6)
        for (let k = 0; k < 5; k++) {
          const x = train + k * 44
          if (x < -46 || x > W) continue
          px(ac, x, rail - 12, 42, 11, '#2c3566')
          px(ac, x, rail - 12, 42, 1, '#7f8ddb')
          px(ac, x, rail - 4, 42, 1, '#ff3fa4')
          for (let j = 0; j < 6; j++) px(ac, x + 3 + j * 6, rail - 10, 4, 4, '#ffe9b0')
        }
      }
      ac.drawImage(front, 0, 0)
      // Windows switching on and off, and the red lights on the masts
      for (const w of wins) {
        if (w.at < 0) {
          if (Math.sin(t * 1.6 + w.at * 9) > 0.1) px(ac, w.x, w.y, 1, 1, w.col)
        } else px(ac, w.x, w.y, w.w, w.h, (t * 0.35 * speed + w.at) % 40 < 20 ? w.col : '#0d0a22')
      }
      for (const s of signs) drawSign(ac, s, t * lerp(0.6, 1.4, num(o, 'speed')), glow)
      // Steam from the street vents
      if (R() < dt * 5) steam.push({ x: (Math.floor(R() * 3) + 0.4) * (W / 3), y: ground - 3, a: 1, r: 2 })
      steam = steam.filter((s) => (s.a -= dt * 0.45) > 0)
      for (const s of steam) {
        s.y -= dt * 11
        s.x += dt * 5
        s.r += dt * 4
        px(ac, s.x - s.r, s.y - s.r / 2, s.r * 2, s.r, rgba('#c9b6ff', s.a * 0.12))
        px(ac, s.x - s.r / 2, s.y - s.r, s.r, s.r * 2, rgba('#c9b6ff', s.a * 0.09))
      }

      // Screen: the city, then the wet street mirroring it
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
      c.imageSmoothingEnabled = false
      c.drawImage(above, 0, 0, W, ground, 0, 0, W, ground)
      c.fillStyle = '#0a0820'
      c.fillRect(0, ground, W, H - ground)
      const deep = H - ground
      c.globalAlpha = 0.62
      for (let y = 0; y < deep; y++) {
        const from = ground - 1 - y * 1.9
        if (from < 0) break
        const sway = Math.round(Math.sin(y * 0.62 + t * 1.7) * (0.4 + y * 0.05) + Math.sin(y * 0.21 - t * 1.1) * y * 0.035)
        c.drawImage(above, 0, from, W, 1, sway, ground + y, W, 1)
      }
      c.globalAlpha = 1
      // Darker lanes keep the reflection from looking like a mirror
      for (let y = 0; y < deep; y += 7) px(c, 0, ground + y, W, 1, 'rgba(8,6,26,0.45)')
      px(c, 0, ground, W, 1, '#5a4690')
      // Cars
      cars.slice(0, Math.round(traffic * cars.length)).forEach((k) => {
        k.x += k.v * dt
        if (k.x > W + 40) k.x = -40
        if (k.x < -40) k.x = W + 40
        const d = k.v > 0 ? 1 : -1
        const y = ground + (k.lane ? 5 : 20)
        const x = Math.round(k.x)
        px(c, x - 13, y, 26, 6, mix(k.col, '#120c2c', 0.35))
        px(c, x - 7, y - 4, 13, 4, '#141030')
        px(c, x - 6, y - 3, 5, 3, '#5fd8f0')
        px(c, x + 1, y - 3, 4, 3, '#5fd8f0')
        px(c, x - 13, y, 26, 1, mix(k.col, '#ffffff', 0.3))
        px(c, x - 9, y + 5, 5, 3, '#06040f')
        px(c, x + 5, y + 5, 5, 3, '#06040f')
        px(c, d > 0 ? x + 12 : x - 13, y + 1, 2, 2, '#fff3c4')
        px(c, d > 0 ? x - 13 : x + 12, y + 1, 1, 3, '#ff3048')
        for (let j = 0; j < 4; j++) px(c, d > 0 ? x + 14 + j * 6 : x - 20 - j * 6, y + 2 - (j >> 1), 6, 2 + (j >> 1) * 2, rgba('#fff3c4', 0.22 - j * 0.05))
        px(c, x - 12, y + 9, 24, 1, rgba(k.col, 0.35))
        px(c, d > 0 ? x - 14 : x + 12, y + 9, 2, 6, rgba('#ff3048', 0.4))
      })
      // Rain and the rings it makes on the road
      const n = Math.round(drops.length * wet)
      c.fillStyle = 'rgba(176,190,255,0.34)'
      for (let i = 0; i < n; i++) {
        const d = drops[i]
        d.y += d.v * dt
        d.x -= d.v * dt * 0.14
        if (d.y > ground + (i % deep)) {
          if (splash.length < 90) splash.push({ x: d.x, y: d.y, a: 1 })
          d.y = -8 - R() * 30
          d.x = R() * W * 1.15
        }
        c.fillRect(Math.round(d.x), Math.round(d.y), 1, Math.round(d.l * 0.6))
        c.fillRect(Math.round(d.x - 1), Math.round(d.y + d.l * 0.6), 1, Math.round(d.l * 0.4))
      }
      splash = splash.filter((s) => (s.a -= dt * 4.5) > 0)
      for (const s of splash) {
        const r = Math.round((1 - s.a) * 3) + 1
        px(c, s.x - r, s.y, 1, 1, rgba('#cfd8ff', s.a * 0.7))
        px(c, s.x + r, s.y, 1, 1, rgba('#cfd8ff', s.a * 0.7))
      }
    }
  }
}
