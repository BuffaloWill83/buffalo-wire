import { pictures } from './art'
import { codecity } from './codecity'
import { fireworks } from './fireworks'
import { hearth } from './hearth'
import { lights } from './lights'
import { neon } from './neon'
import { backdrop, rain } from './rain'
import type { Control, Opts, SceneDef } from './types'
import { village } from './village'

const range = (key: string, label: string, def: number): Control => ({ key, label, kind: 'range', def })

export const SCENES: SceneDef[] = [
  {
    id: 'rain', name: 'Rain on Glass', group: 'everyday', scale: 0.85, create: rain, load: async (o) => ({ backdrop: await backdrop(o) }),
    controls: [
      { key: 'picture', label: 'Behind the glass', kind: 'choice', def: 'street', choices: [['street', 'City street'], ['cafe', 'Corner café'], ['harbor', 'Harbor at night'], ['lake', 'Mountain lake'], ['woods', 'Cabin in the woods'], ['own', 'My own picture']] },
      range('amount', 'Amount of rain', 60), range('speed', 'Speed', 40), range('size', 'Drop size', 40), range('bend', 'How much drops bend the view', 50),
      range('blur', 'Background blur', 45), range('zoom', 'Zoom', 25), range('parallax', 'Follow the mouse', 25),
      { key: 'panning', label: 'Drift slowly from side to side', kind: 'switch', def: false },
      { key: 'lightning', label: 'Lightning', kind: 'switch', def: false, hint: 'Flashes the screen every so often.' }
    ]
  },
  {
    id: 'neon', name: 'Neon City', group: 'everyday', scale: 0.85, create: neon, load: pictures({ photo: 'neon' }),
    controls: [range('rain', 'Rain', 60), range('glow', 'Neon glow', 55), range('mist', 'Mist', 50), range('speed', 'Speed', 45)]
  },
  {
    id: 'codecity', name: 'Code City', group: 'everyday', scale: 0.85, create: codecity, load: pictures({ photo: 'codecity' }),
    controls: [
      { key: 'color', label: 'Color', kind: 'choice', def: 'green', choices: [['green', 'Green'], ['cyan', 'Cyan'], ['amber', 'Amber'], ['violet', 'Violet'], ['red', 'Red']] },
      range('amount', 'Amount of code', 65), range('speed', 'Falling speed', 40), range('fly', 'Flying speed', 35), range('glow', 'Glow', 50), range('haze', 'Haze', 45)
    ]
  },
  {
    id: 'lights', name: 'Christmas Lights', group: 'holiday', scale: 0.85, create: lights, load: pictures({ photo: 'lights' }),
    controls: [
      { key: 'pattern', label: 'Pattern', kind: 'choice', def: 'twinkle', choices: [['twinkle', 'Twinkle'], ['waves', 'Waves'], ['chase', 'Chase'], ['breathe', 'Breathe'], ['steady', 'Always on']] },
      range('strings', 'Strings of lights', 100), range('glow', 'Glow', 60), range('speed', 'Speed', 35), range('snow', 'Snow', 30)
    ]
  },
  {
    id: 'village', name: 'Snowy Village', group: 'holiday', scale: 0.85, create: village, load: pictures({ photo: 'village', mask: 'village-mask' }),
    controls: [range('snow', 'Snowfall', 55), range('wind', 'Wind', 45), range('aurora', 'Northern lights', 65)]
  },
  {
    id: 'hearth', name: 'Fireplace', group: 'holiday', scale: 0.85, create: hearth, load: pictures({ photo: 'hearth', mask: 'hearth-mask', flames: 'flames' }),
    controls: [range('flames', 'Height of the flames', 60), range('light', 'Firelight in the room', 60), range('embers', 'Embers', 40), range('speed', 'Speed', 45)]
  },
  {
    id: 'fireworks', name: 'Firework Night', group: 'holiday', scale: 0.85, create: fireworks, load: pictures({ photo: 'fireworks', mask: 'fireworks-mask' }),
    controls: [range('often', 'How often', 60), range('size', 'Size', 55), range('trails', 'Trails', 60), range('speed', 'Speed', 50)]
  }
]

export const sceneById = (id: string): SceneDef | undefined => SCENES.find((s) => s.id === id)

/** Saved choices over each control's default. Brightness exists for every scene. */
export function withDefaults(def: SceneDef, saved: Opts | undefined): Opts {
  return { brightness: 70, ...Object.fromEntries(def.controls.map((c) => [c.key, c.def])), ...saved }
}
