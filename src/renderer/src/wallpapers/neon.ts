import { brightParts, stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { lerp, num } from './util'

// Neon City: a photo of an empty street after dark. The signs hum and stutter, along with their light on the
// walls and the wet road; rain rings the asphalt and mist drifts in from the far end.

/** Left, top, right, bottom in the picture; the sign's colour; how unsteady it is (0 = steady hum). */
const SIGNS: [number, number, number, number, string, number][] = [
  [0.255, 0.11, 0.288, 0.42, '#18d8e0', 0], [0.331, 0.145, 0.361, 0.465, '#ff9a10', 0.7], [0.693, 0.115, 0.732, 0.405, '#ff1890', 0], [0.105, 0.4, 0.17, 0.485, '#ffe05a', 0],
  [0.186, 0.45, 0.223, 0.502, '#ff2a30', 1], [0.408, 0.385, 0.425, 0.555, '#ff2040', 0.5], [0.79, 0.375, 0.848, 0.475, '#d040e0', 0.8], [0.872, 0.32, 0.935, 0.42, '#6a48ff', 0]
]
const N = SIGNS.length

const LOOK = `
uniform float wet, glow, mist, run; uniform vec4 signs[${N}]; uniform vec4 hues[${N}];
const float H = .64; const float V = .505;
vec3 street(vec2 p){
  vec3 c = texture(photo, p).rgb;
  vec3 n = normalize(c+.002);
  for(int i=0;i<${N};i++){
    vec4 b = signs[i]; vec3 col = normalize(hues[i].rgb);
    float dx = max(max(b.x-p.x, p.x-b.z), 0.), dy = p.y<H ? max(max(b.y-p.y, p.y-b.w), 0.) : 0.;
    float d = length(vec2(dx*1.78, dy));
    float w = max(smoothstep(.016,.0,d), .75*exp(-d*14.))*smoothstep(.72,.93,dot(n,col));
    c *= mix(1., hues[i].w, w);
  }
  return c;
}
// Rings where drops land on the road, seen in perspective
vec2 rings(vec2 g, float seed){
  vec2 i = floor(g), f = fract(g)-.5; float k = h1(i+seed), n = t*(.9+k*.5)+k*9.; vec3 h = h3(i+floor(n)*7.7+seed);
  if(h.z > wet*.9) return vec2(0.);
  vec2 d = f-(h.xy-.5)*.5; float r = length(d), age = fract(n), w = (r-age*.42)*26.;
  return d/max(r,.01)*sin(w*2.)*exp(-w*w*.6)*(1.-age);
}
float streaks(vec2 s, float many, float speed, float seed){
  vec2 g = vec2((s.x*asp + s.y*.045)*many, s.y*many*.045);
  float col = floor(g.x), k = h1(vec2(col,seed)); g.y -= run*speed*(.8+k*.4)-k*13.;
  float cell = h1(vec2(col, floor(g.y))+seed); if(cell > wet*.55) return 0.;
  float x = abs(fract(g.x)-.5-(cell-.25)*.6), y = fract(g.y);
  return smoothstep(.10,.0,x)*smoothstep(0.,.25,y)*smoothstep(.75,.45,y);
}
vec3 look(vec2 s, vec2 p){
  vec2 q = p; float shine = 0.;
  float d = p.y-H;
  // The road and wet pavement widen towards us
  float road = smoothstep(.0,.02,d)*smoothstep(.03,-.03, abs(p.x-V)-(.06+d*2.9));
  if(road > 0.){
    float z = .16/(d+.03); vec2 g = vec2((p.x-V)*z*1.9, z*1.35);
    vec2 r = rings(g*9.,1.)+rings(g*14.+.5,4.);
    float sway = noise(vec2(p.x*30., log(d+.03)*22.+t*.8))-.5;
    q += road*(vec2(sway*.004, 0.)*(.3+d*3.) + r*vec2(.010,.016)*(.15+d*2.2)*wet);
    shine = road*max(0.,r.x+r.y)*.5*wet;
  }
  vec3 c = street(q);
  vec3 b = texture(bloom, p).rgb;
  c += shine*(textureLod(bloom, vec2(p.x,p.y), 3.).rgb*.7+.02);
  c += b*glow;
  // Mist drifts over the far end and picks up the colours around it
  float far = exp(-pow((p.y-H+.05)/.17,2.));
  float m = fbm(vec2(p.x*3.4-t*.035, p.y*6.+t*.012))*fbm(vec2(p.x*7.+t*.05, p.y*9.-t*.02))*2.6;
  c = mix(c, textureLod(bloom,p,4.5).rgb*1.3+vec3(.085,.075,.11), clamp(far*m*mist*(.35+.65*exp(-abs(p.x-V)*3.5)),0.,.85));
  float a = streaks(s, 46., 2.6, 1.)*.35 + streaks(s, 26., 2.1, 5.)*.5 + streaks(s, 13., 1.7, 9.)*.45;
  c += a*(vec3(.07,.075,.095)+textureLod(bloom,p,3.).rgb*.75)*(.6+.9*wet);
  return c;
}`

export function neon(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  const signs = new Float32Array(N * 4)
  const hues = new Float32Array(N * 4)
  SIGNS.forEach(([x0, y0, x1, y1, col], i) => {
    signs.set([x0, y0, x1, y1], i * 4)
    const n = parseInt(col.slice(1), 16)
    hues.set([(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1], i * 4)
  })
  const wait = SIGNS.map((s, i) => 1 + i * 1.7 + (s[5] ? 0 : 1e9))
  const fault = SIGNS.map(() => 0)
  let run = 0
  return stage(canvas, first, {
    frag: LOOK,
    pictures: { ...pics, bloom: brightParts(pics.photo, 0.5, 8) },
    lists: { signs, hues },
    each(t, dt, o, set) {
      const speed = lerp(0.35, 1.8, num(o, 'speed'))
      run += dt * speed
      SIGNS.forEach((s, i) => {
        // A tired tube stutters for a moment, then holds for a while
        if ((wait[i] -= dt * speed) <= 0) (fault[i] = 0.4 + Math.random() * 0.9), (wait[i] = (3 + Math.random() * 9) / s[5])
        fault[i] = Math.max(0, fault[i] - dt)
        const hum = 1 + 0.05 * Math.sin(t * (1.3 + i * 0.37) + i * 2)
        const target = fault[i] > 0 && Math.sin(fault[i] * 47 + i) + Math.sin(fault[i] * 23) > -0.2 ? 0.16 : hum
        hues[i * 4 + 3] += (target - hues[i * 4 + 3]) * Math.min(1, dt * 24)
      })
      set('run', run)
      set('wet', num(o, 'rain'))
      set('mist', num(o, 'mist') * 1.5)
      set('glow', lerp(0, 0.75, num(o, 'glow')))
    }
  })
}
