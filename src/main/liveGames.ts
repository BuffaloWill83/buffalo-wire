// Follows the games of the teams a person picked: finds them, re-reads a live one every few
// seconds, and reports what changed. No Electron or database here.

import { matchTeam, type Game, type TeamArt } from 'truehorn'

export interface TeamFollow { league: string; name: string }

export interface LiveGame {
  /** Stays the same for the whole game, whichever source it is read from. */
  key: string
  league: string
  leagueName: string
  game: Game
  /** Which side is a followed team (both, when two followed teams meet). */
  mine: ('home' | 'away')[]
  phase: 'soon' | 'live' | 'final'
  /** When this score was last read. */
  checkedAt: number
  /** The score couldn't be refreshed for a while. */
  stale: boolean
}

export interface GameChange { key: string; league: string; follow: string; prev: Game | null; game: Game }

interface Tracked { key: string; league: string; game: Game; follows: { name: string; side: 'home' | 'away' }[]; finishedAt: number | null; checkedAt: number }

interface Deps {
  follows(): TeamFollow[]
  leagueName(league: string): string
  teams(league: string): Promise<TeamArt[]>
  /** All games a followed team of this league could be in today. */
  board(league: string): Promise<Game[]>
  /** One game, fresh. */
  game(league: string, g: Game): Promise<Game>
}

const MIN = 60_000
/** Boards are large and list the whole day, so they are read rarely; a live game is read on its own. */
const BOARD_EVERY = 15 * MIN
/** A board or team list that couldn't be read is asked for again this soon. */
const RETRY = 20_000
/** A game is read on its own from this long before it starts. */
const HOT_BEFORE = 10 * MIN
const SOON = 60 * MIN
const KEEP_FINAL = 3 * 60 * MIN

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Which side of a game a followed team is on, matched by name, short name or nickname. */
export function sideOf(g: Game, name: string): 'home' | 'away' | null {
  const n = fold(name).replace(/\s*\(sample\)$/, '')
  const is = (t: Game['home']) => {
    const full = fold(t.name)
    return full === n || full.endsWith(' ' + n) || n.endsWith(' ' + full) || (!!t.abbr && fold(t.abbr) === n)
  }
  return is(g.home) ? 'home' : is(g.away) ? 'away' : null
}

/** The team's side by ESPN's team id; by name for a source that has no ids. */
export function sideOfTeam(g: Game, team: TeamArt | null, name: string): 'home' | 'away' | null {
  if (team?.id && (g.home.id || g.away.id)) return g.home.id === team.id ? 'home' : g.away.id === team.id ? 'away' : null
  return sideOf(g, team?.name || name)
}

export class LiveGames {
  private tracked = new Map<string, Tracked>()
  private boardAt = new Map<string, number>()
  private misses = new Map<string, number>()
  /** Leagues whose board or team list couldn't be read last time. */
  private failed = new Set<string>()
  private followKey = ''

  constructor(private deps: Deps) {}

  private hot(t: Tracked, now: number): boolean {
    return t.game.state === 'in' || (t.game.state === 'pre' && t.game.start - now < HOT_BEFORE && now - t.game.start < 6 * 60 * MIN)
  }

  /** Reads whatever is due and returns each followed game that was read, with what it was before. */
  async check(now = Date.now()): Promise<GameChange[]> {
    const follows = this.deps.follows()
    const key = follows.map((f) => `${f.league}:${f.name}`).sort().join('|')
    if (key !== this.followKey) {
      // A team was added or dropped: look at every board again, and forget games nobody follows now.
      this.followKey = key
      this.boardAt.clear()
      this.failed.clear()
      for (const t of [...this.tracked.values()]) {
        t.follows = t.follows.filter((f) => follows.some((x) => x.league === t.league && x.name === f.name))
        if (!t.follows.length) this.tracked.delete(t.key)
      }
    }
    if (!follows.length) return []
    const changes: GameChange[] = []
    const fresh = new Set<string>()
    const leagues = [...new Set(follows.map((f) => f.league))].filter((l) => now - (this.boardAt.get(l) ?? 0) >= this.boardEvery(l, now))
    await Promise.all(leagues.map(async (league) => {
      const [games, teams] = await Promise.all([this.deps.board(league).catch(() => null), this.deps.teams(league).catch(() => null)])
      this.boardAt.set(league, games && teams ? now : now - BOARD_EVERY + RETRY)
      if (games && teams) this.failed.delete(league)
      else this.failed.add(league)
      if (!games) return
      for (const f of follows.filter((x) => x.league === league)) {
        const team = teams ? matchTeam(teams, f.name) : null
        if (teams && !team) continue // a player, or a name this league doesn't have
        for (const g of games) {
          const side = sideOfTeam(g, team, f.name)
          if (!side || (g.state !== 'in' && Math.abs(g.start - now) > 36 * 60 * MIN)) continue
          this.take(league, f.name, side, g, now, changes)
          fresh.add(g.id)
        }
      }
    }))
    await Promise.all([...this.tracked.values()].filter((t) => this.hot(t, now) && !fresh.has(t.game.id) && !t.game.source).map(async (t) => {
      try {
        const g = await this.deps.game(t.league, t.game)
        this.misses.delete(t.key)
        this.update(t, g, now, changes)
      } catch {
        const n = (this.misses.get(t.key) ?? 0) + 1
        this.misses.set(t.key, n)
        // The board has a second source behind it, so go there when one game keeps failing.
        if (n % 3 === 0) this.boardAt.delete(t.league)
      }
    }))
    for (const t of [...this.tracked.values()]) if (t.game.state !== 'in' && now - Math.max(t.game.start, t.finishedAt ?? 0) > 36 * 60 * MIN) this.tracked.delete(t.key)
    return changes
  }

