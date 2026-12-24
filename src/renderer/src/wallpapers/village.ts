import type { Opts, Scene } from './types'
import { glowSprite, mix, num, rng, scene2d, snowfall, stamp, surface, TAU, vertical, VH, type C2 } from './util'

// Snowy Village: a valley at night with lit windows, a decorated tree on the green and northern lights.

const TREE_LIGHTS = ['#ff5a4a', '#ffd257', '#5ad07c', '#5aa9ff', '#ff9a3d']

export function village(canvas: HTMLCanvasElement, first: Opts): Scene {
  let vw = 1600
  let sky!: HTMLCanvasElement
  let far!: HTMLCanvasElement
  let near!: HTMLCanvasElement
  let glowL!: HTMLCanvasElement
  let chimneys: [number, number][] = []
  let bulbs: { x: number; y: number; c: number; p: number }[] = []
  let stars: { x: number; y: number; s: number; p: number }[] = []
  let puffs: { x: number; y: number; r: number; a: number }[] = []
  let owed = 0
  const [aur, ac] = surface(160, 72)
  const snow = snowfall(17, 460)
  const halo = TREE_LIGHTS.map((c) => glowSprite(c, 64, 0.9))
  const starS = glowSprite('#ffe9a8', 128, 1)
  const puffS = glowSprite('#aab8d6', 96)

  const pine = (c: C2, r: () => number, x: number, base: number, h: number, dark: string, snowCol: string, cover = 1) => {
    const w = h * 0.46
    c.fillStyle = '#1a1418'
    c.fillRect(x - h * 0.02, base - h * 0.1, h * 0.04, h * 0.1)
    const tiers = Math.max(5, Math.round(h / 26))
    for (let i = tiers - 1; i >= 0; i--) {
      const u = (i + 1) / tiers
      const y = base - h + u * h * 0.93
      const ww = w * Math.pow(u, 0.85) * (0.92 + r() * 0.16)
      const th = (h / tiers) * 1.75
      const edge = (g: string, lift: number, shrink: number) => {
        c.fillStyle = g
        c.beginPath()
        c.moveTo(x, y - th)
        const n = 5
        for (let k = 0; k <= n; k++) {
          const q = k / n
          c.lineTo(x + (ww / 2) * shrink * (1 - q * 2 * 1) * 1, y - lift + (k % 2 ? -th * 0.12 : 0) + Math.sin(q * Math.PI) * th * 0.1)
        }
        c.closePath()
        c.fill()
      }
      edge(dark, 0, 1)
      if (cover) {
        c.globalAlpha = 0.88 * cover
        edge(snowCol, th * 0.3, 0.74)
        c.globalAlpha = 1
      }
    }
  }

  /** The big trees in front: drooping boughs, each carrying its own snow. */
  const tallPine = (c: C2, r: () => number, x: number, base: number, h: number) => {
    c.fillStyle = '#120f16'
    c.fillRect(x - h * 0.018, base - h * 0.9, h * 0.036, h * 0.9)
    const rows = Math.round(h / 17)
    for (let i = rows; i >= 1; i--) {
      const u = i / rows
      const y = base - h + u * h * 0.93
      const reach = h * 0.25 * Math.pow(u, 0.8)
      for (const side of r() < 0.5 ? [-1, 1] : [1, -1]) {
        const len = reach * (0.78 + r() * 0.36)
        const droop = len * (0.3 + r() * 0.16)
        const tipX = x + side * len
        const tipY = y + droop
        const thick = 9 + h * 0.028
        c.fillStyle = mix('#0a1826', '#17324a', r() * 0.75)
        c.beginPath()
        c.moveTo(x, y - thick)
        c.quadraticCurveTo(x + side * len * 0.55, y - thick * 0.3, tipX, tipY)
        // Ragged needles underneath
        for (let k = 1; k <= 7; k++) {
          const q = 1 - k / 7
          const yy = y + droop * q * q
          c.lineTo(x + side * len * (q + 0.07), yy + thick * (0.9 + r() * 0.8))
          c.lineTo(x + side * len * q, yy + thick * 0.35)
        }
        c.closePath()
        c.fill()
        c.fillStyle = `rgba(${176 + r() * 40},${196 + r() * 30},222,${0.5 + r() * 0.35})`
        c.beginPath()
        const a = 0.18 + r() * 0.2
        c.moveTo(x + side * len * a, y - thick * 0.75)
        c.quadraticCurveTo(x + side * len * 0.62, y - thick * 0.45, tipX - side * 3, tipY - 1)
        c.quadraticCurveTo(x + side * len * 0.6, y + thick * 0.25, x + side * len * a, y - thick * 0.2)
        c.fill()
      }
    }
  }

  return scene2d(canvas, first, {
    paint(w, layer) {
      vw = w
      const r = rng(24)
      chimneys = []
      bulbs = []
      puffs = []
      stars = Array.from({ length: 150 }, () => ({ x: r() * w, y: r() * 430, s: 0.8 + r() * r() * 2.4, p: r() * TAU }))
      const lit: [number, number, number, number][] = []
      const mx = w * 0.79

      sky = layer((c) => {
        c.fillStyle = vertical(c, 0, 640, [[0, '#050a1c'], [0.4, '#0d1b3d'], [0.75, '#234069'], [1, '#4c6d92']])
        c.fillRect(0, 0, w, VH)
        const g = c.createRadialGradient(mx, 150, 20, mx, 150, 330)
        g.addColorStop(0, 'rgba(226,236,255,0.5)')
        g.addColorStop(0.25, 'rgba(180,205,250,0.17)')
        g.addColorStop(1, 'rgba(150,180,240,0)')
        c.fillStyle = g
        c.fillRect(0, 0, w, 520)
        const m = c.createRadialGradient(mx - 12, 138, 5, mx, 150, 46)
        m.addColorStop(0, '#fffdf4')
        m.addColorStop(1, '#d5dff0')
        c.fillStyle = m
        c.beginPath()
        c.arc(mx, 150, 42, 0, TAU)
        c.fill()
        c.fillStyle = 'rgba(150,168,200,0.32)'
        for (const [x, y, s] of [[-14, -8, 9], [10, 12, 12], [16, -16, 6], [-8, 20, 6]]) (c.beginPath(), c.arc(mx + x, 150 + y, s, 0, TAU), c.fill())
      })

      far = layer((c) => {
        const ridge = (y: number, amp: number, seed: number, rock: string, white: string) => {
          const pts: [number, number][] = []
          for (let x = -40; x <= w + 40; x += 34) pts.push([x, y - (Math.abs(Math.sin(x * 0.0031 + seed)) + 0.45 * Math.abs(Math.sin(x * 0.0083 + seed * 2.3))) * amp - (r() - 0.5) * amp * 0.2])
          c.fillStyle = white
          c.beginPath()
          c.moveTo(-40, VH)
          pts.forEach(([x, yy]) => c.lineTo(x, yy))
          c.lineTo(w + 40, VH)
          c.fill()
          // Bare rock on the sides facing away from the moon
          c.fillStyle = rock
          for (let i = 1; i < pts.length - 1; i++) {
            const [x, yy] = pts[i]
            if (yy > pts[i - 1][1]) continue
            for (let k = 0; k < 3; k++) {
              const x0 = x - 6 - k * 16 - r() * 8
              const y0 = yy + 14 + k * 24 + r() * 16
              c.beginPath()
              c.moveTo(x0, y0)
              c.lineTo(x0 - 18 - r() * 22, y0 + 42 + r() * 40)
              c.lineTo(x0 + 4 + r() * 8, y0 + 34 + r() * 30)
              c.fill()
            }
          }
          c.fillStyle = vertical(c, y - amp, y + 90, [[0, 'rgba(90,125,165,0)'], [1, 'rgba(90,125,165,0.75)']])
          c.fillRect(0, y - amp, w, 400)
        }
        ridge(520, 190, 1.2, '#30496d', '#8fa8c9')
        ridge(560, 120, 4.1, '#2a4263', '#a5bad6')
        for (const [base, hh, n, col, sn] of [[596, 62, 52, '#24405a', '#7d97b5'], [626, 88, 38, '#18304a', '#93abc6']] as const)
          for (let i = 0; i < n; i++) pine(c, r, ((i + r()) / n) * w, base + r() * 12, hh * (0.7 + r() * 0.6), col, sn, 0.75)
      })

      const drift = (c: C2, y: number, amp: number, seed: number, top: string, low: string) => {
        c.fillStyle = vertical(c, y - amp, y + 190, [[0, top], [1, low]])
        c.beginPath()
        c.moveTo(0, VH)
        for (let x = 0; x <= w + 16; x += 16) c.lineTo(x, y + Math.sin(x * 0.0037 + seed) * amp + Math.sin(x * 0.0091 + seed * 2) * amp * 0.3)
        c.lineTo(w + 16, VH)
        c.fill()
      }
      const house = (c: C2, x: number, y: number, s: number, wall: string, door: string, kind = 0) => {
        c.save()
        c.translate(x, y)
        c.scale(s, s)
        // Side wall, then the gable end facing us
        c.fillStyle = mix(wall, '#0a1022', 0.42)
        c.fillRect(56, -70, 92, 72)
        c.fillStyle = mix(wall, '#0a1022', 0.16)
        c.beginPath()
        c.moveTo(-56, 2)
        c.lineTo(-56, -70)
        c.lineTo(0, -132)
        c.lineTo(56, -70)
        c.lineTo(56, 2)
        c.fill()
        c.strokeStyle = 'rgba(0,0,0,0.16)'
        c.lineWidth = 1.4
        for (let k = 1; k < 9; k++) (c.beginPath(), c.moveTo(-55, -k * 9), c.lineTo(55, -k * 9), c.stroke())
        // Snowy roof with a thick rounded edge
        c.fillStyle = '#7f96b8'
        c.beginPath()
        c.moveTo(0, -140)
        c.lineTo(100, -140)
        c.lineTo(160, -66)
        c.lineTo(64, -66)
        c.fill()
        c.fillStyle = '#b3c6df'
        c.beginPath()
        c.moveTo(0, -141)
        c.lineTo(100, -141)
        c.lineTo(152, -77)
        c.lineTo(58, -77)
        c.fill()
        c.strokeStyle = '#dfe9f6'
        c.lineWidth = 11
        c.lineCap = c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(-64, -66)
        c.lineTo(0, -137)
        c.lineTo(64, -66)
        c.stroke()
        // Chimney
        c.fillStyle = '#4a2f33'
        c.fillRect(84, -172, 20, 40)
        c.fillStyle = '#e4edf8'
        c.beginPath()
        c.roundRect(80, -178, 28, 10, 5)
        c.fill()
        chimneys.push([x + 94 * s, y - 180 * s])
        const pane = (px: number, py: number, pw: number, ph: number) => {
          c.fillStyle = vertical(c, py, py + ph, [[0, '#ffe7a3'], [1, '#ff9f3f']])
          c.fillRect(px, py, pw, ph)
          c.strokeStyle = '#3a2220'
          c.lineWidth = 2.6
          c.strokeRect(px, py, pw, ph)
          c.lineWidth = 1.6
          c.beginPath()
          c.moveTo(px + pw / 2, py)
          c.lineTo(px + pw / 2, py + ph)
          c.moveTo(px, py + ph / 2)
          c.lineTo(px + pw, py + ph / 2)
          c.stroke()
          c.fillStyle = '#e6eef9'
          c.beginPath()
          c.roundRect(px - 3, py + ph, pw + 6, 5, 2.5)
          c.fill()
          lit.push([x + (px + pw / 2) * s, y + (py + ph / 2) * s, Math.max(pw, ph) * s, 1])
        }
        pane(-42, -58, 24, 28)
        pane(18, -58, 24, 28)
        pane(-10, -104, 20, 22)
        pane(74, -52, 22, 26)
        pane(112, -52, 22, 26)
        c.fillStyle = door
        c.beginPath()
        c.roundRect(-12, -40, 24, 42, [12, 12, 0, 0])
        c.fill()
        // Wreath
        c.strokeStyle = '#2f7a49'
        c.lineWidth = 3
        c.beginPath()
        c.arc(0, -24, 5.5, 0, TAU)
        c.stroke()
        c.fillStyle = '#e23b35'
        c.fillRect(-1.6, -19.5, 3.2, 3.2)
        if (kind) {
          c.fillStyle = mix(wall, '#0a1022', 0.24)
          c.fillRect(-20, -196, 40, 80)
          c.fillStyle = '#c4d3e8'
          c.beginPath()
          c.moveTo(-28, -194)
          c.lineTo(0, -286)
          c.lineTo(28, -194)
          c.fill()
          c.fillStyle = '#8aa0c0'
          c.beginPath()
          c.moveTo(0, -286)
          c.lineTo(28, -194)
          c.lineTo(4, -194)
          c.fill()
          c.fillStyle = '#ffc765'
          c.beginPath()
          c.roundRect(-8, -178, 16, 28, [8, 8, 0, 0])
          c.fill()
          lit.push([x, y - 164 * s, 30 * s, 1])
          c.strokeStyle = '#ffe6a6'
          c.lineWidth = 2.4
          c.beginPath()
          c.moveTo(0, -304)
          c.lineTo(0, -284)
          c.moveTo(-6, -297)
          c.lineTo(6, -297)
          c.stroke()
        }
        // Snow banked against the walls
        c.fillStyle = '#c3d2e8'
        c.beginPath()
        c.ellipse(-46, 4, 24, 9, 0, 0, TAU)
        c.ellipse(36, 5, 28, 9, 0, 0, TAU)
        c.ellipse(112, 5, 44, 10, 0, 0, TAU)
        c.fill()
        c.restore()
      }

      // Windows hidden behind a nearer house must not glow through it
      const cover = (x: number, y: number, s: number) => {
        for (let i = lit.length - 1; i >= 0; i--) if (lit[i][0] > x - 95 * s && lit[i][0] < x + 185 * s && lit[i][1] > y - 175 * s) lit.splice(i, 1)
      }
      near = layer((c) => {
        const at = (u: number) => w / 2 + (u - 0.5) * Math.min(w, 1750)
        drift(c, 652, 12, 0.6, '#a9bfdc', '#6f8bb2')
        house(c, at(0.17), 672, 0.62, '#6d4136', '#7c2222')
        house(c, at(0.335), 664, 0.6, '#5f5a4a', '#23506b', 1)
        house(c, at(0.61), 668, 0.6, '#744b3a', '#1f5a3c')
        house(c, at(0.79), 676, 0.66, '#4f5d6e', '#8a2a25')
        for (const u of [0.07, 0.115, 0.265, 0.7, 0.74, 0.91, 0.96]) pine(c, r, at(u), 688 + r() * 10, 120 + r() * 60, '#13283a', '#a9bdd6')
        drift(c, 712, 14, 2.4, '#bccde4', '#7a95ba')
        cover(at(0.245), 752, 0.98)
        house(c, at(0.245), 752, 0.98, '#7a3b31', '#1f4c3a')
        cover(at(0.725), 758, 1.02)
        house(c, at(0.725), 758, 1.02, '#665442', '#7c2222')
        // The tree on the green
        const tx = at(0.5)
        pine(c, r, tx, 776, 270, '#12382c', '#9fc0c4', 0.45)
        for (let k = 0; k < 74; k++) {
          const u = Math.pow(r(), 0.7)
          bulbs.push({ x: tx + (r() - 0.5) * 114 * Math.pow(u, 0.9), y: 776 - 262 + u * 232, c: k % 5, p: r() * TAU })
        }
        drift(c, 792, 16, 4.6, '#d3dfef', '#8aa3c6')
        // A path trodden to the tree, a fence, and tall pines closing in the sides
        c.fillStyle = 'rgba(96,124,164,0.42)'
        c.beginPath()
        c.moveTo(tx - 16, 792)
        c.quadraticCurveTo(tx - 70, 840, tx - 170, VH)
        c.lineTo(tx - 40, VH)
        c.quadraticCurveTo(tx + 10, 838, tx + 12, 792)
        c.fill()
        const post = (x: number, y: number) => {
          c.fillStyle = '#3b2b2c'
          c.fillRect(x, y - 40, 9, 46)
          c.fillStyle = '#eef4fb'
          c.beginPath()
          c.roundRect(x - 2, y - 46, 13, 9, 4)
          c.fill()
        }
        for (const side of [0, 1]) {
          const x0 = side ? at(0.72) : at(0.1)
          c.strokeStyle = '#3b2b2c'
          c.lineWidth = 5
          for (const dy of [-28, -12]) (c.beginPath(), c.moveTo(x0, 838 + dy), c.lineTo(x0 + 300, 846 + dy), c.stroke())
          c.strokeStyle = '#e6eef9'
          c.lineWidth = 3
          for (const dy of [-31.5, -15.5]) (c.beginPath(), c.moveTo(x0, 838 + dy), c.lineTo(x0 + 300, 846 + dy), c.stroke())
          for (let k = 0; k <= 5; k++) post(x0 + k * 59, 838 + k * 1.6)
        }
        drift(c, 868, 12, 1.1, '#e2eaf5', '#a3b8d6')
        tallPine(c, r, w * 0.015, 915, 560)
        tallPine(c, r, w * 0.105, 935, 380)
        tallPine(c, r, w * 0.985, 915, 610)
        tallPine(c, r, w * 0.9, 940, 360)
      })
      // All the window light, painted once
      const warm = glowSprite('#ffa347', 128)
      glowL = layer((c) => {
        c.globalCompositeOperation = 'lighter'
        for (const [x, y, s] of lit) {
          stamp(c, warm, x, y, s * 6.5, 0.4)
          c.globalAlpha = 0.24
          c.drawImage(warm, x - s * 2.6, y + s * 1.5, s * 5.2, s * 2.6)
        }
        stamp(c, warm, w / 2, 800, 520, 0.25)
      }, 0.5)
    },
    draw(c, t, dt, o) {
      const north = num(o, 'aurora')
      c.drawImage(sky, 0, 0, vw, VH)
      c.fillStyle = '#eef3ff'
      for (const s of stars) (c.globalAlpha = 0.35 + 0.45 * Math.sin(t * 1.1 + s.p * 3)), c.globalAlpha > 0 && c.fillRect(s.x, s.y, s.s, s.s)
      if (north > 0) {
        // Curtains drawn very small, then stretched: soft edges for almost no work
        ac.clearRect(0, 0, 160, 72)
        ac.globalCompositeOperation = 'lighter'
        for (let band = 0; band < 3; band++)
          for (let x = 0; x < 160; x++) {
            const q = x * 0.045 + band * 2.1
            const foot = 40 + band * 5 + Math.sin(q + t * 0.11) * 9 + Math.sin(q * 2.3 - t * 0.17) * 4
            const len = 26 + Math.sin(q * 1.7 + t * 0.23) * 9
            const a = Math.max(0, 0.5 + 0.5 * Math.sin(q * 0.9 - t * 0.13 + band)) * (0.62 + 0.38 * Math.sin(x * 0.9 + t * 0.9 + band * 4))
            const g = ac.createLinearGradient(0, foot - len, 0, foot + 4)
            g.addColorStop(0, 'rgba(120,70,220,0)')
            g.addColorStop(0.45, `rgba(70,150,200,${0.2 * a})`)
            g.addColorStop(0.86, `rgba(70,255,170,${0.6 * a})`)
            g.addColorStop(1, 'rgba(90,255,190,0)')
            ac.fillStyle = g
            ac.fillRect(x, foot - len, 1, len + 5)
          }
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = north * 1.1 > 1 ? 1 : north * 1.1
        c.imageSmoothingQuality = 'high'
        c.drawImage(aur, 0, 0, 160, 72, 0, -40, vw, 560)
        c.globalCompositeOperation = 'source-over'
      }
      c.globalAlpha = 1
      c.drawImage(far, 0, 0, vw, VH)
      const wind = (num(o, 'wind') - 0.3) * 1.1
      const fall = num(o, 'snow')
      snow(c, vw, t, dt, fall, wind, 0.8, 0, 0.45)
      // Chimney smoke
      owed += dt * 5
      while (owed > 1) {
        owed--
        const ch = chimneys[Math.floor(Math.random() * chimneys.length)]
        if (ch) puffs.push({ x: ch[0], y: ch[1], r: 7, a: 0.5 })
      }
      puffs = puffs.filter((p) => (p.a -= dt * 0.085) > 0)
      for (const p of puffs) {
        p.y -= dt * 15
        p.x += dt * (4 + wind * 34)
        p.r += dt * 6
        stamp(c, puffS, p.x, p.y, p.r * 2.6, p.a * 0.7)
      }
      c.globalAlpha = 1
      c.drawImage(near, 0, 0, vw, VH)
      c.globalCompositeOperation = 'lighter'
      c.globalAlpha = 0.9 + 0.1 * Math.sin(t * 2.1) * Math.sin(t * 1.3)
      c.drawImage(glowL, 0, 0, vw, VH)
      for (const b of bulbs) stamp(c, halo[b.c], b.x, b.y, 21, 0.45 + 0.55 * Math.sin(t * 2 + b.p * 4))
      stamp(c, starS, vw / 2, 508, 92 + Math.sin(t * 2.4) * 8, 1)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
      snow(c, vw, t, dt, fall, wind, 1, 0.45, 1)
    }
  })
}
