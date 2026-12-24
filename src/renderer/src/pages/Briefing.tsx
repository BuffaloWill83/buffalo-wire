import { useEffect, useState } from 'react'
import { ago, bw, todayLabel, type HomeData, type StoryCard } from '../api'
import type { Go } from '../nav'
import { StoryBadge } from '../components/Badge'
import { AiTag, Empty, FeedbackButtons, Kicker, LiveTag, SectionHead, StoryImage, WhyLine } from '../components/Bits'

export function Briefing({ data, go, version }: { data: HomeData | null; go: Go; version: number }) {
  const [picks, setPicks] = useState<StoryCard[] | null>(null)
  useEffect(() => void bw().tabs().then((t) => setPicks(t.briefing)), [version])
  const open = (s: StoryCard) => go({ page: 'briefing', storyId: s.id })
  if (!data) return <div className="page" />
  const hour = new Date().getHours()
  const part = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  // The top story in each area first, so the briefing covers the whole day, not just the top headline.
  const major = picks ?? []
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">{todayLabel()}</div>
        <h1 className="page-title">{part} briefing</h1>
        <p className="masthead-sub">The top story in each area first, then what is still moving. <a onClick={() => go({ page: 'settings', query: 'alerts-startup' })}>Set the times</a> you want it announced.</p>
      </header>
      {major.length === 0 ? <Empty icon="briefing" title="Nothing to brief yet">Refresh to pull the news.</Empty> : (
        <>
          <SectionHead title="Major news" icon="briefing" />
          <ol className="briefing-doc">
            {major.map((s, i) => (
              <li key={s.id} onClick={() => open(s)}>
                <span className="bd-n">{i + 1}</span>
                <div className="bd-body">
                  <div className="brief-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} /><StoryBadge s={s} /><AiTag s={s} /><FeedbackButtons s={s} /></div>
                  <h3 className="bd-title">{s.title}</h3>
                  {s.summary.slice(0, 2).map((x, j) => <p key={j} className="bd-text">{x}</p>)}
                  <WhyLine s={s} max={3} />
                </div>
                <StoryImage story={s} ratio="4 / 3" className="bd-thumb" optional />
              </li>
            ))}
          </ol>
          {data.developing.length > 0 && <SectionHead title="Still developing" icon="live" />}
          <BList items={data.developing} open={open} />
          {data.radar.length > 0 && <SectionHead title="For your projects" icon="radar" />}
          {data.radar.length > 0 && (
            <ul className="blist">{data.radar.slice(0, 5).map((h) => <li key={h.project.id + h.story.id} onClick={() => open(h.story)}><b>{h.project.name}:</b> {h.story.title} <span className="meta-text">· {ago(h.story.lastUpdated)}</span></li>)}</ul>
          )}
          {data.verified.length > 0 && <SectionHead title="Details confirmed by several outlets" icon="check" />}
          <BList items={data.verified} open={open} />
        </>
      )}
    </div>
  )
}

function BList({ items, open }: { items: StoryCard[]; open: (s: StoryCard) => void }) {
  if (!items.length) return null
  return <ul className="blist">{items.slice(0, 5).map((s) => <li key={s.id} onClick={() => open(s)}>{s.title} <span className="meta-text">· {s.independentOutlets} outlets · {ago(s.lastUpdated)}</span></li>)}</ul>
}
