import { useEffect, useState } from 'react'
import { bw, type Game, type LiveGame, type LiveGames as Data } from '../api'
import type { Go } from '../nav'
import { Icon } from './Icon'
import { TeamLogo } from './Teams'
import { TvList } from './SportArt'

type Team = Game['home']

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const short = (t: Team) => t.abbr || t.name

/** Followed teams' live games, sent by the main process whenever they are read. */
export function useLiveGames(): Data {
  const [d, setD] = useState<Data>({ games: [], illustrative: false })
  useEffect(() => {
    void bw().liveGames().then(setD, () => null)
    return bw().on('live', (x) => setD(x as Data))
  }, [])
  return d
}

/** Games hidden with the X, until the app is closed. */
const hidden = new Set<string>(JSON.parse(sessionStorage.getItem('bw.liveHidden') ?? '[]') as string[])

function status(l: LiveGame): string {
  if (l.phase === 'soon') return l.game.start > Date.now() ? `Starts ${time(l.game.start)}` : 'About to start'
  return l.game.detail || (l.phase === 'final' ? 'Final' : 'Live')
}

/** Top bar: the live score on every page. Opens the full card on Home. */
export function LivePill({ games, onOpen }: { games: LiveGame[]; onOpen: () => void }) {
  const live = games.filter((g) => g.phase === 'live')
  if (!live.length) return null
  const { away, home } = live[0].game
  return (
    <button className="live-pill" onClick={onOpen} title={`${away.name} ${away.score ?? ''} at ${home.name} ${home.score ?? ''}, ${status(live[0])}`}>
      <i />
      <span className="lp-team">{short(away)} <b>{away.score ?? 0}</b></span>
      <span className="lp-team">{short(home)} <b>{home.score ?? 0}</b></span>
      <span className="lp-clock">{status(live[0])}</span>
      {live.length > 1 && <span className="lp-more">+{live.length - 1}</span>}
    </button>
  )
}

/** Home: a score card for each followed team that is playing, about to play, or just finished. */
export function LiveGameCards({ data, go }: { data: Data; go: Go }) {
  const [, redraw] = useState(0)
  const games = data.games.filter((g) => !hidden.has(g.key + g.phase))
  if (!games.length) return null
  const hide = (l: LiveGame) => {
    hidden.add(l.key + l.phase)
    sessionStorage.setItem('bw.liveHidden', JSON.stringify([...hidden]))
    redraw((n) => n + 1)
  }
  const open = (l: LiveGame) => {
    localStorage.setItem('bw.sport', l.league)
    localStorage.setItem('bw.sportTab', 'following')
    go({ page: 'center', center: 'sports' })
  }
  return (
    <section className={'live-games' + (games.length > 1 ? ' several' : '')} aria-label="Your teams' games">
      {games.map((l) => <LiveCard key={l.key} l={l} illustrative={data.illustrative} onOpen={() => open(l)} onHide={() => hide(l)} />)}
    </section>
  )
}

