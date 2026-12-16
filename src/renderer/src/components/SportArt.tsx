import { useState } from 'react'

/**
 * Small original line icons for each sport (no league marks), used next to sport names
 * and as the picture on sports stories that came without a photo.
 */
export type SportGlyph = 'all' | 'football' | 'basketball' | 'hockey' | 'baseball' | 'soccer' | 'stockcar' | 'openwheel' | 'octagon' | 'glove' | 'belt' | 'hand'

const PATHS: Record<SportGlyph, React.ReactNode> = {
  all: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4" /></>,
  football: <><ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-35 12 12)" /><path d="M9.5 14.5l5-5M10.5 11.5l1.5 1.5M12 10l1.5 1.5M9 13l1.5 1.5" /></>,
  basketball: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.2 3 3.2 9.8 0 12.8M18.4 5.6c-3.2 3-3.2 9.8 0 12.8" /></>,
  hockey: <><path d="M7 3l4.5 13.5c.3 1 1.2 1.5 2.2 1.5H19v2h-6c-1.6 0-3-1-3.5-2.5L5 3.6z" /><ellipse cx="7" cy="19" rx="3" ry="1.4" /></>,
  baseball: <><circle cx="12" cy="12" r="9" /><path d="M7.5 4.2c2.2 2.1 2.2 13.5 0 15.6M16.5 4.2c-2.2 2.1-2.2 13.5 0 15.6" /><path d="M8.7 8h1.6M8.9 12h1.6M8.7 16h1.6M13.7 8h1.6M13.5 12h1.6M13.7 16h1.6" /></>,
  soccer: <><circle cx="12" cy="12" r="9" /><path d="M12 8.2l3.3 2.4-1.3 3.9h-4l-1.3-3.9z" /><path d="M12 8.2V3.6M15.3 10.6l4.2-1.5M14 14.5l2.6 3.7M10 14.5l-2.6 3.7M8.7 10.6l-4.2-1.5" /></>,
  stockcar: <><path d="M2.5 15.5v-2.5l2.5-1 3-3.5h7l3.5 3.5 3 .8v2.7z" /><circle cx="7" cy="16" r="2" /><circle cx="17" cy="16" r="2" /><path d="M9 8.5v3.5M13 8.5v3.5" /></>,
  openwheel: <><path d="M3 13h4l2-2h5l3 2h4v2H3z" /><circle cx="6" cy="16.5" r="2.2" /><circle cx="18" cy="16.5" r="2.2" /><path d="M11 11V8.5h2.5M19.5 13v-3h2" /></>,
  octagon: <><path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z" /><path d="M9.6 7h4.8L17 9.6v4.8L14.4 17H9.6L7 14.4V9.6z" /></>,
  glove: <><path d="M6 10.5V8a5 5 0 0 1 5-5h2.5A4.5 4.5 0 0 1 18 7.5V13a4 4 0 0 1-4 4H9.5A3.5 3.5 0 0 1 6 13.5z" /><path d="M6 10.5a2.5 2.5 0 0 1 4 0M8 17v4h8v-4.3" /></>,
  belt: <><path d="M2 10h4.5M17.5 10H22M2 14h4.5M17.5 14H22" /><path d="M6.5 7.5L9 5h6l2.5 2.5v9L15 19H9l-2.5-2.5z" /><circle cx="12" cy="12" r="2.6" /></>,
  hand: <><path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 11V4.5a1.5 1.5 0 0 1 3 0V11M13 11V5.5a1.5 1.5 0 0 1 3 0V12M16 12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.8-2.4L3.6 14.3a1.5 1.5 0 0 1 2.3-1.9L7 13.5" /></>
}

export function SportIcon({ glyph, size = 16, className }: { glyph: SportGlyph; size?: number; className?: string }) {
  return (
    <svg className={'sport-icon ' + (className ?? '')} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[glyph]}
    </svg>
  )
}

/** A league logo (ESPN CDN) next to a sport name, with the sport's line icon if it does not load. */
export function SportMark({ logo, glyph, size = 16 }: { logo?: string; glyph: SportGlyph; size?: number }) {
  const [ok, setOk] = useState(true)
  if (logo && ok) return <img className="sport-logo" src={logo} width={size} height={size} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setOk(false)} />
  return <SportIcon glyph={glyph} size={size} />
}

// Photos seen anywhere (race results, fight cards, game leaders, team logos), remembered by
// name so the Following list can show the same face or logo later.
const KEY = 'bw.faces'
let faces: Record<string, string> | null = null
const load = () => (faces ??= (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } })())
const norm = (n: string) => n.trim().toLowerCase()
export function rememberFace(name: string, src: string | null | undefined): void {
  if (!src || !name) return
  const f = load()
  if (f[norm(name)] === src) return
  f[norm(name)] = src
  const keys = Object.keys(f)
  if (keys.length > 800) for (const k of keys.slice(0, keys.length - 800)) delete f[k]
  try { localStorage.setItem(KEY, JSON.stringify(f)) } catch { /* full: skip */ }
}
/** A remembered photo for a name; also matches "Rivera" to "Marco Rivera". */
export function faceFor(name: string): string | null {
  const f = load(), n = norm(name)
  if (f[n]) return f[n]
  const k = Object.keys(f).find((x) => x.endsWith(' ' + n) || n.endsWith(' ' + x))
  return k ? f[k] : null
}

/** A player's, driver's or fighter's headshot, with initials when there is no photo or it fails to load. */
export function Face({ name, src, size = 34, on }: { name: string; src?: string | null; size?: number; on?: boolean }) {
  const [ok, setOk] = useState(true)
  const url = src ?? faceFor(name)
  const initials = name.replace(/[^A-Za-z .'-]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
  return (
    <span className={'face' + (on ? ' on' : '')} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {url && ok ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onLoad={() => rememberFace(name, url)} onError={() => setOk(false)} /> : initials}
    </span>
  )
}
