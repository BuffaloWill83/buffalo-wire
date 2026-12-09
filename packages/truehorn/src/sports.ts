// Scores, schedules and standings from ESPN's public JSON endpoints (unofficial, no key).
// Parsing is defensive: if the format changes the UI shows "unavailable" instead of guessing.

export interface League {
  id: string
  name: string
  sport: string
  path: string
}

export const LEAGUES: League[] = [
  { id: 'nfl', name: 'NFL', sport: 'football', path: 'football/nfl' },
  { id: 'nhl', name: 'NHL', sport: 'hockey', path: 'hockey/nhl' },
  { id: 'nba', name: 'NBA', sport: 'basketball', path: 'basketball/nba' },
  { id: 'mlb', name: 'MLB', sport: 'baseball', path: 'baseball/mlb' },
  { id: 'ncaaf', name: 'College Football', sport: 'football', path: 'football/college-football' },
  { id: 'mls', name: 'MLS', sport: 'soccer', path: 'soccer/usa.1' },
  { id: 'wnba', name: 'WNBA', sport: 'basketball', path: 'basketball/wnba' }
]

export interface TeamLine {
  name: string
  abbr: string
  score: string | null
  record: string | null
  logo: string | null
  winner: boolean
}

export interface Game {
  id: string
  league: string
  state: 'pre' | 'in' | 'post'
  detail: string
  start: number
  home: TeamLine
  away: TeamLine
  venue: string | null
  broadcast: string | null
}

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const team = (c: J | undefined): TeamLine => ({
  name: String(c?.team?.displayName ?? c?.team?.name ?? 'TBD'),
  abbr: String(c?.team?.abbreviation ?? ''),
  score: c?.score != null && c.score !== '' ? String(typeof c.score === 'object' ? c.score.displayValue ?? c.score.value : c.score) : null,
  record: c?.records?.[0]?.summary ?? null,
  logo: c?.team?.logo ?? c?.team?.logos?.[0]?.href ?? null,
  winner: !!c?.winner
})

export function parseScoreboard(json: unknown, league: string): Game[] {
  const events = (json as J)?.events
  if (!Array.isArray(events)) throw new Error('Unexpected scoreboard format')
  return events.map((e: J): Game => {
    const comp: J = e.competitions?.[0] ?? {}
    const cs: J[] = comp.competitors ?? []
    const st = e.status?.type ?? comp.status?.type ?? {}
    const state = st.state === 'in' || st.state === 'post' ? st.state : 'pre'
    return {
      id: String(e.id),
      league,
      state,
      detail: String(st.shortDetail ?? st.detail ?? ''),
      start: Date.parse(e.date) || 0,
      home: team(cs.find((c) => c.homeAway === 'home') ?? cs[0]),
      away: team(cs.find((c) => c.homeAway === 'away') ?? cs[1]),
      venue: comp.venue?.fullName ?? null,
      broadcast: comp.broadcasts?.[0]?.names?.join(', ') ?? null
    }
  })
}

export interface StandingRow {
  team: string
  abbr: string
  record: string
  pct: string | null
  extra: string | null
}

export interface StandingGroup {
  name: string
  rows: StandingRow[]
}

const stat = (stats: J[], ...names: string[]): string | null => {
  for (const n of names) {
    const s = stats.find((x) => x.name === n || x.type === n.toLowerCase())
    if (s) return String(s.displayValue ?? s.value)
  }
  return null
}

export function parseStandings(json: unknown): StandingGroup[] {
  const out: StandingGroup[] = []
  const walk = (node: J) => {
    const entries = node?.standings?.entries
    if (Array.isArray(entries) && entries.length) {
      out.push({
        name: String(node.name ?? node.abbreviation ?? ''),
        rows: entries.map((en: J) => {
          const s: J[] = en.stats ?? []
          const w = stat(s, 'wins') ?? '0'
          const l = stat(s, 'losses') ?? '0'
          const t = stat(s, 'ties', 'otLosses', 'OTLosses')
          return {
            team: String(en.team?.displayName ?? en.team?.name ?? ''),
            abbr: String(en.team?.abbreviation ?? ''),
            record: t && t !== '0' ? `${w}-${l}-${t}` : `${w}-${l}`,
            pct: stat(s, 'winPercent', 'points'),
            extra: stat(s, 'gamesBehind', 'streak')
          }
        })
      })
    }
    for (const c of node?.children ?? []) walk(c)
  }
  walk(json as J)
  if (!out.length) throw new Error('Unexpected standings format')
  return out
}

const base = 'https://site.api.espn.com/apis'

export async function fetchScoreboard(league: League, fetchFn: typeof fetch = fetch): Promise<Game[]> {
  const r = await fetchFn(`${base}/site/v2/sports/${league.path}/scoreboard`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`Scores unavailable (HTTP ${r.status})`)
  return parseScoreboard(await r.json(), league.id)
}

export async function fetchStandings(league: League, fetchFn: typeof fetch = fetch): Promise<StandingGroup[]> {
  const r = await fetchFn(`${base}/v2/sports/${league.path}/standings`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`Standings unavailable (HTTP ${r.status})`)
  return parseStandings(await r.json())
}
