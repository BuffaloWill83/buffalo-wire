import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Settings, type SourceRow } from '../api'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'

const BLANK = { id: '', name: '', feedUrl: '', owner: '', category: '', official: false, enabled: true }

export function Sources() {
  const [rows, setRows] = useState<SourceRow[]>([])
  const [form, setForm] = useState(BLANK)
  const [err, setErr] = useState<string | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const load = () => {
    void bw().sources().then(setRows)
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
      </p>
      <div className="panel flush"><table className="table">
        <thead>
          <tr>
            <th>On</th>
            <th>Name</th>
            <th>Owner</th>
            <th>Category</th>
            <th>Checked</th>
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
                    {settings?.preferredSources.includes(s.id) && <span className="tag tag-interest">preferred</span>}
                    {settings?.blockedSources.includes(s.id) && <span className="tag tag-bad">blocked</span>}
                    <div className="meta-text ellipsis">{s.feedUrl}</div>
                  </div>
                </div>
              </td>
              <td>{s.owner}</td>
              <td>{s.category}</td>
              <td className="small">{s.lastError ? <span className="tag tag-bad" title={s.lastError}>Unreachable</span> : <span className="meta-text">{ago(s.lastFetched)}</span>}</td>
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
