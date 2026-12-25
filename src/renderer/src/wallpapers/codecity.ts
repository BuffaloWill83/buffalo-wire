import { stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { lerp, num, surface } from './util'

// Code City: a slow flight down an avenue between towers whose walls are made of falling code. There is no
// photo here. The city is worked out for every point on screen by following a line of sight through a grid of
// blocks, so the walls keep true perspective however close they pass.

const GLYPHS = '0123456789ABCDEF<>{}[]()/\\=+-*#$%&;:!?|^~_xyzabdefgknrtuvwif01789'
const CELL = 64

/** All the characters on one sheet, eight by eight. */
function sheet(): HTMLCanvasElement {
  const [c, x] = surface(CELL * 8, CELL * 8)
  x.fillStyle = '#000'
  x.fillRect(0, 0, c.width, c.height)
  x.fillStyle = '#fff'
  x.font = `700 ${CELL * 0.86}px Consolas, 'Cascadia Mono', 'DejaVu Sans Mono', monospace`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  for (let i = 0; i < 64; i++) {
    x.save()
    x.translate(((i % 8) + 0.5) * CELL, (Math.floor(i / 8) + 0.53) * CELL)
    x.scale(1.45, 1) // characters are tall and narrow; use the whole square
    x.fillText(GLYPHS[i], 0, 0)
    x.restore()
  }
  return c
}

/** The city repeats after this many blocks, so a long flight never runs out of streets. */
const LOOP = 256

const LOOK = `
uniform float run, fly, amount, glow, haze; uniform vec3 tint;
const float FOCUS = .72;
float id(vec2 c){ return h1(vec2(c.x+37., mod(c.y, ${LOOP}.))*.731+.17); }

// One character. g = place on the wall in characters, px = characters per screen pixel, light = how lit its cell is
float glyph(vec2 g, vec2 dx, vec2 dy, float seed){
  vec2 i = floor(g), f = fract(g);
  float k = h1(i+seed), swap = floor(run*(.15+k*.9)+k*40.);
  float n = floor(h1(i+seed+swap*3.1)*64.);
  vec2 at = (vec2(mod(n,8.), floor(n/8.)) + vec2(f.x, 1.-f.y))/8.;
  return textureGrad(glyphs, at, dx/8., dy/8.).r;
}

// How much code light comes off a wall at w (along the wall, height). size = one character, seed = which wall
vec2 code(vec2 w, vec2 ddx, vec2 ddy, vec2 size, float seed, float top){
  vec2 g = w/size, dx = ddx/size, dy = ddy/size;
  float fine = max(length(vec2(dx.x,dy.x)), length(vec2(dx.y,dy.y)));
  vec2 i = floor(g); float mean = smoothstep(.35,1.3,fine);
  // Streams run down each column, brightest at the leading character
  float c = h1(vec2(i.x,seed)), len = 14.+34.*c, sp = 5.+16.*h1(vec2(seed,i.x+3.));
  float f = fract((i.y + run*sp)/len + c*17.);
  float live = step(h1(vec2(i.x*1.7,seed+9.)), .25+.75*amount);
  float stream = live*pow(1.-f, 2.6), head = live*step(f*len, 1.);
  // Blocks of standing text behind them: lines of uneven length, some panels dark
  vec2 pane = floor(vec2(g.x/18., g.y/9.)); float ph = h1(pane+seed*3.);
  float line = h1(vec2(i.y, pane.x+seed)), in_ = fract(g.x/18.);
  float text = step(.06+.2*fract(line*7.), in_)*step(in_, .35+.6*line)*(.25+.75*ph)*step(.22, ph);
  text *= .75+.25*sin(run*(.5+ph)+ph*30.);
  float lit = .10 + .42*text*(.4+.6*amount) + 1.05*stream;
  // Lit floors and windows, large enough to give distant towers their shape
  vec2 win = floor(vec2(g.x/6., g.y/9.)); float wh = h1(win+seed*1.3);
  float window = step(.80, wh)*smoothstep(.0,.08,fract(g.x/6.))*smoothstep(1.,.92,fract(g.x/6.))*(.7+.3*sin(run*.7*wh+wh*50.));
  window *= 1.-.7*smoothstep(.5,1.6,fine/6.);
  lit += window*(.25+.55*amount);
  lit = mix(lit, .07 + .42*ph*ph*(.4+.6*amount) + .22*(.25+.75*amount) + window*.75, mean);
  head *= 1.-mean;
  float shape = glyph(g, dx, dy, seed);
  // Floors and corners stay readable from far away
  float floors = 1.-.55*smoothstep(.86,.95,fract(g.y/9.))*(1.-smoothstep(.05,.3,fine/9.));
  float halo = (.16+.10*window)*glow*lit;
  return vec2((shape*lit*1.5 + halo)*floors, shape*head);
}

vec2 box(vec3 o, vec3 inv, vec3 lo, vec3 hi, out vec3 n){
  vec3 a = (lo-o)*inv, b = (hi-o)*inv, m = min(a,b), x = max(a,b);
  float near = max(max(m.x,m.y),m.z), far = min(min(x.x,x.y),x.z);
  n = step(vec3(near), m); return vec2(near, far);
}

// First wall along a line of sight: distance, the face it hit and which building
float city(vec3 o, vec3 d, int steps, out vec3 face, out vec3 which){
  vec3 inv = 1./(d+vec3(equal(d,vec3(0.)))*1e-5);
  vec2 cell = floor(o.xz+.5), dir = sign(d.xz), next = (cell+dir*.5-o.xz)*inv.xz, stepBy = abs(inv.xz);
  float best = 1e5;
  for(int k=0;k<steps;k++){
    if(abs(cell.x) > .5 && fract(cell.y/7.) > .05){
      float h = id(cell), h2 = id(cell+71.);
      float tallness = .75 + 2.1*h*h + 1.5*step(.84,h2);
      vec2 in_ = .06+.09*vec2(h2, fract(h*13.));
      vec3 lo = vec3(cell.x-.5+in_.x, 0., cell.y-.5+in_.y), hi = vec3(cell.x+.5-in_.x, tallness, cell.y+.5-in_.y);
      vec3 n; vec2 r = box(o, inv, lo, hi, n);
      if(r.x < r.y && r.x > 0. && r.x < best){ best = r.x; face = n; which = vec3(h, h2, tallness); }
      // A narrower tower stands on most of them, and a mast on a few
      float up = tallness*(1.18+.5*fract(h2*7.));
      if(h2 > .3){
        vec3 s = vec3(.13+.1*fract(h*5.), 0., .13+.1*fract(h*9.));
        r = box(o, inv, lo+s, vec3(hi.x-s.x, up, hi.z-s.z), n);
        if(r.x < r.y && r.x > 0. && r.x < best){ best = r.x; face = n; which = vec3(h2, h, up); }
      }
      if(h > .72){
        vec3 m = vec3(cell.x, 0., cell.y);
        r = box(o, inv, m-vec3(.005,0.,.005), m+vec3(.005,up*1.22,.005), n);
        if(r.x < r.y && r.x > 0. && r.x < best){ best = r.x; face = n; which = vec3(-1., h2, up*1.22); }
      }
    }
    float leave = min(next.x,next.y);
    if(best < leave || leave > 34.) break;
    if(next.x < next.y){ next.x += stepBy.x; cell.x += dir.x; } else { next.y += stepBy.y; cell.y += dir.y; }
    if(o.y+d.y*leave > 7. && d.y > 0.) break;
  }
  return best;
}

vec3 paint(float b, float hot){ return tint*b + (tint*.6+.4)*max(0.,b-.75)*.7 + (tint*.35+.75)*hot*1.1; }

vec3 air(vec3 d){
  float low = exp(-abs(d.y+.05)*5.), mid = exp(-abs(d.x)*3.2);
  return tint*(.018 + .10*low + .26*low*mid);
}

vec3 wall(vec3 at, vec3 d, float r, vec3 face, vec3 which, float px){
  if(which.x < 0.) return tint*.14 + (tint*.5+.5)*smoothstep(.05,.0,which.z-at.y)*(.55+.45*sin(t*1.6+which.y*40.));
  float seed = floor(which.x*913.)+face.x*17.;
  if(face.y > .5){
    vec2 g = fract(at.xz*9.); float l = max(step(.93,g.x),step(.93,g.y));
    return tint*(.035+.10*l*exp(-r*.35));
  }
  // How the wall's own directions change from one pixel to the next, worked out rather than measured,
  // so edges between buildings stay clean
  // Measured from the middle of the block, so the writing doesn't change when the city starts over
  at.xz -= floor(at.xz+.5);
  vec2 w = face.x > .5 ? vec2(at.z*-sign(d.x), at.y) : vec2(at.x*sign(d.z), at.y); // never mirror writing
  float lean = max(.03, abs(dot(d,face))), foot = r*px;
  vec2 across = vec2(foot/lean, 0.), down = vec2(0., foot);
  float big = which.y > .62 ? 1.5 : which.y > .3 ? 1. : .72;
  vec2 size = vec2(.0165,.0235)*big;
  vec2 k = code(w, across, down, size, seed, which.z);
  float top = smoothstep(.02,.0,which.z-w.y);
  float side = (face.x > .5 ? 1. : .7)*(.65+.8*which.y);
  return paint(k.x*side + top*.35, k.y*side) + tint*.012;
}

vec3 look(vec2 s, vec2 p){
  vec2 v = vec2((s.x-.5)*asp, .5-s.y);
  float roll = sin(t*.043)*.018; v = mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*v;
  vec3 o = vec3(.10*sin(t*.061), 1.95+.18*sin(t*.047), fly);
  float yaw = .10*sin(t*.037)+.035, pitch = -.21+.035*sin(t*.053);
  vec3 d = normalize(vec3(v, FOCUS));
  d.yz = mat2(cos(pitch),-sin(pitch),sin(pitch),cos(pitch))*d.yz;
  d.xz = mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*d.xz;
  float px = 1./(FOCUS*tall);
  vec3 face = vec3(0.), which = vec3(0.);
  float r = city(o, d, 44, face, which), g = d.y < 0. ? -o.y/d.y : 1e5;
  vec3 fog = air(d), c = fog; float thick = mix(.05,.30,haze);
  if(r < g && r < 40.) c = wall(o+d*r, d, r, face, which, px);
  else if(g < 40.){
    // The street: lanes of code streaming both ways over a wet, reflecting surface
    r = g; vec3 at = o+d*g; float lane = abs(at.x);
    vec3 m = normalize(vec3(d.x+.05*(noise(at.xz*vec2(40.,14.))-.5), -d.y, d.z)), f2, w2;
    float r2 = city(at+vec3(0.,.001,0.), m, 9, f2, w2);
    c = r2 < 30. ? wall(at+m*r2, m, r+r2, f2, w2, px*2.5)*.8 : fog*.5;
    float way = at.x > 0. ? 1. : -1., foot = r*px;
    vec2 size = vec2(.030,.055), w = vec2(at.x, at.z + way*run*.35);
    vec2 q = w/size; float col = floor(q.x), row = floor(q.y), h = h1(vec2(col,5.));
    float dash = smoothstep(.35,1.,h1(vec2(floor(q.y/7.+h*9.),col)));
    float on = step(lane,.44)*dash*(.3+.7*amount), slope = foot/max(.05,-d.y);
    float shape = glyph(q, vec2(foot/size.x,0.), vec2(0.,slope/size.y), 77.);
    float farther = smoothstep(.4,1.5,slope/size.y);
    c += paint(mix(shape*1.6,.5,farther)*on, shape*on*.5*(1.-farther));
    c += paint(1., .22)*.30*glow*exp(-lane*lane*26.)*(.6+.4*noise(vec2(at.x*9.,at.z*3.+way*run*.35)));
  } else r = 40.;
  // Light hangs in the air, thickest down in the avenue
  float seen = exp(-r*thick*(.55+.45*exp(-max(0.,o.y+d.y*r)*.5)));
  c = mix(fog*1.25, c, seen);
  // Loose characters fall through the air between the towers, at three distances
  for(int i=0;i<3;i++){
    float z = 1.1+float(i)*1.15, size = .030;
    if(z > r) break;
    vec2 w = v*z/FOCUS + vec2(o.x*2.+float(i)*3.7, 0.);
    vec2 q = w/vec2(size*.75,size); float col = floor(q.x), h = h1(vec2(col,float(i)+21.));
    if(h > .10*amount) continue;
    float len = 60., f = fract((floor(q.y)+run*(9.+h*90.))/len+h*83.);
    float b = f < .3 ? pow(1.-f/.3,2.) : 0.;
    vec2 e = vec2(z/FOCUS/tall)/vec2(size*.75,size);
    float a = glyph(q, vec2(e.x,0.), vec2(0.,e.y), 131.+float(i));
    c += paint(a*b*.8, a*step(f*len,1.)*.8)*(1.-float(i)*.22);
  }
  c += fog*glow*.35;
  float edge = length((s-.5)*vec2(1.05,1.)); c *= 1.-.45*smoothstep(.35,.85,edge);
  return c;
}`

const TINTS: Record<string, [number, number, number]> = {
  green: [0.1, 1, 0.45], cyan: [0.12, 0.8, 1], amber: [1, 0.58, 0.12], violet: [0.66, 0.36, 1], red: [1, 0.2, 0.18]
}

export function codecity(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  let run = 0
  let fly = 0
  return stage(canvas, first, {
    frag: LOOK,
    // The small still is only shown on a computer without 3D graphics
    pictures: { photo: pics.photo, glyphs: sheet() },
    slanted: true,
    each(_t, dt, o, set) {
      run = (run + dt * lerp(0.15, 1.7, num(o, 'speed'))) % 3600
      fly = (fly + dt * lerp(0, 0.42, num(o, 'fly'))) % LOOP
      set('run', run)
      set('fly', fly)
      set('amount', num(o, 'amount'))
      set('glow', num(o, 'glow') * 1.6)
      set('haze', num(o, 'haze'))
      set('tint', ...(TINTS[String(o.color)] ?? TINTS.green))
    }
  })
}
