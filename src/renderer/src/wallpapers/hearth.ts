import type { Opts, Scene } from './types'
import { clamp, glowSprite, lerp, mix, num, rng, scene2d, snowfall, stamp, TAU, vertical, VH, type C2 } from './util'

// Fireplace: a stone hearth at Christmas. The flames are a small shader picture (about 300 pixels wide);
// their brightness drives the light on the whole room.

const FLAME = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform float t, tall, seed;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec2 p = vec2((uv.x-.5)*2., uv.y);
  float sway = (fbm(vec2(p.x*1.2, p.y*1.1-t*.9))-.5);
  p.x += sway*p.y*1.1;
  // Tongues of different heights along the logs
  float w = fbm(vec2(p.x*2.6+seed, t*.55));
  float top = tall*(.42+.75*w)*(1.-pow(abs(p.x)*1.08,2.6));
  float body = fbm(vec2(p.x*4.2, p.y*2.3-t*2.1)+sway);
  float f = top - p.y + (body-.5)*(.34+p.y*.75);
  float lick0 = n(vec2(p.x*9., t*2.));
  float heat = smoothstep(0.,.62,f)*smoothstep(1.05,.72,abs(p.x));
  heat *= smoothstep(.0,.13,uv.y + .05*lick0);
  float lick = fbm(vec2(p.x*7.,p.y*4.-t*3.2));
  heat *= .72+.5*lick;
  vec3 c = mix(vec3(.55,.05,.0), vec3(1.,.34,.03), smoothstep(.05,.42,heat));
  c = mix(c, vec3(1.,.72,.2), smoothstep(.42,.86,heat));
  c = mix(c, vec3(1.,.95,.72), smoothstep(.9,1.25,heat));
  float a = smoothstep(.04,.34,heat);
  o = vec4(c*a, a);
}`

function flames() {
  const cv = document.createElement('canvas')
  cv.width = 300
  cv.height = 230
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' })
  if (!gl) return null
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }'], [gl.FRAGMENT_SHADER, FLAME]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, 'p')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const ut = gl.getUniformLocation(p, 't')
  const uh = gl.getUniformLocation(p, 'tall')
  const us = gl.getUniformLocation(p, 'seed')
  return {
    cv,
    draw(t: number, tall: number) {
      gl.uniform1f(ut, t)
      gl.uniform1f(uh, tall)
      gl.uniform1f(us, 3.7)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    lose: () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

const LIGHTS = ['#ff5a4a', '#ffd257', '#5ad07c', '#5aa9ff']
const FLOOR = 770

export function hearth(canvas: HTMLCanvasElement, first: Opts): Scene {
  let vw = 1600
  let room!: HTMLCanvasElement
  let front!: HTMLCanvasElement
  let shade!: HTMLCanvasElement
  let bulbs: { x: number; y: number; c: number; p: number; s: number }[] = []
  let candles: [number, number][] = []
  let embers: { x: number; y: number; vx: number; vy: number; a: number }[] = []
  let win = { x: 0, y: 0, w: 0, h: 0 }
  let burn = 0
  const fire = flames()
  const halo = LIGHTS.map((c) => glowSprite(c, 64, 0.9))
  const warm = glowSprite('#ff8a2e', 256)
  const amber = glowSprite('#ffb45a', 128, 0.9)
  const snow = snowfall(8, 90)

  const needles = (c: C2, r: () => number, x: number, y: number, len: number, ang: number, cols: string[]) => {
    for (let k = 0; k < 9; k++) {
      c.strokeStyle = cols[Math.floor(r() * cols.length)]
      c.lineWidth = 1.6
      const a = ang + (r() - 0.5) * 1.5
      const l = len * (0.5 + r() * 0.6)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      c.stroke()
    }
  }

  return scene2d(canvas, first, {
    paint(w, layer) {
      vw = w
      const r = rng(63)
      const cx = w / 2
      bulbs = []
      candles = []
      embers = []
      const bx = cx - 175 // fire opening
      const by = 430
      const bw = 350
      const bh = FLOOR - by - 24
      win = { x: cx - 640, y: 130, w: 210, h: 330 }

      room = layer((c) => {
        // Panelled wall
        c.fillStyle = vertical(c, 0, FLOOR, [[0, '#2a1a17'], [1, '#3a231b']])
        c.fillRect(0, 0, w, FLOOR)
        for (let x = (cx % 92) - 92; x < w; x += 92) {
          c.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`
          c.fillRect(x, 0, 92, FLOOR)
          c.fillStyle = 'rgba(0,0,0,0.42)'
          c.fillRect(x, 0, 3, FLOOR)
          c.fillStyle = 'rgba(255,190,130,0.06)'
          c.fillRect(x + 3, 0, 2, FLOOR)
          for (let k = 0; k < 7; k++) {
            c.strokeStyle = 'rgba(0,0,0,0.1)'
            c.lineWidth = 1 + r()
            const xx = x + 8 + r() * 76
            c.beginPath()
            c.moveTo(xx, 0)
            c.bezierCurveTo(xx + (r() - 0.5) * 14, 250, xx + (r() - 0.5) * 14, 520, xx + (r() - 0.5) * 8, FLOOR)
            c.stroke()
          }
        }
        // Floorboards
        c.fillStyle = '#2d1a12'
        c.fillRect(0, FLOOR, w, VH - FLOOR)
        for (let k = -26; k < 27; k++) {
          c.strokeStyle = 'rgba(0,0,0,0.4)'
          c.lineWidth = 2
          c.beginPath()
          c.moveTo(cx + k * 62, FLOOR)
          c.lineTo(cx + k * 104, VH)
          c.stroke()
        }
        c.fillStyle = '#1c100c'
        c.fillRect(0, FLOOR - 26, w, 26)
        c.fillStyle = 'rgba(255,190,130,0.1)'
        c.fillRect(0, FLOOR - 26, w, 2)

        // Window onto the snow
        const { x: wx, y: wy, w: ww, h: wh } = win
        c.fillStyle = vertical(c, wy, wy + wh, [[0, '#0a1530'], [1, '#33527c']])
        c.fillRect(wx, wy, ww, wh)
        c.fillStyle = '#8ba4c6'
        c.beginPath()
        c.moveTo(wx, wy + wh)
        c.lineTo(wx, wy + wh - 62)
        c.quadraticCurveTo(wx + ww * 0.5, wy + wh - 98, wx + ww, wy + wh - 48)
        c.lineTo(wx + ww, wy + wh)
        c.fill()
        c.fillStyle = '#14283c'
        for (const [px, ph] of [[34, 96], [76, 66], [168, 112]]) for (let k = 0; k < 4; k++) (c.beginPath(), c.moveTo(wx + px, wy + wh - 60 - ph + k * ph * 0.2), c.lineTo(wx + px + 10 + k * 6, wy + wh - 60 - ph * 0.6 + k * ph * 0.2), c.lineTo(wx + px - 10 - k * 6, wy + wh - 60 - ph * 0.6 + k * ph * 0.2), c.fill())
        c.fillStyle = '#eef3ff'
        c.beginPath()
        c.arc(wx + 142, wy + 70, 19, 0, TAU)
        c.fill()

        // Stone chimney breast
        const stone = (x0: number, y0: number, x1: number, y1: number) => {
          c.fillStyle = '#1d1714'
          c.fillRect(x0, y0, x1 - x0, y1 - y0)
          let y = y0
          while (y < y1 - 6) {
            const h = Math.min(34 + r() * 26, y1 - y)
            let x = x0
            while (x < x1 - 4) {
              const sw = Math.min(44 + r() * 72, x1 - x)
              const base = mix(['#6b5a4d', '#7a685a', '#5b4d45', '#80705f', '#665850'][Math.floor(r() * 5)], '#1a1210', 0.2 + r() * 0.26)
              c.fillStyle = base
              c.beginPath()
              c.roundRect(x + 2.5, y + 2.5, sw - 5, h - 5, [9 + r() * 9, 7 + r() * 9, 9 + r() * 9, 7 + r() * 9])
              c.fill()
              c.fillStyle = 'rgba(255,220,180,0.09)'
              c.beginPath()
              c.roundRect(x + 6, y + 4, sw - 14, 5, 3)
              c.fill()
              c.fillStyle = 'rgba(0,0,0,0.24)'
              c.beginPath()
              c.roundRect(x + 6, y + h - 11, sw - 12, 7, 4)
              c.fill()
              for (let k = 0; k < 6; k++) (c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,225,190,0.05)'), c.fillRect(x + 7 + r() * (sw - 20), y + 6 + r() * (h - 16), 2 + r() * 8, 1.5 + r() * 2)
              x += sw
            }
            y += h
          }
        }
        stone(cx - 235, 0, cx + 235, 330)
        stone(cx - 305, 330, cx + 305, FLOOR + 4)

        // Firebox
        c.fillStyle = '#0a0605'
        c.beginPath()
        c.moveTo(bx, by + bh + 24)
        c.lineTo(bx, by + 60)
        c.quadraticCurveTo(cx, by - 46, bx + bw, by + 60)
        c.lineTo(bx + bw, by + bh + 24)
        c.closePath()
        c.fill()
        c.save()
        c.clip()
        for (let row = 0; row < 16; row++)
          for (let k = -1; k < 9; k++) {
            c.fillStyle = mix('#4a2217', '#0b0605', 0.35 + r() * 0.3)
            c.fillRect(bx + k * 48 + (row % 2) * 24 + 2, by - 20 + row * 22 + 2, 44, 18)
          }
        const g = c.createRadialGradient(cx, by + bh, 30, cx, by + bh - 40, 280)
        g.addColorStop(0, 'rgba(20,6,2,0)')
        g.addColorStop(1, 'rgba(4,2,2,0.86)')
        c.fillStyle = g
        c.fillRect(bx, by - 50, bw, bh + 90)
        c.restore()
        // Arch stones
        for (let k = 0; k < 11; k++) {
          const u = k / 10
          const px = lerp(bx - 6, bx + bw + 6, u)
          const py = by + 60 - Math.sin(u * Math.PI) * 58
          c.save()
          c.translate(px, py)
          c.rotate((u - 0.5) * 0.62)
          c.fillStyle = mix('#8a7866', '#1a1210', 0.18 + r() * 0.2)
          c.beginPath()
          c.roundRect(-18, -46, 36, 48, 7)
          c.fill()
          c.fillStyle = 'rgba(0,0,0,0.25)'
          c.fillRect(-15, -4, 30, 5)
          c.restore()
        }
        // Hearth slab
        c.fillStyle = '#4b3f38'
        c.beginPath()
        c.roundRect(cx - 345, FLOOR - 14, 690, 38, 6)
        c.fill()
        c.fillStyle = 'rgba(255,205,150,0.18)'
        c.fillRect(cx - 342, FLOOR - 13, 684, 3)
        // Rug
        c.fillStyle = '#6e1f1e'
        c.beginPath()
        c.ellipse(cx, 868, 420, 54, 0, 0, TAU)
        c.fill()
        c.strokeStyle = '#d8b46a'
        c.lineWidth = 4
        c.beginPath()
        c.ellipse(cx, 867, 392, 45, 0, 0, TAU)
        c.stroke()
        c.strokeStyle = '#2f5a3f'
        c.lineWidth = 9
        c.beginPath()
        c.ellipse(cx, 867, 340, 34, 0, 0, TAU)
        c.stroke()
      })

      front = layer((c) => {
        // Logs on a grate (in front of the back wall, behind the flames' feet)
        const log = (x: number, y: number, len: number, rad: number, ang: number) => {
          c.save()
          c.translate(x, y)
          c.rotate(ang)
          c.fillStyle = vertical(c, -rad, rad, [[0, '#6a3a20'], [0.4, '#38201a'], [1, '#150b09']])
          c.beginPath()
          c.roundRect(-len / 2, -rad, len, rad * 2, rad * 0.7)
          c.fill()
          for (let k = 0; k < 12; k++) (c.fillStyle = r() < 0.4 ? 'rgba(255,110,30,0.5)' : 'rgba(0,0,0,0.35)'), c.fillRect(-len / 2 + 10 + r() * (len - 30), -rad + 3 + r() * rad * 1.4, 8 + r() * 24, 2)
          c.fillStyle = '#a06a3c'
          c.beginPath()
          c.ellipse(len / 2 - 4, 0, rad * 0.45, rad * 0.92, 0, 0, TAU)
          c.fill()
          c.strokeStyle = '#5c3620'
          c.lineWidth = 1.5
          for (const q of [0.62, 0.32]) (c.beginPath(), c.ellipse(len / 2 - 4, 0, rad * 0.45 * q, rad * 0.92 * q, 0, 0, TAU), c.stroke())
          c.restore()
        }
        log(cx - 34, FLOOR - 42, 218, 19, 0.05)
        log(cx + 42, FLOOR - 40, 196, 18, -0.08)
        log(cx + 4, FLOOR - 70, 178, 16, 0.16)
        c.fillStyle = '#0d0a0a'
        c.fillRect(cx - 142, FLOOR - 26, 284, 6)
        for (const x of [-138, -70, 0, 66, 132]) (c.beginPath(), c.roundRect(cx + x - 4, FLOOR - 52, 8, 36, 4), c.fill())

        // Mantel beam
        c.fillStyle = vertical(c, 300, 350, [[0, '#7a4a2a'], [0.25, '#5a3420'], [1, '#2a170f']])
        c.beginPath()
        c.roundRect(cx - 352, 302, 704, 46, 6)
        c.fill()
        c.fillStyle = 'rgba(255,214,160,0.2)'
        c.fillRect(cx - 348, 303, 696, 3)
        for (let k = 0; k < 24; k++) (c.fillStyle = 'rgba(0,0,0,0.16)'), c.fillRect(cx - 340 + r() * 600, 310 + r() * 32, 30 + r() * 90, 1.6)

        // Candles and a clock
        for (const [dx, h] of [[-300, 62], [-268, 44], [268, 50], [302, 70]]) {
          c.fillStyle = vertical(c, 302 - h, 302, [[0, '#fff0cf'], [1, '#c8a984']])
          c.beginPath()
          c.roundRect(cx + dx - 9, 302 - h, 18, h, 3)
          c.fill()
          candles.push([cx + dx, 302 - h - 9])
        }
        c.fillStyle = '#4b2a18'
        c.beginPath()
        c.roundRect(cx - 44, 214, 88, 90, [44, 44, 6, 6])
        c.fill()
        c.fillStyle = '#efe0c0'
        c.beginPath()
        c.arc(cx, 256, 30, 0, TAU)
        c.fill()
        c.strokeStyle = '#3a2418'
        c.lineWidth = 3
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(cx, 256)
        c.lineTo(cx - 4, 236)
        c.moveTo(cx, 256)
        c.lineTo(cx + 12, 248)
        c.stroke()

        // Garland along the mantel
        const green = ['#1f4a30', '#2a6040', '#173823', '#37744c']
        const swag = (u: number) => 322 + Math.abs(Math.sin(u * Math.PI * 4)) * 26
        for (let k = 0; k <= 150; k++) {
          const u = k / 150
          const x = cx - 350 + u * 700
          needles(c, r, x, swag(u), 19, r() * TAU, green)
          if (k % 6 === 3) bulbs.push({ x, y: swag(u) + (r() - 0.5) * 10, c: k % 4, p: r() * TAU, s: 24 })
          if (k % 19 === 9) for (let b = 0; b < 3; b++) (c.fillStyle = '#c22a2a'), c.beginPath(), c.arc(x + (b - 1) * 7, swag(u) + (b % 2) * 7, 4.6, 0, TAU), c.fill()
        }
        // Stockings
        ;[[-222, '#b3262b', '#f3ead9'], [-150, '#24593c', '#f3ead9'], [150, '#b3262b', '#f3ead9'], [222, '#2d4a7a', '#f3ead9']].forEach(([dx, col, cuff]) => {
          c.save()
          c.translate(cx + Number(dx), 352)
          c.scale(0.9, 0.9)
          c.rotate((r() - 0.5) * 0.08)
          c.fillStyle = String(col)
          c.beginPath()
          c.moveTo(-19, 6)
          c.lineTo(-19, 74)
          c.quadraticCurveTo(-20, 104, 10, 108)
          c.lineTo(32, 108)
          c.quadraticCurveTo(48, 104, 44, 88)
          c.quadraticCurveTo(38, 78, 21, 76)
          c.lineTo(20, 6)
          c.fill()
          c.fillStyle = 'rgba(0,0,0,0.2)'
          c.fillRect(-19, 20, 8, 62)
          c.fillStyle = 'rgba(255,255,255,0.75)'
          for (const y of [40, 58]) for (let k = -14; k < 18; k += 8) c.fillRect(k, y + ((k / 8) % 2 ? 2 : 0), 4, 4)
          c.fillStyle = String(cuff)
          c.beginPath()
          c.roundRect(-25, -4, 51, 23, 8)
          c.fill()
          c.restore()
        })

        // Window frame and curtains
        const { x: wx, y: wy, w: ww, h: wh } = win
        c.strokeStyle = '#6b4429'
        c.lineWidth = 15
        c.strokeRect(wx - 6, wy - 6, ww + 12, wh + 12)
        c.lineWidth = 7
        c.beginPath()
        c.moveTo(wx + ww / 2, wy)
        c.lineTo(wx + ww / 2, wy + wh)
        for (const q of [0.35, 0.68]) (c.moveTo(wx, wy + wh * q), c.lineTo(wx + ww, wy + wh * q))
        c.stroke()
        c.fillStyle = '#7d5232'
        c.fillRect(wx - 26, wy + wh + 8, ww + 52, 15)
        for (const side of [-1, 1]) {
          const x0 = side < 0 ? wx - 62 : wx + ww + 62
          for (let k = 0; k < 6; k++) {
            c.fillStyle = mix('#7c1f22', '#2a0b0e', (k % 2) * 0.45 + 0.12)
            c.beginPath()
            c.moveTo(x0 - side * k * 15, wy - 40)
            c.lineTo(x0 - side * (k + 1) * 15.5, wy - 40)
            c.quadraticCurveTo(x0 - side * (k + 1) * 14, wy + 130, x0 - side * (k + 1) * 8.5, wy + 215)
            c.quadraticCurveTo(x0 - side * (k + 1) * 9, wy + 330, x0 - side * (k + 1) * 11, wy + 430)
            c.lineTo(x0 - side * k * 11, wy + 430)
            c.quadraticCurveTo(x0 - side * k * 9, wy + 330, x0 - side * k * 8.5, wy + 215)
            c.quadraticCurveTo(x0 - side * k * 14, wy + 130, x0 - side * k * 15, wy - 40)
            c.fill()
          }
          c.fillStyle = '#d8b46a'
          c.fillRect(side < 0 ? x0 - 2 : x0 - 52, wy + 210, 54, 7)
        }
        c.fillStyle = '#c49a55'
        c.beginPath()
        c.roundRect(wx - 82, wy - 50, ww + 164, 10, 5)
        c.fill()

        // Tree
        const tx = cx + 560
        const base = 812
        c.fillStyle = '#3a2216'
        c.fillRect(tx - 13, base - 50, 26, 56)
        for (let k = 0; k < 1500; k++) {
          const u = Math.pow(k / 1500, 0.62)
          const y = 130 + u * 640
          const half = 12 + u * 205 * (0.86 + 0.14 * Math.sin(u * 44))
          const x = tx + (r() * 2 - 1) * half
          const edge = (x - tx) / (half + 1)
          const dim = mix('#2f7048', '#0d2318', clamp(0.25 + r() * 0.5 + Math.abs(edge) * 0.12))
          needles(c, r, x, y, 25, Math.PI / 2 + edge * 1.1, [dim, mix(dim, '#4f9a68', 0.2)])
        }
        for (let k = 0; k < 40; k++) {
          const u = Math.pow(r(), 0.65)
          const x = tx + (r() * 2 - 1) * 176 * u
          const y = 180 + u * 570
          const col = ['#c22a2a', '#d8a640', '#3b6fb8', '#e8e2d4', '#8a2f6b'][k % 5]
          const s = 8 + u * 6
          const g = c.createRadialGradient(x - s * 0.35, y - s * 0.35, 1, x, y, s)
          g.addColorStop(0, mix(col, '#ffffff', 0.7))
          g.addColorStop(0.35, col)
          g.addColorStop(1, mix(col, '#000000', 0.5))
          c.fillStyle = g
          c.beginPath()
          c.arc(x, y, s, 0, TAU)
          c.fill()
        }
        for (let turn = 0; turn < 8; turn++)
          for (let k = 0; k < 6 + turn * 2; k++) {
            const u = (turn + 1 + (k / (6 + turn * 2)) * 0.6) / 8.8
            bulbs.push({ x: tx + ((k + 0.5) / (6 + turn * 2) - 0.5) * 2 * (12 + u * 190), y: 150 + u * 610, c: (k + turn) % 4, p: r() * TAU, s: 26 })
          }
        // Presents
        const box = (x: number, y: number, bw2: number, bh2: number, col: string, rib: string) => {
          c.fillStyle = vertical(c, y - bh2, y, [[0, col], [1, mix(col, '#000000', 0.4)]])
          c.fillRect(x, y - bh2, bw2, bh2)
          c.fillStyle = mix(col, '#ffffff', 0.12)
          c.fillRect(x - 3, y - bh2 - 5, bw2 + 6, 13)
          c.fillStyle = rib
          c.fillRect(x + bw2 / 2 - 5, y - bh2 - 5, 10, bh2 + 5)
          c.beginPath()
          c.ellipse(x + bw2 / 2 - 12, y - bh2 - 13, 13, 7, 0.5, 0, TAU)
          c.ellipse(x + bw2 / 2 + 12, y - bh2 - 13, 13, 7, -0.5, 0, TAU)
          c.fill()
        }
        box(tx - 196, 846, 104, 70, '#a3272b', '#e8c879')
        box(tx - 82, 860, 84, 92, '#24593c', '#f0e4cc')
        box(tx + 12, 850, 116, 62, '#35548c', '#e8c879')
        box(tx - 130, 872, 76, 46, '#d0a546', '#a3272b')
        box(tx + 88, 868, 78, 54, '#7c2f5c', '#f0e4cc')
        // Star
        c.fillStyle = '#ffdf80'
        c.beginPath()
        for (let k = 0; k < 10; k++) c.lineTo(tx + Math.cos(-Math.PI / 2 + (k * Math.PI) / 5) * (k % 2 ? 10 : 25), 122 + Math.sin(-Math.PI / 2 + (k * Math.PI) / 5) * (k % 2 ? 10 : 25))
        c.fill()
      })
      shade = layer((c) => {
        const g = c.createRadialGradient(cx, 600, 160, cx, 560, w * 0.62)
        g.addColorStop(0, 'rgba(10,4,6,0)')
        g.addColorStop(0.5, 'rgba(10,5,10,0.3)')
        g.addColorStop(1, 'rgba(6,4,12,0.72)')
        c.fillStyle = g
        c.fillRect(0, 0, w, VH)
      }, 0.25)
    },
    draw(c, t, dt, o) {
      const cx = vw / 2
      const tall = num(o, 'flames')
      const speed = lerp(0.35, 1.7, num(o, 'speed'))
      burn += dt * speed
      const T = burn
      const flick = 0.82 + 0.1 * Math.sin(T * 7.3) * Math.sin(T * 3.1) + 0.08 * Math.sin(T * 13.7 + 1) * Math.sin(T * 1.9)
      const light = lerp(0.35, 1.25, num(o, 'light')) * lerp(0.7, 1.1, tall) * flick
      c.drawImage(room, 0, 0, vw, VH)
      c.save()
      c.beginPath()
      c.rect(win.x, win.y, win.w, win.h)
      c.clip()
      c.translate(win.x, win.y)
      c.scale(0.5, 0.5)
      snow(c, win.w * 2, t, dt, 1, 0.15)
      c.restore()
      // Glow at the back of the firebox, then logs, then flames over them
      c.globalCompositeOperation = 'lighter'
      stamp(c, warm, cx, FLOOR - 90, 420, 0.75 * light)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
      c.drawImage(front, 0, 0, vw, VH)
      if (fire) {
        fire.draw(T, lerp(0.42, 1.02, tall))
        c.save()
        c.beginPath()
        c.rect(cx - 172, 400, 344, FLOOR - 18 - 400)
        c.clip()
        c.drawImage(fire.cv, cx - 158, FLOOR - 40 - 300, 316, 306)
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = 0.14
        c.drawImage(fire.cv, cx - 172, FLOOR - 40 - 316, 344, 322)
        c.restore()
      }
      c.globalAlpha = 1
      c.drawImage(shade, 0, 0, vw, VH)
      // Firelight on the room, floor and mantel
      c.globalCompositeOperation = 'lighter'
      stamp(c, warm, cx, FLOOR - 110, 1500, 0.3 * light)
      c.globalAlpha = 0.5 * light
      c.drawImage(warm, cx - 470, FLOOR - 40, 940, 190)
      stamp(c, warm, cx, FLOOR - 120, 560, 0.3 * light)
      if (Math.random() < dt * num(o, 'embers') * 26) embers.push({ x: cx + (Math.random() - 0.5) * 200, y: FLOOR - 90 - Math.random() * 60, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 90, a: 1 })
      embers = embers.filter((e) => (e.a -= dt * 0.75) > 0)
      for (const e of embers) {
        e.vx += (Math.random() - 0.5) * 220 * dt
        e.x += e.vx * dt
        e.y += e.vy * dt
        if (e.y > 440) stamp(c, amber, e.x, e.y, 11, e.a)
      }
      for (const [x, y] of candles) {
        const k = 1 + 0.12 * Math.sin(t * 9 + x) * Math.sin(t * 5.3 + x)
        stamp(c, amber, x, y, 86 * k, 0.55)
        c.globalAlpha = 1
        c.fillStyle = '#ffe9b0'
        c.beginPath()
        c.ellipse(x + Math.sin(t * 6 + x) * 0.8, y - 2, 3.4, 9 * k, 0, 0, TAU)
        c.fill()
      }
      for (const b of bulbs) stamp(c, halo[b.c], b.x, b.y, b.s, 0.5 + 0.5 * Math.sin(t * 1.9 + b.p * 4))
      stamp(c, amber, cx + 560, 122, 120, 0.6)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
    },
    dispose: () => fire?.lose()
  })
}
