import { ago, todayLabel, type HomeData, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Badge, StoryBadge } from '../components/Badge'
import { Empty, Kicker, LiveTag, SectionHead, WhyLine } from '../components/Bits'
import { Icon } from '../components/Icon'

export function Briefing({ data, go }: { data: HomeData | null; go: Go }) {
  const open = (s: StoryCard) => go({ page: 'briefing', storyId: s.id })
  if (!data) return <div className="page" />
  const hour = new Date().getHours()
  const part = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  const major = [data.lead, ...data.briefing].filter(Boolean).slice(0, 6) as StoryCard[]
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">{todayLabel()}</div>
        <h1 className="page-title">{part} briefing</h1>
        <p className="masthead-sub">Built from what Truehorn has pulled so far. Scheduled briefings (morning, afternoon, evening, custom) with length and threshold controls are planned.</p>
      </header>
      {major.length === 0 ? <Empty icon="briefing" title="Nothing to brief yet">Refresh to pull the news.</Empty> : (
        <>
          <SectionHead title="Major news" icon="briefing" />
          <ol className="briefing-doc">
            {major.map((s, i) => (
              <li key={s.id} onClick={() => open(s)}>
                <span className="bd-n">{i + 1}</span>
                <div>
                  <div className="brief-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} /><StoryBadge s={s} /></div>
                  <h3 className="bd-title">{s.title}</h3>
                  {s.summary.slice(0, 2).map((x, j) => <p key={j} className="bd-text">{x}</p>)}
                  <WhyLine s={s} max={3} />
                </div>
              </li>
            ))}
          </ol>
          <SectionHead title="Important developments" icon="live" />
          <BList items={data.developing} empty="No developing stories." open={open} />
          <SectionHead title="Project discoveries" icon="radar" />
          {data.radar.length === 0 ? <p className="muted">No new matches.</p> : (
            <ul className="blist">{data.radar.slice(0, 5).map((h) => <li key={h.project.id + h.story.id} onClick={() => open(h.story)}><b>{h.project.name}:</b> {h.story.title} <span className="meta-text">· {ago(h.story.lastUpdated)}</span></li>)}</ul>
          )}
          <SectionHead title="Recently verified" icon="check" />
          <BList items={data.verified} empty="Nothing verified yet." open={open} />
          <div className="planned-note"><Icon name="alert" size={14} /> Scheduled briefings, upcoming events and local information are planned. Rumor status changes are on <a onClick={() => go({ page: 'rumors' })}>Rumor Watch</a>.</div>
        </>
      )}
    </div>
  )
}

function BList({ items, empty, open }: { items: StoryCard[]; empty: string; open: (s: StoryCard) => void }) {
  if (!items.length) return <p className="muted">{empty}</p>
  return <ul className="blist">{items.slice(0, 5).map((s) => <li key={s.id} onClick={() => open(s)}>{s.title} <span className="meta-text">· {s.independentOutlets} outlets · {ago(s.lastUpdated)}</span></li>)}</ul>
}
