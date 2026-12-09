import { useEffect, useState } from 'react'
import { ago, bw, type StoryCard } from '../api'
import { Badge } from '../components/Badge'

export function Today({ version, onOpen, refreshing }: { version: number; onOpen: (id: string) => void; refreshing: boolean }) {
  const [stories, setStories] = useState<StoryCard[] | null>(null)
  const [hideOpinion, setHideOpinion] = useState(true)
  const [onlyCorroborated, setOnlyCorroborated] = useState(false)

  useEffect(() => {
    void bw().settings().then((s) => setHideOpinion(s.hideOpinion))
  }, [])

  useEffect(() => {
    void bw().stories({ hideOpinion, onlyCorroborated }).then(setStories)
  }, [version, hideOpinion, onlyCorroborated])

  const vote = async (s: StoryCard, v: number) => {
    await bw().feedback(s.id, s.feedback === v ? 0 : v)
    setStories(await bw().stories({ hideOpinion, onlyCorroborated }))
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Today</h1>
        <div className="filters">
          <label className="toggle">
            <input type="checkbox" checked={hideOpinion} onChange={(e) => setHideOpinion(e.target.checked)} /> Hide opinion
          </label>
          <label className="toggle">
            <input type="checkbox" checked={onlyCorroborated} onChange={(e) => setOnlyCorroborated(e.target.checked)} /> Corroborated only
          </label>
        </div>
      </header>
      {stories === null ? (
        <p className="muted">Loading…</p>
      ) : stories.length === 0 ? (
        <div className="empty">
          <p>{refreshing ? 'Pulling your first batch of news. This takes a minute or two…' : 'No stories yet. Press “Refresh now”.'}</p>
        </div>
      ) : (
        <ul className="cards">
          {stories.map((s) => (
            <li key={s.id} className="card" onClick={() => onOpen(s.id)}>
              <div className="card-top">
                <Badge kind={s.badge} small />
                <span className="muted small">
                  {s.independentOutlets} {s.independentOutlets === 1 ? 'outlet' : 'independent outlets'}
                  {s.officialSources > 0 && ` · ${s.officialSources} official`} · {ago(s.lastUpdated)}
                </span>
                {s.opinionShare > 0 && <span className="tag tag-opinion">{Math.round(s.opinionShare * 100)}% opinion</span>}
              </div>
              <h2>{s.title}</h2>
              {s.summary[0] && <p className="lede">{s.summary[0]}</p>}
              <div className="card-foot">
                <span className="muted small">{[...new Set(s.sourceNames)].slice(0, 5).join(' · ')}</span>
                <span className="grow" />
                {s.matched.map((m) => (
                  <span key={m} className="tag tag-interest">
                    {m}
                  </span>
                ))}
                <button className={'icon' + (s.feedback > 0 ? ' on' : '')} title="More like this" onClick={(e) => (e.stopPropagation(), void vote(s, 1))}>
                  ▲
                </button>
                <button className={'icon' + (s.feedback < 0 ? ' on' : '')} title="Less like this (hides it)" onClick={(e) => (e.stopPropagation(), void vote(s, -1))}>
                  ▼
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
