import type { HomeData, StoryCard } from '../api'
import type { Go } from '../nav'
import { Empty, SectionHead } from '../components/Bits'
import { Tile } from './Home'

export function Discover({ data, go }: { data: HomeData | null; go: Go }) {
  const open = (s: StoryCard) => go({ page: 'discover', storyId: s.id })
  if (!data) return <div className="page wide" />
  const sections: [string, StoryCard[], string][] = [
    ['From specialist sources', data.discoveries, 'Technology, science, electronics, gaming and other specialist feeds'],
    ['Releases', data.releases, 'Launches, ships, now available'],
    ['In development', data.development, 'Betas, roadmaps, delays, plans'],
    ['Reviews', data.reviews, 'Opinion by nature; labeled as such']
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
      {sections.map(([title, items, note]) => (
        <section key={title}>
          <SectionHead title={title} note={note} />
          {items.length === 0 ? <p className="muted small-text">Nothing right now.</p> : <div className="grid-4">{items.slice(0, 8).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}</div>}
        </section>
      ))}
      {data.discoveries.length + data.releases.length + data.development.length === 0 && <Empty icon="discover" title="Nothing to discover yet">Refresh to pull from the specialist feeds.</Empty>}
    </div>
  )
}
