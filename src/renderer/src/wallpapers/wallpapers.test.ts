import { describe, expect, it } from 'vitest'
import { SCENES, sceneById, withDefaults } from './index'

describe('wallpapers', () => {
  it('gives every scene a unique id and unique control keys', () => {
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length)
    for (const s of SCENES) expect(new Set(s.controls.map((c) => c.key)).size).toBe(s.controls.length)
  })
  it('fills in defaults and keeps saved choices', () => {
    const rain = sceneById('rain')!
    expect(withDefaults(rain, undefined)).toMatchObject({ brightness: 70, amount: 60, picture: 'street', lightning: false })
    expect(withDefaults(rain, { amount: 5, brightness: 20 })).toMatchObject({ amount: 5, brightness: 20, speed: 40 })
  })
  it('treats a scene that no longer exists as none', () => {
    expect(sceneById('gone')).toBeUndefined()
  })
})
