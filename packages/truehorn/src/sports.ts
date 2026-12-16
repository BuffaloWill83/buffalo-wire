import { channelsOf, oddsOf } from './art'
import { athletePhoto } from './fights'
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
  { id: 'wnba', name: 'WNBA', sport: 'basketball', path: 'basketball/wnba' },
  { id: 'epl', name: 'Premier League', sport: 'soccer', path: 'soccer/eng.1' }
]

export interface TeamLine {
  name: string
  abbr: string
  score: string | null
  record: string | null
  logo: string | null
  winner: boolean
  id?: string
  /** City or school, e.g. "Indiana State". */
  location?: string
  /** Team colors from the feed, as #rrggbb. */
  color?: string | null
  altColor?: string | null
  /** Points per period (quarters, periods, innings). */
  periods?: string[]
}

export interface GameLeader {
  category: string
  name: string
  value: string
  photo?: string | null
  teamAbbr: string | null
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
  /** Channels and streamers, national first. */
  tv?: string[]
  /** Betting line, when ESPN lists one. */
  odds?: string | null
  /** Football: "2nd & 7 at KC 34" and which team has the ball. */
  situation?: { text: string; possession: string | null; lastPlay: string | null } | null
  leaders?: GameLeader[]
  /** Short recap or preview line from the feed. */
  headline?: string | null
}

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const hex = (v: unknown): string | null => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null)

const team = (c: J | undefined): TeamLine => ({
  id: c?.team?.id != null ? String(c.team.id) : undefined,
  location: typeof c?.team?.location === 'string' ? c.team.location : undefined,
  color: hex(c?.team?.color),
  altColor: hex(c?.team?.alternateColor),
  periods: Array.isArray(c?.linescores) ? c.linescores.map((l: J) => String(l?.displayValue ?? l?.value ?? '')) : undefined,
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
    const home = team(cs.find((c) => c.homeAway === 'home') ?? cs[0])
    const away = team(cs.find((c) => c.homeAway === 'away') ?? cs[1])
    const abbrOf = (id: unknown) => (id == null ? null : [home, away].find((t) => t.id === String(id))?.abbr ?? null)
    const sit: J | undefined = comp.situation
    const leaderCats: J[] = Array.isArray(comp.leaders) ? comp.leaders : cs.flatMap((c) => (Array.isArray(c.leaders) ? c.leaders : []))
    const leaders: GameLeader[] = leaderCats.slice(0, 6).flatMap((cat: J) => {
      const l: J | undefined = cat?.leaders?.[0]
      if (!l) return []
      return [{ category: String(cat.shortDisplayName ?? cat.displayName ?? cat.name ?? ''), name: String(l.athlete?.shortName ?? l.athlete?.displayName ?? ''), value: String(l.displayValue ?? ''), photo: athletePhoto(l, league), teamAbbr: abbrOf(l.team?.id ?? l.athlete?.team?.id) }]
    })
    return {
      id: String(e.id),
      league,
      state,
      situation: sit && (sit.downDistanceText || sit.shortDownDistanceText) ? { text: String(sit.downDistanceText ?? sit.shortDownDistanceText), possession: abbrOf(sit.possession), lastPlay: sit.lastPlay?.text ?? null } : null,
      leaders,
      headline: comp.headlines?.[0]?.shortLinkText ?? comp.headlines?.[0]?.description ?? null,
      detail: String(st.shortDetail ?? st.detail ?? ''),
      start: Date.parse(e.date) || 0,
      home,
      away,
      venue: comp.venue?.fullName ?? null,
      broadcast: comp.broadcasts?.[0]?.names?.join(', ') ?? null,
      tv: channelsOf(comp),
      odds: oddsOf(comp)
    }
  })
}

