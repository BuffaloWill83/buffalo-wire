import { useEffect, useState } from 'react'
import { ago, bw, type FollowedRow, type HomeData, type Place, type Settings, type StoryCard } from '../api'
import type { Go } from '../nav'
import { useLayout } from '../layout'
import { CoverageBar, Empty, Kicker, LiveTag, SectionHead } from '../components/Bits'
import { Icon } from '../components/Icon'

const SEEN_KEY = 'bw.followingSeen'

/** Everything you follow in one place: stories, places, topics and projects, with what is new since you last looked. */
export function Following({ go, data, version }: { go: Go; data: HomeData | null; version: number }) {
  const { sportsOn } = useLayout()
  const [rows, setRows] = useState<FollowedRow[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [local, setLocal] = useState<{ place: Place; stories: StoryCard[] }[]>([])
  const [topics, setTopics] = useState<Record<string, number>>({})
  // The time of the previous visit decides what counts as "new"; this visit then marks everything seen.
  const [seenAt] = useState(() => Number(localStorage.getItem(SEEN_KEY) ?? 0))
  useEffect(() => () => localStorage.setItem(SEEN_KEY, String(Date.now())), [])
  const load = () => {
    void bw().followed().then(setRows)
    void bw().settings().then(setSettings)
    void bw().local().then(setLocal, () => setLocal([]))
    void bw().stories({}).then((all) => {
      const counts: Record<string, number> = {}
      for (const s of all) if (s.firstSeen > seenAt) counts[s.category] = (counts[s.category] ?? 0) + 1
      setTopics(counts)
    })
  }
  useEffect(load, [version])
  const open = (id: string) => go({ page: 'following', storyId: id })
  const followedCats = settings?.categories.filter((c) => c.followed && (sportsOn || !/^(Fight )?Sports$/.test(c.name))) ?? []
  // One row per story, naming every project it matches.
  const byStory = new Map<string, { story: StoryCard; names: string[]; keywords: string[] }>()
  for (const h of data?.radar ?? []) {
    const r = byStory.get(h.story.id) ?? { story: h.story, names: [], keywords: [] }
    r.names.push(h.project.name)
    r.keywords.push(...h.matchedKeywords.filter((k) => !r.keywords.includes(k)))
    byStory.set(h.story.id, r)
  }
  const projects = [...byStory.values()]
  const projectNames = projects.flatMap((p) => p.names)
  const isNew = (r: FollowedRow) => !!r.lastNews && r.lastNews > seenAt
  const sorted = [...(rows ?? [])].sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || (b.lastNews ?? b.followedAt) - (a.lastNews ?? a.followedAt))

  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Following</div>
        <h1 className="page-title">What you follow</h1>
        <p className="masthead-sub">{seenAt ? `“New” means since you last opened this page, ${ago(seenAt)}.` : 'Follow stories, places and topics and their news collects here.'}</p>
      </header>

      <SectionHead title="Stories" icon="bell" note="Alerts when new details are confirmed" />
      {rows && rows.length === 0 ? (
        <p className="muted small-text">You are not following any stories yet. Press Follow on any story.</p>
      ) : (
        <ul className="list-rows follow-rows">
          {sorted.map((f) => (
            <li key={f.storyId} className={isNew(f) ? 'is-new' : ''} onClick={() => f.current && open(f.current.id)}>
              <div className="lr-main">
                <div className="lr-title">{isNew(f) && <span className="new-dot">New</span>}{f.current?.title ?? f.title}</div>
                <div className="story-meta">
                  {f.current && <CoverageBar s={f.current} />}
                  <span className="meta-text">{f.knownFacts.length} confirmed {f.knownFacts.length === 1 ? 'detail' : 'details'}{f.lastNews ? ` · last update ${ago(f.lastNews)}` : ''} · followed {ago(f.followedAt)}{!f.live ? ' · no longer in the feed' : ''}</span>
                </div>
              </div>
              <button className="btn btn-quiet btn-sm" onClick={async (e) => (e.stopPropagation(), await bw().follow(f.storyId, false), load())}>Unfollow</button>
            </li>
          ))}
        </ul>
      )}

      <div className="split even">
        <section>
          <SectionHead title="Places" icon="pin" action={<button className="link-btn" onClick={() => go({ page: 'local' })}>Local <Icon name="chevronRight" size={13} /></button>} />
          {local.length === 0 ? <p className="muted small-text">Add places under Settings → My Places.</p> : (
            <ul className="follow-chips">
              {local.map(({ place, stories }) => {
                const n = stories.filter((s) => s.firstSeen > seenAt).length
                return (
                  <li key={place.id} onClick={() => go({ page: 'local' })}>
                    <Icon name="pin" size={13} /> <span>{place.name.split(',')[0]}</span>
                    <span className="meta-text">{stories.length} {stories.length === 1 ? 'story' : 'stories'}</span>
                    {n > 0 && <span className="nav-count">{n} new</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <section>
          <SectionHead title="Topics" icon="categories" action={<button className="link-btn" onClick={() => go({ page: 'settings' })}>Choose <Icon name="chevronRight" size={13} /></button>} />
          {followedCats.length === 0 ? <p className="muted small-text">Follow categories under Settings → Categories.</p> : (
            <ul className="follow-chips">
              {followedCats.map((c) => (
                <li key={c.name} onClick={() => go({ page: 'categories', category: c.name })}>
                  <Kicker>{c.name}</Kicker>
                  {topics[c.name] ? <span className="nav-count">{topics[c.name]} new</span> : <span className="meta-text">nothing new</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section>
        <SectionHead title="Projects" icon="radar" action={<button className="link-btn" onClick={() => go({ page: 'radar' })}>Project Radar <Icon name="chevronRight" size={13} /></button>} />
        {projectNames.length === 0 ? <p className="muted small-text">No Project Radar matches right now. Add keywords to your projects to get matches.</p> : (
          <ul className="list-rows">
            {projects.slice(0, 8).map((h) => (
              <li key={h.story.id} onClick={() => open(h.story.id)}>
                <div className="lr-main">
                  <div className="lr-title">{h.story.title}</div>
                  <div className="story-meta">{h.names.map((n) => <span key={n} className="tag">{n}</span>)}<LiveTag s={h.story} /><CoverageBar s={h.story} /><span className="meta-text">mentions {h.keywords.map((k) => `“${k}”`).join(', ')} · {ago(h.story.lastUpdated)}</span></div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {rows === null && <Empty icon="bell" title="Loading" />}
    </div>
  )
}
