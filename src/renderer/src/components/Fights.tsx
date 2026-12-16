import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type FightEvent, type FightsData, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Icon } from './Icon'

type Tab = 'upcoming' | 'news' | 'results'
const ORG: Record<string, string> = { ufc: 'UFC', pfl: 'PFL' }
const when = (t: number) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** UFC/MMA, boxing and WWE. Spoiler-free: winners and result stories appear only on the Results tab, after a click. */
export function FightSports({ go }: { go: Go }) {
  const [d, setD] = useState<FightsData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [reveal, setReveal] = useState(false)
  useEffect(() => void bw().fights().then(setD, (e) => setErr(errMsg(e))), [])
  const pick = (t: Tab) => (setTab(t), t !== 'results' && setReveal(false))
  const upcoming = (d?.events ?? []).filter((e) => e.state !== 'post')
  const past = (d?.events ?? []).filter((e) => e.state === 'post').reverse()
  const open = (s: StoryCard) => go({ page: 'center', center: 'sports', storyId: s.id })
  return (
    <section className="fights">
      <div className="fights-head">
        <h2 className="wx-h"><Icon name="sports" size={13} /> Fight sports · UFC, boxing, WWE</h2>
        {d?.illustrative && <span className="tag">illustrative</span>}
        <span className="grow" />
        <span className="meta-text"><Icon name="shield" size={12} /> Spoiler-free: results stay hidden until you open Results</span>
      </div>
      <div className="tab-row" role="tablist">
        {(['upcoming', 'news', 'results'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'tab-btn' + (tab === t ? ' on' : '')} onClick={() => pick(t)}>
            {t === 'upcoming' ? 'Upcoming cards' : t === 'news' ? 'News' : 'Results'}
            {t === 'upcoming' && <span className="tab-count">{upcoming.length}</span>}
            {t === 'news' && <span className="tab-count">{d?.news.length ?? 0}</span>}
          </button>
        ))}
      </div>
      {err && <p className="meta-text error">{err}</p>}
      {tab === 'upcoming' && (
        upcoming.length ? <div className="fight-grid">{upcoming.map((e) => <Card key={e.id} e={e} showWinners={false} />)}</div>
          : <p className="muted small-text">No upcoming cards in the schedule feed right now.{d?.errors.length ? ` (${d.errors[0]})` : ''} WWE and AEW shows have no free schedule feed, so they appear under News.</p>
      )}
      {tab === 'news' && (
        d?.news.length ? <ul className="fight-news">{d.news.map((s) => <li key={s.id}><button className="link-btn" onClick={() => open(s)}>{s.title}</button> <span className="meta-text">{s.sourceNames[0]} · {ago(s.lastUpdated)}</span></li>)}</ul>
          : <p className="muted small-text">No spoiler-free fight news yet. Refresh to pull the fight feeds.</p>
      )}
      {tab === 'results' && (!reveal ? (
        <div className="fight-reveal">
          <p>Results and PPV outcomes are hidden so nothing gets spoiled.</p>
          <button className="btn btn-accent" onClick={() => setReveal(true)}><Icon name="why" size={14} /> Show results</button>
        </div>
      ) : (
        <>
          {past.length > 0 && <div className="fight-grid">{past.map((e) => <Card key={e.id} e={e} showWinners />)}</div>}
          {d?.results.length ? <ul className="fight-news">{d.results.map((s) => <li key={s.id}><button className="link-btn" onClick={() => open(s)}>{s.title}</button> <span className="meta-text">{s.sourceNames[0]} · {ago(s.lastUpdated)}</span></li>)}</ul> : null}
          {!past.length && !d?.results.length && <p className="muted small-text">No results yet.</p>}
        </>
      ))}
    </section>
  )
}

function Card({ e, showWinners }: { e: FightEvent; showWinners: boolean }) {
  return (
    <div className="fight-card">
      <div className="fight-org">{ORG[e.org] ?? e.org.toUpperCase()}{e.state === 'in' && <span className="live-dot">live</span>}</div>
      <div className="fight-name">{e.name}</div>
      <div className="meta-text">{when(e.start)}{e.venue ? ` · ${e.venue}` : ''}</div>
      <ul className="bouts">
        {e.bouts.slice(0, 6).map((b, i) => (
          <li key={i}>
            <span className={showWinners && b.winner === b.red ? 'won' : ''}>{b.red}</span> <i>vs</i> <span className={showWinners && b.winner === b.blue ? 'won' : ''}>{b.blue}</span>
            {b.note && <span className="meta-text"> · {b.note}</span>}
            {showWinners && b.method && <div className="bout-result">{b.winner} · {b.method}</div>}
          </li>
        ))}
      </ul>
    </div>
  )
}
