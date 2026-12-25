import type { Game, TeamLine } from './sports'
// The leagues' own public score feeds, read only when ESPN's can't be. Team ids differ from
// ESPN's, so games from here carry no team id and are matched by name.

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const line = (name: string, abbr: string, score: unknown, logo: string | null = null): TeamLine =>
  ({ name, abbr, score: score != null ? String(score) : null, record: null, logo, winner: false })

/** Marks the winner of a finished game. */
const settle = (g: Game): Game => {
  const h = Number(g.home.score), a = Number(g.away.score)
  if (g.state === 'post' && !g.calledOff && g.home.score != null && g.away.score != null) {
    g.home.winner = h > a
    g.away.winner = a > h
  }
  return g
}

const ordinal = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th')

/** NHL.com's score list (api-web.nhle.com/v1/score/<date>). */
export function parseNhlScores(json: unknown): Game[] {
  const games = (json as J)?.games
  if (!Array.isArray(games)) throw new Error('Unexpected NHL score format')
  return games.map((g: J): Game => {
    const s = String(g.gameState ?? '')
    const calledOff = /^(PPD|SUSP|CNCL)$/.test(String(g.gameScheduleState ?? ''))
    const state = calledOff ? 'post' : /^(LIVE|CRIT)$/.test(s) ? 'in' : /^(OFF|FINAL|OVER)$/.test(s) ? 'post' : 'pre'
    const type = g.periodDescriptor?.periodType
    const period = type === 'SO' ? 'SO' : type === 'OT' ? 'OT' : ordinal(Number(g.periodDescriptor?.number ?? g.period ?? 1))
    const last = g.gameOutcome?.lastPeriodType
    const goal: J | undefined = g.goals?.[g.goals.length - 1]
    const side = (t: J | undefined) => line(String(t?.name?.default ?? t?.abbrev ?? 'TBD'), String(t?.abbrev ?? ''), state === 'pre' ? null : t?.score, typeof t?.logo === 'string' ? t.logo : null)
    return settle({
      id: `nhl.com-${g.id}`, league: 'nhl', state, calledOff, source: 'NHL.com',
      detail: calledOff ? 'Postponed' : state === 'post' ? 'Final' + (last && last !== 'REG' ? '/' + last : '') : state === 'in' ? (g.clock?.inIntermission ? `End of ${period}` : `${g.clock?.timeRemaining ?? ''} - ${period}`) : '',
      start: Date.parse(g.startTimeUTC) || 0,
      home: side(g.homeTeam), away: side(g.awayTeam),
      venue: g.venue?.default ?? null, broadcast: null,
      tv: ((g.tvBroadcasts ?? []) as J[]).filter((b) => b.countryCode === 'US').map((b) => String(b.network)).slice(0, 4),
      situation: state === 'in' && goal ? { text: '', possession: null, lastPlay: `Goal: ${goal.name?.default ?? ''} (${goal.teamAbbrev?.default ?? goal.teamAbbrev ?? ''}), ${goal.timeInPeriod ?? ''}` } : null
    })
  })
}

/** MLB's schedule with line scores (statsapi.mlb.com). */
export function parseMlbSchedule(json: unknown): Game[] {
  const j = json as J
  if (!Array.isArray(j?.dates)) throw new Error('Unexpected MLB score format')
  return j.dates.flatMap((d: J) => (d.games ?? []) as J[]).map((g: J): Game => {
    const detailed = String(g.status?.detailedState ?? '')
    const calledOff = /postponed|cancell?ed|suspended/i.test(detailed)
    const abs = g.status?.abstractGameState
    const state = calledOff || abs === 'Final' ? 'post' : abs === 'Live' && !/warmup/i.test(detailed) ? 'in' : 'pre'
    const ls: J = g.linescore ?? {}
    const innings: J[] = ls.innings ?? []
    const side = (k: 'home' | 'away'): TeamLine => {
      const t: J = g.teams?.[k] ?? {}
      const rec = t.leagueRecord
      return { ...line(String(t.team?.name ?? 'TBD'), String(t.team?.abbreviation ?? ''), state === 'pre' ? null : t.score), record: rec ? `${rec.wins}-${rec.losses}` : null, periods: state === 'pre' ? undefined : innings.map((i) => String(i[k]?.runs ?? '')) }
    }
    const extra = innings.length > 9 ? `/${innings.length}` : ''
    return settle({
      id: `mlb.com-${g.gamePk}`, league: 'mlb', state, calledOff, source: 'MLB.com',
      detail: calledOff ? detailed : state === 'post' ? 'Final' + extra : state === 'in' ? (/delay/i.test(detailed) ? detailed : `${ls.inningState ?? ''} ${ls.currentInningOrdinal ?? ''}`.trim()) : '',
      start: Date.parse(g.gameDate) || 0,
      home: side('home'), away: side('away'),
      venue: g.venue?.name ?? null, broadcast: null,
      situation: state === 'in' && typeof ls.outs === 'number' ? {
        text: `${ls.outs} ${ls.outs === 1 ? 'out' : 'outs'} · ${ls.balls ?? 0}-${ls.strikes ?? 0} count`, possession: null, lastPlay: null,
        bases: [!!ls.offense?.first, !!ls.offense?.second, !!ls.offense?.third]
      } : null
    })
  })
}

/** Reads one day (YYYYMMDD, New York time) from the league itself. */
export const BACKUPS: Record<string, (day: string, fetchFn: typeof fetch) => Promise<Game[]>> = {
  nhl: async (day, f) => parseNhlScores(await get(`https://api-web.nhle.com/v1/score/${dash(day)}`, f)),
  mlb: async (day, f) => parseMlbSchedule(await get(`https://statsapi.mlb.com/api/v1/schedule?sportId=1&date=${dash(day)}&hydrate=linescore,team`, f))
}

const dash = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`
const get = async (url: string, f: typeof fetch): Promise<unknown> => {
  const r = await f(url, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
