import { useEffect, useState } from 'react'
import { ago, bw, type UniversalResults } from '../api'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'
import type { Go } from '../nav'
import { RumorStatusPill } from './RumorWatch'

/** Universal search: stories (BM25 over everything pulled), plus projects, categories and tracked rumors. */
export function Search({ go, initial }: { go: Go; initial: string }) {
  const [q, setQ] = useState(initial)
  const [res, setRes] = useState<UniversalResults | null>(null)
  const [busy, setBusy] = useState(false)
  const [watches, setWatches] = useState<string[]>([])
  useEffect(() => void bw().settings().then((x) => setWatches(x.watches)), [])
  const term = q.trim()
  const watching = watches.some((w) => w.toLowerCase() === term.toLowerCase())
  const toggleWatch = async () => {
    const st = await bw().settings()
    const next = watching ? st.watches.filter((w) => w.toLowerCase() !== term.toLowerCase()) : [...st.watches, term]
    await bw().saveSettings({ ...st, watches: next })
    setWatches(next)
  }
  const onOpen = (id: string) => go({ page: 'search', query: q, storyId: id })
  const run = async (text: string) => {
    if (!text.trim()) return setRes(null)
    setBusy(true)
    try {
      setRes(await bw().universalSearch(text))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(initial), [initial])
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    void run(q)
  }
  const total = res ? res.articles.length + res.projects.length + res.categories.length + res.rumors.length : 0

  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Universal search</div>
        <h1 className="page-title">Search</h1>
        <p className="masthead-sub">Every article pulled in the last two weeks, plus your projects, categories and tracked rumors.</p>
      </header>
      <form onSubmit={submit} className="searchbar">
        <Icon name="search" />
        <input autoFocus placeholder="Search everything Truehorn has pulled…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
        {term && <button type="button" className={'btn btn-quiet btn-sm' + (watching ? ' on' : '')} title="Get an alert when a new story mentions this" onClick={toggleWatch}><Icon name="bell" size={14} /> {watching ? 'Alerting' : 'Alert me'}</button>}
      </form>
      {term && <button className="link-btn" onClick={() => go({ page: 'ask', query: term })}><Icon name="ask" size={13} /> Ask your news about “{term}” instead</button>}
      {res && total === 0 && <div className="empty"><h3>No matches</h3><p>Try fewer or different words.</p></div>}

      {res && (res.projects.length > 0 || res.categories.length > 0) && (
        <div className="search-groups">
          {res.projects.length > 0 && (
            <div>
              <div className="section-label">Projects</div>
              <div className="chips">{res.projects.map((p) => <button key={p.id} className="chip" onClick={() => go({ page: 'radar' })}><Icon name="radar" size={13} /> {p.name}</button>)}</div>
            </div>
          )}
          {res.categories.length > 0 && (
            <div>
              <div className="section-label">Categories</div>
              <div className="chips">{res.categories.map((c) => <button key={c} className="chip" onClick={() => go({ page: 'categories', category: c })}><Icon name="categories" size={13} /> {c}</button>)}</div>
            </div>
          )}
        </div>
      )}

      {res && res.rumors.length > 0 && (
        <>
          <div className="section-label">Rumor Watch</div>
          <ul className="blist">{res.rumors.map((r) => <li key={r.id} onClick={() => go({ page: 'rumors' })}><RumorStatusPill status={r.status} /> {r.title} <span className="meta-text">· {ago(r.changedAt)}</span></li>)}</ul>
        </>
      )}

      {res && res.articles.length > 0 && <div className="section-label">{res.articles.length} article{res.articles.length === 1 ? '' : 's'}</div>}
      <div className="stack">
        {res?.articles.map((h) => (
          <div key={h.id} className="hit" onClick={() => h.storyId && onOpen(h.storyId)}>
            <SourceAvatar name={h.sourceName} size={28} />
            <div className="cov-main">
              <div className="cov-head">
                <b>{h.sourceName}</b>
                <span className="meta-text">{ago(h.publishedAt)}</span>
                {h.isOpinion && <span className="tag tag-opinion">Opinion</span>}
              </div>
              <div className="hit-title">{h.title}</div>
              <div className="snippet">
                {h.snippet.split(/(\[[^\]]*\])/).map((part, i) =>
                  part.startsWith('[') ? <mark key={i}>{part.slice(1, -1)}</mark> : <span key={i}>{part}</span>
                )}
              </div>
              <div className="cov-actions" onClick={(e) => e.stopPropagation()}>
                {h.storyId && <button className="btn btn-ghost btn-sm" onClick={() => onOpen(h.storyId!)}><Icon name="briefing" size={14} /> Open story</button>}
                <button className="btn btn-ghost btn-sm" onClick={() => bw().openExternal(h.url)}><Icon name="external" size={14} /> Original</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