export interface StandingRow {
  team: string
  abbr: string
  record: string
  pct: string | null
  extra: string | null
  logo?: string | null
  id?: string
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
            logo: en.team?.logos?.[0]?.href ?? en.team?.logo ?? null,
            id: en.team?.id != null ? String(en.team.id) : undefined,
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

const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` }

/**
 * Games for a league. With no window: ESPN's default board (today, or the current week for
 * football, which ESPN keeps on the finished week until midweek). With a window: the next
 * 10 days (upcoming) or the last 8 days (results), merged with the default board for live games.
 */
export async function fetchScoreboard(league: League, fetchFn: typeof fetch = fetch, window?: 'upcoming' | 'results', now = Date.now()): Promise<Game[]> {
  const get = async (q: string) => {
    const r = await fetchFn(`${base}/site/v2/sports/${league.path}/scoreboard${q}`, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`Scores unavailable (HTTP ${r.status})`)
    const games = parseScoreboard(await r.json(), league.id)
    for (const g of games) for (const side of [g.home, g.away]) side.logo ??= espnTeamLogo(league.id, side.abbr, side.id)
    return games
  }
  if (!window) return get('')
  const D = 86_400_000
  const range = window === 'upcoming' ? `${ymd(now)}-${ymd(now + 7 * D)}` : `${ymd(now - 8 * D)}-${ymd(now)}`
  const [ranged, plain] = await Promise.allSettled([get(`?dates=${range}&limit=300`), get('')])
  const seen = new Map<string, Game>()
  for (const r of [plain, ranged]) if (r.status === 'fulfilled') for (const g of r.value) seen.set(g.id, g)
  if (!seen.size && ranged.status === 'rejected' && plain.status === 'rejected') throw ranged.reason
  return [...seen.values()]
}

/**
 * ESPN's logo address for a team, the same pattern the Marquee app uses: pro leagues by
 * abbreviation (nfl/500/ind.png), college and soccer by team id.
 */
export function espnTeamLogo(leagueId: string, abbr: string, id?: string): string | null {
  const pro: Record<string, string> = { nfl: 'nfl', nba: 'nba', mlb: 'mlb', nhl: 'nhl', wnba: 'wnba' }
  if (pro[leagueId] && abbr) return `https://a.espncdn.com/i/teamlogos/${pro[leagueId]}/500/${abbr.toLowerCase()}.png`
  if (!id) return null
  if (leagueId === 'ncaaf') return `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`
  if (leagueId === 'mls' || leagueId === 'epl') return `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`
  return null
}

/** Standings with every row's logo filled in. level: 3 = divisions, 2 = conferences (ESPN's levels). */
export async function fetchStandings(league: League, fetchFn: typeof fetch = fetch, level?: number): Promise<StandingGroup[]> {
  const groups = await fetchStandingsRaw(league, fetchFn, level)
  for (const g of groups) for (const r of g.rows) r.logo ??= espnTeamLogo(league.id, r.abbr, r.id)
  return groups
}

async function fetchStandingsRaw(league: League, fetchFn: typeof fetch, level?: number): Promise<StandingGroup[]> {
  const r = await fetchFn(`${base}/v2/sports/${league.path}/standings${level ? `?level=${level}` : ''}`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`Standings unavailable (HTTP ${r.status})`)
  return parseStandings(await r.json())
}

export interface TeamInfo {
  id: string
  league: string
  name: string
  abbr: string
  logo: string | null
  color: string | null
  /** "10-4" */
  record: string | null
  /** ESPN's one-line standing, e.g. "1st in AFC South". */
  standing: string | null
  /** Whole-season schedule with scores for finished games. */
  schedule: Game[]
  division: StandingGroup | null
  conference: StandingGroup | null
}

/** A team's page: record, standing line, season schedule and scores, division and conference tables. */
export async function fetchTeamInfo(league: League, teamId: string, fetchFn: typeof fetch = fetch): Promise<TeamInfo> {
  const get = async (url: string) => {
    const r = await fetchFn(url, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return (await r.json()) as J
  }
  const site = `${base}/site/v2/sports/${league.path}/teams/${teamId}`
  const [info, sched, div, conf] = await Promise.allSettled([
    get(site),
    get(`${site}/schedule`),
    fetchStandings(league, fetchFn, 3),
    fetchStandings(league, fetchFn, 2)
  ])
  if (info.status === 'rejected') throw info.reason
  const t: J = info.value.team ?? {}
  const abbr = String(t.abbreviation ?? '')
  const id = String(t.id ?? teamId)
  const items: J[] = t.record?.items ?? []
  const has = (g: StandingGroup) => g.rows.some((r) => r.id === id || (abbr && r.abbr === abbr))
  const pick = (r: PromiseSettledResult<StandingGroup[]>) => (r.status === 'fulfilled' ? r.value.find(has) ?? null : null)
  let division = pick(div)
  let conference = pick(conf)
  // Leagues without divisions (soccer) return the same table at both levels: show it once.
  if (division && conference && division.name === conference.name) division = null
  let schedule: Game[] = []
  if (sched.status === 'fulfilled') { try { schedule = parseScoreboard(sched.value, league.id) } catch { schedule = [] } }
  for (const g of schedule) for (const side of [g.home, g.away]) side.logo ??= espnTeamLogo(league.id, side.abbr, side.id)
  return {
    id, league: league.id, abbr,
    name: String(t.displayName ?? t.name ?? ''),
    logo: t.logos?.[0]?.href ?? espnTeamLogo(league.id, abbr, id),
    color: typeof t.color === 'string' ? `#${t.color}` : null,
    record: (items.find((x) => x.type === 'total') ?? items[0])?.summary ?? null,
    standing: typeof t.standingSummary === 'string' ? t.standingSummary : null,
    schedule: schedule.sort((a, b) => a.start - b.start),
    division, conference
  }
}
