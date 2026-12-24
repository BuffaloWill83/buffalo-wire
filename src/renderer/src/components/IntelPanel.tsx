import { ago, type HomeData, type WeatherData } from '../api'
import { WeatherSection } from './Weather'
import type { Go } from '../nav'
import { Icon } from './Icon'

/** Right-hand panel: weather, what just changed, and your projects. Everything else has its own page. */
export function IntelPanel({ data, go, onClose, weather, closing }: { data: HomeData | null; go: Go; onClose: () => void; weather: WeatherData | null; closing?: boolean }) {
  const live = data?.live ?? []
  // One row per story, listing every project it matches.
  const radar = [...(data?.radar ?? []).reduce((m, h) => {
    const r = m.get(h.story.id) ?? { story: h.story, projects: [] as string[], keywords: [] as string[] }
    r.projects.push(h.project.name)
    r.keywords.push(...h.matchedKeywords.filter((k) => !r.keywords.includes(k)))
    return m.set(h.story.id, r)
  }, new Map<string, { story: NonNullable<HomeData['lead']>; projects: string[]; keywords: string[] }>()).values()]
  return (
    <aside className={'intel' + (closing ? ' closing' : '')}>
      <div className="intel-head">
        <span className="intel-title">Right now</span>
        <button className="icon-btn" onClick={onClose} title="Hide panel"><Icon name="panel" size={16} /></button>
      </div>

      <WeatherSection w={weather} onOpen={() => go({ page: 'weather' })} />

      <section className="intel-sec">
        <div className="intel-label"><span className="pulse" /> Live developments</div>
        {live.length === 0 ? (
          <p className="intel-empty">Nothing updated in the last hour.</p>
        ) : (
          <ol className="tl">
            {live.slice(0, 6).map((s) => (
              <li key={s.id} onClick={() => go({ page: 'home', storyId: s.id })}>
                <span className="tl-time">{ago(s.lastUpdated)}</span>
                <span className="tl-title">{s.title}</span>
                <span className="tl-meta">{s.category} · {s.independentOutlets} {s.independentOutlets === 1 ? 'outlet' : 'outlets'}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="intel-sec">
        <div className="intel-label"><Icon name="radar" size={13} /> Project Radar</div>
        {radar.length === 0 ? (
          <p className="intel-empty">No matches for your projects yet.</p>
        ) : (
          radar.slice(0, 4).map((h) => (
            <button key={h.story.id} className="intel-item" onClick={() => go({ page: 'home', storyId: h.story.id })}>
              <span className="intel-kicker">{h.projects.join(' · ')}</span>
              <span className="intel-item-title">{h.story.title}</span>
              <span className="meta-text">matched: {h.keywords.join(', ')}</span>
            </button>
          ))
        )}
        {radar.length > 4 && <button className="link-btn" onClick={() => go({ page: 'radar' })}>All {radar.length} stories <Icon name="chevronRight" size={13} /></button>}
      </section>

    </aside>
  )
}
