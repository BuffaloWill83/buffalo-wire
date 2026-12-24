import { useEffect, useState } from 'react'
import { bw, clockTime, type WireItem } from '../api'
import type { Go } from '../nav'
import { Empty, SourceAvatar } from '../components/Bits'
import { OpinionLabel } from '../components/OpinionLabel'
import { Icon } from '../components/Icon'

export function LiveMonitor({ go, version }: { go: Go; version: number }) {
  const [items, setItems] = useState<WireItem[] | null>(null)
  const [cat, setCat] = useState('All')
  const [hideOpinion, setHideOpinion] = useState(true)
  useEffect(() => void bw().latest().then(setItems), [version])
  const cats = ['All', ...[...new Set((items ?? []).map((i) => i.category))].sort()]
  const shown = (items ?? []).filter((i) => (cat === 'All' || i.category === cat) && !(hideOpinion && i.isOpinion))
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow"><span className="pulse" /> Live Monitor</div>
        <h1 className="page-title">The wire</h1>
        <p className="masthead-sub">Every article as it arrives, newest first. It updates by itself after each refresh.</p>
      </header>
      <div className="toolbar">
        <div className="chips">
          {cats.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
        </div>
        <label className="switch"><input type="checkbox" checked={!hideOpinion} onChange={(e) => setHideOpinion(!e.target.checked)} /><span className="switch-track" />Show opinion</label>
      </div>
      {items && shown.length === 0 ? <Empty icon="live" title="Nothing here yet" /> : (
        <ol className="wire">
          {shown.map((i) => (
            <li key={i.id} onClick={() => (i.storyId ? go({ page: 'live', storyId: i.storyId }) : bw().openExternal(i.url))}>
              <span className="wire-time">{clockTime(i.publishedAt)}</span>
              {i.imageUrl ? <img className="wire-thumb" src={i.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="wire-thumb none" />}
              <SourceAvatar name={i.sourceName} size={20} />
              <span className="wire-src">{i.sourceName}</span>
              <span className="wire-title">{i.title}</span>
              <OpinionLabel key={`${i.id}${i.isOpinion}`} id={i.id} isOpinion={i.isOpinion} mark={i.mark} />
              <span className="wire-cat">{i.category}</span>
              <Icon name="chevronRight" size={13} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
