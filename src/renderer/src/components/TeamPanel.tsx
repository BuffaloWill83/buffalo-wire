import { useEffect, useState } from 'react'
import { bw, errMsg, type Game, type TeamInfo } from '../api'
import { Skeleton } from './Bits'
import { TeamLogo } from './Teams'
import { TvList } from './SportArt'

type Group = NonNullable<TeamInfo['division']>

const day = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** A followed team: record and standing, next games, recent scores, division and conference tables. */
export function TeamPanel({ league, name }: { league: string; name: string }) {
  const [info, setInfo] = useState<TeamInfo | null | undefined>(undefined)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => void bw().teamInfo(league, name).then(setInfo, (e) => setErr(errMsg(e))), [league, name])
  if (err) return <p className="meta-text error">{name}: {err}</p>
  if (info === undefined) return <Skeleton lines={3} />
  if (info === null) return <p className="muted small-text">Couldn't find a team called "{name}" in this league. Try the name as ESPN writes it, like "Colts" or "Indianapolis Colts".</p>
  const me = (g: Game) => (g.home.id === info.id || g.home.abbr === info.abbr ? 'home' : 'away')
  const next = info.schedule.filter((g) => g.state !== 'post').slice(0, 6)
  const last = info.schedule.filter((g) => g.state === 'post').slice(-6).reverse()
  return (
    <section className="team-panel" style={info.color ? { ['--team' as string]: info.color } : undefined}>
      <header className="team-head">
        <TeamLogo t={{ logo: info.logo, abbr: info.abbr, name: info.name, color: info.color }} size={56} />
        <div>
          <h2 className="team-name">{info.name}</h2>
          <div className="meta-text">{[info.record, info.standing].filter(Boolean).join(' · ')}</div>
        </div>
      </header>
      <div className="team-cols">
        <div>
          <h3 className="wx-h">Schedule</h3>
          {next.length ? <ul className="team-games">{next.map((g) => <GameRow key={g.id} g={g} side={me(g)} />)}</ul> : <p className="muted small-text">No games left on the schedule.</p>}
          <h3 className="wx-h">Scores</h3>
          {last.length ? <ul className="team-games">{last.map((g) => <GameRow key={g.id} g={g} side={me(g)} />)}</ul> : <p className="muted small-text">No finished games yet.</p>}
        </div>
        <div>
          {info.division && <Table g={info.division} id={info.id} abbr={info.abbr} />}
          {info.conference && <Table g={info.conference} id={info.id} abbr={info.abbr} />}
          {!info.division && !info.conference && <p className="muted small-text">Standings aren't available for this league right now.</p>}
        </div>
      </div>
    </section>
  )
}

function GameRow({ g, side }: { g: Game; side: 'home' | 'away' }) {
  const us = side === 'home' ? g.home : g.away
  const them = side === 'home' ? g.away : g.home
  const done = g.state === 'post'
  const won = done && us.winner
  const lost = done && them.winner
  return (
    <li className="team-game">
      <span className="tg-date">{day(g.start)}</span>
      <span className="tg-opp"><span className="meta-text">{side === 'home' ? 'vs' : '@'}</span><TeamLogo t={them} size={22} />{them.name}</span>
      {done || g.state === 'in' ? (
        <span className={'tg-score' + (won ? ' won' : lost ? ' lost' : '')}>{g.state === 'in' ? 'Live ' : won ? 'W ' : lost ? 'L ' : 'T '}{us.score ?? ''}–{them.score ?? ''}</span>
      ) : (
        <span className="tg-when">{time(g.start)}{g.tv?.length ? <TvList names={g.tv.slice(0, 2)} /> : null}</span>
      )}
    </li>
  )
}

function Table({ g, id, abbr }: { g: Group; id: string; abbr: string }) {
  return (
    <div className="team-table">
      <h3 className="wx-h">{g.name}</h3>
      <table className="standings compact">
        <tbody>
          {g.rows.map((r, i) => (
            <tr key={r.team} className={r.id === id || r.abbr === abbr ? 'me' : ''}>
              <td className="pos">{i + 1}</td>
              <td><span className="st-team"><TeamLogo t={{ logo: r.logo ?? null, abbr: r.abbr, name: r.team, color: null }} size={20} /> {r.team}</span></td>
              <td>{r.record}</td>
              <td className="meta-text">{r.extra ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
