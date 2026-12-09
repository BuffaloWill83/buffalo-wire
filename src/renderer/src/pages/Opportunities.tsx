import { useEffect, useState } from 'react'
import { ago, bw, type Opportunity, type OpportunityKind } from '../api'
import type { Go } from '../nav'
import { OPPORTUNITY } from '../labels'
import { Empty, Kicker, SectionHead, Skeleton, StoryImage } from '../components/Bits'
import { Icon } from '../components/Icon'

function daysLeft(at: number): string {
  const d = Math.ceil((at - Date.now()) / 86400_000)
  return d <= 0 ? 'Closes today' : d === 1 ? '1 day left' : `${d} days left`
}

export function Opportunities({ go, version }: { go: Go; version: number }) {
  const [rows, setRows] = useState<Opportunity[] | null>(null)
  const [kind, setKind] = useState<OpportunityKind | 'all'>('all')
  useEffect(() => void bw().opportunities().then(setRows), [version])
  const kinds = [...new Set((rows ?? []).flatMap((o) => o.kinds))]
  const shown = (rows ?? []).filter((o) => kind === 'all' || o.kinds.includes(kind))
  const forProjects = shown.filter((o) => o.projects.length)
  const others = shown.filter((o) => !o.projects.length)

  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">Opportunities Center</div>
        <h1 className="page-title">Opportunities</h1>
        <p className="masthead-sub">Grants, contests, betas, free tools, deals, events and calls for submissions found in your news. Ones that match your projects come first.</p>
      </header>
      <div className="rumor-filters">
        <button className={'chip' + (kind === 'all' ? ' on' : '')} onClick={() => setKind('all')}>All <span className="meta-text">{rows?.length ?? 0}</span></button>
        {(Object.keys(OPPORTUNITY) as OpportunityKind[]).filter((k) => kinds.includes(k)).map((k) => (
          <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>
            <Icon name={OPPORTUNITY[k].icon} size={13} /> {OPPORTUNITY[k].label}
          </button>
        ))}
      </div>
      {rows === null ? <Skeleton lines={3} /> : rows.length === 0 ? (
        <Empty icon="opportunities" title="No opportunities spotted yet">Truehorn looks for grants, jams, betas, open-source releases, deals and events in every refresh.</Empty>
      ) : (
        <>
          {forProjects.length > 0 && (
            <section>
              <SectionHead title="For your projects" icon="radar" />
              <div className="opp-grid">{forProjects.map((o) => <OppCard key={o.story.id} o={o} go={go} />)}</div>
            </section>
          )}
          {others.length > 0 && (
            <section>
              <SectionHead title={forProjects.length ? 'More opportunities' : 'Opportunities'} icon="opportunities" />
              <div className="opp-grid">{others.map((o) => <OppCard key={o.story.id} o={o} go={go} />)}</div>
            </section>
          )}
        </>
      )}
      <p className="meta-text">Found by wording in the coverage (for example “applications open”, “game jam”, “open beta”). Always check the details and deadline with the organizer.</p>
    </div>
  )
}

function OppCard({ o, go }: { o: Opportunity; go: Go }) {
  return (
    <article className="opp" onClick={() => go({ page: 'opportunities', storyId: o.story.id })}>
      {o.story.imageUrl && <StoryImage story={o.story} ratio="16 / 7" />}
      <div className="opp-body">
        <div className="opp-kinds">
          {o.kinds.map((k) => <span key={k} className="opp-kind"><Icon name={OPPORTUNITY[k].icon} size={12} /> {OPPORTUNITY[k].label}</span>)}
        </div>
        <h3 className="tile-title">{o.story.title}</h3>
        {o.story.summary[0] && <p className="opp-text">{o.story.summary[0]}</p>}
        <div className="opp-foot">
          {o.deadline ? (
            <span className="deadline"><Icon name="calendar" size={13} /> {o.deadline.text} · {daysLeft(o.deadline.at)}</span>
          ) : (
            <span className="meta-text">No deadline stated</span>
          )}
          <span className="grow" />
          <span className="meta-text">{o.story.sourceNames[0]} · {ago(o.story.lastUpdated)}</span>
        </div>
        {o.projects.length > 0 && <div className="why-line"><Icon name="radar" size={12} /> Matches {o.projects.join(', ')}</div>}
        <div className="opp-cat"><Kicker>{o.story.category}</Kicker></div>
      </div>
    </article>
  )
}
