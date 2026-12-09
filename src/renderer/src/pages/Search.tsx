import { useState } from 'react'
import { ago, bw, type SearchHit } from '../api'

export function Search({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const go = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setHits(q.trim() ? await bw().search(q) : null)
  }
  return (
    <div className="page">
      <header className="page-head">
        <h1>Search</h1>
      </header>
      <form onSubmit={go} className="row">
        <input autoFocus className="grow" placeholder="Search everything you've pulled (last 14 days)…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="primary">Search</button>
      </form>
      {hits && hits.length === 0 && <p className="muted">No matches.</p>}
      <ul className="hits">
        {hits?.map((h) => (
          <li key={h.id}>
            <div className="cov-head">
              <b>{h.sourceName}</b>
              {h.isOpinion && <span className="tag tag-opinion">opinion</span>}
              <span className="muted small">{ago(h.publishedAt)}</span>
            </div>
            <div className="cov-title">
              {h.storyId ? <button className="link" onClick={() => onOpen(h.storyId!)}>{h.title}</button> : h.title}
            </div>
            <div className="muted small snippet">{h.snippet}</div>
            <button className="link small" onClick={() => bw().openExternal(h.url)}>Open original ↗</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
