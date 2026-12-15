import { useEffect, useState } from 'react'
import { ago, bw, type StoryCard, type TabData } from '../api'
import type { Go } from '../nav'
import { StoryBadge } from '../components/Badge'
import { Empty, Kicker, LiveTag, SectionHead, StoryImage } from '../components/Bits'

export function Breaking({ go, version }: { go: Go; version: number }) {
  const [data, setData] = useState<TabData['breaking'] | null>(null)
  useEffect(() => void bw().tabs().then((t) => setData(t.breaking)), [version])
  const open = (s: StoryCard) => go({ page: 'breaking', storyId: s.id })
  const sections: [string, StoryCard[], string][] = data
    ? [
        ['Breaking', data.breaking, 'First seen in the last 3 hours, already covered by 3+ independent outlets'],
        ['Live', data.live, 'Updated in the last hour'],
        ['Developing', data.developing, 'New coverage still arriving'],
        ['Big stories today', data.latest, 'Covered by 2+ outlets in the last 12 hours']
      ]
    : []
  const total = sections.reduce((n, [, l]) => n + l.length, 0)
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Breaking News</div>
        <h1 className="page-title">What's moving now</h1>
        <p className="masthead-sub">Everything moving right now, newest first, grouped by how fast it is changing. Home shows only the top few.</p>
      </header>
      {data && total === 0 && <Empty icon="breaking" title="Nothing breaking">Quiet right now. This page fills automatically.</Empty>}
      {sections.filter(([, l]) => l.length).map(([title, items, note]) => (
        <section key={title}>
          <SectionHead title={title} note={note} />
          <div className="stack">
            {items.map((s) => (
              <article key={s.id} className="row-card" onClick={() => open(s)}>
                <StoryImage story={s} ratio="4 / 3" className="row-thumb" optional />
                <div className="row-body">
                  <div className="brief-kick"><LiveTag s={s} /><Kicker>{s.category}</Kicker></div>
                  <h3 className="row-title">{s.title}</h3>
                  {s.summary[0] && <p className="row-text">{s.summary[0]}</p>}
                  <div className="story-meta"><StoryBadge s={s} /><span className="meta-text">{s.independentOutlets} outlets · first seen {ago(s.firstSeen)} · updated {ago(s.lastUpdated)}</span></div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
