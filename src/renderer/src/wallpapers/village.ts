import { stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { num } from './util'

// Snowy Village: a photo of an alpine village at night, with northern lights behind the mountains, stars and
// window lights that flicker, chimney smoke, and snow falling at several distances.

/** Chimney tops in the picture, and how thick their smoke is. */
const CHIMNEYS = [0.083, 0.622, 0.9, 0, 0.518, 0.617, 1, 0, 0.346, 0.688, 0.7, 0]

const LOOK = `
uniform float north, amount, wind; uniform vec2 fall; uniform vec4 smoke[3];
vec3 aurora(vec2 p){
  vec3 sum = vec3(0.);
  for(int i=0;i<3;i++){
    float b = float(i), x = p.x*1.78;
    float foot = .33-b*.075 + .055*sin(x*(2.1+b*.7)+t*.07+b*2.) + .05*(fbm(vec2(x*1.7+b*5., t*.05))-.5);
    float d = foot-p.y;
    float ray = .45+.55*noise(vec2(x*(16.+b*5.)+sin(t*.09+b)*2., t*.22+b*3.))*(.6+.8*noise(vec2(x*47., t*.35)));
    float where = smoothstep(.12,.7,noise(vec2(x*1.5-t*.04+b*7., t*.05+b)));
    float a = smoothstep(-.022,.03,d)*exp(-max(d,0.)*(7.5+b*1.5))*ray*where;
    sum += a*mix(vec3(.10,.85,.42), vec3(.42,.25,.85), smoothstep(.02,.26,d))*(1.-b*.22);
  }
  return sum;
}
vec3 look(vec2 s, vec2 p){
  vec3 m = texture(mask, p).rgb;                         // r: open sky, g: lit windows, b: lights on the trees
  vec3 c = texture(photo, p).rgb;
  float sky = m.r;
  float star = max(0., lum(c)-lum(textureLod(photo,p,3.).rgb)-.02)*sky;
  c += c*star*9.*(.2+1.2*noise(vec2(p.x*190.+p.y*130., t*1.7))-.55);
  vec3 au = north > 0. ? aurora(p)*north : vec3(0.);
  c += au*sky;
  c += (c+.01)*vec3(.1,.55,.36)*north*(1.-sky)*(.45+.35*noise(vec2(p.x*3.,t*.2)))*(1.-max(m.g,m.b));
  // Each light keeps its own time
  float id = h1(floor(p*vec2(230.,130.))), beat = sin(t*(1.1+id*2.4)+id*40.);
  c *= 1.+m.b*(.15+.75*beat);
  c += c*textureLod(mask,p,2.5).b*vec3(.9,.6,.3)*.5;
  c *= 1.+m.g*(noise(vec2(p.x*22., t*1.3))-.5)*.5;
  // Smoke thins out as it climbs and leans with the wind
  for(int i=0;i<3;i++){
    vec4 k = smoke[i]; if(k.z <= 0.) continue;
    float up = (k.y-p.y)/.2; if(up<0. || up>1.) continue;
    float lean = wind*up*up*.10 + (noise(vec2(up*4.-t*.35, k.x*30.))-.5)*.03*up;
    float w = .003+up*.02; float dx = (p.x-k.x-lean)/w;
    c = mix(c, vec3(.27,.30,.38), exp(-dx*dx)*(1.-up)*(1.-up)*smoothstep(0.,.05,up)*k.z*.55*(.45+.9*noise(vec2(dx*1.2+k.x*50., up*7.-t*.8))));
  }
  float a = snowing(s, fall, amount)+nearSnow(s, fall, amount);
  // Flakes near the lights glow warm
  return c+a*(vec3(.50,.55,.66)+textureLod(photo,p,5.).rgb*.5);
}`

export function village(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  let fx = 0
  let fy = 0
  return stage(canvas, first, {
    frag: LOOK,
    pictures: pics,
    lists: { smoke: new Float32Array(CHIMNEYS) },
    each(_t, dt, o, set) {
      const wind = (num(o, 'wind') - 0.3) * 1.4
      fx += dt * wind * 0.16
      fy += dt * 0.1
      set('fall', fx, fy)
      set('wind', wind)
      set('amount', num(o, 'snow'))
      set('north', num(o, 'aurora') * 1.25)
    }
  })
}