function LiveCard({ l, illustrative, onOpen, onHide }: { l: LiveGame; illustrative: boolean; onOpen: () => void; onHide: () => void }) {
  const { game: g, phase } = l
  const played = phase !== 'soon'
  const s = phase === 'live' ? g.situation : null
  const cols = Math.max(g.home.periods?.length ?? 0, g.away.periods?.length ?? 0)
  const tv = g.tv?.length ? g.tv : g.broadcast ? g.broadcast.split(/,\s*/) : []
  const side = (t: Team, which: 'home' | 'away') => (
    <div className={'lg-team lg-' + which + (phase === 'final' && !t.winner && (g.home.winner || g.away.winner) ? ' lost' : '')}>
      <TeamLogo t={t} size={56} now />
      <span className="lg-name">{t.name}{l.mine.includes(which) && <span className="fav-star" title="You follow this team">★</span>}</span>
      <span className="lg-record">{t.record ?? ''}</span>
    </div>
  )
  const score = (t: Team) => (
    <span className="lg-score" key={t.score ?? ''}>
      {t.score ?? 0}
      {s?.possession && s.possession === t.abbr && <span className="possession" title="Has the ball">●</span>}
    </span>
  )
  return (
    <article className={'live-card ' + phase}>
      <header className="lg-head">
        {phase === 'live' && <span className="live-tag"><i /> Live</span>}
        {phase === 'soon' && <span className="lg-phase">Starting soon</span>}
        {phase === 'final' && <span className="lg-phase">Final score</span>}
        <span className="meta-text">{l.leagueName}{illustrative ? ' · made-up game for demo mode' : ''}</span>
        <span className="grow" />
        <TvList names={tv.slice(0, 2)} />
        <button className="icon-btn" title="Hide this game" aria-label="Hide this game" onClick={onHide}><Icon name="x" size={14} /></button>
      </header>
      <button className="lg-main" onClick={onOpen} title="Schedule, scores and standings">
        {side(g.away, 'away')}
        <div className="lg-mid">
          {played ? <div className="lg-scores">{score(g.away)}<span className="lg-dash">–</span>{score(g.home)}</div> : <div className="lg-at">at</div>}
          <div className={'lg-clock' + (phase === 'live' ? ' on' : '')}>{status(l)}</div>
        </div>
        {side(g.home, 'home')}
      </button>
      {s && (s.text || s.lastPlay) && (
        <div className="lg-now">
          {s.bases && <Bases on={s.bases} />}
          {s.text && <b className={s.redZone ? 'red-zone' : undefined}>{s.text}{s.redZone ? ' · red zone' : ''}</b>}
          {s.lastPlay && <span className="lg-play" title={s.lastPlay}>{s.lastPlay}</span>}
        </div>
      )}
      {s?.homeWin != null && <WinBar home={g.home} away={g.away} p={s.homeWin} />}
      {played && cols > 0 && (
        <table className="linescore">
          <thead><tr><th />{Array.from({ length: cols }, (_, i) => <th key={i}>{periodLabel(l.league, i)}</th>)}<th>T</th></tr></thead>
          <tbody>
            {[g.away, g.home].map((t, k) => (
              <tr key={k}><td>{short(t)}</td>{Array.from({ length: cols }, (_, i) => <td key={i}>{t.periods?.[i] ?? ''}</td>)}<td className="tot">{t.score ?? ''}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {phase === 'live' && <Checked at={l.checkedAt} stale={l.stale} source={illustrative ? 'sample data' : g.source ?? 'ESPN'} />}
    </article>
  )
}

/** "Updated 8 seconds ago", counting up between reads, so a stuck score can't pass for a fresh one. */
function Checked({ at, stale, source }: { at: number; stale: boolean; source: string }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000)
    return () => clearInterval(t)
  }, [])
  const s = Math.max(0, Math.round((Date.now() - at) / 1000))
  const ago = s < 5 ? 'just now' : s < 90 ? `${s} seconds ago` : `${Math.round(s / 60)} minutes ago`
  return <div className={'lg-foot' + (stale ? ' stale' : '')}>{stale ? `Can't reach the score feed. This score is from ${ago}.` : `Updated ${ago} · ${source}`}</div>
}

function Bases({ on }: { on: [boolean, boolean, boolean] }) {
  const names = ['first', 'second', 'third'].filter((_, i) => on[i])
  const at: [number, number][] = [[25, 14], [16, 5], [7, 14]]
  return (
    <svg className="lg-bases" width="32" height="22" viewBox="0 0 32 22" role="img" aria-label={names.length ? `Runner on ${names.join(' and ')}` : 'Bases empty'}>
      {at.map(([x, y], i) => <rect key={i} x={x - 4} y={y - 4} width="8" height="8" transform={`rotate(45 ${x} ${y})`} className={on[i] ? 'on' : ''} />)}
    </svg>
  )
}

function WinBar({ home, away, p }: { home: Team; away: Team; p: number }) {
  const h = Math.round(p * 100)
  return (
    <div className="lg-win" title="ESPN's estimate of each team's chance to win">
      <span>{short(away)} {100 - h}%</span>
      <span className="lg-bar"><span style={{ width: `${100 - h}%` }} /></span>
      <span>{h}% {short(home)}</span>
      <span className="meta-text">win chance</span>
    </div>
  )
}

/** Column headings for the points by quarter, period, half or inning. */
export function periodLabel(league: string, i: number): string {
  if (league === 'nhl') return i < 3 ? String(i + 1) : i === 3 ? 'OT' : 'SO'
  if (league === 'mlb') return String(i + 1)
  if (['mls', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligamx', 'nwsl'].includes(league)) return ['1H', '2H', 'ET', 'ET2', 'PEN'][i] ?? ''
  if (league === 'ncaam') return i < 2 ? `${i + 1}H` : 'OT'
  return i < 4 ? String(i + 1) : 'OT'
}
