/// <reference types="vite/client" />
// Team art from Will's Marquee Style Lab (pixel logos and helmets), bundled with the app.
// Lookup is by ESPN abbreviation for the big leagues and by school or club name otherwise.
import manifest from './assets/teams/manifest.json'

const files = import.meta.glob('./assets/teams/**/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const url = (rel: string | undefined): string | null => (rel ? files['./assets/teams/' + rel] ?? null : null)

type M = {
  logo: Record<string, Record<string, string>>
  helmet: { nfl: Record<string, { l?: string; r?: string }> }
  ncaaf: { logo: Record<string, string>; left: Record<string, string>; right: Record<string, string> }
  byName: Record<string, Record<string, string>>
}
const man = manifest as unknown as M

export interface TeamRef { abbr: string; name: string; location?: string }

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Name keys to try: the location, the full name, and the name without its location. */
function nameKeys(t: TeamRef): string[] {
  const full = key(t.name)
  const loc = t.location ? key(t.location) : ''
  const nick = loc && full.startsWith(loc) ? full.slice(loc.length).trim() : full.split(' ').slice(-1)[0]
  return [loc, full, nick].filter(Boolean)
}

export function marqueeLogo(league: string, t: TeamRef): string | null {
  const byAbbr = man.logo[league]
  if (byAbbr) return url(byAbbr[t.abbr.toUpperCase()])
  const table = league === 'ncaaf' ? man.ncaaf.logo : man.byName[league]
  if (!table) return null
  for (const k of nameKeys(t)) if (table[k]) return url(table[k])
  return null
}

/** A helmet facing left or right, for NFL and the college teams that have one. */
export function marqueeHelmet(league: string, t: TeamRef, facing: 'left' | 'right'): string | null {
  if (league === 'nfl') {
    const h = man.helmet.nfl[t.abbr.toUpperCase()]
    return url(facing === 'left' ? h?.l : h?.r)
  }
  if (league === 'ncaaf') {
    const table = facing === 'left' ? man.ncaaf.left : man.ncaaf.right
    for (const k of nameKeys(t)) if (table[k]) return url(table[k])
  }
  return null
}
