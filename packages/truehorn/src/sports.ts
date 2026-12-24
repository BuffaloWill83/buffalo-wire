import { channelsOf, oddsOf } from './art'
import { athletePhoto } from './fights'
import { BACKUPS } from './scoreBackups'
// Scores, schedules and standings from ESPN's public JSON endpoints (unofficial, no key).
// Parsing is defensive: if the format changes the UI shows "unavailable" instead of guessing.

export interface League {
  id: string
  name: string
  sport: string
  path: string
  /**
   * College only: ESPN's plain board lists just the ranked teams in season, so ask for these
   * groups by number (the first is the top division, the rest are added for followed teams).
   */
  groups?: string[]
  /** Other competitions a club from this league also plays in, checked for followed clubs. */
  cups?: string[]
}

export const LEAGUES: League[] = [
  { id: 'nfl', name: 'NFL', sport: 'football', path: 'football/nfl' },
  { id: 'nhl', name: 'NHL', sport: 'hockey', path: 'hockey/nhl' },
  { id: 'nba', name: 'NBA', sport: 'basketball', path: 'basketball/nba' },
  { id: 'mlb', name: 'MLB', sport: 'baseball', path: 'baseball/mlb' },
  { id: 'ncaaf', name: 'College Football', sport: 'football', path: 'football/college-football', groups: ['80', '81'] },
  { id: 'ncaam', name: "Men's College Basketball", sport: 'basketball', path: 'basketball/mens-college-basketball', groups: ['50'] },
  { id: 'ncaaw', name: "Women's College Basketball", sport: 'basketball', path: 'basketball/womens-college-basketball', groups: ['50'] },
  { id: 'mls', name: 'MLS', sport: 'soccer', path: 'soccer/usa.1', cups: ['concacaf.leagues.cup', 'usa.open', 'concacaf.champions'] },
  { id: 'wnba', name: 'WNBA', sport: 'basketball', path: 'basketball/wnba' },
  { id: 'epl', name: 'Premier League', sport: 'soccer', path: 'soccer/eng.1', cups: ['uefa.champions', 'uefa.europa', 'eng.fa', 'eng.league_cup'] },
  { id: 'laliga', name: 'La Liga', sport: 'soccer', path: 'soccer/esp.1', cups: ['uefa.champions', 'uefa.europa'] },
  { id: 'bundesliga', name: 'Bundesliga', sport: 'soccer', path: 'soccer/ger.1', cups: ['uefa.champions', 'uefa.europa'] },
  { id: 'seriea', name: 'Serie A', sport: 'soccer', path: 'soccer/ita.1', cups: ['uefa.champions', 'uefa.europa'] },
  { id: 'ligamx', name: 'Liga MX', sport: 'soccer', path: 'soccer/mex.1', cups: ['concacaf.leagues.cup', 'concacaf.champions'] },
  { id: 'nwsl', name: 'NWSL', sport: 'soccer', path: 'soccer/usa.nwsl' },
  { id: 'ufl', name: 'UFL', sport: 'football', path: 'football/ufl' }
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

export interface Situation {
  text: string
  possession: string | null
  lastPlay: string | null
  redZone?: boolean
  /** Baseball: runners on first, second and third. */
  bases?: [boolean, boolean, boolean]
  /** ESPN's estimate of the home team's chance to win, 0 to 1. */
  homeWin?: number | null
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
  /** What is happening right now: "2nd & 7 at KC 34" or "2 outs · 1-2 count", who has the ball, the last play. */
  situation?: Situation | null
  /** Postponed, canceled or suspended: ESPN files these as finished, but there is no result. */
  calledOff?: boolean
  /** Where the score came from, when it isn't ESPN. */
  source?: string
  /** Name of that other competition, e.g. "UEFA Champions League". */
  competition?: string
  /** ESPN path when the game is in another competition than the league it is listed under (a cup). */
  path?: string
  leaders?: GameLeader[]
  /** Short recap or preview line from the feed. */
  headline?: string | null
}

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const hex = (v: unknown): string | null => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null)

