import { useEffect, useState } from 'react'
import { bw, type AiStatus, type Settings, type ThemeMode } from '../api'
import type { Go } from '../nav'
import { Icon } from '../components/Icon'

export function SettingsPage({ go, onAi }: { go: Go; onAi: (a: AiStatus) => void }) {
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

  if (!s) return <div className="page" />

  const save = async () => {
    const next = await bw().saveSettings({ ...s, ai: { ...s.ai, models: models.split(',') } })
    setS(next)
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
    const st = await bw().aiStatus(true)
    setAi(st)
    onAi(st)
  }

  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Settings</h1>
      </header>

      <div className="panel">
        <div className="panel-title">Appearance</div>
        <Row label="Theme" hint="Matte dark is the default. Light mode uses the same layout.">
          <div className="segmented">
            {(['dark', 'light', 'system'] as ThemeMode[]).map((m) => (
              <button
                key={m}
                className={s.theme === m ? 'on' : ''}
                onClick={async () => {
                  setS({ ...s, theme: m })
                  await bw().saveSettings({ ...s, theme: m, ai: { ...s.ai, models: models.split(',') } })
                  window.dispatchEvent(new CustomEvent('bw-theme', { detail: m }))
                }}
              >
                <Icon name={m === 'light' ? 'sun' : m === 'dark' ? 'moon' : 'settings'} size={14} /> {m === 'system' ? 'Match Windows' : m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title">Personalize</div>
        <Row label="Sources" hint="Feeds, owners and official sources."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'sources' })}>Manage sources</button></Row>
        <Row label="Interests" hint="Topics to move up or down."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'interests' })}>Edit interests</button></Row>
        <Row label="Categories" hint="Follow, hide and reorder."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'categories' })}>Edit categories</button></Row>
        <Row label="Projects" hint="What Project Radar watches for."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'radar' })}>Edit projects</button></Row>
      </div>

      <div className="panel">
        <div className="panel-title">Reading</div>
        <Row label="Refresh every" hint="How often feeds are checked in the background.">
          <input type="number" min={5} value={s.refreshMinutes} onChange={(e) => setS({ ...s, refreshMinutes: Number(e.target.value) })} /> <span className="muted">minutes</span>
        </Row>
        <Row label="Keep articles for" hint="Older articles are removed from search and stories.">
          <input type="number" min={1} max={90} value={s.keepDays} onChange={(e) => setS({ ...s, keepDays: Number(e.target.value) })} /> <span className="muted">days</span>
        </Row>
        <Row label="Hide opinion-only stories" hint="Stories made up only of opinion pieces stay out of Today.">
          <Switch checked={s.hideOpinion} onChange={(v) => setS({ ...s, hideOpinion: v })} />
        </Row>
        <Row label="Download full articles" hint="Better summaries and fact checks. Off uses only the feed's short description.">
          <Switch checked={s.extractPages} onChange={(v) => setS({ ...s, extractPages: v })} />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="spark" size={16} /> Local AI <span className="tag">optional</span></div>
        <p className="muted panel-intro">
          Everything works without this. If <a onClick={() => bw().openExternal('https://ollama.com/download')}>Ollama</a> is running on this PC, Buffalo
          Wire can write short “why it matters” notes with a small local model. Nothing leaves your computer.
        </p>
        <div className={'ai-status' + (ai?.activeModel ? ' ok' : ai?.available ? ' warn' : '')}>
          <span className={'status-dot' + (ai?.activeModel ? '' : ai?.available ? ' busy' : ' off')} />
          <div>
            <div>{ai ? ai.message : 'Checking…'}</div>
            {ai?.available && ai.models.length > 0 && <div className="meta-text">Installed: {ai.models.join(', ')}</div>}
            {ai?.available && !ai.activeModel && (
              <div className="meta-text">Install one in a terminal: <code>ollama pull qwen3:4b</code> (≈2.5 GB) or <code>ollama pull phi4-mini</code></div>
            )}
          </div>
          <span className="grow" />
          <button className="btn btn-quiet btn-sm" onClick={async () => setAi(await bw().aiStatus(true))}>Re-check</button>
        </div>
        <Row label="Use Ollama when available">
          <Switch checked={s.ai.enabled} onChange={(v) => setS({ ...s, ai: { ...s.ai, enabled: v } })} />
        </Row>
        <Row label="Models" hint="In order of preference. The first one installed is used.">
          <input className="wide-input" value={models} onChange={(e) => setModels(e.target.value)} />
        </Row>
        <Row label="Ollama address">
          <input className="wide-input" value={s.ai.baseUrl} onChange={(e) => setS({ ...s, ai: { ...s.ai, baseUrl: e.target.value } })} />
        </Row>
      </div>

      <p className="meta-text">Buffalo Wire is a Buffalo Studios product, powered by the Truehorn engine.</p>
      <div className="save-bar">
        <button className="btn btn-accent" onClick={save}>Save changes</button>
        {saved && <span className="saved"><Icon name="check" size={14} /> Saved</span>}
      </div>
    </div>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div>
        <div className="setting-label">{label}</div>
        {hint && <div className="meta-text">{hint}</div>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  )
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" />
    </label>
  )
}
