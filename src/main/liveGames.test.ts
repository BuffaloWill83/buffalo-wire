import { describe, expect, it } from 'vitest'
import { fetchFollowBoard, fetchScoreboard, LEAGUES, parseMlbSchedule, parseNhlScores, parseScoreboard, type Game, type TeamArt } from 'truehorn'
import { LiveGames, sideOfTeam, type TeamFollow } from './liveGames'
import { scoreChanges } from './service'

const MIN = 60_000
const T0 = Date.parse('2026-12-24T20:00:00Z')
const side = (name: string, abbr: string, id: string | undefined, score: string | null) => ({ name, abbr, id, score, record: null, logo: id ? 'x.png' : null, winner: false })
const game = (o: Partial<Game> = {}, home = '7', away = '3'): Game => ({
  id: 'e1', league: 'ncaaf', state: 'in', detail: '2nd', start: T0, venue: null, broadcast: null,
  home: side('Indiana State Sycamores', 'INST', '282', home), away: side('Indiana Hoosiers', 'IU', '84', away), ...o
})
const TEAMS: TeamArt[] = [
  { id: '282', name: 'Indiana State Sycamores', short: 'Indiana St', nick: 'Sycamores', abbr: 'INST', logo: null },
  { id: '84', name: 'Indiana Hoosiers', short: 'Indiana', nick: 'Hoosiers', abbr: 'IU', logo: null }
]

function setup(follows: TeamFollow[], board: () => Game[], one: () => Game = () => board()[0]) {
  const calls = { board: 0, game: 0 }
  const live = new LiveGames({
    follows: () => follows, leagueName: () => 'College Football', teams: async () => TEAMS,
    board: async () => (calls.board++, board()), game: async () => (calls.game++, one())
  })
  return { live, calls }
}

describe('followed teams’ live games', () => {
  it('shows nothing and asks for nothing when no team is followed', async () => {
    const { live, calls } = setup([], () => [game()])
    expect(await live.check(T0)).toEqual([])
    expect(live.view(T0)).toEqual([])
    expect(calls).toEqual({ board: 0, game: 0 })
  })

  it('finds a team by its short school name, which its full name does not end with', async () => {
    expect(sideOfTeam(game(), TEAMS[1], 'Indiana')).toBe('away')
    const { live } = setup([{ league: 'ncaaf', name: 'Indiana' }], () => [game()])
    await live.check(T0)
    expect(live.view(T0)).toMatchObject([{ phase: 'live', mine: ['away'] }])
  })

  it('goes from starting soon to live to final, reading only that game in between', async () => {
    let g = game({ state: 'pre' }, '0', '0')
    const { live, calls } = setup([{ league: 'ncaaf', name: 'Sycamores' }], () => [g], () => g)
    await live.check(T0 - 5 * MIN)
    expect(live.view(T0 - 5 * MIN)[0].phase).toBe('soon')
    g = game()
    await live.check(T0 - 4 * MIN)
    expect(live.view(T0 - 4 * MIN)[0]).toMatchObject({ phase: 'live', game: { home: { score: '7' } } })
    expect(live.wait(true, T0)).toBe(15_000)
    g = game({ state: 'post' }, '10', '3')
    await live.check(T0 - 3 * MIN)
    expect(live.view(T0)[0].phase).toBe('final')
    expect(calls).toEqual({ board: 1, game: 2 })
    expect(live.view(T0 + 4 * 60 * MIN)).toEqual([])
  })

  it('drops the card when the team is no longer followed', async () => {
    const follows = [{ league: 'ncaaf', name: 'Sycamores' }]
    const { live } = setup(follows, () => [game()])
    await live.check(T0)
    follows.length = 0
    await live.check(T0 + 1000)
    expect(live.view(T0 + 1000)).toEqual([])
  })

  it('says the score is old when it cannot be read, then carries on from the backup source as the same game', async () => {
    let board = [game()]
    const { live } = setup([{ league: 'ncaaf', name: 'Sycamores' }], () => board, () => { throw new Error('down') })
    await live.check(T0)
    await live.check(T0 + 15_000)
    await live.check(T0 + 30_000)
    expect(live.view(T0 + 3 * MIN)[0].stale).toBe(true)
    board = [game({ id: 'nhl.com-9', source: 'NHL.com', home: side('Sycamores', 'ISU', undefined, '14'), away: side('Hoosiers', 'IND', undefined, '3') })]
    await live.check(T0 + 45_000) // third miss: the board is due again
    const changes = await live.check(T0 + 60_000)
    expect(changes).toMatchObject([{ key: 'e1', prev: { home: { score: '7' } }, game: { home: { score: '14', logo: 'x.png' } } }])
    expect(live.view(T0 + 60_000)).toMatchObject([{ key: 'e1', stale: false }])
  })

  it('asks again within 20 seconds when the network drops the first read', async () => {
    let down = true
    const live = new LiveGames({
      follows: () => [{ league: 'ncaaf', name: 'Sycamores' }], leagueName: () => 'College Football', teams: async () => TEAMS,
      board: async () => { if (down) throw new Error('fetch failed'); return [game()] }, game: async () => game()
    })
    await live.check(T0)
    expect(live.view(T0)).toEqual([])
    expect(live.wait(false, T0)).toBe(20_000)
    down = false
    await live.check(T0 + 20_000)
    expect(live.view(T0 + 20_000)[0].phase).toBe('live')
    expect(live.wait(false, T0 + 20_000)).toBe(30_000)
  })

  it('calls a postponed game off instead of final', () => {
    const e = { id: '1', date: '2026-12-24T20:00Z', status: { type: { name: 'STATUS_POSTPONED', state: 'post', shortDetail: 'Postponed' } }, competitions: [{ competitors: [] }] }
    const g = parseScoreboard({ events: [e] }, 'nfl')[0]
    expect(g.calledOff).toBe(true)
    const prefs = { start: true, scores: true, final: true }
    expect(scoreChanges({ state: 'pre', home: null, away: null, soon: false }, g, false, prefs)).toEqual(['off'])
  })
})

