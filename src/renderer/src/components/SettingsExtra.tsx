import { useEffect, useState } from 'react'
import { ago, bw, DEFAULT_TEAM_ALERTS, errMsg, type FeedRepair, type LiveCheck, type Settings, type StorageInfo, type TeamAlertPrefs } from '../api'
import { Icon } from './Icon'
import { Row, Switch } from './SetupBits'
import { SportMark, useSportLogos } from './SportArt'

export const TEAM_LEAGUES = ['nfl', 'ncaaf', 'nba', 'wnba', 'nhl', 'mlb', 'mls', 'epl', 'ncaam', 'ncaaw', 'laliga', 'bundesliga', 'seriea', 'ligamx', 'nwsl', 'ufl']

/** Settings > Score alerts: start, scores and final for each followed team, quiet hours. */
export function ScoreAlertsPanel({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const logos = useSportLogos()
  const teams = s.sports.follows.filter((f) => TEAM_LEAGUES.includes(f.sport))
  const prefs = (key: string): TeamAlertPrefs => ({ ...DEFAULT_TEAM_ALERTS, ...(s.sports.alerts?.[key] ?? {}) })
  const set = (key: string, k: keyof TeamAlertPrefs, v: boolean) =>
    setS({ ...s, sports: { ...s.sports, alerts: { ...(s.sports.alerts ?? {}), [key]: { ...prefs(key), [k]: v } } } })
  return (
    <div className="panel" id="alerts">
      <div className="panel-title"><Icon name="sports" size={16} /> Score alerts</div>
      <p className="muted panel-intro">Windows notifications for the teams you follow. While one of their games is on, its score is read every 15 to 30 seconds.</p>
      <Row label="Live game card" hint="When a team you follow is playing, show the score on Home and in the top bar."><Switch checked={s.sports.liveCard} onChange={(v) => setS({ ...s, sports: { ...s.sports, liveCard: v } })} /></Row>
      <Row label="Score alerts"><Switch checked={s.notify.scores} onChange={(v) => setS({ ...s, notify: { ...s.notify, scores: v } })} /></Row>
      {teams.length === 0 ? (
        <p className="meta-text">Follow a team under Sports › Following and it shows up here.</p>
      ) : (
        <table className="alert-table">
          <thead><tr><th>Team</th><th>Starts</th><th>Scores</th><th>Final</th></tr></thead>
          <tbody>
            {teams.map((f) => {
              const key = f.sport + ':' + f.name
              const p = prefs(key)
              return (
                <tr key={key}>
                  <td><span className="alert-team"><SportMark id={f.sport} logos={logos} size={18} /> {f.name}</span></td>
                  {(['start', 'scores', 'final'] as const).map((k) => (
                    <td key={k}><input type="checkbox" checked={p[k]} disabled={!s.notify.scores} aria-label={`${f.name}: ${k}`} onChange={(e) => set(key, k, e.target.checked)} /></td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <Row label="Only close games late" hint="Scoring alerts only in the 4th quarter, 3rd period or late innings, when the game is within 8.">
        <Switch checked={!!s.sports.closeOnly} onChange={(v) => setS({ ...s, sports: { ...s.sports, closeOnly: v } })} />
      </Row>
      <Row label="Fight sports" hint="UFC, boxing and WWE never alert with a result, so nothing is spoiled. Their news stays on the Sports page.">
        <span className="meta-text">Spoiler-free</span>
      </Row>
      <Row label="Quiet hours" hint="No pop-ups for any alert during these hours.">
        <div className="row">
          <Switch checked={s.quietHours.on} onChange={(v) => setS({ ...s, quietHours: { ...s.quietHours, on: v } })} />
          <input type="time" value={s.quietHours.from} disabled={!s.quietHours.on} aria-label="Quiet from" onChange={(e) => setS({ ...s, quietHours: { ...s.quietHours, from: e.target.value } })} />
          <span className="muted">to</span>
          <input type="time" value={s.quietHours.to} disabled={!s.quietHours.on} aria-label="Quiet until" onChange={(e) => setS({ ...s, quietHours: { ...s.quietHours, to: e.target.value } })} />
        </div>
      </Row>
    </div>
  )
}

const mb = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${(b / 1e6).toFixed(1)} MB`)

/** Settings > Storage: database size and a clean-up button. */
export function StoragePanel() {
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => void bw().storage().then(setInfo), [])
  const clean = async () => {
    setBusy(true)
    try {
      const r = await bw().cleanUp()
      setMsg(`Removed ${r.removed} old records and compacted the database.`)
      setInfo(await bw().storage())
    } catch (e) {
      setMsg(errMsg(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="panel" id="storage">
      <div className="panel-title"><Icon name="download" size={16} /> Storage</div>
      <p className="muted panel-intro">Old articles and stories are removed after each refresh, and the database is compacted once a week. Saved stories, Rumor Watch and your settings are never removed.</p>
      <Row label="Database size" hint={info ? `${info.articles} articles, ${info.stories} stories, ${info.saved} saved, ${info.history} in history` : undefined}>
        <span>{info ? mb(info.bytes) : '…'}</span>
      </Row>
      <Row label="Last compacted"><span className="muted">{info?.lastCompact ? ago(info.lastCompact) : 'not yet'}</span></Row>
      <Row label="Clean up now"><button className="btn btn-quiet btn-sm" disabled={busy} onClick={clean}>{busy ? 'Cleaning…' : 'Clean up'}</button></Row>
      {msg && <p className="meta-text">{msg}</p>}
    </div>
  )
}

/** Settings > Diagnostics: live checks of every outside source, feed repairs, and a file to send. */
export function DiagnosticsPanel() {
  const [checks, setChecks] = useState<LiveCheck[] | null>(null)
  const [busy, setBusy] = useState<'check' | 'save' | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [repairs, setRepairs] = useState<FeedRepair[]>([])
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => void bw().feedRepairs().then(setRepairs), [])
  const run = async (save: boolean) => {
    setBusy(save ? 'save' : 'check')
    setErr(null)
    try {
      const r = await bw().diagnostics(save)
      setChecks(r.checks)
      if (r.saved) setSaved(r.saved)
    } catch (e) {
      setErr(errMsg(e))
    } finally {
      setBusy(null)
    }
  }
  const failed = checks?.filter((c) => !c.ok).length ?? 0
  return (
    <div className="panel" id="diagnostics">
      <div className="panel-title"><Icon name="alert" size={16} /> Diagnostics</div>
      <p className="muted panel-intro">
        Checks every outside source the app uses (scores, logos, photos, fight schedules, weather) from this PC, and saves one text file with feed health,
        images that failed to load and recent errors. Attach the file in chat so Claude can fix what's broken. It holds no passwords or personal data beyond your settings choices.
      </p>
      <div className="row">
        <button className="btn btn-quiet btn-sm" disabled={!!busy} onClick={() => run(false)}>{busy === 'check' ? 'Checking…' : 'Run live check'}</button>
        <button className="btn btn-accent btn-sm" disabled={!!busy} onClick={() => run(true)}>{busy === 'save' ? 'Working…' : 'Save diagnostics file'}</button>
      </div>
      {saved && <p className="saved"><Icon name="check" size={14} /> Saved to {saved}</p>}
      {err && <p className="meta-text error">{err}</p>}
      {checks && (
        <>
          <p className="meta-text">{checks.length === 0 ? 'Live checks are skipped in sample-data mode.' : failed ? `${failed} of ${checks.length} sources failed.` : `All ${checks.length} sources work from this PC.`}</p>
          <ul className="check-list">
            {checks.map((c) => (
              <li key={c.group + c.name} className={c.ok ? 'ok' : 'bad'}>
                <Icon name={c.ok ? 'check' : 'x'} size={14} />
                <span className="check-name">{c.group} · {c.name}</span>
                <span className="check-detail">{c.detail}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {repairs.length > 0 && (
        <>
          <div className="section-label">Feeds fixed automatically</div>
          <ul className="check-list">
            {repairs.slice(0, 8).map((r) => (
              <li key={r.id + r.at} className="ok"><Icon name="check" size={14} /><span className="check-name">{r.name}</span><span className="check-detail">now {r.to} ({ago(r.at)})</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
