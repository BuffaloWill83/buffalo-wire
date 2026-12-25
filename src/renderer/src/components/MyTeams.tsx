import { useEffect, useState } from 'react'
import { bw, type Game, type MyTeamCard } from '../api'
import type { Go } from '../nav'
import { TvList } from './SportArt'
import { gameResult } from '../gameResult'

const dayTime = (t: number) => {
  const d = new Date(t)
  const today = new Date()
  const tomorrow = new Date(Date.now() + 86_400_000)
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return d.getHours() >= 17 ? `Tonight ${time}` : `Today ${time}`
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + time
}

function Mark({ logo, abbr, color }: { logo: string | null; abbr: string; color?: string | null }) {
  const [bad, setBad] = useState(false)
  if (logo && !bad) return <img className="mt-logo" src={logo} alt="" onError={() => setBad(true)} />
  return <span className="mt-logo mono" style={{ background: color ?? undefined }}>{abbr.slice(0, 3)}</span>
}

function Line({ t, mine, showScore }: { t: Game['home']; mine: boolean; showScore: boolean }) {
  return (
    <div className={'mt-line' + (mine ? ' mine' : '')}>
      <Mark logo={t.logo} abbr={t.abbr || t.name} color={t.color} />
      <span className="mt-name">{t.name}</span>
      {showScore && <span className="mt-score">{t.score ?? ''}</span>}
    </div>
  )
}

/** One followed team: live game first, else the next game, with the last result underneath. */
function TeamCard({ c, onOpen }: { c: MyTeamCard; onOpen: () => void }) {
  const g = c.live ?? c.next ?? c.last
  const isMine = (t: Game['home']) => t.abbr === c.abbr || t.name === c.name
  if (!g)
    return (
      <button className="mt-card" onClick={onOpen}>
        <div className="mt-top"><span className="mt-when">No games scheduled</span></div>
        <div className="mt-line mine"><Mark logo={c.logo} abbr={c.abbr} color={c.color} /><span className="mt-name">{c.name}</span></div>
        <div className="mt-foot">{[c.record, c.standing].filter(Boolean).join(' · ') || 'Open for news'}</div>
      </button>
    )
  const live = g.state === 'in'
  const post = g.state === 'post'
  const mineSide = isMine(g.home) ? g.home : g.away
  const result = post ? gameResult(mineSide, mineSide === g.home ? g.away : g.home) : null
  const when = live ? `Live · ${g.detail}` : post ? `Final · ${new Date(g.start).toLocaleDateString([], { weekday: 'short' })}` : dayTime(g.start)
  const foot = live
    ? g.situation?.text || (c.next && c.next !== g ? `Next: ${dayTime(c.next.start)}` : [c.record, c.standing].filter(Boolean).join(' · '))
    : post
      ? c.next ? `Next: ${dayTime(c.next.start)}` : [c.record, c.standing].filter(Boolean).join(' · ')
      : c.last ? `Last: ${lastLine(c.last, c)}` : [c.record, c.standing].filter(Boolean).join(' · ')
  return (
    <button className={'mt-card' + (live ? ' live' : '')} onClick={onOpen} title={`${c.name}: schedule, scores and standings`}>
      <div className="mt-top">
        <span className={'mt-when' + (live ? ' live' : post ? '' : ' soon')}>{when}</span>
        {post ? result && <span className={'mt-wl ' + result.toLowerCase()}>{result}</span> : <TvList names={(g.tv ?? [g.broadcast ?? '']).filter(Boolean).slice(0, 1)} />}
      </div>
      <Line t={g.away} mine={isMine(g.away)} showScore={live || post} />
      <Line t={g.home} mine={isMine(g.home)} showScore={live || post} />
      <div className="mt-foot">{foot}</div>
    </button>
  )
}

function lastLine(g: Game, c: MyTeamCard): string {
  const mine = g.home.abbr === c.abbr || g.home.name === c.name ? g.home : g.away
  const other = mine === g.home ? g.away : g.home
  const where = `${mine === g.home ? 'vs' : 'at'} ${other.abbr || other.name}`
  const result = gameResult(mine, other)
  return result ? `${result} ${mine.score ?? ''}-${other.score ?? ''} ${where}` : where
}

/** Home: a strip with each followed team's live game, next game or last score. */
export function MyTeams({ go, version, playing = [], onSportsOff }: { go: Go; version: number; /** Games with their own live card above. */ playing?: string[]; onSportsOff: () => void }) {
  const [data, setData] = useState<{ cards: MyTeamCard[]; illustrative: boolean } | null>(null)
  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      const d = await bw().myTeams().catch(() => null)
      if (stop) return
      setData(d)
      // Refresh every minute while a game is live, otherwise every 10 minutes.
      timer = setTimeout(load, d?.cards.some((c) => c.live) ? 60_000 : 600_000)
    }
    void load()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [version])
  const cards = (data?.cards ?? []).filter((c) => !c.live || !playing.includes(c.live.id))
  if (!data || cards.length === 0) return null
  const open = (c: MyTeamCard) => {
    localStorage.setItem('bw.sport', c.league)
    localStorage.setItem('bw.sportTab', 'following')
    go({ page: 'center', center: 'sports' })
  }
  return (
    <section className="my-teams" aria-label="My teams">
      <div className="mt-head">
        <h2 className="section-label">My teams</h2>
        {data.illustrative && <span className="meta-text">Sample teams, illustrative</span>}
        <span className="grow" />
        <button className="link-btn" onClick={() => (localStorage.setItem('bw.sportTab', 'following'), go({ page: 'center', center: 'sports' }))}>Edit teams</button>
        <button className="link-btn" title="Removes sports from the menu, Home, stories and alerts. Turn it back on under Customize." onClick={onSportsOff}>Turn off sports</button>
      </div>
      <div className="mt-row">
        {cards.slice(0, 6).map((c) => <TeamCard key={c.key} c={c} onOpen={() => open(c)} />)}
      </div>
    </section>
  )
}
