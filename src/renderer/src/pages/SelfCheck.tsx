import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type CheckRow, type CheckState, type SelfCheck } from '../api'
import type { Go, Route } from '../nav'
import { SectionHead } from '../components/Bits'
import { Icon } from '../components/Icon'

const LABEL: Record<CheckState, string> = { ok: 'Working', problem: 'Not working', manual: 'Needs you', waiting: 'Not known yet', off: 'Off' }
const TONE: Record<CheckState, string> = { ok: 'ok', problem: 'failing', manual: 'error', waiting: 'waiting', off: 'off' }
const ORDER: CheckState[] = ['problem', 'manual', 'waiting', 'ok', 'off']
const FIX: Record<string, [string, Route]> = {
  'News feeds': ['Sources', { page: 'sources' }],
  'Local AI': ['Settings', { page: 'settings' }],
  'Deal Watch': ['Deal Watch', { page: 'deals' }],
  'Opinion filter': ['Live Monitor', { page: 'live' }],
  Alerts: ['Settings', { page: 'settings' }]
}

/** What works right now on this PC. Nothing here is a promise: each line is something that was just tried, or the last time it ran. */
export function SelfCheckPage({ go }: { go: Go }) {
  const [d, setD] = useState<SelfCheck | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const run = async () => {
    setBusy(true)
    setErr(null)
    try { setD(await bw().selfCheck(true)) } catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  useEffect(() => void bw().selfCheck().then((last) => (last ? setD(last) : run())), [])
  const n = (s: CheckState) => d?.rows.filter((r) => r.state === s).length ?? 0
  const groups = [...new Set(d?.rows.map((r) => r.group) ?? [])]
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Self-check</div>
        <div className="masthead-row">
          <h1 className="page-title">{!d ? 'What works right now' : n('problem') ? `${n('problem')} ${n('problem') === 1 ? 'thing is' : 'things are'} not working` : 'Nothing is broken'}</h1>
          <button className="btn" disabled={busy} onClick={run}><Icon name="refresh" size={14} className={busy ? 'spin' : ''} /> {busy ? 'Checking…' : 'Check now'}</button>
        </div>
        <p className="masthead-sub">
          Each line was tried on this PC, or says when it last ran. Buffalo Wire checks by itself every 6 hours and tells you if something stops working.
          {busy ? ' The local AI can take 2 minutes to load.' : d ? ` Last checked ${ago(d.at)}.` : ''}
        </p>
      </header>
      {err && <p className="error">{err}</p>}
      {d && (
        <div className="health-summary">
          {ORDER.filter((s) => n(s)).map((s) => <span key={s} className={'health-chip h-' + TONE[s]}>{n(s)} {LABEL[s]}</span>)}
          <span className="grow" />
          <button className="btn btn-quiet btn-sm" onClick={() => bw().testAlert()}><Icon name="bell" size={13} /> Send a test alert</button>
        </div>
      )}
      {groups.map((g) => (
        <section key={g} data-check-group={g}>
          <SectionHead title={g} action={FIX[g] && <button className="link-btn" onClick={() => go(FIX[g][1])}>{FIX[g][0]} <Icon name="chevronRight" size={13} /></button>} />
          <div className="panel flush">
            {d!.rows.filter((r) => r.group === g).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((r: CheckRow) => (
              <div key={r.name} className="cap-row check-row">
                <span className={'health-chip h-' + TONE[r.state]}>{LABEL[r.state]}</span>
                <span className="cap-name">{r.name}</span>
                <span className="meta-text">{r.detail}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
