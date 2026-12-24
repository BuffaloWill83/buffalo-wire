import { useEffect, useState } from 'react'
import { ago, bw, HOME_SECTIONS, todayLabel, type CatchUp, type FollowedRow, type HomeData, type HomeSection, type Settings, type StoryCard, type WeatherData, type LiveGames } from '../api'
import type { Go } from '../nav'
import { StoryBadge } from '../components/Badge'
import { AvatarStack, CoverageBar, Empty, Kicker, LiveTag, SectionHead, Skeleton, StoryImage, StoryMeta, WhyLine } from '../components/Bits'
import { Icon } from '../components/Icon'
import { MyTeams } from '../components/MyTeams'
import { LiveGameCards } from '../components/LiveGames'

type Tab = 'foryou' | 'local' | 'us' | 'world' | 'following'

/** Home: the lead story, then the sections the person chose, in their order. */
export function Home({ data, go, refreshing, lastRefresh, weather, live }: { data: HomeData | null; go: Go; refreshing: boolean; lastRefresh: number | null; weather?: WeatherData | null; live?: LiveGames }) {
  const open = (s: StoryCard) => go({ page: 'home', storyId: s.id })
  const [settings, setSettings] = useState<Settings | null>(null)
  const [today, setToday] = useState<CatchUp | null>(null)
  const [follows, setFollows] = useState<FollowedRow[]>([])
  const [tab, setTab] = useState<Tab>((localStorage.getItem('bw.homeTab') as Tab) || 'foryou')
  const version = data?.totals.stories ?? 0
  useEffect(() => {
    void bw().settings().then(setSettings)
    void bw().today().then(setToday, () => setToday(null))
    void bw().followed().then(setFollows, () => setFollows([]))
  }, [version, lastRefresh])
  const pick = (t: Tab) => (setTab(t), localStorage.setItem('bw.homeTab', t))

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
  // Each story appears once per screen, in the first section that wants it.
  const seen = new Set<string>([lead.id])
  const once = <T extends { id: string }>(xs: T[], n: number): T[] => {
    const out: T[] = []
    for (const x of xs) {
      if (out.length >= n) break
      if (seen.has(x.id)) continue
      seen.add(x.id)
      out.push(x)
    }
    return out
  }
  const order = sectionOrder(settings)
  const hidden = new Set(settings?.home.hidden ?? [])
  const cover = !!lead.imageUrl

  const render = (id: HomeSection) => {
    switch (id) {
      case 'myteams':
        return null // shown above the lead story
      case 'today': {
        const fresh = today?.newStories.length ? today.newStories : data.briefing
        const bullets = once(fresh, 5)
        return <TodayCard key={id} name={settings?.yourName ?? ''} items={bullets} catchUp={today} weather={weather ?? null} onOpen={open} onWeather={() => go({ page: 'weather' })} />
      }
      case 'tabs': {
        const lists: Record<Tab, StoryCard[]> = {
          foryou: data.forYou,
          local: (data.places ?? []).flatMap((p) => p.stories),
          us: data.us ?? [],
          world: data.world ?? [],
          following: follows.map((f) => f.current).filter((s): s is StoryCard => !!s)
        }
        const items = once(lists[tab], tab === 'us' || tab === 'world' ? 9 : 6)
        const label: Record<Tab, string> = { foryou: 'For you', local: 'Local', us: 'U.S.', world: 'World', following: 'Following' }
        const empty: Record<Tab, string> = {
          foryou: 'Nothing matches your interests or projects yet. Like stories or add interests and this fills in.',
          local: 'No local stories right now. Add areas on the Local page.',
          us: 'No national stories right now. Refresh to pull the latest.',
          world: 'No world stories right now. Refresh to pull the latest.',
          following: 'You are not following any stories. Press Follow on a story to track it here.'
        }
        return (
          <section key={id} className="home-tabs">
            <div className="tab-row" role="tablist">
              {(Object.keys(label) as Tab[]).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} className={'tab-btn' + (tab === t ? ' on' : '')} onClick={() => pick(t)}>
                  {label[t]} <span className="tab-count">{lists[t].length}</span>
                </button>
              ))}
              <span className="grow" />
              {tab !== 'foryou' && <button className="link-btn" onClick={() => go({ page: tab })}>Open {label[tab]} <Icon name="chevronRight" size={13} /></button>}
            </div>
            {items.length === 0 ? <p className="muted small-text tab-empty">{lists[tab].length ? 'Every story here is already shown above.' : empty[tab]}</p> : (
              <div className="grid-3 fill">
                {items.map((s) => <Tile key={s.id} s={s} onOpen={open} why />)}
              </div>
            )}
          </section>
        )
      }
      case 'developing': {
        const developing = once(data.developing, 4)
        if (!developing.length) return null
        return (
          <section key={id} className="strip">
            <div className="strip-label"><span className="pulse" /> Developing</div>
            <div className="strip-items">
              {developing.map((s) => (
                <button key={s.id} className="strip-item with-thumb" onClick={() => open(s)}>
                  <StoryImage story={s} ratio="1 / 1" className="strip-thumb" optional />
                  <span className="strip-text">
                    <span className="strip-meta">{s.category} · {ago(s.lastUpdated)}</span>
                    <span className="strip-title">{s.title}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )
      }
      case 'briefing': {
        const briefing = once(data.briefing, 5)
        return (
          <div key={id} className="split">
            <section>
              <SectionHead title="Your briefing" icon="briefing" action={<button className="link-btn" onClick={() => go({ page: 'briefing' })}>Open briefing <Icon name="chevronRight" size={13} /></button>} />
              <ol className="brief-list">
                {briefing.map((s, i) => (
                  <li key={s.id} onClick={() => open(s)}>
                    <span className="brief-n">{i + 1}</span>
                    <div className="brief-main">
                      <div className="brief-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} />{s.matched.map((m) => <span key={m} className="tag tag-interest">{m}</span>)}</div>
                      <div className="brief-title">{s.title}</div>
                      {s.whyItMatters && <div className="brief-why"><b>Why it matters:</b> {s.whyItMatters}</div>}
                      <StoryMeta s={s} />
                      <WhyLine s={s} />
                    </div>
                    <StoryImage story={s} ratio="4 / 3" className="brief-thumb" optional />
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
            </section>
          </div>
        )
      }
      case 'blindspot': {
        const spots = once(data.blindspot, 3)
        if (!spots.length) return null
        return (
          <section key={id}>
            <SectionHead title="Blindspot" icon="compare" note="Stories only one kind of outlet is covering" action={<button className="link-btn" onClick={() => go({ page: 'discover' })}>More in Discover <Icon name="chevronRight" size={13} /></button>} />
            <div className="grid-3 fill">
              {spots.map((s) => (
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
        )
      }
      case 'topics': {
        const cats = data.categories.filter((c) => c.name !== 'Across categories').map((c) => ({ ...c, stories: once(c.stories, 3) })).filter((c) => c.stories.length > 0).slice(0, 3)
        if (!cats.length) return null
        return (
          <section key={id}>
            <SectionHead title="Your topics" icon="categories" action={<button className="link-btn" onClick={() => go({ page: 'categories' })}>All categories <Icon name="chevronRight" size={13} /></button>} />
            <div className="grid-3 columns-ruled topic-cols">
              {cats.map((c) => (
                <div key={c.name} className="topic-col">
                  <button className="topic-name" onClick={() => go({ page: 'categories', category: c.name })}>{c.name} <Icon name="chevronRight" size={12} /></button>
                  {c.stories.map((s, i) => i === 0
                    ? <Tile key={s.id} s={s} onOpen={open} />
                    : <button key={s.id} className="topic-item" onClick={() => open(s)}><span>{s.title}</span><CoverageBar s={s} /></button>)}
                </div>
              ))}
            </div>
          </section>
        )
      }
    }
  }

  return (
    <div className="page wide">
      {data.demo && (
        <div className="demo-strip" title="These are made-up sample stories to show the design. They are illustrative, not real news, and the photos are sample images, not from these stories.">
          <Icon name="alert" size={12} /> Demo mode · illustrative sample stories and stock photos, not real news
        </div>
      )}
      <Masthead data={data} lastRefresh={lastRefresh} />
      {live && <LiveGameCards data={live} go={go} />}
      {!hidden.has('myteams') && <MyTeams go={go} version={version} playing={live?.games.filter((g) => g.phase === 'live').map((g) => g.key)} />}

      {/* Lead story */}
      <article className={'lead' + (cover ? ' cover' : ' no-photo')} onClick={() => open(lead)}>
        {cover && <StoryImage story={lead} ratio="21 / 9" className="lead-image" />}
        <div className="lead-body">
          <div className="lead-kickers">
            <Kicker>{lead.category}</Kicker>
            <LiveTag s={lead} />
          </div>
          <h2 className="lead-headline">{lead.title}</h2>
          <ul className="lead-points">
            {lead.summary.slice(0, cover ? 2 : 3).map((x, i) => <li key={i}>{x}</li>)}
          </ul>
          {lead.whyItMatters && <p className="lead-why"><b>Why it matters:</b> {lead.whyItMatters}</p>}
          <div className="lead-evidence">
            <StoryBadge s={lead} />
            <CoverageBar s={lead} wide />
            {lead.officialSources > 0 && <span className="meta-text">{lead.officialSources} official</span>}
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

      {order.filter((id) => !hidden.has(id)).map(render)}

      <div className="home-foot">
        <button className="link-btn" onClick={() => go({ page: 'settings' })}><Icon name="pencil" size={12} /> Customize Home</button>
      </div>
    </div>
  )
}

/** The saved order, with any section added in a later version appended. */
export function sectionOrder(s: Settings | null): HomeSection[] {
  const saved = (s?.home.order ?? []).filter((x) => HOME_SECTIONS.includes(x))
  // Sections added in an update go in at their default spot, not at the bottom.
  const out = [...saved]
  HOME_SECTIONS.forEach((x, i) => !out.includes(x) && out.splice(Math.min(i, out.length), 0, x))
  return out
}

function greeting(name: string): string {
  const h = new Date().getHours()
  const part = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  return name.trim() ? `${part}, ${name.trim()}` : part
}

function weatherLine(w: WeatherData | null): string | null {
  const p = w?.forecast?.periods[0]
  if (!w || !p) return null
  const kind = /snow|flurr/i.test(p.short) ? 'snow' : /rain|shower|storm|drizzle/i.test(p.short) ? 'rain' : 'precipitation'
  const rain = p.precip != null && p.precip >= 20 ? ` · ${p.precip}% chance of ${kind}` : ''
  return `${p.name}: ${p.temperature}°${p.unit}, ${p.short.toLowerCase()}${rain}`
}

/** "Today": a greeting, what changed since the last visit, and one line of weather. */
function TodayCard({ name, items, catchUp, weather, onOpen, onWeather }: { name: string; items: StoryCard[]; catchUp: CatchUp | null; weather: WeatherData | null; onOpen: (s: StoryCard) => void; onWeather: () => void }) {
  const since = catchUp?.since ?? Date.now() - 12 * 3600_000
  const hrs = Math.max(1, Math.round((Date.now() - since) / 3600_000))
  const bits = catchUp ? [
    catchUp.newCount ? `${catchUp.newCount} new ${catchUp.newCount === 1 ? 'story' : 'stories'}` : null,
    catchUp.newlyVerified ? `${catchUp.newlyVerified} newly confirmed` : null,
    catchUp.radarCount ? `${catchUp.radarCount} for your projects` : null
  ].filter(Boolean) : []
  const wl = weatherLine(weather)
  const alerts = weather?.alerts.length ?? 0
  return (
    <section className="today">
      <div className="today-head">
        <h2 className="today-hello">{greeting(name)}</h2>
        <span className="meta-text">{bits.length ? `Since you last looked (${hrs < 24 ? hrs + 'h' : Math.round(hrs / 24) + 'd'} ago): ${bits.join(' · ')}` : 'Here is what matters right now'}</span>
      </div>
      <ul className="today-list">
        {items.map((s) => (
          <li key={s.id} onClick={() => onOpen(s)}>
            <span className="today-cat">{s.category}</span>
            <span className="today-story">{s.title}</span>
            <CoverageBar s={s} />
          </li>
        ))}
        {catchUp?.rumorChanges.slice(0, 1).map((r) => (
          <li key={r.title} className="today-rumor"><span className="today-cat">Rumor Watch</span><span className="today-story">{r.title}</span><span className="meta-text">now {r.status.replace('-', ' ')}</span></li>
        ))}
      </ul>
      {(wl || alerts > 0) && (
        <button className={'today-weather' + (alerts ? ' has-alert' : '')} onClick={onWeather}>
          <Icon name={alerts ? 'alert' : 'sun'} size={14} />
          {alerts > 0 && <b>{weather!.alerts[0].event}{alerts > 1 ? ` +${alerts - 1} more` : ''} · </b>}
          <span>{wl ?? 'See the forecast'}</span>
          <Icon name="chevronRight" size={12} />
        </button>
      )}
    </section>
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
            <span><b>{t.corroborated}</b> covered by several outlets</span>
            {t.conflicting > 0 && <span><b className="c-bad">{t.conflicting}</b> with disputed details</span>}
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

/** A story card. Without a photo it becomes a compact text card with a summary line. */
export function Tile({ s, onOpen, why, plate }: { s: StoryCard; onOpen: (s: StoryCard) => void; why?: boolean; /** Picture to use when the story has no photo. */ plate?: React.ReactNode }) {
  const photo = !!s.imageUrl || !!plate
  return (
    <article className={'tile' + (photo ? '' : ' text-tile')} onClick={() => onOpen(s)} title={s.reasons?.length ? 'Why you see this: ' + s.reasons.join('; ') : undefined}>
      {s.imageUrl ? <StoryImage story={s} ratio="16 / 10" /> : plate ? <div className="story-image" style={{ aspectRatio: '16 / 10' }}>{plate}</div> : null}
      <div className="tile-body">
        <div className="tile-kick"><Kicker>{s.category}</Kicker><LiveTag s={s} /></div>
        <h3 className="tile-title">{s.title}</h3>
        {!photo && s.summary[0] && <p className="tile-sum">{s.summary[0]}</p>}
        <StoryMeta s={s} compact />
        {why && <WhyLine s={s} max={1} />}
      </div>
    </article>
  )
}
