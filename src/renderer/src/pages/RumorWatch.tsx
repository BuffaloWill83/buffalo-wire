import { useEffect, useState } from 'react'
import { ago, bw, clockTime, type Rumor, type RumorStatus } from '../api'
import type { Go } from '../nav'
import { RUMOR_ORDER, RUMOR_STATUS } from '../labels'
import { AvatarStack, Empty, SectionHead, Skeleton } from '../components/Bits'
import { Icon } from '../components/Icon'
import { RumorStatusPill } from '../components/Badge'

export { RumorStatusPill }

export function RumorWatch({ go, version }: { go: Go; version: number }) {
  const [rows, setRows] = useState<Rumor[] | null>(null)
  const [filter, setFilter] = useState<RumorStatus | 'all' | 'open'>('open')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => void bw().rumors().then(setRows), [version])

  const counts = new Map<RumorStatus, number>()
  for (const r of rows ?? []) counts.set(r.status, (counts.get(r.status) ?? 0) + 1)
  const isOpen = (s: RumorStatus) => !['confirmed', 'debunked', 'unresolved'].includes(s)
  const shown = (rows ?? []).filter((r) => filter === 'all' || (filter === 'open' ? isOpen(r.status) : r.status === filter))

  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">Truehorn tracking</div>
        <h1 className="page-title">Rumor Watch</h1>
        <p className="masthead-sub">
          Claims reported as leaks, rumors or from unnamed sources. Truehorn tracks each one as new coverage arrives and keeps its history after the story
          leaves the news. A rumor is never shown as a fact.
        </p>
      </header>

      <div className="rumor-filters">
        <button className={'chip' + (filter === 'open' ? ' on' : '')} onClick={() => setFilter('open')}>Open <span className="meta-text">{(rows ?? []).filter((r) => isOpen(r.status)).length}</span></button>
        <button className={'chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All <span className="meta-text">{rows?.length ?? 0}</span></button>
        <span className="filter-sep" />
        {RUMOR_ORDER.map((st) => (
          <button key={st} className={'chip' + (filter === st ? ' on' : '')} onClick={() => setFilter(st)} title={RUMOR_STATUS[st].tip}>
            <i className={'rs-dot rs-' + RUMOR_STATUS[st].tone} /> {RUMOR_STATUS[st].label} <span className="meta-text">{counts.get(st) ?? 0}</span>
          </button>
        ))}
      </div>

      {rows === null ? (
        <><Skeleton lines={2} /><Skeleton lines={2} /></>
      ) : rows.length === 0 ? (
        <Empty icon="rumor" title="No rumors tracked yet">When an outlet reports a leak, an unconfirmed claim or something from unnamed sources, it shows up here with a status.</Empty>
      ) : shown.length === 0 ? (
        <p className="muted">Nothing with this status.</p>
      ) : (
        <div className="rumor-list">
          {shown.map((r) => {
            const expanded = openId === r.id
            return (
              <article key={r.id} className={'rumor' + (expanded ? ' open' : '')}>
                <div className="rumor-main" onClick={() => setOpenId(expanded ? null : r.id)}>
                  <RumorStatusPill status={r.status} />
                  <div className="rumor-body">
                    <h3 className="rumor-title">{r.title}</h3>
                    <div className="rumor-why">{r.reason}</div>
                    <div className="rumor-meta">
                      <AvatarStack names={r.sourceNames} max={3} />
                      <span className="meta-text">{[...new Set(r.sourceNames)].slice(0, 3).join(', ')}</span>
                      <span className="meta-text">· first reported {ago(r.firstSeen)}</span>
                      <span className="meta-text">· status since {ago(r.changedAt)}</span>
                    </div>
                  </div>
                  <Icon name={expanded ? 'up' : 'down'} size={16} />
                </div>
                {expanded && (
                  <div className="rumor-detail">
                    <div>
                      <div className="mini-title">Status history</div>
                      <ol className="tl">
                        {[...r.history].reverse().map((h, i) => (
                          <li key={i}>
                            <span className="tl-time">{clockTime(h.at)}</span>
                            <span className="tl-title"><RumorStatusPill status={h.status} /></span>
                            <span className="tl-meta">{h.reason}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="mini-title">Why it was flagged</div>
                      <p className="small-text">Wording in the coverage: {r.cues.map((c) => <span key={c} className="tag">“{c}”</span>)}</p>
                      <div className="mini-title">Sources so far</div>
                      <p className="small-text">{[...new Set(r.sourceNames)].join(', ')}</p>
                      {r.live ? (
                        <button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'rumors', storyId: r.storyId })}><Icon name="compare" size={14} /> Compare the coverage</button>
                      ) : (
                        <p className="meta-text">The articles have aged out; the history above is kept.</p>
                      )}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      <SectionHead title="How statuses work" icon="why" />
      <div className="status-legend">
        {RUMOR_ORDER.map((st) => (
          <div key={st}><RumorStatusPill status={st} /> <span className="meta-text">{RUMOR_STATUS[st].tip}.</span></div>
        ))}
      </div>
      <p className="meta-text">Statuses come from wording and cross-outlet agreement, not from a fact database. Source track records will be added once enough history builds up.</p>
    </div>
  )
}
