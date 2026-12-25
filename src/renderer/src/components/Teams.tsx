import { useState } from 'react'
import type { Game } from '../api'

type Team = Game['home']

/** Readable text color on a team color. */
function ink(bg: string): string {
  const n = parseInt(bg.slice(1), 16)
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return l > 0.6 ? '#111' : '#fff'
}

/** On dark themes, ESPN's dark-background version of a logo (same path with 500-dark). */
function darkVariant(url: string): string | null {
  const theme = document.documentElement.dataset.theme ?? ''
  if (/^(light|paper)$/.test(theme)) return null
  return /\/i\/teamlogos\/[^/]+\/500\//.test(url) ? url.replace('/500/', '/500-dark/') : null
}

/**
 * The team's real logo from the scores feed (ESPN's CDN), loaded when shown and kept in the
 * app's web cache. A colored monogram badge if there is no logo or it fails to load.
 */
export function TeamLogo({ t, size = 32, now }: { /** Load right away, for a logo at the top of the page. */ now?: boolean; t: Pick<Team, 'logo' | 'abbr' | 'name' | 'color'>; size?: number }) {
  const dark = t.logo ? darkVariant(t.logo) : null
  const [stage, setStage] = useState(0) // 0: dark variant, 1: regular logo, 2: monogram
  const src = !t.logo ? null : stage === 0 && dark ? dark : stage <= 1 ? t.logo : null
  if (src) return <img className="team-logo" src={src} width={size} height={size} alt="" title={t.name} referrerPolicy="no-referrer" loading={now ? 'eager' : 'lazy'} onError={() => setStage((x) => (x === 0 && dark ? 1 : 2))} />
  const bg = t.color ?? '#555'
  return (
    <span className="team-mono" style={{ width: size, height: size, background: bg, color: ink(bg), fontSize: Math.round(size * 0.34) }} title={t.name}>
      {(t.abbr || t.name.slice(0, 3)).slice(0, 4)}
    </span>
  )
}

/**
 * A plain football helmet drawn in the team's colors. It is a generic shape, not any team's
 * actual helmet design or decal, so it is safe to show for every team.
 */
export function Helmet({ t, flip, size = 64 }: { t: Pick<Team, 'color' | 'altColor' | 'abbr'>; flip?: boolean; size?: number }) {
  const shell = t.color ?? '#6b6b6b'
  const stripe = t.altColor && t.altColor !== t.color ? t.altColor : ink(shell) === '#fff' ? '#e8e8e8' : '#222'
  return (
    <svg className="helmet" width={size} height={size * 0.8} viewBox="0 0 100 80" style={flip ? { transform: 'scaleX(-1)' } : undefined} aria-hidden>
      <path d="M10 50 C6 24 28 5 54 5 C80 5 95 22 94 42 L93 50 L72 50 L68 60 L42 66 C26 69 12 64 10 50 Z" fill={shell} stroke="rgba(0,0,0,0.35)" strokeWidth="1.5" />
      <path d="M20 24 C32 10 62 4 86 22" fill="none" stroke={stripe} strokeWidth="6" strokeLinecap="round" />
      <path d="M18 40 C22 30 34 24 46 26" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="42" r="4.5" fill="rgba(0,0,0,0.45)" />
      <g stroke="#b9bcc2" strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M72 50 L98 48" />
        <path d="M70 58 L98 58" />
        <path d="M98 44 L98 64" />
        <path d="M84 48 L84 62" />
        <path d="M66 42 L72 50" />
      </g>
    </svg>
  )
}

export const isFootball = (league: string) => league === 'nfl' || league === 'ncaaf'

/** The big matchup mark: the real logo, or a plain helmet in team colors when there is no logo. */
export function MatchupMark({ t, flip, football }: { t: Team; flip?: boolean; football: boolean }) {
  const [bad, setBad] = useState(false)
  if (t.logo && !bad) return <img className="matchup-logo" src={t.logo} width={76} height={76} alt="" title={t.name} referrerPolicy="no-referrer" loading="lazy" onError={() => setBad(true)} />
  return football ? <Helmet t={t} size={76} flip={flip} /> : <TeamLogo t={t} size={64} />
}