  /** A game read from a league's own feed can't be asked for alone, so its board is read more often. */
  private boardEvery(league: string, now: number): number {
    return [...this.tracked.values()].some((t) => t.league === league && t.game.source && this.hot(t, now)) ? 30_000 : BOARD_EVERY
  }

  private take(league: string, name: string, side: 'home' | 'away', g: Game, now: number, changes: GameChange[]): void {
    // The same game can arrive from another source under another id.
    const same = [...this.tracked.values()].find((t) => t.league === league && (t.game.id === g.id || (!!t.game.source !== !!g.source && t.follows.some((f) => f.name === name) && Math.abs(t.game.start - g.start) < 2 * 60 * MIN)))
    if (!same) {
      this.tracked.set(g.id, { key: g.id, league, game: g, follows: [{ name, side }], finishedAt: null, checkedAt: now })
      changes.push({ key: g.id, league, follow: name, prev: null, game: g })
      return
    }
    if (!same.follows.some((f) => f.name === name)) {
      same.follows.push({ name, side })
      changes.push({ key: same.key, league, follow: name, prev: null, game: g })
    }
    if (same.game !== g) this.update(same, g, now, changes)
  }

  private update(t: Tracked, g: Game, now: number, changes: GameChange[]): void {
    const prev = t.game
    // Logos, colors and records stay when a plainer source stands in.
    const keep = (a: Game['home'], b: Game['home']) => (g.source ? { ...a, score: b.score, winner: b.winner, periods: b.periods ?? a.periods } : b)
    t.game = { ...g, competition: g.competition ?? prev.competition, home: keep(prev.home, g.home), away: keep(prev.away, g.away) }
    t.checkedAt = now
    if (prev.state !== 'post' && t.game.state === 'post') t.finishedAt = now
    if (t.game.state !== 'post') t.finishedAt = null
    for (const f of t.follows) if (!changes.some((c) => c.key === t.key && c.follow === f.name)) changes.push({ key: t.key, league: t.league, follow: f.name, prev, game: t.game })
  }

  /** Games to show right now: live first, then about to start, then just finished. */
  view(now = Date.now()): LiveGame[] {
    const rank = { live: 0, soon: 1, final: 2 }
    return [...this.tracked.values()].flatMap((t): LiveGame[] => {
      const g = t.game
      const phase = g.state === 'in' ? 'live'
        : g.state === 'pre' && g.start - now < SOON && now - g.start < 3 * 60 * MIN ? 'soon'
        : g.state === 'post' && !g.calledOff && t.finishedAt && now - t.finishedAt < KEEP_FINAL ? 'final' : null
      if (!phase) return []
      return [{ key: t.key, league: t.league, leagueName: g.competition ?? this.deps.leagueName(t.league), game: g, mine: [...new Set(t.follows.map((f) => f.side))], phase, checkedAt: t.checkedAt, stale: phase === 'live' && now - t.checkedAt > 2 * MIN }]
    }).sort((a, b) => rank[a.phase] - rank[b.phase] || a.game.start - b.game.start)
  }

  /** How long to wait before the next check. */
  wait(visible: boolean, now = Date.now()): number {
    const games = [...this.tracked.values()]
    if (games.some((t) => t.game.state === 'in')) return visible ? 15_000 : 30_000
    if (this.failed.size) return RETRY
    if (games.some((t) => this.hot(t, now))) return 30_000
    const next = Math.min(...games.filter((t) => t.game.state === 'pre' && t.game.start > now).map((t) => t.game.start - HOT_BEFORE - now))
    return Math.max(15_000, Math.min(MIN, next))
  }
}
