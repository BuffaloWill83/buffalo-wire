import { useEffect, useState } from 'react'
import { bw, type Project, type Settings, type ThemeMode } from '../api'
import { Icon } from '../components/Icon'
import { BrandMark, splashBg } from '../components/BrandMark'
import { AiSetupButton, PlaceSearch, Switch } from '../components/SetupBits'

/** First-run setup. Everything here can be changed later in Settings. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState<Settings | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void bw().settings().then(setS)
    void bw().projects().then(setProjects)
  }, [])
  if (!s) return <div className="welcome" />

  const look = async (next: Settings) => {
    setS(next)
    window.dispatchEvent(new CustomEvent('bw-theme', { detail: next.theme }))
    window.dispatchEvent(new CustomEvent('bw-glass', { detail: next.glass }))
    await bw().saveSettings(next)
  }
  const allAlerts = Object.values(s.notify).every(Boolean)
  const finish = async () => {
    setBusy(true)
    for (const p of projects) await bw().saveProject(p)
    await bw().saveSettings({ ...s, setupDone: true })
    onDone()
  }

  return (
    <div className="welcome" style={{ backgroundImage: `url(${splashBg})` }}>
      <div className="welcome-card">
        <header className="welcome-head">
          <BrandMark size={72} slot="splash" wave />
          <div>
            <h1>Welcome to Buffalo Wire</h1>
            <p className="muted">Facts first, opinion labeled, and every claim checked against independent outlets. A few choices and you're reading. You can change all of this later in Settings.</p>
          </div>
        </header>

        <section className="welcome-sec">
          <h2><span className="step">1</span> Look</h2>
          <div className="row">
            <div className="segmented">
              {(['dark', 'light', 'system'] as ThemeMode[]).map((m) => (
                <button key={m} className={s.theme === m ? 'on' : ''} onClick={() => look({ ...s, theme: m })}>{m === 'system' ? 'Match Windows' : m[0].toUpperCase() + m.slice(1)}</button>
              ))}
            </div>
            <label className="toggle"><Switch checked={s.glass} onChange={(v) => look({ ...s, glass: v })} /> Glass effect</label>
          </div>
        </section>

        <section className="welcome-sec">
          <h2><span className="step">2</span> Topics you follow</h2>
          <div className="chips">
            {s.categories.map((c) => (
              <button key={c.name} className={'chip' + (c.followed ? ' on' : '')} onClick={() => setS({ ...s, categories: s.categories.map((x) => (x.name === c.name ? { ...x, followed: !x.followed, hidden: false } : x)) })}>
                {c.followed && <Icon name="check" size={12} />} {c.name}
              </button>
            ))}
          </div>
        </section>

        <section className="welcome-sec">
          <h2><span className="step">3</span> Projects to watch</h2>
          <p className="meta-text">Project Radar flags news that matters to these. Add keywords to each one later on the Project Radar page.</p>
          <div className="chips">
            {projects.map((p) => (
              <button key={p.id} className={'chip' + (!p.paused ? ' on' : '')} onClick={() => setProjects(projects.map((x) => (x.id === p.id ? { ...x, paused: !x.paused } : x)))}>
                {!p.paused && <Icon name="check" size={12} />} {p.name}
              </button>
            ))}
          </div>
        </section>

        <section className="welcome-sec">
          <h2><span className="step">4</span> Weather and alerts</h2>
          <PlaceSearch s={s} setS={setS} />
          <label className="toggle"><Switch checked={allAlerts} onChange={(v) => setS({ ...s, notify: Object.fromEntries(Object.keys(s.notify).map((k) => [k, v])) as Settings['notify'] })} /> Windows notifications for breaking news, your projects, followed stories and weather warnings</label>
          <label className="toggle"><Switch checked={s.startWithWindows} onChange={(v) => setS({ ...s, startWithWindows: v })} /> Start with Windows (quietly, in the tray)</label>
        </section>

        <section className="welcome-sec">
          <h2><span className="step">5</span> Local AI <span className="tag">optional</span></h2>
          <p className="meta-text">Buffalo Wire works fully without it. With a small model on this PC it can also write short “why it matters” notes. Nothing leaves your computer.</p>
          <AiSetupButton model={s.ai.models[0] || 'qwen3:4b'} />
        </section>

        <footer className="welcome-foot">
          <button className="btn btn-accent" disabled={busy} onClick={finish}>{busy ? 'Getting your news…' : 'Start reading'} <Icon name="chevronRight" size={15} /></button>
        </footer>
      </div>
    </div>
  )
}
