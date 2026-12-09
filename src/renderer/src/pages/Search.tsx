import { useEffect, useState } from 'react'
import { ago, bw, type SearchHit } from '../api'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'
import type { Go } from '../nav'

export function Search({ go, initial }: { go: Go; initial: string }) {
  const onOpen = (id: string) => go({ page: 'search', query: q, storyId: id })
  const [q, setQ] = useState(initial)
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  useEffect(() => {
    if (initial.trim()) void bw().search(initial).then(setHits)
  }, [initial])
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setHits(q.trim() ? await bw().search(q) : null)
  }
  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Search</h1>
        <p className="masthead-sub">Everything pulled in the last two weeks, ranked by relevance.</p>
      </header>
      <form onSubmit={submit} className="searchbar">
        <Icon name="search" />
        <input autoFocus placeholder="Search everything Truehorn has pulled…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary btn-sm">Search</button>
      </form>
      {hits && <div className="section-label">{hits.length} result{hits.length === 1 ? '' : 's'}</div>}
      {hits && hits.length === 0 && <div className="empty"><h3>No matches</h3><p>Try fewer or different words.</p></div>}
      <div className="stack">
        {hits?.map((h) => (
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
                {h.storyId && <button className="btn btn-ghost btn-sm" onClick={() => onOpen(h.storyId!)}><Icon name="today" size={14} /> Open story</button>}
                <button className="btn btn-ghost btn-sm" onClick={() => bw().openExternal(h.url)}><Icon name="external" size={14} /> Original</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