function situationOf(sit: J | undefined, abbrOf: (id: unknown) => string | null): Situation | null {
  if (!sit) return null
  const lastPlay = typeof sit.lastPlay?.text === 'string' && sit.lastPlay.text.trim() ? sit.lastPlay.text.trim().replace(/^\(\d{1,2}:\d\d\)\s*/, '').replace(/\s*\(\)$/, '') : null
  const chance = sit.lastPlay?.probability?.homeWinPercentage
  const homeWin = typeof chance === 'number' && chance >= 0 && chance <= 1 ? chance : null
  let text = String(sit.downDistanceText ?? sit.shortDownDistanceText ?? '')
  let bases: Situation['bases']
  if (typeof sit.outs === 'number') {
    text = `${sit.outs} ${sit.outs === 1 ? 'out' : 'outs'}` + (typeof sit.balls === 'number' && typeof sit.strikes === 'number' ? ` · ${sit.balls}-${sit.strikes} count` : '')
    bases = [!!sit.onFirst, !!sit.onSecond, !!sit.onThird]
  }
  if (!text && !lastPlay && homeWin == null) return null
  return { text, possession: abbrOf(sit.possession), lastPlay, redZone: sit.isRedZone === true, bases, homeWin }
}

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
      situation: state === 'in' ? situationOf(sit, abbrOf) : null,
      calledOff: /POSTPONED|CANCELED|CANCELLED|SUSPENDED|ABANDONED/.test(String(st.name ?? '')),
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

/** Best team first: the league's own rank, else games behind, then points, winning share and seed. */
function inOrder(entries: J[]): J[] {
  const n = (e: J, name: string): number | null => {
    const v = stat(e.stats ?? [], name)
    if (v === '-') return 0
    const x = parseFloat(v ?? '')
    return Number.isFinite(x) ? x : null
  }
  const by: [string, 1 | -1][] = [['rank', 1], ['gamesBehind', 1], ['winPercent', -1], ['points', -1], ['playoffSeed', 1]]
  const usable = by.filter(([k]) => entries.every((e) => n(e, k) != null))
  return [...entries].sort((a, b) => {
    for (const [k, dir] of usable) {
      const d = (n(a, k)! - n(b, k)!) * dir
      if (d) return d
    }
    return 0
  })
}

