import { useState } from 'react'
import { bw, errMsg, type Settings } from '../api'
import { Icon } from './Icon'

/** My Places: local feeds, weather alerts (US) and a Home section for each place. */
export function PlacesPanel({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ place: string; lat: number; lon: number; country: string }[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const find = async () => {
    setErr(null)
    setBusy(true)
    try {
      const r = await bw().geocode(q, true)
      setHits(r)
      if (!r.length) setErr('No places found.')
    } catch (e) {
      setErr(errMsg(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="panel">
      <div className="panel-title"><Icon name="pin" size={16} /> Your local areas</div>
      <p className="muted panel-intro">
        Each place gets local news (its outlets plus a Google News search for it), weather alerts (US places, from the National Weather Service)
        and its own section on Home. Search results count as leads, not confirmation.
      </p>
      <ul className="place-list">
        {s.places.map((p) => (
          <li key={p.id}>
            <Icon name="pin" size={14} />
            <div className="grow">
              <div className="setting-label">{p.name}</div>
              <div className="meta-text">{p.sources.length} local {p.sources.length === 1 ? 'source' : 'sources'} · {p.keywords.slice(0, 5).join(', ')}{p.keywords.length > 5 ? '…' : ''}</div>
            </div>
            {p.id !== s.places[0]?.id && <button className="btn btn-quiet btn-sm" onClick={async () => setS(await bw().removePlace(p.id))}>Remove</button>}
          </li>
        ))}
      </ul>
      <div className="row">
        <input placeholder="Add a city, state or country" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void find())} />
        <button className="btn btn-quiet btn-sm" disabled={!q.trim() || busy} onClick={find}>{busy ? 'Searching…' : 'Find'}</button>
      </div>
      {hits.length > 0 && (
        <div className="chips">
          {hits.map((h) => (
            <button key={h.place + h.lat} className="chip" onClick={async () => { setS(await bw().addPlace({ name: h.place, lat: h.lat, lon: h.lon, country: h.country })); setHits([]); setQ('') }}>
              <Icon name="plus" size={12} /> {h.place}{h.country ? ` · ${h.country}` : ''}
            </button>
          ))}
        </div>
      )}
      {err && <p className="meta-text error">{err}</p>}
    </div>
  )
}
