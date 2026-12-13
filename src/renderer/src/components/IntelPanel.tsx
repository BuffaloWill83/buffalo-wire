import { ago, type AiStatus, type HomeData, type WeatherData } from '../api'
import { WeatherSection } from './Weather'
import type { Go } from '../nav'
import { Icon } from './Icon'
import { LiveTag } from './Bits'
import { RumorStatusPill } from '../pages/RumorWatch'

/** Right-hand intelligence panel. Shows only real, computed information. */
export function IntelPanel({ data, go, onClose, ai, weather, closing }: { data: HomeData | null; go: Go; onClose: () => void; ai: AiStatus | null; weather: WeatherData | null; closing?: boolean }) {
  const live = data?.live ?? []
  // One row per story, listing every project it matches.
  const radar = [...(data?.radar ?? []).reduce((m, h) => {
    const r = m.get(h.story.id) ?? { story: h.story, projects: [] as string[], keywords: [] as string[] }
    r.projects.push(h.project.name)
    r.keywords.push(...h.matchedKeywords.filter((k) => !r.keywords.includes(k)))
    return m.set(h.story.id, r)
  }, new Map<string, { story: NonNullable<HomeData['lead']>; projects: string[]; keywords: string[] }>()).values()]
  const topics = data?.trending ?? []
  const dev = data?.development ?? []
  return (
    <aside className={'intel' + (closing ? ' closing' : '')}>
      <div className="intel-head">
        <span className="intel-title">Intelligence</span>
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

      <section className="intel-sec">
        <div className="intel-label"><Icon name="trend" size={13} /> Emerging topics</div>
        {topics.length === 0 ? (
          <p className="intel-empty">Needs a few refreshes of history to spot rising topics.</p>
        ) : (
          <div className="topic-list">
            {topics.slice(0, 6).map((t) => (
              <button key={t.term} className="topic-row" onClick={() => go({ page: 'search', query: t.term })}>
                <span>{t.term}</span>
                <span className="meta-text">{t.outlets} outlets</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="intel-sec">
        <div className="intel-label"><Icon name="opportunities" size={13} /> In development</div>
        {dev.length === 0 ? (
          <p className="intel-empty">No upcoming or in-progress items spotted.</p>
        ) : (
          dev.slice(0, 3).map((s) => (
            <button key={s.id} className="intel-item" onClick={() => go({ page: 'home', storyId: s.id })}>
              <span className="intel-item-title">{s.title}</span>
              <span className="meta-text"><LiveTag s={s} /> {s.category} · {ago(s.lastUpdated)}</span>
            </button>
          ))
        )}
      </section>

      <section className="intel-sec">
        <div className="intel-label"><Icon name="rumor" size={13} /> Rumor Watch</div>
        {(data?.rumors ?? []).length === 0 ? (
          <p className="intel-empty">No rumors being tracked.</p>
        ) : (
          data!.rumors.slice(0, 3).map((r) => (
            <button key={r.id} className="intel-item" onClick={() => go({ page: 'rumors' })}>
              <span><RumorStatusPill status={r.status} /></span>
              <span className="intel-item-title">{r.title}</span>
              <span className="meta-text">{r.reason}</span>
            </button>
          ))
        )}
      </section>

      <section className="intel-sec intel-foot">
        <div className="meta-text">Upcoming events aren't built yet, so nothing is shown for them.</div>
        <div className="meta-text">{ai?.activeModel ? `Local AI: ${ai.activeModel}` : 'Local AI: off (optional)'}</div>
      </section>
    </aside>
  )
}