export function parseStandings(json: unknown): StandingGroup[] {
  const out: StandingGroup[] = []
  const walk = (node: J) => {
    const entries = node?.standings?.entries
    if (Array.isArray(entries) && entries.length) {
      out.push({
        name: String(node.name ?? node.abbreviation ?? ''),
        // ESPN doesn't always list a division in order.
        rows: inOrder(entries).map((en: J) => {
          const s: J[] = en.stats ?? []
          const w = stat(s, 'wins') ?? '0'
          const l = stat(s, 'losses') ?? '0'
          const t = stat(s, 'ties', 'otLosses', 'OTLosses')
          // ESPN's own summary is right where the separate counts are not (college football lists no losses).
          const overall = stat(s, 'overall')?.split(',')[0].trim() ?? ''
          return {
            team: String(en.team?.displayName ?? en.team?.name ?? ''),
            abbr: String(en.team?.abbreviation ?? ''),
            logo: en.team?.logos?.[0]?.href ?? en.team?.logo ?? null,
            id: en.team?.id != null ? String(en.team.id) : undefined,
            record: /^\d+-\d+(-\d+)?$/.test(overall) ? overall : t && t !== '0' ? `${w}-${l}-${t}` : `${w}-${l}`,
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

const DAY = 86_400_000
/** The date in New York, which is how ESPN files games. */
const ymd = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t).replace(/-/g, '')

/** Finished days don't change, so they are read once. */
const doneDays = new Map<string, Game[]>()

/**
 * Games for a league. With no window: ESPN's default board (today, or the current week for
 * football, which ESPN keeps on the finished week until midweek). With a window: the next
 * 7 days (upcoming) or the last 8 days (results), merged with the default board for live games.
 * ESPN stopped answering date ranges for team sports in 2026, so each day is asked for on its own.
 */
export async function fetchScoreboard(league: League, fetchFn: typeof fetch = fetch, window?: 'upcoming' | 'results', now = Date.now()): Promise<Game[]> {
  const load = async (q: string): Promise<{ json: J; games: Game[] }> => {
    try {
      const r = await fetchFn(`${base}/site/v2/sports/${league.path}/scoreboard${q}`, { signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error(`Scores unavailable (HTTP ${r.status})`)
      const json = (await r.json()) as J
      return { json, games: withLogos(parseScoreboard(json, league.id), league.id) }
    } catch (e) {
      // The league's own feed stands in when ESPN can't be read.
      const backup = BACKUPS[league.id]
      if (!backup) throw e
      const games = await backup(q.match(/dates=(\d{8})/)?.[1] ?? ymd(now), fetchFn).catch(() => null)
      if (!games) throw e
      return { json: {}, games }
    }
  }
  const plain = await load('').catch((e: Error) => e)
  if (!window) {
    if (plain instanceof Error) throw plain
    return plain.games
  }
  let days = Array.from({ length: window === 'upcoming' ? 8 : 9 }, (_, i) => ymd(window === 'upcoming' ? now + i * DAY : now - i * DAY))
  // Most leagues list the days they play; skip the others.
  const cal: J | undefined = plain instanceof Error ? undefined : plain.json.leagues?.[0]
  if (cal?.calendarType === 'day' && cal.calendarIsWhitelist && Array.isArray(cal.calendar)) {
    const play = new Set(cal.calendar.map((d: unknown) => String(d).slice(0, 10).replace(/-/g, '')))
    days = days.filter((d) => play.has(d))
  }
  const byDay = await Promise.allSettled(days.map(async (d) => {
    const key = `${league.id}:${d}`
    const hit = doneDays.get(key)
    if (hit) return hit
    const { games } = await load(`?dates=${d}&limit=300${league.groups ? `&groups=${league.groups[0]}` : ''}`)
    if (d < ymd(now - DAY) && games.every((g) => g.state === 'post')) doneDays.set(key, games)
    return games
  }))
  const failed = byDay.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
  // Say so when the days can't be read, instead of showing an empty list as if nothing was played.
  if (failed.length && failed.length === byDay.length) throw failed[0].reason
  if (!days.length && plain instanceof Error) throw plain
  const seen = new Map<string, Game>()
  for (const g of plain instanceof Error ? [] : plain.games) seen.set(g.id, g)
  for (const r of byDay) if (r.status === 'fulfilled') for (const g of r.value) seen.set(g.id, g)
  return [...seen.values()]
}

const withLogos = (games: Game[], leagueId: string): Game[] => {
  for (const g of games) for (const side of [g.home, g.away]) side.logo ??= espnTeamLogo(leagueId, side.abbr, side.id)
  return games
}

/**
 * Every game on today's (football: this week's) board that a followed team could be in: the plain
 * board, plus the college divisions ESPN leaves off it and the cups a club also plays in.
 */
export async function fetchFollowBoard(league: League, fetchFn: typeof fetch = fetch): Promise<Game[]> {
  const extra = [
    ...(league.groups ?? []).map((g) => ({ path: league.path, q: `?groups=${g}&limit=300` })),
    ...(league.cups ?? []).map((c) => ({ path: `soccer/${c}`, q: '' }))
  ]
  const [plain, ...more] = await Promise.allSettled([
    fetchScoreboard(league, fetchFn),
    ...extra.map(async (x) => {
      const r = await fetchFn(`${base}/site/v2/sports/${x.path}/scoreboard${x.q}`, { signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error(`Scores unavailable (HTTP ${r.status})`)
      const json = (await r.json()) as J
      const competition = typeof json.leagues?.[0]?.name === 'string' ? json.leagues[0].name : undefined
      return withLogos(parseScoreboard(json, league.id), league.id).map((g): Game => (x.path === league.path ? g : { ...g, path: x.path, competition }))
    })
  ])
  if (plain.status === 'rejected' && more.every((m) => m.status === 'rejected')) throw plain.reason
  const seen = new Map<string, Game>()
  for (const p of [plain, ...more]) if (p.status === 'fulfilled') for (const g of p.value) if (!seen.has(g.id)) seen.set(g.id, g)
  return [...seen.values()]
}

/** One game, fresh. A small request, so a live game can be asked for every few seconds. */
export async function fetchGame(league: League, game: Pick<Game, 'id' | 'path'>, fetchFn: typeof fetch = fetch): Promise<Game> {
  const r = await fetchFn(`${base}/site/v2/sports/${game.path ?? league.path}/scoreboard/${encodeURIComponent(game.id)}`, { signal: AbortSignal.timeout(10000) })
  if (!r.ok) throw new Error(`Score unavailable (HTTP ${r.status})`)
  const g = withLogos(parseScoreboard({ events: [await r.json()] }, league.id), league.id)[0]
  if (g.id !== game.id || !g.home.name || g.home.name === 'TBD') throw new Error('Unexpected score format')
  return game.path ? { ...g, path: game.path } : g
}

/**
 * ESPN's logo address for a team, the same pattern the Marquee app uses: pro leagues by
 * abbreviation (nfl/500/ind.png), college and soccer by team id.
 */
export function espnTeamLogo(leagueId: string, abbr: string, id?: string): string | null {
  const pro: Record<string, string> = { nfl: 'nfl', nba: 'nba', mlb: 'mlb', nhl: 'nhl', wnba: 'wnba' }
  if (pro[leagueId] && abbr) return `https://a.espncdn.com/i/teamlogos/${pro[leagueId]}/500/${abbr.toLowerCase()}.png`
  if (!id) return null
  if (/^ncaa[fmw]$/.test(leagueId)) return `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`
  if (LEAGUES.find((l) => l.id === leagueId)?.sport === 'soccer') return `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`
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
