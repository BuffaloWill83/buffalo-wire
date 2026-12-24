import { useEffect, useState } from 'react'
import { bw, type Project, type Settings, type ThemeMode } from '../api'
import { Icon } from '../components/Icon'
import { BrandMark, splashBg } from '../components/BrandMark'
import { AiSetupButton, PlaceSearch, Switch } from '../components/SetupBits'
import { SportMark, useSportLogos } from '../components/SportArt'

const STEPS = ['Your town', 'Sports', 'Topics', 'Look and alerts'] as const
const LEAGUE_CHIPS: [string, string][] = [['nfl', 'NFL'], ['nba', 'NBA'], ['ncaaf', 'College football'], ['mlb', 'MLB'], ['nhl', 'NHL'], ['wnba', 'WNBA'], ['mls', 'MLS'], ['epl', 'Premier League'], ['ncaam', "Men's college basketball"], ['ncaaw', "Women's college basketball"], ['laliga', 'La Liga'], ['bundesliga', 'Bundesliga'], ['seriea', 'Serie A'], ['ligamx', 'Liga MX'], ['nwsl', 'NWSL'], ['ufl', 'UFL']]

/** First-run setup, one step at a time. Everything here can be changed later in Settings. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState<Settings | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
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
  const last = step === STEPS.length - 1

  return (
    <div className="welcome" style={{ backgroundImage: `url(${splashBg})` }}>
      <div className="welcome-card wizard">
        <header className="welcome-head">
          <BrandMark size={56} slot="splash" wave={step === 0} />
          <div>
            <h1>{step === 0 ? 'Welcome to Buffalo Wire' : STEPS[step]}</h1>
            <p className="muted">{step === 0 ? 'Facts first, opinion labeled, and every claim checked against independent outlets. Four quick steps; you can skip any of them and change it all later in Settings.' : 'You can change this any time in Settings.'}</p>
          </div>
        </header>

        <ol className="wizard-steps" aria-label="Setup steps">
          {STEPS.map((name, i) => (
            <li key={name} className={i < step ? 'done' : i === step ? 'on' : ''}>
              <button onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}><span className="bar" /><span>{i + 1} · {name}</span></button>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section className="welcome-sec">
            <h2>Where's home?</h2>
            <p className="meta-text">Local news, weather and alerts follow this place.</p>
            <PlaceSearch s={s} setS={setS} />
            <label className="field">
              <span>What should Home call you? <span className="muted">(optional)</span></span>
              <input className="wide-input" value={s.yourName} placeholder="Your first name" onChange={(e) => setS({ ...s, yourName: e.target.value })} />
            </label>
          </section>
        )}

        {step === 1 && <TeamsStep s={s} setS={setS} />}

        {step === 2 && (
          <>
            <section className="welcome-sec">
              <h2>Topics you follow</h2>
              <div className="chips">
                {s.categories.filter((c) => s.sports.on || !/^(Fight )?Sports$/.test(c.name)).map((c) => (
                  <button key={c.name} className={'chip' + (c.followed ? ' on' : '')} onClick={() => setS({ ...s, categories: s.categories.map((x) => (x.name === c.name ? { ...x, followed: !x.followed, hidden: false } : x)) })}>
                    {c.followed && <Icon name="check" size={12} />} {c.name}
                  </button>
                ))}
              </div>
            </section>
            <section className="welcome-sec">
              <h2>Projects to watch</h2>
              <p className="meta-text">Project Radar flags news that matters to these. Add keywords to each one later on the Project Radar page.</p>
              <div className="chips">
                {projects.map((p) => (
                  <button key={p.id} className={'chip' + (!p.paused ? ' on' : '')} onClick={() => setProjects(projects.map((x) => (x.id === p.id ? { ...x, paused: !x.paused } : x)))}>
                    {!p.paused && <Icon name="check" size={12} />} {p.name}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {step === 3 && (
          <>
            <section className="welcome-sec">
              <h2>Look</h2>
              <div className="row">
                <div className="segmented">
                  {(['dark', 'light', 'system'] as ThemeMode[]).map((m) => (
                    <button key={m} className={s.theme === m ? 'on' : ''} onClick={() => look({ ...s, theme: m })}>{m === 'system' ? 'Match Windows' : m[0].toUpperCase() + m.slice(1)}</button>
                  ))}
                </div>
                <label className="toggle"><Switch checked={s.glass} onChange={(v) => look({ ...s, glass: v })} /> Glass effect</label>
              </div>
              <p className="meta-text">More themes, including Code Rain, are in Settings.</p>
            </section>
            <section className="welcome-sec">
              <h2>Alerts</h2>
              <label className="toggle"><Switch checked={allAlerts} onChange={(v) => setS({ ...s, notify: Object.fromEntries(Object.keys(s.notify).map((k) => [k, v])) as Settings['notify'] })} /> Windows notifications for breaking news,{s.sports.on ? " your teams' games," : ''} your projects, followed stories and weather warnings</label>
              <label className="toggle"><Switch checked={s.startWithWindows} onChange={(v) => setS({ ...s, startWithWindows: v })} /> Start with Windows (quietly, in the tray)</label>
            </section>
            <section className="welcome-sec">
              <h2>Local AI <span className="tag">optional</span></h2>
              <p className="meta-text">Buffalo Wire works fully without it. With a small model on this PC it can also write short “why it matters” notes. Nothing leaves your computer.</p>
              <AiSetupButton model={s.ai.models[0] || 'qwen3:4b'} />
            </section>
          </>
        )}

        <footer className="welcome-foot">
          {step > 0 && <button className="btn btn-quiet" onClick={() => setStep(step - 1)}><Icon name="chevronLeft" size={15} /> Back</button>}
          <span className="grow" />
          {!last && <button className="btn btn-quiet" onClick={() => setStep(step + 1)}>Skip</button>}
          {last ? (
            <button className="btn btn-accent" disabled={busy} onClick={finish}>{busy ? 'Getting your news…' : 'Start reading'} <Icon name="chevronRight" size={15} /></button>
          ) : (
            <button className="btn btn-accent" onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1]} <Icon name="chevronRight" size={15} /></button>
          )}
        </footer>
      </div>
    </div>
  )
}

/** Pick teams league by league; picks become Sports follows (and drive My teams and score alerts). */
function TeamsStep({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const logos = useSportLogos()
  const [league, setLeague] = useState('nfl')
  const [teams, setTeams] = useState<{ name: string; abbr: string; logo: string | null }[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    setTeams(null)
    setErr(null)
    void bw().teamDirectory(league).then(setTeams, (e) => (setTeams([]), setErr(String(e))))
  }, [league])
  const follows = s.sports.follows
  const on = (name: string) => follows.some((f) => f.sport === league && f.name === name)
  const toggle = (name: string) => {
    const next = on(name) ? follows.filter((f) => !(f.sport === league && f.name === name)) : [...follows, { sport: league, name }]
    const teamsList = on(name) ? s.sports.teams.filter((t) => t !== name) : [...new Set([...s.sports.teams, name])]
    const leagues = s.sports.leagues.includes(league) ? s.sports.leagues : [...s.sports.leagues, league]
    setS({ ...s, sports: { ...s.sports, follows: next, teams: teamsList, leagues } })
  }
  const shown = (teams ?? []).filter((t) => !q.trim() || `${t.name} ${t.abbr}`.toLowerCase().includes(q.trim().toLowerCase()))
  const picked = follows.filter((f) => LEAGUE_CHIPS.some(([id]) => id === f.sport))
  return (
    <section className="welcome-sec">
      <label className="toggle"><Switch checked={!s.sports.on} onChange={(v) => setS({ ...s, sports: { ...s.sports, on: !v } })} /> I don't follow sports</label>
      {!s.sports.on && <p className="meta-text">Then you won't see any: no Sports page, stories, scores or alerts. You can turn it back on under Customize.</p>}
      {s.sports.on && <>
      <h2>Who do you root for?</h2>
      <p className="meta-text">Your teams show up on Home, in Sports › Following and in score alerts. Drivers and fighters can be followed on the Sports page.</p>
      <div className="chips">
        {LEAGUE_CHIPS.map(([id, label]) => (
          <button key={id} className={'chip' + (league === id ? ' on' : '')} onClick={() => setLeague(id)}><SportMark id={id} logos={logos} size={16} /> {label}</button>
        ))}
      </div>
      <input className="wide-input" placeholder="Filter teams" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter teams" />
      {!teams && <p className="meta-text">Loading teams…</p>}
      {err && <p className="meta-text error">Couldn't load teams: {err}</p>}
      <div className="team-pick">
        {shown.map((t) => (
          <button key={t.name} className={'team-pick-btn' + (on(t.name) ? ' on' : '')} aria-pressed={on(t.name)} onClick={() => toggle(t.name)}>
            {t.logo ? <img src={t.logo} alt="" /> : <span className="tp-mono">{t.abbr}</span>}
            <span>{t.name}</span>
            {on(t.name) && <Icon name="check" size={14} />}
          </button>
        ))}
      </div>
      {picked.length > 0 && <p className="meta-text">Picked: {picked.map((f) => f.name).join(', ')}</p>}
      </>}
    </section>
  )
}
