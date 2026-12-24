import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type BackupInfo, type Settings, type SetupProgress, type UpdateState } from '../api'
import { Icon } from './Icon'

export function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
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

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" />
    </label>
  )
}

/** Finds a US place via OpenStreetMap and stores its coordinates for NWS weather. */
export function PlaceSearch({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ place: string; lat: number; lon: number }[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const find = async () => {
    setErr(null)
    setBusy(true)
    try {
      const r = await bw().geocode(q)
      setHits(r)
      if (!r.length) setErr('No US places found. Try "City, ST".')
    } catch (e) {
      setErr(errMsg(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="place-search">
      <div className="row">
        <span className="tag tag-interest"><Icon name="pin" size={12} /> {s.weather.place}</span>
        <input placeholder="Change place, e.g. Brazil, IN" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void find())} />
        <button className="btn btn-quiet btn-sm" disabled={!q.trim() || busy} onClick={find}>{busy ? 'Searching…' : 'Find'}</button>
      </div>
      {hits.length > 0 && (
        <div className="chips">
          {hits.map((h) => (
            <button key={h.place + h.lat} className="chip" onClick={() => (setS({ ...s, weather: { ...s.weather, place: h.place, lat: h.lat, lon: h.lon } }), setHits([]), setQ(''))}>{h.place}</button>
          ))}
        </div>
      )}
      {err && <p className="meta-text error">{err}</p>}
    </div>
  )
}

/** One-click Ollama + model install, with progress. */
export function AiSetupButton({ model, onDone }: { model: string; onDone?: () => void }) {
  const [p, setP] = useState<SetupProgress | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => bw().on('aiSetup', (x) => setP(x as SetupProgress)), [])
  const run = async () => {
    setBusy(true)
    try {
      await bw().aiSetup()
      onDone?.()
    } catch (e) {
      setP({ step: 'error', message: errMsg(e) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ai-setup">
      <button className="btn btn-accent btn-sm" disabled={busy} onClick={run}><Icon name="download" size={14} /> {busy ? 'Setting up…' : `Set up local AI (${model})`}</button>
      {p && (
        <div className={'ai-setup-status' + (p.step === 'error' ? ' error' : p.step === 'done' ? ' ok-text' : '')}>
          <span>{p.message}</span>
          {p.fraction != null && p.step !== 'done' && <div className="bar"><i style={{ width: `${Math.round(p.fraction * 100)}%` }} /></div>}
        </div>
      )}
    </div>
  )
}

export function BackupPanel({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const [info, setInfo] = useState<BackupInfo | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const load = () => void bw().backups().then(setInfo)
  useEffect(load, [])
  return (
    <div className="panel">
      <div className="panel-title"><Icon name="shield" size={16} /> Backups</div>
      <p className="muted panel-intro">A copy of your projects, saved stories, settings and history is made once a day while Buffalo Wire is running.</p>
      <Row label="Daily backup" hint={info?.last ? `Last backup ${ago(info.last)}` : 'No backup yet'}>
        <Switch checked={s.backup.enabled} onChange={(v) => setS({ ...s, backup: { ...s.backup, enabled: v } })} />
      </Row>
      <Row label="Keep" hint="Older backups are deleted automatically.">
        <input type="number" min={1} max={60} value={s.backup.keep} onChange={(e) => setS({ ...s, backup: { ...s.backup, keep: Number(e.target.value) } })} /> <span className="muted">backups</span>
      </Row>
      <Row label="Backup folder" hint={info?.folder}>
        <div className="row">
          <button className="btn btn-quiet btn-sm" onClick={async () => { try { await bw().backupNow(); setMsg('Backup made.'); load() } catch (e) { setMsg(errMsg(e)) } }}>Back up now</button>
          <button className="btn btn-quiet btn-sm" onClick={() => bw().openBackups()}>Open folder</button>
          <button className="btn btn-quiet btn-sm" onClick={() => bw().restoreBackup()}>Restore…</button>
        </div>
      </Row>
      {info && info.list.length > 0 && <p className="meta-text">{info.list.length} backups · newest {info.list[0].name}</p>}
      {msg && <p className="saved"><Icon name="check" size={14} /> {msg}</p>}
    </div>
  )
}

export function UpdatePanel({ s, setS, packaged }: { s: Settings; setS: (s: Settings) => void; packaged: boolean }) {
  const [u, setU] = useState<UpdateState | null>(null)
  useEffect(() => bw().on('update', (x) => setU(x as UpdateState)), [])
  return (
    <div className="panel">
      <div className="panel-title"><Icon name="refresh" size={16} /> Updates</div>
      <p className="muted panel-intro">
        Leave this blank to get updates from the official Buffalo Wire releases on GitHub. You can also point it at another repository (<code>github:owner/repo</code>) or a web folder that holds <code>latest.yml</code> and the installer.
        Buffalo Wire checks at startup and every 6 hours and downloads new versions in the background.
      </p>
      <Row label="Update address" hint={packaged ? undefined : 'Updates only work in the installed app.'}>
        <input className="wide-input" placeholder="Blank = official Buffalo Wire releases (github:BuffaloWill83/buffalo-wire-releases)" value={s.updateUrl} onChange={(e) => setS({ ...s, updateUrl: e.target.value.trim() })} />
      </Row>
      <Row label="Install updates by itself" hint="Once a new version is downloaded and the window has been closed for 10 minutes, it installs and comes back in the tray. Off means you choose Restart and update.">
        <Switch checked={s.autoInstall} onChange={(v) => setS({ ...s, autoInstall: v })} />
      </Row>
      <Row label="Check now">
        <div className="row">
          <button className="btn btn-quiet btn-sm" onClick={() => bw().checkUpdates()}>Check for updates</button>
          {u?.state === 'ready' && <button className="btn btn-accent btn-sm" onClick={() => bw().installUpdate()}>Restart and update</button>}
        </div>
      </Row>
      {u && <p className={'meta-text' + (u.state === 'error' ? ' error' : '')}>{u.message}</p>}
    </div>
  )
}
