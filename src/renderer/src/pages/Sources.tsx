import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type SourceRow } from '../api'

const BLANK = { id: '', name: '', feedUrl: '', owner: '', category: '', official: false, enabled: true }

export function Sources() {
  const [rows, setRows] = useState<SourceRow[]>([])
  const [form, setForm] = useState(BLANK)
  const [err, setErr] = useState<string | null>(null)
  const load = () => void bw().sources().then(setRows)
  useEffect(load, [])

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
      <header className="page-head">
        <h1>Sources</h1>
      </header>
      <p className="muted">
        Outlets with the same <b>owner</b> count as one voice when checking facts. Mark government and agency feeds as <b>official</b>.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>On</th>
            <th>Name</th>
            <th>Owner</th>
            <th>Category</th>
            <th>Last check</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className={s.enabled ? '' : 'dim'}>
              <td>
                <input type="checkbox" checked={!!s.enabled} onChange={() => toggle(s)} />
              </td>
              <td>
                {s.name} {s.official && <span className="tag tag-official">official</span>}
                <div className="muted small ellipsis">{s.feedUrl}</div>
              </td>
              <td>{s.owner}</td>
              <td>{s.category}</td>
              <td className="small">{s.lastError ? <span className="error" title={s.lastError}>error</span> : ago(s.lastFetched)}</td>
              <td>
                <button className="link small" onClick={() => setForm({ ...BLANK, ...s, category: s.category ?? '', official: !!s.official, enabled: !!s.enabled })}>Edit</button>{' '}
                <button className="link small danger" onClick={() => remove(s)}>Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{form.id ? 'Edit source' : 'Add a source'}</h3>
      <form className="grid-form" onSubmit={save}>
        <input placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input placeholder="RSS/Atom feed URL" required value={form.feedUrl} onChange={(e) => setForm({ ...form, feedUrl: e.target.value })} />
        <input placeholder="Owner (parent company)" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
        <input placeholder="Category (e.g. Local)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
        <label className="toggle">
          <input type="checkbox" checked={form.official} onChange={(e) => setForm({ ...form, official: e.target.checked })} /> Official source
        </label>
        <div className="row">
          <button className="primary">{form.id ? 'Save' : 'Add'}</button>
          {form.id && <button type="button" onClick={() => setForm(BLANK)}>Cancel</button>}
        </div>
      </form>
      {err && <p className="error">{err}</p>}
    </div>
  )
}
