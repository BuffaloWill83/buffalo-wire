import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type CenterData, type CenterId, type Game, type ScoreBoard, type StandingGroup, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Badge, StoryBadge } from '../components/Badge'
import { AvatarStack, Empty, Kicker, LiveTag, SectionHead, Skeleton, StoryImage, WhyLine } from '../components/Bits'
import { FightSports } from '../components/Fights'
import { Icon } from '../components/Icon'
import { InlineError } from '../components/States'
import { isFootball, MatchupMark, TeamLogo } from '../components/Teams'
import { Face, TvList } from '../components/SportArt'
import { Tile } from './Home'

const ICON: Record<CenterId, string> = { tech: 'tech', sports: 'sports', gaming: 'gaming', printing: 'printer' }

/** Technology, Sports, Gaming and 3D Printing centers: one layout, sections defined by Truehorn rules. */
export function Center({ id, go, version }: { id: CenterId; go: Go; version: number }) {
  const [data, setData] = useState<CenterData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    setData(null)
    bw().center(id).then(setData, (e) => setErr(errMsg(e)))
  }, [id, version])
  const open = (s: StoryCard) => go({ page: 'center', center: id, storyId: s.id })

  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow"><Icon name={ICON[id]} size={13} /> Category center</div>
        <div className="masthead-row">
          <h1 className="page-title">{data?.title ?? ''}</h1>
          {data && <div className="totals"><span><b>{data.total}</b> stories</span></div>}
        </div>
        {data && <p className="masthead-sub">{data.blurb}</p>}
      </header>

      {id === 'sports' && (!data || data.total === 0) && <><FightSports go={go} /><Scores /></>}

      {err ? <InlineError title="This center couldn't load" detail={err} /> : !data ? (
        <><Skeleton hero lines={3} /><div className="grid-3"><Skeleton /><Skeleton /><Skeleton /></div></>
      ) : data.total === 0 ? (
        <Empty icon={ICON[id]} title="No stories here yet">Turn on more sources for this topic on the Sources page, then refresh.</Empty>
      ) : (
        <>
          {data.lead && (
            <article className="lead lead-compact" onClick={() => open(data.lead!)}>
              <StoryImage story={data.lead} ratio="16 / 9" className="lead-image" />
              <div className="lead-body">
                <div className="lead-kickers"><Kicker>{data.lead.category}</Kicker><LiveTag s={data.lead} /></div>
                <h2 className="lead-headline">{data.lead.title}</h2>
                <ul className="lead-points">{data.lead.summary.slice(0, 2).map((x, i) => <li key={i}>{x}</li>)}</ul>
                <div className="lead-foot">
                  <StoryBadge s={data.lead} />
                  <AvatarStack names={data.lead.sourceNames} />
                  <span className="grow" />
                  <span className="meta-text">Updated {ago(data.lead.lastUpdated)}</span>
                </div>
                <WhyLine s={data.lead} />
              </div>
            </article>
          )}
          {data.sections.slice(0, 1).filter((sec) => sec.stories.length > 0).map((sec) => (
            <section key={sec.title}>
              <SectionHead title={sec.title} note={sec.hint} />
              <div className="grid-4 fill">{sec.stories.slice(0, 8).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}</div>
            </section>
          ))}
          {id === 'sports' && <><FightSports go={go} /><Scores /></>}
          {data.trending.length > 0 && (
            <section>
              <SectionHead title="Rising in this center" icon="trend" />
              <div className="chips">{data.trending.map((t) => <button key={t.term} className="chip" onClick={() => go({ page: 'search', query: t.term })}>{t.term} <span className="meta-text">{t.outlets} outlets</span></button>)}</div>
            </section>
          )}
          {data.sections.slice(1).map((sec) => (
            <section key={sec.title}>
              <SectionHead title={sec.title} note={sec.hint} />
              {sec.stories.length === 0 ? <p className="muted small-text">Nothing right now.</p> : <div className="grid-4 fill">{sec.stories.slice(0, 4).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}</div>}
            </section>
          ))}
          {data.radar.length > 0 && (
            <section>
              <SectionHead title="For your projects" icon="radar" />
              <ul className="blist">{data.radar.map((h) => <li key={h.project.id + h.story.id} onClick={() => open(h.story)}><b>{h.project.name}:</b> {h.story.title} <span className="meta-text">· mentions {h.matchedKeywords.join(', ')}</span></li>)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

/** Games grouped by local day, in order: [["Today", games], ["Thu, Dec 17", games], ...]. */
function byDay(games: Game[]): [string, Game[]][] {
  const label = (t: number) => {
    const d = new Date(t), now = new Date()
    const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
    return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
  }
  const out = new Map<string, Game[]>()
  for (const g of [...games].sort((a, b) => a.start - b.start)) out.set(label(g.start), [...(out.get(label(g.start)) ?? []), g])
  return [...out.entries()]
}

export function Scores({ only, leagues, startTab = 'scores', show, followOnly, standingsOnly }: { only?: string; /** Several leagues, with a league switcher. */ leagues?: string[]; /** Standings without the scores/standings switch. */ standingsOnly?: boolean; startTab?: 'scores' | 'standings'; /** Only games not yet started, or only live and finished ones. */ show?: 'upcoming' | 'results'; followOnly?: boolean } = {}) {
  const [boards, setBoards] = useState<ScoreBoard[] | null>(null)
  const [league, setLeague] = useState<string | null>(only ?? null)
  const [tab, setTab] = useState<'scores' | 'standings'>(startTab)
  const [standings, setStandings] = useState<{ groups: StandingGroup[]; illustrative: boolean } | null>(null)
  const [sErr, setSErr] = useState<string | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  useEffect(() => void bw().settings().then((x) => setFavorites(x.sports.teams)), [])
  const load = (force = false) => void bw().scores(force, only ? [only] : leagues, show).then((b) => {
    setBoards(b)
    setLeague((l) => l ?? b.find((x) => x.games.length)?.league ?? b[0]?.league ?? null)
  })
  useEffect(() => load(), [])
  useEffect(() => {
    if (tab !== 'standings' || !league) return
    setStandings(null)
    setSErr(null)
    bw().standings(league).then(setStandings, (e) => setSErr(errMsg(e)))
  }, [tab, league])

  const raw = boards?.find((b) => b.league === league)
  const fav = (g: Game) => favorites.some((f) => [g.home.name, g.away.name, g.home.abbr, g.away.abbr, g.home.location ?? ''].some((n) => n && n.toLowerCase().includes(f.toLowerCase())))
  const board = raw && { ...raw, games: raw.games.filter((g) => (!show || (show === 'upcoming' ? g.state === 'pre' : g.state !== 'pre')) && (!followOnly || fav(g))).sort((a, b) => (show === 'results' && a.state === 'post' && b.state === 'post' ? b.start - a.start : 0)) }
  return (
    <section className="scores">
      <div className="scores-head">
        {!only && <div className="segmented">
          {(boards ?? []).map((b) => <button key={b.league} className={b.league === league ? 'on' : ''} onClick={() => setLeague(b.league)}>{b.name}</button>)}
        </div>}
        <span className="grow" />
        {!show && !standingsOnly && <div className="segmented">
          <button className={tab === 'scores' ? 'on' : ''} onClick={() => setTab('scores')}>Scores & schedule</button>
          <button className={tab === 'standings' ? 'on' : ''} onClick={() => setTab('standings')}>Standings</button>
        </div>}
        <button className="icon-btn" title="Refresh scores" onClick={() => load(true)}><Icon name="refresh" size={15} /></button>
      </div>
      {board?.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up teams and scores for demo mode. Real scores load from ESPN when online.</div>}
      {!boards ? <Skeleton lines={2} /> : tab === 'scores' ? (
        board?.error ? <InlineError title={`${board.name} scores are unavailable right now`} detail={board.error} onRetry={() => load(true)} /> : !board || board.games.length === 0 ? (
          <p className="muted small-text">{followOnly ? `No games this week for the ${board?.name ?? ''} teams you follow.` : show === 'upcoming' ? `No ${board?.name ?? ''} games in the next 7 days.` : show === 'results' ? `No ${board?.name ?? ''} results in the last week.` : `No ${board?.name ?? ''} games today or this week.`}</p>
        ) : (
          show === 'upcoming' ? (
            byDay(board.games).map(([d, games]) => (
              <div key={d} className="day-group">
                <h3 className="day-h">{d}</h3>
                <div className="score-grid">{games.map((g) => <ScoreCard key={g.id} g={g} favorites={favorites} />)}</div>
              </div>
            ))
          ) : (
            <div className="score-grid">{board.games.map((g) => <ScoreCard key={g.id} g={g} favorites={favorites} />)}</div>
          )
        )
      ) : sErr ? <InlineError title="Standings are unavailable right now" detail={sErr} /> : !standings ? <Skeleton lines={3} /> : standings.illustrative ? (
        <p className="muted small-text">Standings aren't shown in demo mode. They load from ESPN when online.</p>
      ) : (
        <div className="standings">
          {standings.groups.map((g) => (
            <div key={g.name} className="panel flush">
              <div className="standings-title">{g.name}</div>
              <table className="table compact">
                <thead><tr><th>Team</th><th>Record</th><th>Pct / Pts</th><th></th></tr></thead>
                <tbody>{g.rows.map((r) => <tr key={r.team}><td><span className="st-team"><TeamLogo t={{ logo: r.logo ?? null, abbr: r.abbr, name: r.team, color: null }} size={22} /> {r.team}</span></td><td>{r.record}</td><td>{r.pct ?? ''}</td><td className="meta-text">{r.extra ?? ''}</td></tr>)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
      <p className="meta-text">Scores come from ESPN's public data feed, which is unofficial and can change without notice.{only || leagues ? '' : ' Pick leagues and favorite teams in Settings.'}</p>
    </section>
  )
}

function ScoreCard({ g, favorites }: { g: Game; favorites: string[] }) {
  const fav = (t: Game['home']) => favorites.some((f) => f && (t.name.toLowerCase().includes(f.toLowerCase()) || t.abbr.toLowerCase() === f.toLowerCase()))
  const football = isFootball(g.league)
  const nPeriods = Math.max(g.home.periods?.length ?? 0, g.away.periods?.length ?? 0)
  const line = (t: Game['home']) => (
    <div className={'score-team' + (t.winner ? ' win' : '') + (fav(t) ? ' fav' : '')}>
      <TeamLogo t={t} size={30} />
      <span className="score-name">
        {t.name}
        {g.situation?.possession === t.abbr && <span className="possession" title="Has the ball">●</span>}
        {fav(t) && <span className="fav-star" title="One of your teams">★</span>}
      </span>
      <span className="meta-text">{t.record ?? ''}</span>
      <span className="score-n">{t.score ?? ''}</span>
    </div>
  )
  const accent = (t: Game['home']) => t.color ?? 'var(--line-strong)'
  return (
    <div className={'score-card ' + g.state} style={{ ['--away' as string]: accent(g.away), ['--home' as string]: accent(g.home) }}>
      <div className="score-accent" />
      <div className="score-status">
        {g.state === 'in' ? <span className="live-tag"><i /> {g.detail}</span> : <span className="meta-text">{g.state === 'pre' ? new Date(g.start).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : g.detail}</span>}
        <TvList names={g.tv?.length ? g.tv : g.broadcast ? g.broadcast.split(/,\s*/) : null} />
      </div>
      {(football || g.away.logo || g.home.logo) && (
        <div className="matchup">
          <MatchupMark t={g.away} football={football} />
          <span className="matchup-at">{g.state === 'pre' ? 'at' : `${g.away.score ?? ''} – ${g.home.score ?? ''}`}</span>
          <MatchupMark t={g.home} flip football={football} />
        </div>
      )}
      {line(g.away)}
      {line(g.home)}
      {nPeriods > 0 && (
        <table className="linescore">
          <thead><tr><th />{Array.from({ length: nPeriods }, (_, i) => <th key={i}>{periodLabel(g.league, i)}</th>)}<th>T</th></tr></thead>
          <tbody>
            {[g.away, g.home].map((t) => (
              <tr key={t.abbr}><td>{t.abbr}</td>{Array.from({ length: nPeriods }, (_, i) => <td key={i}>{t.periods?.[i] ?? ''}</td>)}<td className="tot">{t.score ?? ''}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {g.situation && <div className="situation"><b>{g.situation.text}</b>{g.situation.lastPlay && <span className="meta-text"> · Last play: {g.situation.lastPlay}</span>}</div>}
      {g.leaders && g.leaders.length > 0 && (
        <ul className="leaders">
          {g.leaders.slice(0, 3).map((l) => <li key={l.category + l.name}><span className="ld-cat">{l.category}</span><Face name={l.name} src={l.photo} sport={g.league} size={26} /><b>{l.name}</b>{l.teamAbbr && <span className="meta-text">{l.teamAbbr}</span>}<span className="ld-val">{l.value}</span></li>)}
        </ul>
      )}
      {g.headline && <p className="score-headline">{g.headline}</p>}
      {(g.venue || (g.state === 'pre' && g.odds)) && <div className="event-facts">{g.venue && <span><Icon name="pin" size={13} /> {g.venue}</span>}{g.state === 'pre' && g.odds && <span>Line {g.odds}</span>}</div>}
    </div>
  )
}

function periodLabel(league: string, i: number): string {
  if (league === 'nhl') return i < 3 ? String(i + 1) : 'OT'
  if (league === 'mlb') return String(i + 1)
  if (league === 'mls') return i < 2 ? (i === 0 ? '1H' : '2H') : 'ET'
  return i < 4 ? String(i + 1) : 'OT'
}
