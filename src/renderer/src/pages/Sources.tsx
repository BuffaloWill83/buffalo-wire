import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Settings, type SourceHealthRow, type SourceRow } from '../api'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'

const HEALTH_LABEL = { ok: 'Healthy', failing: 'Failing', error: 'Error', stale: 'Quiet', waiting: 'Not checked yet', off: 'Off' } as const

const BLANK = { id: '', name: '', feedUrl: '', owner: '', category: '', official: false, enabled: true }

export function Sources() {
  const [rows, setRows] = useState<SourceRow[]>([])
  const [form, setForm] = useState(BLANK)
  const [err, setErr] = useState<string | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [health, setHealth] = useState<Record<string, SourceHealthRow>>({})
  const [quick, setQuick] = useState({ input: '', category: '' })
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<string | null>(null)
  const load = () => {
    void bw().sources().then(setRows)
    void bw().sourceHealth().then((h) => setHealth(Object.fromEntries(h.map((r) => [r.id, r]))))
    void bw().settings().then(setSettings)
  }
  useEffect(load, [])
  const togglePref = async (key: 'preferredSources' | 'blockedSources', id: string) => {
    if (!settings) return
    const cur = new Set(settings[key])
    if (cur.has(id)) cur.delete(id)
    else cur.add(id)
    const other = key === 'preferredSources' ? 'blockedSources' : 'preferredSources'
    setSettings(await bw().saveSettings({ ...settings, [key]: [...cur], [other]: settings[other].filter((x) => x !== id) }))
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      await bw().saveSource({ ...form, owner: form.owner || form.name })
      setForm(BLANK)
      load()
    } catch (x) {
      setErr(errMsg(x))
    }
  }
  const quickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    setAdded(null)
    setAdding(true)
    try {
      const src = await bw().addFeed(quick.input.trim(), quick.category.trim() || undefined)
      setAdded(src.name)
      setQuick({ input: '', category: '' })
      load()
    } catch (x) {
      setErr(errMsg(x))
    } finally {
      setAdding(false)
    }
  }
  const counts = Object.values(health).reduce<Record<string, number>>((m, r) => ((m[r.health] = (m[r.health] ?? 0) + 1), m), {})
  const toggle = async (s: SourceRow) => {
    await bw().saveSource({ ...s, enabled: !s.enabled })
    load()
  }
  const remove = async (s: SourceRow) => {
    await bw().deleteSource(s.id)
    load()
  }

  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Sources</h1>
      </header>
      <p className="muted lead-text">
        Outlets with the same <b>owner</b> count as one voice when checking facts. Mark government and agency feeds as <b>official</b>.
        <b> Star</b> a source to rank it higher; <b>block</b> one to stop fetching and showing it.
        Reddit and YouTube are <b>community</b> sources: they surface stories but never count as confirmation.
      </p>
      <form className="panel quick-add" onSubmit={quickAdd}>
        <div className="quick-add-title"><Icon name="plus" size={15} /> Add from a link</div>
        <div className="quick-add-row">
          <input placeholder="Paste a site or feed link, r/subreddit, github.com/owner/repo, or a YouTube @handle" required value={quick.input} onChange={(e) => setQuick({ ...quick, input: e.target.value })} />
          <input className="quick-add-cat" placeholder="Category (optional)" value={quick.category} onChange={(e) => setQuick({ ...quick, category: e.target.value })} />
          <button className="btn btn-accent" disabled={adding}>{adding ? 'Finding feed…' : 'Add'}</button>
        </div>
        {added && <p className="meta-text ok-text">Added {added}. It is checked on the next refresh.</p>}
      </form>
      <div className="health-summary">
        <span className="section-label inline">Feed health</span>
        {(['ok', 'failing', 'error', 'stale', 'waiting', 'off'] as const).filter((k) => counts[k]).map((k) => (
          <span key={k} className={'health-chip h-' + k}>{counts[k]} {HEALTH_LABEL[k]}</span>
        ))}
      </div>
      <div className="panel flush"><table className="table">
        <thead>
          <tr>
            <th>On</th>
            <th>Name</th>
            <th>Owner</th>
            <th>Category</th>
            <th>Health</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className={s.enabled && !settings?.blockedSources.includes(s.id) ? '' : 'dim'}>
              <td>
                <label className="switch">
                  <input type="checkbox" checked={!!s.enabled} onChange={() => toggle(s)} />
                  <span className="switch-track" />
                </label>
              </td>
              <td>
                <div className="source-cell">
                  <SourceAvatar name={s.name} size={28} official={s.official} />
                  <div>
                    {s.name} {s.official && <span className="tag tag-official">official</span>}
                    {s.community && <span className="tag">community</span>}
                    {settings?.preferredSources.includes(s.id) && <span className="tag tag-interest">preferred</span>}
                    {settings?.blockedSources.includes(s.id) && <span className="tag tag-bad">blocked</span>}
                    <div className="meta-text ellipsis">{s.feedUrl}</div>
                  </div>
                </div>
              </td>
              <td>{s.owner}</td>
              <td>{s.category}</td>
              <td className="small">
                {health[s.id] ? <span className={'health-chip h-' + health[s.id].health} title={s.lastError ?? health[s.id].note}>{HEALTH_LABEL[health[s.id].health]}</span> : null}
                <div className="meta-text">{health[s.id]?.note || ago(s.lastFetched)}</div>
              </td>
              <td>
                <button className={'icon-btn' + (settings?.preferredSources.includes(s.id) ? ' on' : '')} title="Preferred source" onClick={() => togglePref('preferredSources', s.id)}><Icon name="star" size={15} /></button>
                <button className={'icon-btn' + (settings?.blockedSources.includes(s.id) ? ' on-bad' : '')} title="Block source" onClick={() => togglePref('blockedSources', s.id)}><Icon name="block" size={15} /></button>
                <button className="icon-btn" title="Edit" onClick={() => setForm({ ...BLANK, ...s, category: s.category ?? '', official: !!s.official, enabled: !!s.enabled })}><Icon name="pencil" size={15} /></button>
                <button className="icon-btn danger" title="Remove" onClick={() => remove(s)}><Icon name="trash" size={15} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="section-label">{form.id ? 'Edit source' : 'Add a source'}</div>
      <form className="panel grid-form" onSubmit={save}>
        <input placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input placeholder="RSS/Atom feed URL" required value={form.feedUrl} onChange={(e) => setForm({ ...form, feedUrl: e.target.value })} />
        <input placeholder="Owner (parent company)" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
        <input placeholder="Category (e.g. Local)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
        <label className="toggle">
          <input type="checkbox" checked={form.official} onChange={(e) => setForm({ ...form, official: e.target.checked })} /> Official source
        </label>
        <div className="row">
          <button className="btn btn-accent">{form.id ? 'Save' : 'Add'}</button>
          {form.id && <button type="button" className="btn btn-quiet" onClick={() => setForm(BLANK)}>Cancel</button>}
        </div>
      </form>
      {err && <p className="error">{err}</p>}
    </div>
  )
}
