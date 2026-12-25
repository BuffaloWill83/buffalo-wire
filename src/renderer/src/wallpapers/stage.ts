import type { Opts, Scene } from './types'
import { surface } from './util'

// Photo scenes: one still picture, brought to life by a shader on the graphics card. Each scene supplies
// `vec3 look(vec2 s, vec2 p)`, where `s` is the place on screen and `p` the place in the picture, both
// measured 0..1 from the top left. The picture always fills the window, cropped evenly like a cover.

export type Picture = HTMLImageElement | HTMLCanvasElement | ImageBitmap

export interface Setter {
  (name: string, ...v: number[]): void
}

export interface Stage {
  /** Uniform declarations, helpers and `vec3 look(vec2 s, vec2 p)`. */
  frag: string
  /** The first one is the main picture and is called `photo` in the shader. */
  pictures: Record<string, Picture>
  /** Small pictures redrawn every frame (a light level map, a sheet of sparks). */
  live?: Record<string, HTMLCanvasElement>
  /** Pictures are seen at a steep angle, so keep them sharp along it. */
  slanted?: boolean
  /** Lists of numbers for `uniform vec4 name[n]`. */
  lists?: Record<string, Float32Array>
  /** Runs before each frame: move things along and set uniforms. */
  each(t: number, dt: number, o: Opts, set: Setter): void
  resize?(cover: [number, number]): void
}

const VERT = `#version 300 es
in vec2 q; out vec2 uv; void main(){ uv = vec2(q.x*.5+.5, .5-q.y*.5); gl_Position = vec4(q,0.,1.); }`

const HEAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 result;
uniform vec2 cover; uniform float t, asp, tall;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
// Falling snow, one depth at a time. fall.x = distance blown sideways so far, fall.y = distance fallen.
float flakes(vec2 s, float size, vec2 fall, float amount, float soft){
  vec2 g = vec2(s.x*asp - fall.x, s.y)/size; float col = floor(g.x);
  g.y -= fall.y/size*(.8+.4*h1(vec2(col,size))) + h1(vec2(col,3.7))*9.;
  vec2 i = floor(g), f = fract(g); vec3 h = h3(i+size*91.);
  if(h.z > amount) return 0.;
  vec2 c = vec2(.3)+.4*h.xy; c.x += .12*sin(t*(.5+h.x)+h.y*6.3);
  float r = .035+.065*h.y*h.y; vec2 d = f-c; d.y *= .9;
  return smoothstep(r, r*soft, length(d))*(.55+.45*h.x);
}
float snowing(vec2 s, vec2 fall, float amount){
  float a = 0.;
  a += .45*flakes(s, .021, fall*.42, amount*.8, .1) + .5*flakes(s+.37, .030, fall*.55, amount*.75, .15);
  a += .62*flakes(s+.71, .046, fall*.75, amount*.6, .2) + .7*flakes(s+.13, .075, fall, amount*.45, .25);
  return a;
}
// The nearest flakes are large and out of focus
float nearSnow(vec2 s, vec2 fall, float amount){ return .17*flakes(s+.53, .19, fall*1.7, amount*.38, .3) + .1*flakes(s+.21, .33, fall*2.5, amount*.26, .4); }
`

const TAIL = `
void main(){
  vec3 c = look(uv, (uv-.5)*cover+.5);
  c = c/(1.+max(vec3(0.),c-.82)*.55);               // bright parts roll off instead of clipping
  c += (h1(uv*vec2(1733.,977.)+fract(t)*7.)-.5)/150.; // fine grain hides banding in the dark
  result = vec4(c,1.);
}`

export function stage(canvas: HTMLCanvasElement, first: Opts, spec: Stage): Scene {
  let o = first
  const names = Object.keys(spec.pictures)
  const main = spec.pictures[names[0]]
  const shape = main.width / main.height
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) {
    // No 3D support at all: show the still picture.
    const c = canvas.getContext('2d')
    return {
      resize(w, h) {
        canvas.width = w
        canvas.height = h
        const k = Math.max(w / main.width, h / main.height)
        c?.drawImage(main, (w - main.width * k) / 2, (h - main.height * k) / 2, main.width * k, main.height * k)
      },
      set: () => {},
      frame: () => {}
    }
  }

  const live = Object.entries(spec.live ?? {})
  const all = [...names, ...live.map(([n]) => n)]
  const p = gl.createProgram()!
  const samplers = `uniform sampler2D ${all.join(', ')};\n`
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + samplers + spec.frag + TAIL]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, 'q')
  gl.linkProgram(p)
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const angled = spec.slanted ? gl.getExtension('EXT_texture_filter_anisotropic') : null
  const at: Record<string, WebGLUniformLocation | null> = {}
  const where = (n: string) => (at[n] ??= gl.getUniformLocation(p, n))
  const set: Setter = (n, ...v) => {
    if (v.length === 1) gl.uniform1f(where(n), v[0])
    else if (v.length === 2) gl.uniform2f(where(n), v[0], v[1])
    else if (v.length === 3) gl.uniform3f(where(n), v[0], v[1], v[2])
    else gl.uniform4f(where(n), v[0], v[1], v[2], v[3])
  }
  const load = (unit: number, pic: TexImageSource, fresh: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (fresh) {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.uniform1i(where(all[unit]), unit)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      if (angled) gl.texParameterf(gl.TEXTURE_2D, angled.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic)
    // Smaller copies of each picture double as cheap soft glows
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  names.forEach((n, i) => load(i, spec.pictures[n], true))
  live.forEach(([, cv], i) => load(names.length + i, cv, true))

  return {
    resize(w, h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
      const a = w / h
      const cover: [number, number] = a > shape ? [1, shape / a] : [a / shape, 1]
      set('cover', ...cover)
      set('asp', a)
      set('tall', h)
      spec.resize?.(cover)
    },
    set: (n) => void (o = n),
    frame(t, dt) {
      if (gl.isContextLost()) return
      spec.each(t, dt, o, set)
      live.forEach(([, cv], i) => load(names.length + i, cv, false))
      for (const [n, v] of Object.entries(spec.lists ?? {})) gl.uniform4fv(where(n), v)
      set('t', t % 3600)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** A small, soft copy of a picture's bright parts, for the glow around lights. */
export function brightParts(pic: Picture, floor = 0.45, blur = 5): HTMLCanvasElement {
  const [a, c] = surface(384, Math.round((384 * pic.height) / pic.width))
  c.drawImage(pic, 0, 0, a.width, a.height)
  const d = c.getImageData(0, 0, a.width, a.height)
  for (let i = 0; i < d.data.length; i += 4) {
    const top = Math.max(d.data[i], d.data[i + 1], d.data[i + 2]) / 255
    const k = Math.max(0, (top - floor) / (1 - floor))
    for (let j = 0; j < 3; j++) d.data[i + j] *= k
  }
  c.putImageData(d, 0, 0)
  const [b, cb] = surface(a.width, a.height)
  cb.filter = `blur(${blur}px)`
  cb.drawImage(a, 0, 0)
  return b
}
