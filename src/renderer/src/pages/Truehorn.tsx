import { useEffect, useState } from 'react'
import { ago, bw, type AiStatus, type SourceRow } from '../api'
import type { Go } from '../nav'
import { SectionHead } from '../components/Bits'
import { Icon } from '../components/Icon'

const CAPS: [string, 'live' | 'partial' | 'planned', string][] = [
  ['Information acquisition', 'live', 'RSS/Atom feeds from your sources'],
  ['Content extraction', 'live', 'Readability on each article page, with feed fallback'],
  ['Normalization', 'live', 'Text cleanup, sentence splitting, canonical URLs'],
  ['Duplicate detection', 'live', 'SimHash on headlines, MinHash on bodies to catch wire copy'],
  ['Story clustering', 'live', 'TF-IDF plus shared headline terms, 48-hour window'],
  ['Claim extraction', 'partial', 'Numbers with context and attributed quotes'],
  ['Source comparison', 'live', 'Independence by ownership; who reported what'],
  ['Verification', 'partial', 'Cross-outlet agreement; no external fact databases yet'],
  ['Contradiction detection', 'partial', 'Different numbers for the same thing across outlets'],
  ['Opinion filtering', 'live', 'URL, section, headline, byline, schema and language cues'],
  ['Extractive summaries', 'live', 'LexRank with lead and factuality weighting'],
  ['Emerging topic detection', 'live', 'Names and terms rising across outlets'],
  ['Project monitoring', 'live', 'Keyword matching for Project Radar'],
  ['Analysis (optional)', 'partial', 'Local model via Ollama, labeled as Analysis'],
  ['Source discovery', 'planned', 'Finding new specialist sources automatically'],
  ['Evidence tracking over time', 'planned', 'Claim histories for Rumor Watch']
]

export function Truehorn({ ai, lastRefresh, go }: { ai: AiStatus | null; lastRefresh: number | null; go: Go }) {
  const [sources, setSources] = useState<SourceRow[]>([])
  useEffect(() => void bw().sources().then(setSources), [])
  const on = sources.filter((s) => s.enabled)
  const failing = on.filter((s) => s.lastError)
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Engine</div>
        <h1 className="page-title">Truehorn Intelligence</h1>
        <p className="masthead-sub">Truehorn is the native engine under Buffalo Wire. It runs on this PC with plain code; the local model is optional.</p>
      </header>
      <div className="grid-3">
        <div className="stat-box"><span className="glance-n">{on.length}</span><span className="glance-l">active sources</span><span className="meta-text">{failing.length} unreachable</span></div>
        <div className="stat-box"><span className="glance-n">{ago(lastRefresh)}</span><span className="glance-l">last run</span><span className="meta-text">automatic, see Settings</span></div>
        <div className="stat-box"><span className="glance-n">{ai?.activeModel ?? 'Off'}</span><span className="glance-l">local model</span><span className="meta-text">{ai?.message ?? ''}</span></div>
      </div>
      <SectionHead title="Capabilities" icon="truehorn" />
      <div className="panel flush">
        {CAPS.map(([n, st, d]) => (
          <div key={n} className="cap-row">
            <span className={'cap-state ' + st}>{st === 'live' ? 'Working' : st === 'partial' ? 'Partial' : 'Planned'}</span>
            <span className="cap-name">{n}</span>
            <span className="meta-text">{d}</span>
          </div>
        ))}
      </div>
      {failing.length > 0 && (
        <>
          <SectionHead title="Unreachable sources" icon="alert" action={<button className="link-btn" onClick={() => go({ page: 'sources' })}>Manage sources <Icon name="chevronRight" size={13} /></button>} />
          <ul className="blist">{failing.map((s) => <li key={s.id}><b>{s.name}</b> <span className="meta-text">{s.lastError}</span></li>)}</ul>
        </>
      )}
    </div>
  )
}
