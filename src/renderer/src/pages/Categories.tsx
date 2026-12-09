import { useEffect, useState } from 'react'
import { bw, type CategoryPref, type Settings, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Empty, SectionHead } from '../components/Bits'
import { Icon } from '../components/Icon'
import { Tile } from './Home'

export function Categories({ go, category, version }: { go: Go; category?: string; version: number }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [stories, setStories] = useState<StoryCard[]>([])
  useEffect(() => {
    void bw().settings().then(setSettings)
    void bw().stories({ hideOpinion: true, category }).then(setStories)
  }, [category, version])
  if (!settings) return <div className="page" />

  if (category) {
    return (
      <div className="page wide">
        <button className="back" onClick={() => go({ page: 'categories' })}><Icon name="back" size={16} /> Categories</button>
        <header className="masthead"><h1 className="page-title">{category}</h1></header>
        {stories.length === 0 ? <Empty icon="categories" title={`No ${category} stories right now`}>Add a source with this category on the Sources page to fill it.</Empty> : (
          <div className="grid-4">{stories.map((s) => <Tile key={s.id} s={s} onOpen={(x) => go({ page: 'categories', category, storyId: x.id })} />)}</div>
        )}
      </div>
    )
  }

  const update = async (cats: CategoryPref[]) => {
    const next = await bw().saveSettings({ ...settings, categories: cats })
    setSettings(next)
  }
  const move = (i: number, d: number) => {
    const c = [...settings.categories]
    const j = i + d
    if (j < 0 || j >= c.length) return
    ;[c[i], c[j]] = [c[j], c[i]]
    void update(c)
  }
  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Categories</h1>
        <p className="masthead-sub">Follow categories to give them their own section on Home. Hide ones you never want. Use the arrows to set the order. A story's category comes from its sources (set on the <a onClick={() => go({ page: 'sources' })}>Sources</a> page).</p>
      </header>
      <SectionHead title="All categories" note={`${settings.categories.filter((c) => c.followed).length} followed`} />
      <div className="panel flush">
        {settings.categories.map((c, i) => (
          <div key={c.name} className={'cat-row' + (c.hidden ? ' dim' : '')}>
            <button className="cat-name" onClick={() => go({ page: 'categories', category: c.name })}>{c.name}</button>
            <span className="grow" />
            <button className={'btn btn-quiet btn-sm' + (c.followed ? ' on' : '')} onClick={() => update(settings.categories.map((x) => (x.name === c.name ? { ...x, followed: !x.followed } : x)))}>{c.followed ? 'Following' : 'Follow'}</button>
            <button className="btn btn-quiet btn-sm" onClick={() => update(settings.categories.map((x) => (x.name === c.name ? { ...x, hidden: !x.hidden } : x)))}>{c.hidden ? 'Show' : 'Hide'}</button>
            <button className="icon-btn sm" title="Move up" onClick={() => move(i, -1)}><Icon name="up" size={14} /></button>
            <button className="icon-btn sm" title="Move down" onClick={() => move(i, 1)}><Icon name="down" size={14} /></button>
          </div>
        ))}
      </div>
      <p className="meta-text">Special layouts per category (sports scores and standings, game releases, product announcements) are planned.</p>
    </div>
  )
}
