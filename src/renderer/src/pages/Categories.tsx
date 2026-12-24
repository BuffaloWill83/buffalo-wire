import { useEffect, useState } from 'react'
import { bw, type CategoryPref, type CustomCategory, type Settings, type StoryCard } from '../api'
import type { Go } from '../nav'
import { useLayout } from '../layout'
import { Empty, SectionHead } from '../components/Bits'
import { Icon } from '../components/Icon'
import { Tile } from './Home'

export function Categories({ go, category, version }: { go: Go; category?: string; version: number }) {
  const { sportsOn } = useLayout()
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

  const saveCustom = async (custom: CustomCategory[]) => setSettings(await bw().saveSettings({ ...settings, customCategories: custom }))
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
      <SectionHead title="Category centers" note="Special layouts" />
      <div className="center-links">
        {([['tech', 'Technology', 'tech', 'Announcements, research, tools'], ['sports', 'Sports', 'sports', 'Scores, schedules, standings'], ['gaming', 'Gaming', 'gaming', 'Releases, reviews, dev news'], ['printing', '3D Printing', 'printer', 'Printers, firmware, materials']] as const).filter(([id]) => sportsOn || id !== 'sports').map(([id, name, icon, sub]) => (
          <button key={id} className="center-link" onClick={() => go({ page: 'center', center: id })}>
            <Icon name={icon} size={20} /><span><b>{name}</b><span className="meta-text">{sub}</span></span>
          </button>
        ))}
      </div>
      <SectionHead title="Your categories" note="Built from keywords, across all sources" />
      <CustomCats list={settings.customCategories} onSave={saveCustom} go={go} />
      <SectionHead title="All categories" note={`${settings.categories.filter((c) => c.followed).length} followed`} />
      <div className="panel flush">
        {settings.categories.map((c, i) => !sportsOn && /^(Fight )?Sports$/.test(c.name) ? null : (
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
    </div>
  )
}

function CustomCats({ list, onSave, go }: { list: CustomCategory[]; onSave: (l: CustomCategory[]) => void; go: Go }) {
  const [name, setName] = useState('')
  const [kw, setKw] = useState('')
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const keywords = kw.split(',').map((k) => k.trim()).filter(Boolean)
    if (!name.trim() || !keywords.length) return
    onSave([...list.filter((c) => c.name !== name.trim()), { name: name.trim(), keywords }])
    setName('')
    setKw('')
  }
  return (
    <div className="panel">
      {list.length === 0 && <p className="muted small-text">Make a category out of any topic, for example “Wabash Valley” with keywords Terre Haute, Vigo County, Wabash.</p>}
      {list.map((c) => (
        <div key={c.name} className="cat-row">
          <button className="cat-name" onClick={() => go({ page: 'categories', category: c.name })}>{c.name}</button>
          <span className="meta-text ellipsis">{c.keywords.join(', ')}</span>
          <span className="grow" />
          <button className="icon-btn danger" title="Remove" onClick={() => onSave(list.filter((x) => x.name !== c.name))}><Icon name="trash" size={14} /></button>
        </div>
      ))}
      <form className="inline-form" onSubmit={add}>
        <input placeholder="Category name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="grow" placeholder="Keywords, comma-separated" value={kw} onChange={(e) => setKw(e.target.value)} />
        <button className="btn btn-quiet btn-sm"><Icon name="plus" size={14} /> Add</button>
      </form>
    </div>
  )
}
