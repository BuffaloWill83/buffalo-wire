import { stage, type Picture } from './stage'
import type { Opts, Scene } from './types'
import { lerp, num } from './util'

// Fireplace: a photo of a room at Christmas with the fire taken out, and eight photos of the same fire.
// The flames drift from one to the next while they rise, and their light flickers over the room.

const LOOK = `
uniform vec4 box; uniform float burn, high, light, flick, embers;
const vec2 HEART = vec2(.5, .73);
vec3 frame(float id, vec2 u){
  u = clamp(u, vec2(.004), vec2(.996));
  id = mod(id, 8.);
  return textureLod(flames, (vec2(mod(id,4.), floor(id/4.))+u)/vec2(4.,2.), 0.).rgb;
}
vec3 fire(vec2 u){
  float base = .80;                                     // the bed of embers
  float up = clamp((base-u.y)/base, 0., 1.);
  vec2 v = vec2(.5+(u.x-.5)*mix(1.,.94,up), base+(u.y-base)/(u.y<base ? high : 1.));
  v.x += (noise(vec2(u.x*5., u.y*4.+burn*2.6))-.5)*.10*up + (noise(vec2(u.x*13., u.y*9.+burn*4.4))-.5)*.035*up;
  // A dying flame breaks into wisps from the outside in, turning orange and red as it cools
  float wisp = .6*noise(vec2(u.x*15., u.y*8.+burn*5.))+.4*noise(vec2(u.x*34., u.y*17.+burn*8.));
  vec3 c = vec3(0.);
  for(int j=0;j<3;j++){
    float k = burn*1.15+float(j)/3., f = fract(k), n = floor(k);
    float w = sin(3.14159*f); 
    // each picture climbs while it is on show
    vec2 q = v; q.y += (f-.5)*.20*smoothstep(.02,.5,up);
    vec3 g = frame(n*3.+float(j)*5.+floor(h1(vec2(n,float(j)))*2.), q);
    w = smoothstep(0., .45, w*1.55-wisp*.75-.4*(1.-smoothstep(.2,.9,lum(g))));
    c = max(c, g*pow(vec3(w), vec3(.7,1.3,2.2)));
  }
  return c;
}
vec3 look(vec2 s, vec2 p){
  vec2 q = p;
  vec3 m = texture(mask, p).rgb;                         // r: window panes, g: fairy lights, b: candle flames
  // Candle flames lean and stretch
  float cn = noise(vec2(p.x*9., t*3.1))-.5;
  if(m.b > .02) q += vec2(cn*.004, (noise(vec2(p.x*9.+5., t*5.))-.5)*.006)*m.b;
  vec3 c = texture(photo, q).rgb;
  vec2 d = (p-HEART)*vec2(1.75,1.);
  float near = exp(-dot(d,d)*3.2);
  c *= mix(1., light*flick, .25+.75*near);
  c += c*vec3(1.,.5,.18)*near*light*flick*.55;
  // Fairy lights twinkle one by one
  float tw = h1(floor(p*vec2(150.,86.)));
  float beat = .5+.5*sin(t*(1.1+tw*1.9)+tw*40.);
  c *= 1.+m.g*(beat*1.1-.55);
  c += textureLod(mask, p, 3.).g*vec3(1.,.62,.24)*.18*beat;
  c *= 1.+m.b*cn*.5;
  if(m.r > .02){
    float a = flakes(p, .012, vec2(t*.006, t*.055), .6, .2)*.5 + flakes(p+.4, .02, vec2(t*.01, t*.08), .55, .2)*.7 + flakes(p+.7, .034, vec2(t*.014, t*.11), .4, .3)*.6;
    c += m.r*a*vec3(.62,.72,.9);
  }
  vec2 u = (p-box.xy)/box.zw;
  if(u.x>0. && u.x<1. && u.y>0. && u.y<1.){
    vec2 e = smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.05),1.-u);
    vec3 f = fire(u)*e.x*e.y*(.8+.2*flick)*vec3(1.08,.98,.84);
    c = max(c, f)+min(c, f)*.35;
  }
  // Sparks carried up the chimney
  vec3 sp = vec3(0.);
  for(int i=0;i<12;i++){
    float fi = float(i), r = h1(vec2(fi,2.3)), k = burn*(.35+.4*r)+r*17., f = fract(k); vec3 h = h3(vec2(fi, floor(k)));
    if(h.z > embers) continue;
    vec2 at = vec2(.42+.16*h.x + (noise(vec2(fi*3., f*5.+h.y*9.))-.5)*.06*f, .745-f*(.12+.09*h.y));
    vec2 z = (p-at)*vec2(1.75,1.);
    sp += vec3(1.,.55,.18)*exp(-dot(z,z)*220000.)*(1.-f)*1.6;
  }
  return c+sp;
}`

export function hearth(canvas: HTMLCanvasElement, first: Opts, pics: Record<string, Picture>): Scene {
  let burn = 0
  return stage(canvas, first, {
    frag: LOOK,
    pictures: pics,
    each(_t, dt, o, set) {
      burn += dt * lerp(0.45, 1.9, num(o, 'speed'))
      const T = burn * 1.6
      const tall = num(o, 'flames')
      const flick = 0.9 + 0.1 * Math.sin(T * 7.3) * Math.sin(T * 3.1) + 0.07 * Math.sin(T * 12.7 + 1) * Math.sin(T * 1.9) + 0.05 * Math.sin(T * 1.3)
      set('box', 476 / 1344, 385 / 768, 384 / 1344, 240 / 768)
      set('burn', burn)
      set('high', lerp(0.55, 1.3, tall))
      set('light', lerp(0.4, 1.3, num(o, 'light')) * lerp(0.85, 1.1, tall))
      set('flick', flick)
      set('embers', num(o, 'embers'))
    }
  })
}
