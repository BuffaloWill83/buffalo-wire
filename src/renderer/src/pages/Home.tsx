import { ago, todayLabel, type HomeData, type StoryCard, type WeatherData } from '../api'
import { WeatherAlerts } from '../components/Weather'
import type { Go } from '../nav'
import { Badge, StoryBadge } from '../components/Badge'
import { AvatarStack, Empty, Kicker, LiveTag, SectionHead, Skeleton, StoryImage, StoryMeta, WhyLine } from '../components/Bits'
import { Icon } from '../components/Icon'
import { OPPORTUNITY } from '../labels'
import { RumorStatusPill } from './RumorWatch'

export function Home({ data, go, refreshing, lastRefresh, weather }: { data: HomeData | null; go: Go; refreshing: boolean; lastRefresh: number | null; weather?: WeatherData | null }) {
  const open = (s: StoryCard) => go({ page: 'home', storyId: s.id })
  if (!data || (refreshing && !data.lead))
    return (
      <div className="page wide">
        <Masthead data={data} lastRefresh={lastRefresh} />
        <Skeleton hero lines={3} />
        <div className="grid-3" style={{ marginTop: 24 }}><Skeleton /><Skeleton /><Skeleton /></div>
      </div>
    )
  if (!data.lead)
    return (
      <div className="page wide">
        <Masthead data={data} lastRefresh={lastRefresh} />
        <Empty icon="home" title="No stories yet">Press “Refresh now” to pull your first batch of news. It takes a minute or two.</Empty>
      </div>
    )

  const lead = data.lead
  return (
    <div className="page wide">
      {data.demo && (
        <div className="demo-banner">
          <Icon name="alert" size={14} /> Demo mode: these are made-up sample stories to show the design. They are illustrative, not real news, and the photos are sample images, not from these stories.
        </div>
      )}
      <Masthead data={data} lastRefresh={lastRefresh} />
      <WeatherAlerts w={weather ?? null} compact />

      {/* Lead story */}
      <article className="lead" onClick={() => open(lead)}>
        <StoryImage story={lead} ratio="16 / 10" className="lead-image" />
        <div className="lead-body">
          <div className="lead-kickers">
            <Kicker>{lead.category}</Kicker>
            <LiveTag s={lead} />
          </div>
          <h2 className="lead-headline">{lead.title}</h2>
          <ul className="lead-points">
            {lead.summary.slice(0, 3).map((x, i) => <li key={i}>{x}</li>)}
          </ul>
          <div className="lead-evidence">
            <StoryBadge s={lead} />
            <span className="meta-text">
              {lead.independentOutlets} independent {lead.independentOutlets === 1 ? 'outlet' : 'outlets'}
              {lead.officialSources > 0 && ` · ${lead.officialSources} official`}
            </span>
            <FactTally s={lead} />
          </div>
          <div className="lead-foot">
            <AvatarStack names={lead.sourceNames} />
            <span className="meta-text">{[...new Set(lead.sourceNames)].slice(0, 3).join(', ')}</span>
            <span className="grow" />
            <span className="meta-text">Updated {ago(lead.lastUpdated)}</span>
          </div>
        </div>
      </article>

      {/* Developing */}
      {data.developing.length > 0 && (
        <section className="strip">
          <div className="strip-label"><span className="pulse" /> Developing</div>
          <div className="strip-items">
            {data.developing.slice(0, 4).map((s) => (
              <button key={s.id} className="strip-item" onClick={() => open(s)}>
                <span className="strip-meta">{s.category} · {ago(s.lastUpdated)}</span>
                <span className="strip-title">{s.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Briefing + trending */}
      <div className="split">
        <section>
          <SectionHead title="Your briefing" icon="briefing" action={<button className="link-btn" onClick={() => go({ page: 'briefing' })}>Open briefing <Icon name="chevronRight" size={13} /></button>} />
          <ol className="brief-list">
            {data.briefing.slice(0, 5).map((s, i) => (
              <li key={s.id} onClick={() => open(s)}>
                <span className="brief-n">{i + 1}</span>
                <div className="brief-main">
                  <div className="brief-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} />{s.matched.map((m) => <span key={m} className="tag tag-interest">{m}</span>)}</div>
                  <div className="brief-title">{s.title}</div>
                  <StoryMeta s={s} />
                  <WhyLine s={s} />
                </div>
                <StoryImage story={s} ratio="4 / 3" className="brief-thumb" />
              </li>
            ))}
          </ol>
        </section>
        <section>
          <SectionHead title="Trending topics" icon="trend" />
          {data.trending.length === 0 ? (
            <p className="muted small-text">Rising topics appear once several outlets start covering the same names or subjects.</p>
          ) : (
            <ol className="trend-list">
              {data.trending.slice(0, 8).map((t, i) => (
                <li key={t.term} onClick={() => go({ page: 'search', query: t.term })}>
                  <span className="trend-n">{i + 1}</span>
                  <span className="trend-term">{t.term}</span>
                  <span className="meta-text">{t.stories} {t.stories === 1 ? 'story' : 'stories'} · {t.outlets} outlets</span>
                </li>
              ))}
            </ol>
          )}
          <SectionHead title="Recently verified" icon="check" />
          <ul className="verified-list">
            {data.verified.slice(0, 5).map((s) => (
              <li key={s.id} onClick={() => open(s)}>
                <Icon name="check" size={13} />
                <span>{s.title}</span>
                <span className="meta-text">{s.independentOutlets} outlets</span>
              </li>
            ))}
            {data.verified.length === 0 && <li className="muted">Nothing corroborated yet.</li>}
          </ul>
        </section>
      </div>

      {/* Project Radar */}
      {data.radar.length > 0 && (
        <section>
          <SectionHead title="For your projects" icon="radar" note="Project Radar matches" action={<button className="link-btn" onClick={() => go({ page: 'radar' })}>Project Radar <Icon name="chevronRight" size={13} /></button>} />
          <div className="grid-4">
            {data.radar.slice(0, 4).map((h) => (
              <button key={h.project.id + h.story.id} className="radar-card" onClick={() => open(h.story)}>
                <span className="radar-project"><Icon name="radar" size={12} /> {h.project.name}</span>
                <span className="radar-title">{h.story.title}</span>
                <span className="meta-text">Why: mentions {h.matchedKeywords.map((k) => `“${k}”`).join(', ')}</span>
                <span className="radar-foot"><StoryBadge s={h.story} /> <span className="meta-text">{ago(h.story.lastUpdated)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Rumor Watch + Opportunities */}
      {(data.rumors.length > 0 || data.opportunities.length > 0) && (
        <div className="split even">
          <section>
            <SectionHead title="Rumor Watch" icon="rumor" action={<button className="link-btn" onClick={() => go({ page: 'rumors' })}>All rumors <Icon name="chevronRight" size={13} /></button>} />
            {data.rumors.length === 0 ? <p className="muted small-text">No rumors being tracked.</p> : (
              <ul className="rumor-mini">
                {data.rumors.map((r) => (
                  <li key={r.id} onClick={() => go({ page: 'rumors' })}>
                    <RumorStatusPill status={r.status} />
                    <span className="rm-title">{r.title}</span>
                    <span className="meta-text">{r.reason} · {ago(r.changedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <SectionHead title="Opportunities" icon="opportunities" action={<button className="link-btn" onClick={() => go({ page: 'opportunities' })}>All opportunities <Icon name="chevronRight" size={13} /></button>} />
            {data.opportunities.length === 0 ? <p className="muted small-text">None spotted right now.</p> : (
              <ul className="rumor-mini">
                {data.opportunities.map((o) => (
                  <li key={o.story.id} onClick={() => open(o.story)}>
                    <span className="opp-kind"><Icon name={OPPORTUNITY[o.kinds[0]].icon} size={12} /> {OPPORTUNITY[o.kinds[0]].label}</span>
                    <span className="rm-title">{o.story.title}</span>
                    <span className="meta-text">{o.deadline ? `Deadline ${o.deadline.text}` : 'No deadline stated'}{o.projects.length ? ` · matches ${o.projects.join(', ')}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Category sections */}
      {data.categories.map((c) => (
        <section key={c.name}>
          <SectionHead title={c.name} action={c.name === 'Across categories' ? <button className="link-btn" onClick={() => go({ page: 'categories' })}>Categories <Icon name="chevronRight" size={13} /></button> : <button className="link-btn" onClick={() => go({ page: 'categories', category: c.name })}>More {c.name} <Icon name="chevronRight" size={13} /></button>} />
          <div className="grid-4">
            {c.stories.map((s) => <Tile key={s.id} s={s} onOpen={open} />)}
          </div>
        </section>
      ))}

      {/* Releases / Reviews / In development */}
      {(data.releases.length > 0 || data.reviews.length > 0 || data.development.length > 0) && (
        <section>
          <SectionHead title="Releases, reviews and development" icon="discover" />
          <div className="grid-3 columns-ruled">
            <MiniList title="Releases" items={data.releases} onOpen={open} empty="No launches spotted." />
            <MiniList title="Reviews" items={data.reviews} onOpen={open} empty="No reviews spotted." note="Reviews are opinion by nature" />
            <MiniList title="In development" items={data.development} onOpen={open} empty="Nothing in progress spotted." />
          </div>
        </section>
      )}

      {/* Discoveries */}
      {data.discoveries.length > 0 && (
        <section>
          <SectionHead title="Relevant discoveries" icon="discover" note="From specialist and smaller sources" action={<button className="link-btn" onClick={() => go({ page: 'discover' })}>Discover <Icon name="chevronRight" size={13} /></button>} />
          <div className="grid-3">
            {data.discoveries.slice(0, 3).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}
          </div>
        </section>
      )}
    </div>
  )
}

function Masthead({ data, lastRefresh }: { data: HomeData | null; lastRefresh: number | null }) {
  const t = data?.totals
  return (
    <header className="masthead">
      <div className="eyebrow">{todayLabel()}</div>
      <div className="masthead-row">
        <h1 className="page-title">Home</h1>
        {t && (
          <div className="totals">
            <span><b>{t.stories}</b> stories</span>
            <span><b className="c-ok">{t.corroborated}</b> corroborated</span>
            <span><b className="c-bad">{t.conflicting}</b> conflicting</span>
            <span><b>{t.outlets}</b> outlets</span>
            <span className="meta-text">updated {ago(lastRefresh)}</span>
          </div>
        )}
      </div>
    </header>
  )
}

export function FactTally({ s }: { s: StoryCard }) {
  const ok = s.facts.filter((f) => f.status === 'corroborated').length
  const bad = s.facts.filter((f) => f.status === 'conflicting').length
  if (!ok && !bad) return null
  return (
    <span className="fact-tally">
      {ok > 0 && <span className="c-ok">{ok} verified</span>}
      {bad > 0 && <span className="c-bad">{bad} disputed</span>}
    </span>
  )
}

export function Tile({ s, onOpen }: { s: StoryCard; onOpen: (s: StoryCard) => void }) {
  return (
    <article className="tile" onClick={() => onOpen(s)} title={s.reasons?.length ? 'Why you see this: ' + s.reasons.join('; ') : undefined}>
      <StoryImage story={s} ratio="16 / 10" />
      <div className="tile-body">
        <div className="tile-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} /></div>
        <h3 className="tile-title">{s.title}</h3>
        <StoryMeta s={s} compact />
      </div>
    </article>
  )
}

function MiniList({ title, items, onOpen, empty, note }: { title: string; items: StoryCard[]; onOpen: (s: StoryCard) => void; empty: string; note?: string }) {
  return (
    <div className="mini">
      <div className="mini-title">{title}{note && <span className="meta-text"> · {note}</span>}</div>
      {items.length === 0 ? (
        <p className="muted small-text">{empty}</p>
      ) : (
        <ul>
          {items.slice(0, 4).map((s) => (
            <li key={s.id} onClick={() => onOpen(s)}>
              <span className="mini-item">{s.title}</span>
              <span className="meta-text">{s.sourceNames[0]} · {ago(s.lastUpdated)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
