import { useEffect, useState } from 'react'
import { bw, type HomeData, type StoryCard, type TabData } from '../api'
import type { Go } from '../nav'
import { Empty, SectionHead, StoryMeta } from '../components/Bits'
import { Tile } from './Home'

export function Discover({ data, go, version }: { data: HomeData | null; go: Go; version: number }) {
  const [tab, setTab] = useState<TabData['discover'] | null>(null)
  useEffect(() => void bw().tabs().then((t) => setTab(t.discover)), [version])
  const open = (s: StoryCard) => go({ page: 'discover', storyId: s.id })
  if (!data || !tab) return <div className="page wide" />
  const sections: [string, StoryCard[], string][] = [
    ['From specialist sources', tab.specialist, 'Technology, science, electronics, gaming and other specialist feeds, not already on Home'],
    ['Under the radar', tab.underRadar, 'Reported by one outlet so far: worth a look, not yet confirmed'],
    ['Releases', tab.releases, 'Launches, ships, now available'],
    ['In development', tab.development, 'Betas, roadmaps, delays, plans'],
    ['Reviews', tab.reviews, 'Opinion by nature; labeled as such']
  ]
  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">Discovery Center</div>
        <h1 className="page-title">Discover</h1>
        <p className="masthead-sub">Beyond the headlines: new tools, hardware, research and developments from smaller and specialist publications.</p>
      </header>
      <section>
        <SectionHead title="Emerging topics" icon="trend" note="Rising across outlets in the last 12 hours" />
        {data.trending.length === 0 ? <p className="muted">Needs a little history before rising topics show up.</p> : (
          <div className="chips">
            {data.trending.map((t) => (
              <button key={t.term} className="chip" onClick={() => go({ page: 'search', query: t.term })}>
                {t.term} <span className="meta-text">{t.outlets} outlets</span>
              </button>
            ))}
          </div>
        )}
      </section>
      {tab.blindspot.length > 0 && (
        <section>
          <SectionHead title="Blindspot" icon="compare" note="Stories covered by only one kind of outlet. Worth knowing what the others aren't reporting." />
          <div className="grid-3 fill">
            {tab.blindspot.slice(0, 12).map((s) => (
              <article key={s.id} className="tile text-tile blindspot" onClick={() => open(s)}>
                <div className="tile-body">
                  <div className="blindspot-kind">Only {s.onlyKind.toLowerCase()} outlets</div>
                  <h3 className="tile-title">{s.title}</h3>
                  {s.summary[0] && <p className="tile-sum">{s.summary[0]}</p>}
                  <StoryMeta s={s} compact />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {sections.map(([title, items, note]) => (
        <section key={title}>
          <SectionHead title={title} note={note} />
          {items.length === 0 ? <p className="muted small-text">Nothing right now.</p> : <div className="grid-4 fill">{items.slice(0, 12).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}</div>}
        </section>
      ))}
      {tab.specialist.length + tab.underRadar.length + tab.releases.length + tab.development.length === 0 && <Empty icon="discover" title="Nothing to discover yet">Refresh to pull from the specialist feeds.</Empty>}
    </div>
  )
}
