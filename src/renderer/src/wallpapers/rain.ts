import { paintBackdrop } from './backdrops'
import { loadPhoto } from './photo'
import type { Opts, Scene } from './types'
import { clamp, lerp, num, rng, surface } from './util'

// Rain on a window. Drops are simulated here on the processor (a few thousand numbers) and drawn by the
// graphics card in two small passes: drop shapes into a "which way does the glass bend" picture, then
// the out-of-focus backdrop seen through it.

const QUAD = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`

const DROP_V = `#version 300 es
in vec2 p; in vec4 a; in vec2 b; uniform vec2 view; out vec2 q; out float seed; out float tail;
void main(){ q = p; seed = b.x; tail = b.y;
  vec2 pos = a.xy + p*a.zw*1.25; gl_Position = vec4(pos.x/view.x*2.-1., 1.-pos.y/view.y*2., 0., 1.); }`

const DROP_F = `#version 300 es
precision mediump float; in vec2 q; in float seed; in float tail; out vec4 o;
void main(){
  vec2 d = q*1.25; float an = atan(d.y,d.x);
  // Uneven outline, and a narrower top on drops that are running
  d.x *= 1. + tail*.75*smoothstep(.35,-1.,d.y);
  float wob = 1. + .13*sin(an*2.+seed*6.3) + .08*sin(an*3.+seed*17.) + .04*sin(an*5.+seed*31.);
  float r = length(d)/wob;
  float cover = 1.-smoothstep(.86,1.,r);
  if(cover<=0.) discard;
  float rr = min(r,1.);
  vec2 n = (length(d)>0.? normalize(d):vec2(0.))*pow(rr,1.6);
  o = vec4(n*.5+.5, sqrt(max(0.,1.-rr*rr)), cover);
}`

const GLASS_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D drops, soft, sharp; uniform vec2 view, cover, shift; uniform float bend, zoom, flash, time; uniform vec4 cars[6]; uniform vec3 carCol[6]; uniform float carsOn;
vec2 bg(vec2 u){ return (u-.5)*cover*zoom+.5+shift; }
vec3 glow(vec2 u, float w){ vec3 s = vec3(0.); if(carsOn<.5) return s; float asp = view.x/view.y;
  for(int i=0;i<6;i++){ vec2 d = u-cars[i].xy; d.x*=asp; float r=cars[i].z*w; float l=length(d);
    s += carCol[i]*cars[i].w*(smoothstep(r*1.15,r*.45,l)*.55 + exp(-l*l/(r*r*5.))*.28);
    // its light on the wet road
    vec2 e=d; e.y += .11; s += carCol[i]*cars[i].w*.24*exp(-e.x*e.x/(r*r*1.4)-e.y*e.y/.008); }
  return s; }
void main(){
  vec4 d = texture(drops, uv);
  vec2 b = bg(uv);
  vec3 col = texture(soft, b).rgb + glow(uv,1.);
  // A thin mist on the glass between drops
  col = mix(col, vec3(dot(col,vec3(.3,.55,.15)))*.9+vec3(.012,.016,.028), .08);
  float sh = texture(drops, uv+vec2(0.,5./view.y)).a;
  col *= 1.-.34*sh*(1.-d.a);
  float a = smoothstep(.3,.75,d.a);
  if(a>0.){
    vec2 n = d.rg/max(d.a,.001)*2.-1.; n.y = -n.y;
    float edge = length(n);
    vec2 look = uv - n*vec2(view.y/view.x,1.)*bend;   // a drop shows the street upside down
    vec3 r = texture(sharp, bg(look)).rgb*1.12 + glow(look,.55);
    r *= mix(1.08,.3,smoothstep(.45,1.,edge));
    r += vec3(.85,.92,1.)*.5*smoothstep(.2,.0,length(n-vec2(-.34,.5)));
    r += vec3(.5,.6,.75)*.14*smoothstep(.6,.95,edge)*max(0.,-n.y);
    col = mix(col, r, a);
  }
  col += vec3(.62,.7,.95)*flash*(.12+.55*smoothstep(.2,1.,uv.y))*(.35+col);
  vec2 v = uv-.5; col *= 1.-dot(v,v)*.62;
  // Fine grain hides banding in the dark parts
  col += (fract(sin(dot(uv*view+time,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;
  o = vec4(col,1.);
}`