describe('score sources', () => {
  const ok = (j: unknown) => new Response(JSON.stringify(j))
  const nhl = { games: [{ id: 5, startTimeUTC: '2026-12-23T00:00:00Z', gameState: 'LIVE', gameScheduleState: 'OK', period: 2, periodDescriptor: { number: 2, periodType: 'REG' }, clock: { timeRemaining: '07:04', inIntermission: false }, venue: { default: 'Arena' },
    awayTeam: { name: { default: 'Blues' }, abbrev: 'STL', score: 2 }, homeTeam: { name: { default: 'Lightning' }, abbrev: 'TBL', score: 1 }, goals: [] }] }

  it('reads NHL.com when ESPN is down', async () => {
    const f = (async (u: string) => (u.includes('espn') ? new Response('', { status: 503 }) : ok(nhl))) as unknown as typeof fetch
    const g = (await fetchScoreboard(LEAGUES.find((l) => l.id === 'nhl')!, f))[0]
    expect(g).toMatchObject({ state: 'in', source: 'NHL.com', detail: '07:04 - 2nd', away: { score: '2' }, home: { name: 'Lightning' } })
    expect(sideOfTeam(g, { id: '20', name: 'Tampa Bay Lightning', short: 'Lightning', nick: 'Lightning', abbr: 'TB', logo: null }, 'Lightning')).toBe('home')
  })

  it('reads NHL.com and MLB.com finals', () => {
    const done = parseNhlScores({ games: [{ ...nhl.games[0], gameState: 'OFF', gameOutcome: { lastPeriodType: 'SO' } }] })[0]
    expect(done).toMatchObject({ state: 'post', detail: 'Final/SO', away: { winner: true }, home: { winner: false } })
    const t = (name: string, score: number) => ({ team: { name, abbreviation: name.slice(0, 3) }, score, leagueRecord: { wins: 86, losses: 70 } })
    const mlb = parseMlbSchedule({ dates: [{ games: [{ gamePk: 1, gameDate: '2026-09-20T17:10:00Z', status: { abstractGameState: 'Live', detailedState: 'In Progress' }, teams: { away: t('Phillies', 7), home: t('Mets', 2) },
      linescore: { inningState: 'Bottom', currentInningOrdinal: '9th', innings: [{ away: { runs: 7 }, home: { runs: 2 } }], outs: 1, balls: 2, strikes: 1, offense: { second: { id: 1 } } } }] }] })[0]
    expect(mlb).toMatchObject({ state: 'in', detail: 'Bottom 9th', situation: { text: '1 out · 2-1 count', bases: [false, true, false] }, away: { record: '86-70', periods: ['7'] } })
  })

  it('adds the college games ESPN leaves off its plain board', async () => {
    const ev = (id: string) => ({ id, date: '2026-10-03T17:00Z', competitions: [{ competitors: [] }] })
    const f = (async (u: string) => ok({ events: u.includes('groups=81') ? [ev('fcs')] : [ev('top')] })) as unknown as typeof fetch
    expect((await fetchFollowBoard(LEAGUES.find((l) => l.id === 'ncaaf')!, f)).map((g) => g.id)).toEqual(['top', 'fcs'])
  })
})
