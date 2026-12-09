import { useEffect, useState } from 'react'
import { bw, type AiStatus, type Settings } from '../api'

export function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [saved, setSaved] = useState(false)
  const [models, setModels] = useState('')

  useEffect(() => {
    void bw().settings().then((x) => {
      setS(x)
      setModels(x.ai.models.join(', '))
    })
    void bw().aiStatus(true).then(setAi)
  }, [])

  if (!s) return <div className="page muted">Loading…</div>

  const save = async () => {
    const next = await bw().saveSettings({ ...s, ai: { ...s.ai, models: models.split(',') } })
    setS(next)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
    setAi(await bw().aiStatus(true))
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Settings</h1>
      </header>
      <section className="settings">
        <label>
          Refresh every <input type="number" min={5} value={s.refreshMinutes} onChange={(e) => setS({ ...s, refreshMinutes: Number(e.target.value) })} /> minutes
        </label>
        <label>
          Keep articles for <input type="number" min={1} max={90} value={s.keepDays} onChange={(e) => setS({ ...s, keepDays: Number(e.target.value) })} /> days
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.hideOpinion} onChange={(e) => setS({ ...s, hideOpinion: e.target.checked })} /> Hide opinion-only stories by default
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.extractPages} onChange={(e) => setS({ ...s, extractPages: e.target.checked })} /> Download full articles (better summaries and fact checks; off = feed text only)
        </label>
      </section>

      <h3>Optional local AI (Ollama)</h3>
      <p className="muted">
        Everything works without this. If <a onClick={() => bw().openExternal('https://ollama.com/download')}>Ollama</a> is installed and running, Buffalo
        Wire can write short “why it matters” notes using a small local model. Nothing leaves your PC.
      </p>
      <section className="settings">
        <label className="toggle">
          <input type="checkbox" checked={s.ai.enabled} onChange={(e) => setS({ ...s, ai: { ...s.ai, enabled: e.target.checked } })} /> Use Ollama when it's available
        </label>
        <label>
          Models, in order of preference <input className="wide-input" value={models} onChange={(e) => setModels(e.target.value)} />
        </label>
        <label>
          Ollama address <input className="wide-input" value={s.ai.baseUrl} onChange={(e) => setS({ ...s, ai: { ...s.ai, baseUrl: e.target.value } })} />
        </label>
        <div className={'ai-status ' + (ai?.activeModel ? 'ok' : '')}>
          {ai ? ai.message : 'Checking…'}
          {ai?.available && ai.models.length > 0 && <div className="muted small">Installed: {ai.models.join(', ')}</div>}
          {ai?.available && !ai.activeModel && (
            <div className="small">
              Install one in a terminal: <code>ollama pull qwen3:4b</code> (≈2.5 GB) or <code>ollama pull phi4-mini</code>
            </div>
          )}
        </div>
      </section>
      <div className="row">
        <button className="primary" onClick={save}>Save</button>
        <button onClick={async () => setAi(await bw().aiStatus(true))}>Re-check Ollama</button>
        {saved && <span className="muted">Saved.</span>}
      </div>
    </div>
  )
}
