import { ago, type HomeData, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Badge, StoryBadge } from '../components/Badge'
import { Empty, Kicker, LiveTag, StoryImage } from '../components/Bits'

export function Breaking({ data, go }: { data: HomeData | null; go: Go }) {
  const open = (s: StoryCard) => go({ page: 'breaking', storyId: s.id })
  const items = data ? [...data.breaking, ...data.developing.filter((d) => !data.breaking.some((b) => b.id === d.id)), ...data.live.filter((l) => !data.breaking.some((b) => b.id === l.id) && !data.developing.some((d) => d.id === l.id))] : []
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Breaking News</div>
        <h1 className="page-title">What's moving now</h1>
        <p className="masthead-sub"><b>Breaking</b> = first seen in the last 3 hours and already covered by 3+ independent outlets. <b>Developing</b> = new coverage still arriving. <b>Live</b> = updated in the last hour.</p>
      </header>
      {items.length === 0 ? <Empty icon="breaking" title="Nothing breaking">Quiet right now. This page fills automatically.</Empty> : (
        <div className="stack">
          {items.map((s) => (
            <article key={s.id} className="row-card" onClick={() => open(s)}>
              <StoryImage story={s} ratio="4 / 3" className="row-thumb" />
              <div className="row-body">
                <div className="brief-kick"><LiveTag s={s} /><Kicker>{s.category}</Kicker></div>
                <h3 className="row-title">{s.title}</h3>
                {s.summary[0] && <p className="row-text">{s.summary[0]}</p>}
                <div className="story-meta"><StoryBadge s={s} /><span className="meta-text">{s.independentOutlets} outlets · first seen {ago(s.firstSeen)} · updated {ago(s.lastUpdated)}</span></div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
