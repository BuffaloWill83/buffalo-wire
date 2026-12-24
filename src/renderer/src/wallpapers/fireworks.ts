import { stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { clamp, lerp, mix, num, surface, TAU, VH, type C2 } from './util'

// Firework Night: shells over a photo of a town by a lake. Sparks leave trails on their own see-through
// sheet, which fades a little every frame. The shader adds the glow, lights the smoke and the rooftops, and
// shows the same sheet upside down in the moving water.

const PAIRS: [string, string][] = [['#ffcf6b', '#ff8a2a'], ['#ff5d8f', '#ffc2d6'], ['#5cc8ff', '#c8efff'], ['#8dff9e', '#fff3a6'], ['#c58bff', '#ff8ad8'], ['#ff5a47', '#ffd36b'], ['#ffe9b8', '#9fc4ff'], ['#ffb03a', '#ffe08a'], ['#3fe0c5', '#b9fff0']]
type Kind = 'peony' | 'willow' | 'ring' | 'palm' | 'crackle' | 'double'
const KINDS: Kind[] = ['peony', 'willow', 'ring', 'palm', 'crackle', 'double', 'peony', 'willow']

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; w: number; drag: number; grav: number; crackle: boolean }
interface Shell { x: number; y: number; vy: number; vx: number; top: number; kind: Kind; pair: [string, string]; size: number }

/** Where the far shore meets the water in the picture, 0 at the top. */
const SHORE_AT = 0.635
const PUFFS = 14

const LOOK = `
uniform float shore, shoreS; uniform vec4 puffs[${PUFFS}];
// Nine samples of a small copy, so the glow stays round
vec3 halo(vec2 u, float l){
  vec2 e = exp2(l)/vec2(textureSize(sheet,0)); vec3 c = textureLod(sheet,u,l).rgb*2.;
  for(int i=0;i<8;i++){ float a = float(i)*.7854; c += textureLod(sheet,u+e*vec2(cos(a),sin(a))*(i%2==0?.75:1.25),l).rgb; }
  return c*.1;
}
vec3 sparks(vec2 u, float soft){
  // The small step down hides trails that have all but faded
  vec3 c = max(vec3(0.), textureLod(sheet,u,soft).rgb-.03)*1.5 + textureLod(sheet,u,1.6+soft).rgb*.5;
  float top = max(c.r,max(c.g,c.b)); c *= 1./(1.+max(0.,top-.85)*.7);   // crowded cores keep their colour
  c += halo(u,2.6)*.35 + halo(u,3.8)*.5 + halo(u,5.)*.8;
  top = max(c.r,max(c.g,c.b));
  return c*(1.-exp(-top*1.25))/max(top,.001)*1.12;   // even a burst's first flash keeps its shape and colour
}
vec3 look(vec2 s, vec2 p){
  vec3 far = textureLod(sheet, vec2(s.x,.5), 7.).rgb;     // light of the whole sky
  if(p.y < shore){
    vec2 u = vec2(s.x, s.y/shoreS);
    vec3 c = texture(photo, p).rgb;
    float open = texture(mask, p).r;
    float haze = 0.;
    for(int i=0;i<${PUFFS};i++){ vec2 d = vec2((s.x-puffs[i].x)*asp, s.y-puffs[i].y)/max(puffs[i].z,.001); haze += puffs[i].w*exp(-dot(d,d)*2.2); }
    if(haze > .002) haze *= .25+1.3*fbm(vec2(s.x*asp-t*.012, s.y)*7.);
    vec3 up = sparks(u, 0.) + haze*(vec3(.035,.04,.055)+textureLod(sheet,u,5.).rgb*2.6);
    // Rooftops and hills catch some of the light, and the glow spills over their edge
    vec3 low = (c+.012)*far*5. + textureLod(sheet,vec2(u.x,min(u.y,.93)),5.).rgb*.1;
    return c + mix(low, up, open);
  }
  float d = (p.y-shore)/(1.-shore), z = d+.035;
  float a = noise(vec2(p.x*34./(.4+z), log(z)*17.+t*.8)) - .5;
  float b = noise(vec2(p.x*9./(.3+z)+t*.15, log(z)*31.-t*1.1)) - .5;
  vec3 c = texture(photo, p+vec2(a*.012+b*.006, b*.012)*(.15+d)).rgb;
  float y = 1.-(s.y-shoreS)/(1.-shoreS)*.9;
  vec3 r = vec3(0.);
  for(int i=0;i<5;i++){ float k = float(i)-2.; r += textureLod(sheet, vec2(s.x+(a+b*.6)*(.01+.05*d)+k*b*.004, y+(k*.022+b*.06)*(.4+d*1.3)), 2.6).rgb*1.9; }
  r += halo(vec2(s.x+(a+b)*.03, y), 4.5)*5.;
  c += r/5.*(.85-.3*d)*(.8+.7*a) + far*.25*(.6+a);
  return c;
}`

