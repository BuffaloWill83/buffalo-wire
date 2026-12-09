import { useEffect, useState } from 'react'
import { ago, badgeTone, bw, todayLabel, type StoryCard } from '../api'
import { Badge } from '../components/Badge'
import { AvatarStack, Meter, Skeleton } from '../components/Bits'
import { Icon } from '../components/Icon'

type Filter = 'all' | 'corroborated' | 'conflicting'

export function Today({ version, onOpen, refreshing, lastRefresh }: { version: number; onOpen: (id: string) => void; refreshing: boolean; lastRefresh: number | null }) {
  const [stories, setStories] = useState<StoryCard[] | null>(null)
  const [hideOpinion, setHideOpinion] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    void bw().settings().then((s) => setHideOpinion(s.hideOpinion))
  }, [])

  const load = () => bw().stories({ hideOpinion }).then(setStories)
  useEffect(() => void load(), [version, hideOpinion])

  const vote = async (s: StoryCard, v: number) => {
    await bw().feedback(s.id, s.feedback === v ? 0 : v)
    await load()
  }

  const all = stories ?? []
  const counts = {
    all: all.length,
    corroborated: all.filter((s) => s.badge === 'corroborated').length,
    conflicting: all.filter((s) => s.badge === 'conflicting').length
  }
  const shown = filter === 'all' ? all : all.filter((s) => s.badge === filter)
  const [top, ...rest] = shown

  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">{todayLabel()}</div>
        <h1 className="page-title">Today’s brief</h1>
        <p className="masthead-sub">
          {stories === null
            ? 'Loading…'
            : `${counts.all} stories · ${counts.corroborated} corroborated · ${counts.conflicting} with conflicting reports · updated ${ago(lastRefresh)}`}
        </p>
      </header>

      <div className="toolbar">
        <div className="segmented">
          {(['all', 'corroborated', 'conflicting'] as Filter[]).map((f) => (
            <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'corroborated' ? 'Corroborated' : 'Conflicting'}
              <span className="count">{counts[f]}</span>
            </button>
          ))}
        </div>
        <label className="switch">
          <input type="checkbox" checked={!hideOpinion} onChange={(e) => setHideOpinion(!e.target.checked)} />
          <span className="switch-track" />
          Show opinion-only stories
        </label>
      </div>

      {stories === null || (refreshing && all.length === 0) ? (
        <div className="stack">
          <Skeleton hero lines={3} />
          <Skeleton />
          <Skeleton />
        </div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <div className="empty-icon"><Icon name="today" size={28} /></div>
          <h3>{all.length ? 'Nothing in this view' : 'No stories yet'}</h3>
          <p>{all.length ? 'Try another filter.' : 'Press Refresh to pull your first batch of news. It takes a minute or two.'}</p>
        </div>
      ) : (
        <div className="stack">
          {top && <StoryCardView s={top} hero onOpen={onOpen} onVote={vote} />}
          {rest.length > 0 && <div className="section-label">More stories</div>}
          {rest.map((s) => (
            <StoryCardView key={s.id} s={s} onOpen={onOpen} onVote={vote} />
          ))}
        </div>
      )}
    </div>
  )
}

function StoryCardView({ s, hero, onOpen, onVote }: { s: StoryCard; hero?: boolean; onOpen: (id: string) => void; onVote: (s: StoryCard, v: number) => void }) {
  const corroborated = s.facts.filter((f) => f.status === 'corroborated').length
  const conflicting = s.facts.filter((f) => f.status === 'conflicting').length
  return (
    <article className={'card story-card' + (hero ? ' hero' : '')} onClick={() => onOpen(s.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(s.id)}>
      <div className="card-meta">
        <Badge kind={s.badge} small />
        <Meter value={Math.min(5, s.independentOutlets)} tone={badgeTone(s.badge)} />
        <span className="meta-text">
          {s.independentOutlets} {s.independentOutlets === 1 ? 'outlet' : 'outlets'}
          {s.officialSources > 0 && <> · <Icon name="shield" size={12} /> {s.officialSources} official</>}
        </span>
        <span className="grow" />
        <span className="meta-text">{ago(s.lastUpdated)}</span>
      </div>
      <h2 className="headline">{s.title}</h2>
      {hero ? (
        <ul className="hero-points">
          {s.summary.slice(0, 3).map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      ) : (
        s.summary[0] && <p className="lede">{s.summary[0]}</p>
      )}
      <div className="card-foot">
        <AvatarStack names={s.sourceNames} />
        <span className="meta-text">{[...new Set(s.sourceNames)].slice(0, 3).join(', ')}{new Set(s.sourceNames).size > 3 ? '…' : ''}</span>
        {(corroborated > 0 || conflicting > 0) && (
          <span className="fact-tally">
            {corroborated > 0 && <span className="t-ok">{corroborated} facts confirmed</span>}
            {conflicting > 0 && <span className="t-bad">{conflicting} disputed</span>}
          </span>
        )}
        {s.opinionShare > 0 && <span className="tag tag-opinion">+{Math.round(s.opinionShare * 100)}% opinion</span>}
        {s.matched.map((m) => (
          <span key={m} className="tag tag-interest">{m}</span>
        ))}
        <span className="grow" />
        <div className="vote" onClick={(e) => e.stopPropagation()}>
          <button className={'icon-btn' + (s.feedback > 0 ? ' on' : '')} title="More like this" onClick={() => onVote(s, 1)}>
            <Icon name="up" size={16} />
          </button>
          <button className={'icon-btn' + (s.feedback < 0 ? ' on' : '')} title="Less like this (hides it)" onClick={() => onVote(s, -1)}>
            <Icon name="down" size={16} />
          </button>
        </div>
      </div>
    </article>
  )
}