interface Drop { x: number; y: number; r: number; sx: number; sy: number; seed: number; v: number; run: boolean; wait: number; next: number; drift: number; goal: number }

const MAX = 4200
const VIEW_H = 900

export function rain(canvas: HTMLCanvasElement, first: Opts): Scene {
  let o = first
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  let backdropId = ''
  let picture: HTMLCanvasElement | ImageBitmap = paintBackdrop('street')
  let dead = false

  if (!gl) {
    // No 3D support at all: show the picture, softly blurred, without drops.
    const c = canvas.getContext('2d')
    return {
      resize: (w, h) => ((canvas.width = w), (canvas.height = h)),
      set: (n) => void (o = n),
      frame: () => {
        if (!c) return
        c.filter = 'blur(8px)'
        c.drawImage(picture, 0, 0, canvas.width, canvas.height)
      }
    }
  }

  const program = (v: string, f: string) => {
    const p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'p')
    gl.bindAttribLocation(p, 1, 'a')
    gl.bindAttribLocation(p, 2, 'b')
    gl.linkProgram(p)
    const at: Record<string, WebGLUniformLocation | null> = {}
    return { p, u: (n: string) => (at[n] ??= gl.getUniformLocation(p, n)) }
  }
  const dropP = program(DROP_V, DROP_F)
  const glassP = program(QUAD, GLASS_F)

  const quad = gl.createBuffer()
  const data = new Float32Array(MAX * 6)
  const inst = gl.createBuffer()
  const vaoQ = gl.createVertexArray()
  const vaoD = gl.createVertexArray()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  for (const vao of [vaoQ, vaoD]) {
    gl.bindVertexArray(vao)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, inst)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0)
  gl.vertexAttribDivisor(1, 1)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16)
  gl.vertexAttribDivisor(2, 1)

  const tex = () => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  const dropsT = tex()
  const softT = tex()
  const sharpT = tex()
  const fbo = gl.createFramebuffer()

  let vw = 1600
  let picAspect = 16 / 9
  let blurDone = -1
  const loadPicture = () => {
    // Drawn at half size: it is blurred anyway, and small pictures keep graphics memory use tiny.
    const w = 960
    const h = Math.round((w * picture.height) / picture.width)
    picAspect = w / h
    const blur = 0.5 + num(o, 'blur') * 11
    for (const [t, px] of [[softT, blur], [sharpT, 1 + blur * 0.16]] as const) {
      const [cv, c] = surface(w, h)
      c.filter = `blur(${px}px)`
      // Overscan so the blur doesn't darken the borders
      c.drawImage(picture, -px * 2, -px * 2, w + px * 4, h + px * 4)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv)
    }
    blurDone = num(o, 'blur')
  }
  const choose = () => {
    const id = String(o.picture ?? 'street')
    if (id === backdropId) return
    backdropId = id
    const stampNo = id
    if (id.startsWith('own')) void loadPhoto().then((b) => b && !dead && backdropId === stampNo && ((picture = b), loadPicture()))
    else picture = paintBackdrop(id)
  }

  // ---- drops ----
  const R = rng(5)
  let drops: Drop[] = []
  const size = () => lerp(0.6, 1.7, num(o, 'size'))
  const bead = (x: number, y: number, r: number): Drop => ({ x, y, r, sx: 0.85 + R() * 0.25, sy: 0.9 + R() * 0.45, seed: R(), v: 0, run: false, wait: 0, next: 0, drift: 0, goal: r })
  const smallR = () => (1.5 + Math.pow(R(), 3.4) * 9) * size()
  const target = () => Math.round(lerp(160, 3400, num(o, 'amount')) * (vw / 1600) / Math.pow(size(), 1.1))
  let owed = 0
  let nextRun = 0
  const fill = () => {
    drops = []
    for (let i = 0, n = Math.min(MAX - 200, target()); i < n; i++) drops.push(bead(R() * vw, R() * VIEW_H, smallR()))
  }

  const step = (dt: number) => {
    const speed = lerp(0.35, 2.4, num(o, 'speed'))
    const want = Math.min(MAX - 200, target())
    // New rain keeps landing at the rate it is wiped away
    owed += dt * (want * 0.05 + Math.max(0, want - drops.length) * 0.5) * speed
    while (owed > 1) {
      owed--
      if (drops.length < want) drops.push({ ...bead(R() * vw, R() * VIEW_H, 0.5), goal: smallR() })
    }
    nextRun -= dt * speed
    if (nextRun <= 0) {
      nextRun = lerp(2.4, 0.16, num(o, 'amount')) * (0.4 + R())
      const r = (6.5 + R() * 6) * size()
      drops.push({ ...bead(R() * vw, -20 + R() * VIEW_H * 0.55, 1), goal: r, run: true, wait: 0.5 + R() * 1.4, next: 30 })
    }
    const runners = drops.filter((d) => d.run)
    for (const d of drops) if (d.r < d.goal) d.r = Math.min(d.goal, d.r + dt * (2 + d.goal * 1.6) * speed)
    const born: Drop[] = []
    for (const d of runners) {
      if (d.wait > 0) {
        d.wait -= dt * speed
        d.v *= Math.exp(-dt * 7)
      } else {
        d.v += (90 + d.r * 22 - d.v) * dt * 2.2
        if (R() < dt * 0.5) d.wait = R() * 0.8
      }
      const dy = d.v * dt * speed
      d.drift += (R() - 0.5) * dt * 60
      d.drift *= Math.exp(-dt * 3)
      d.y += dy
      d.x += d.drift * dy * 0.05
      d.sx = lerp(1, 0.78, clamp(d.v / 260))
      d.sy = lerp(1.1, 1.75, clamp(d.v / 260))
      d.next -= dy
      if (d.next <= 0) {
        d.next = (5 + R() * 26) * size()
        const tr = d.r * (0.14 + R() * 0.26)
        born.push(bead(d.x + (R() - 0.5) * d.r * 0.5, d.y - d.r * d.sy * 1.25, tr))
        d.r = d.goal = Math.max(3.2 * size(), Math.sqrt(Math.max(0, d.r * d.r - tr * tr * 0.32)))
      }
    }
    // Running drops drink the ones they touch
    if (runners.length)
      drops = drops.filter((d) => {
        if (d.y - d.r > VIEW_H + 30) return false
        for (const m of runners) {
          if (m === d || d.r > m.r || m.v < 4) continue
          const dx = d.x - m.x
          const dy = d.y - m.y
          if (dy > -m.r * 0.6 && Math.abs(dx) < m.r * 0.95 + d.r * 0.5 && dx * dx + dy * dy < (m.r * m.sy + d.r) ** 2) {
            m.goal = m.r = Math.min(15 * size(), Math.sqrt(m.r * m.r + d.r * d.r * 0.2))
            if (d.run) m.v = Math.max(m.v, d.v)
            return false
          }
        }
        return true
      })
    drops.push(...born)
    if (drops.length > MAX) drops.splice(0, drops.length - MAX)
  }

  // ---- slow traffic down the painted street ----
  const cars = Array.from({ length: 6 }, (_, i) => ({ at: i / 6 + R() * 0.1, away: i % 2 === 0, v: 0.03 + R() * 0.03 }))
  const carPos = new Float32Array(24)
  const carCol = new Float32Array(18)

  let mx = 0
  let my = 0
  let sx = 0
  let sy = 0
  let flash = 0
  let nextFlash = 6
  let started = false

  return {
    resize(w, h) {
      const old = vw
      canvas.width = w
      canvas.height = h
      vw = (w / h) * VIEW_H
      gl.bindTexture(gl.TEXTURE_2D, dropsT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dropsT, 0)
      if (!started) {
        started = true
        choose()
        loadPicture()
        fill()
      } else for (const d of drops) d.x *= vw / old
    },
    set(n) {
      const before = o
      o = n
      if (!started) return
      const was = backdropId
      choose()
      if (backdropId !== was || num(o, 'blur') !== blurDone) loadPicture()
      if (before.size !== n.size) fill()
      else if (drops.length > target()) drops = drops.filter((d) => d.run || R() < target() / drops.length)
    },
    pointer: (x, y) => ((mx = x), (my = y)),
    frame(t, dt) {
      if (gl.isContextLost()) return
      step(dt)
      const n = Math.min(MAX, drops.length)
      for (let i = 0; i < n; i++) {
        const d = drops[i]
        data.set([d.x, d.y, d.r * d.sx, d.r * d.sy, d.seed, d.run ? clamp(d.v / 200) : 0], i * 6)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(dropP.p)
      gl.uniform2f(dropP.u('view'), vw, VIEW_H)
      gl.bindVertexArray(vaoD)
      gl.bindBuffer(gl.ARRAY_BUFFER, inst)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 6)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)

      // Lightning: a double flicker every so often
      if (o.lightning) {
        nextFlash -= dt
        if (nextFlash <= 0) (flash = 1), (nextFlash = 7 + Math.random() * 16)
      }
      flash = Math.max(0, flash - dt * 1.5)
      const f = flash > 0 ? flash * (0.55 + 0.45 * Math.sin(flash * 26)) : 0
      const par = num(o, 'parallax') * 0.035
      sx = lerp(sx, mx * par, Math.min(1, dt * 3))
      sy = lerp(sy, my * par, Math.min(1, dt * 3))
      const pan = o.panning ? Math.sin(t * 0.045) * 0.05 : 0
      const asp = vw / VIEW_H
      const cover = asp > picAspect ? [1, picAspect / asp] : [asp / picAspect, 1]
      const zoom = lerp(0.92, 0.55, num(o, 'zoom'))
      const onStreet = backdropId === 'street'
      if (onStreet)
        cars.forEach((c, i) => {
          c.at += dt * c.v * (c.away ? -1 : 1)
          if (c.at > 1) c.at -= 1
          if (c.at < 0) c.at += 1
          const near = c.at * c.at
          // Same cropping as the picture, so cars stay on its road
          const px = 0.5 + (c.away ? 1 : -1) * (0.012 + near * 0.3)
          const py = 0.46 - near * 0.22
          carPos.set([(px - 0.5 - pan - sx) / (cover[0] * zoom) + 0.5, (py - 0.5 - sy) / (cover[1] * zoom) + 0.5, 0.008 + near * 0.034, Math.min(1, c.at * 6) * Math.min(1, (1 - c.at) * 8) * 0.85], i * 4)
          carCol.set(c.away ? [1, 0.22, 0.12] : [1, 0.82, 0.5], i * 3)
        })

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      gl.useProgram(glassP.p)
      ;[dropsT, softT, sharpT].forEach((x, i) => (gl.activeTexture(gl.TEXTURE0 + i), gl.bindTexture(gl.TEXTURE_2D, x)))
      gl.uniform1i(glassP.u('drops'), 0)
      gl.uniform1i(glassP.u('soft'), 1)
      gl.uniform1i(glassP.u('sharp'), 2)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform2f(glassP.u('view'), canvas.width, canvas.height)
      gl.uniform2f(glassP.u('cover'), cover[0], cover[1])
      gl.uniform2f(glassP.u('shift'), sx + pan, sy)
      gl.uniform1f(glassP.u('bend'), lerp(0.05, 0.5, num(o, 'bend')))
      gl.uniform1f(glassP.u('zoom'), zoom)
      gl.uniform1f(glassP.u('flash'), f)
      gl.uniform1f(glassP.u('time'), t % 10)
      gl.uniform1f(glassP.u('carsOn'), onStreet ? 1 : 0)
      gl.uniform4fv(glassP.u('cars'), carPos)
      gl.uniform3fv(glassP.u('carCol'), carCol)
      gl.bindVertexArray(vaoQ)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      dead = true
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