export function fireworks(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  let vw = 1600
  let shore = 630
  const [sheet, s] = surface(1280, 560)
  let sparks: Spark[] = []
  let shells: Shell[] = []
  let smoke: { x: number; y: number; a: number; r: number }[] = []
  let next = 0.2
  let unfaded = 0
  let odd = false
  const R = Math.random
  const puffs = new Float32Array(PUFFS * 4)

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
    for (let i = 0; i < 2; i++) smoke.push({ x: h.x + (R() - 0.5) * 120, y: h.y + (R() - 0.5) * 100, a: 0.6, r: 110 + R() * 90 })
    if (smoke.length > PUFFS) smoke.splice(0, smoke.length - PUFFS)
  }

  return stage(canvas, first, {
    frag: LOOK,
    pictures: pics,
    live: { sheet },
    lists: { puffs },
    resize(cover) {
      vw = (canvas.width / canvas.height) * VH
      shore = Math.min(1, (SHORE_AT - 0.5) / cover[1] + 0.5) * VH
      s.setTransform(sheet.width / vw, 0, 0, sheet.height / shore, 0, 0)
      s.lineCap = 'round'
    },
    each(_t, dt, o, set) {
      const often = num(o, 'often')
      const size = num(o, 'size')
      const speed = lerp(0.45, 1.5, num(o, 'speed'))
      dt *= speed
      next -= dt
      if (next <= 0 && often > 0) {
        next = lerp(4, 0.18, Math.sqrt(often)) * (0.4 + R() * 1.1)
        const vyTop = lerp(110, 330, R())
        const launch = shore - 6
        shells.push({ x: vw * (0.12 + R() * 0.76), y: launch, vx: (R() - 0.5) * 50, vy: -Math.sqrt(2 * 235 * (launch - vyTop)), top: vyTop, kind: KINDS[Math.floor(R() * KINDS.length)], pair: PAIRS[Math.floor(R() * PAIRS.length)], size: clamp(size * (0.65 + R() * 0.6)) })
      }
      // Fade the old trails, then add this frame's
      // (in every second frame: bigger steps leave no faint ghosts behind in 8-bit colour)
      unfaded += dt
      s.globalAlpha = 1
      if ((odd = !odd)) {
        s.globalCompositeOperation = 'destination-out'
        s.fillStyle = `rgba(0,0,0,${1 - Math.exp(-unfaded * lerp(8, 1.7, num(o, 'trails')))})`
        s.fillRect(0, 0, vw, shore)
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
        if (p.life <= 0 || p.y > shore) return false
        const k = p.life / p.max
        // White-hot at first, then its colour, then an ember
        const col = k > 0.86 ? mix(p.col, '#ffffff', (k - 0.86) * 3.5) : k < 0.3 ? mix('#7a2a10', p.col, k / 0.3) : p.col
        s.strokeStyle = col
        s.globalAlpha = p.crackle && k < 0.55 ? (R() < 0.35 ? 1 : 0.08) : clamp(k * 1.6) * clamp(0.05 + (1 - k) * 4.5)
        s.lineWidth = p.w * (0.5 + k * 0.6)
        s.beginPath()
        s.moveTo(x, y)
        s.lineTo(p.x, p.y + 0.1)
        s.stroke()
        return true
      })
      s.globalAlpha = 1

      smoke = smoke.filter((m) => (m.a -= dt * 0.075) > 0)
      puffs.fill(0)
      smoke.forEach((m, i) => {
        m.x += dt * 9
        m.r += dt * 16
        puffs.set([m.x / vw, m.y / VH, m.r / VH, m.a], i * 4)
      })
      set('shore', SHORE_AT)
      set('shoreS', shore / VH)
    }
  })
}
