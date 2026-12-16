import { useEffect, useState } from 'react'
import idle from '../assets/mascot/idle_128.webp'
import idleSanta from '../assets/mascot/idle_santa_128.webp'
import idleWitch from '../assets/mascot/idle_witch_128.webp'
import idleParty from '../assets/mascot/idle_party_128.webp'
import glint from '../assets/mascot/glint_256.webp'
import celebrate from '../assets/mascot/celebrate_256.webp'
import wave from '../assets/mascot/wave_256.webp'
import shrug from '../assets/mascot/shrug_128.webp'
import think from '../assets/mascot/think_128.webp'
import still from '../assets/mascot/full.png'

/** Will's Buffalo Studios mascot (from the mascot kit). Animated WebP, transparent. */
export type MascotAnim = 'idle' | 'glint' | 'celebrate' | 'wave' | 'shrug' | 'think'

/** How long each one-shot animation runs, so callers can switch back to idle. */
export const MASCOT_MS: Partial<Record<MascotAnim, number>> = { glint: 1400, celebrate: 2000, wave: 1600, shrug: 1400 }

/** Seasonal outfit for the resting loop: Santa in December, party hat at New Year, witch late October. */
export function seasonalIdle(d = new Date()): string {
  const m = d.getMonth()
  const day = d.getDate()
  if ((m === 11 && day === 31) || (m === 0 && day === 1)) return idleParty
  if (m === 11 && day <= 26) return idleSanta
  if (m === 9 && day >= 20) return idleWitch
  return idle
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Mascot({ anim = 'idle', size = 64, then, className }: { anim?: MascotAnim; size?: number; /** After a one-shot finishes, switch to this (default idle). */ then?: MascotAnim | null; className?: string }) {
  const [cur, setCur] = useState(anim)
  useEffect(() => {
    setCur(anim)
    const ms = MASCOT_MS[anim]
    if (!ms || then === null) return
    const t = setTimeout(() => setCur(then ?? 'idle'), ms)
    return () => clearTimeout(t)
  }, [anim, then])
  const src = reduced() ? still : cur === 'idle' ? seasonalIdle() : { glint, celebrate, wave, shrug, think }[cur]
  // The kit's frames are 274x256; keep that shape.
  return <img className={'mascot' + (className ? ' ' + className : '')} src={src} height={size} width={Math.round(size * 1.07)} alt="" draggable={false} />
}
