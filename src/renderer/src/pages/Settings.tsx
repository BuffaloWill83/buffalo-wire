import { useEffect, useState } from 'react'
import { bw, type AiStatus, type Settings, type ThemeMode } from '../api'
import type { Go } from '../nav'
import { Icon } from '../components/Icon'
import { AiSetupButton, BackupPanel, PlaceSearch, Row, Switch, UpdatePanel } from '../components/SetupBits'
import { BrandMark } from '../components/BrandMark'

const LEAGUES: [string, string][] = [['nfl', 'NFL'], ['nhl', 'NHL'], ['nba', 'NBA'], ['mlb', 'MLB'], ['ncaaf', 'College Football'], ['mls', 'MLS'], ['wnba', 'WNBA']]

export function SettingsPage({ go, onAi }: { go: Go; onAi: (a: AiStatus) => void }) {
  const [s, setS] = useState<Settings | null>(null)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [saved, setSaved] = useState(false)
  const [models, setModels] = useState('')
  const [teams, setTeams] = useState('')
  const [exported, setExported] = useState<string | null>(null)
  const [info, setInfo] = useState<{ version: string; packaged: boolean; demo: boolean } | null>(null)

  useEffect(() => {
    void bw().settings().then((x) => {
      setS(x)
      setModels(x.ai.models.join(', '))
      setTeams(x.sports.teams.join(', '))
    })
    void bw().aiStatus(true).then(setAi)
    void bw().appInfo().then(setInfo)
  }, [])

  if (!s) return <div className="page" />

  const save = async () => {
    const next = await bw().saveSettings({ ...s, ai: { ...s.ai, models: models.split(',') }, sports: { ...s.sports, teams: teams.split(',').map((t) => t.trim()).filter(Boolean) } })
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
        <Row label="Glass effect" hint="Frosted, translucent panels. On Windows 11 the desktop shows through, softly blurred. Turn off for solid matte surfaces.">
          <Switch
            checked={s.glass}
            onChange={async (v) => {
              setS({ ...s, glass: v })
              await bw().saveSettings({ ...s, glass: v, ai: { ...s.ai, models: models.split(',') } })
              window.dispatchEvent(new CustomEvent('bw-glass', { detail: v }))
            }}
          />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title">Personalize</div>
        <Row label="Sources" hint="Feeds, owners, official, preferred and blocked sources."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'sources' })}>Manage sources</button></Row>
        <Row label="Interests" hint="Topics to move up or down."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'interests' })}>Edit interests</button></Row>
        <Row label="Categories" hint="Follow, hide, reorder, and make your own from keywords."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'categories' })}>Edit categories</button></Row>
        <Row label="Projects" hint="What Project Radar watches for."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'radar' })}>Edit projects</button></Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="bell" size={16} /> Alerts and startup</div>
        <p className="muted panel-intro">Windows notifications. Each alert is shown once; nothing is shown for stories you have already seen.</p>
        {([
          ['breaking', 'Breaking news', 'A story spreading fast across independent outlets.'],
          ['radar', 'Project Radar', 'New matches for your projects.'],
          ['followed', 'Followed stories', 'New confirmed details, or a rumor changing status.'],
          ['weather', 'Weather alerts', 'National Weather Service warnings for your place.'],
          ['briefings', 'Briefings', 'Your morning and evening briefing is ready.'],
          ['feeds', 'Feed problems', 'A source has failed several times in a row.']
        ] as const).map(([k, label, hint]) => (
          <Row key={k} label={label} hint={hint}><Switch checked={s.notify[k]} onChange={(v) => setS({ ...s, notify: { ...s.notify, [k]: v } })} /></Row>
        ))}
        <Row label="Morning briefing" hint="Leave empty to turn off.">
          <input type="time" value={s.briefings.morning} onChange={(e) => setS({ ...s, briefings: { ...s.briefings, morning: e.target.value } })} />
        </Row>
        <Row label="Evening briefing">
          <input type="time" value={s.briefings.evening} onChange={(e) => setS({ ...s, briefings: { ...s.briefings, evening: e.target.value } })} />
        </Row>
        <Row label="Keep running in the tray" hint="Closing the window keeps Buffalo Wire checking in the background. Quit from the tray icon.">
          <Switch checked={s.closeToTray} onChange={(v) => setS({ ...s, closeToTray: v })} />
        </Row>
        <Row label="Start with Windows" hint="Starts quietly in the tray when you sign in.">
          <Switch checked={s.startWithWindows} onChange={(v) => setS({ ...s, startWithWindows: v })} />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="sun" size={16} /> Weather</div>
        <p className="muted panel-intro">Forecast and alerts from the National Weather Service (US only). Lake effect snow, wind and flood warnings show at the top and as notifications.</p>
        <Row label="Show weather"><Switch checked={s.weather.enabled} onChange={(v) => setS({ ...s, weather: { ...s.weather, enabled: v } })} /></Row>
        <Row label="Place"><PlaceSearch s={s} setS={setS} /></Row>
      </div>

      <div className="panel">
        <div className="panel-title">Reading</div>
        <Row label="Refresh every" hint="How often feeds are checked in the background.">
          <input type="number" min={5} value={s.refreshMinutes} onChange={(e) => setS({ ...s, refreshMinutes: Number(e.target.value) })} /> <span className="muted">minutes</span>
        </Row>
        <Row label="Keep articles for" hint="Older articles are removed from search and stories.">
          <input type="number" min={1} max={90} value={s.keepDays} onChange={(e) => setS({ ...s, keepDays: Number(e.target.value) })} /> <span className="muted">days</span>
        </Row>
        <Row label="Hide opinion-only stories" hint="Stories made up only of opinion pieces stay out of Home and your briefing.">
          <Switch checked={s.hideOpinion} onChange={(v) => setS({ ...s, hideOpinion: v })} />
        </Row>
        <Row label="Download full articles" hint="Better summaries and fact checks. Off uses only the feed's short description.">
          <Switch checked={s.extractPages} onChange={(v) => setS({ ...s, extractPages: v })} />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="sports" size={16} /> Sports Center</div>
        <Row label="Leagues" hint="Scores and standings to show.">
          <div className="chips">
            {LEAGUES.map(([id, name]) => (
              <button key={id} className={'chip' + (s.sports.leagues.includes(id) ? ' on' : '')} onClick={() => setS({ ...s, sports: { ...s.sports, leagues: s.sports.leagues.includes(id) ? s.sports.leagues.filter((l) => l !== id) : [...s.sports.leagues, id] } })}>{name}</button>
            ))}
          </div>
        </Row>
        <Row label="Favorite teams" hint="Their games are listed first. Comma-separated names or abbreviations.">
          <input className="wide-input" value={teams} onChange={(e) => setTeams(e.target.value)} placeholder="e.g. Bills, Sabres" />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="shield" size={16} /> Privacy & your data</div>
        <p className="muted panel-intro">
          Buffalo Wire is local-first. Your reading history, interests, projects and settings are stored only on this PC. Nothing is sent anywhere except
          ordinary requests to the news sources you've turned on (and to Ollama on this PC, if you use it).
        </p>
        <Row label="Export your data" hint="Settings, interests, projects, sources, saved stories, history and Rumor Watch, as one JSON file.">
          <button className="btn btn-quiet btn-sm" onClick={async () => setExported(await bw().exportData())}><Icon name="download" size={14} /> Export…</button>
        </Row>
        {exported && <p className="saved"><Icon name="check" size={14} /> Saved to {exported}</p>}
        <Row label="Reading history" hint="Used for Reading History only, never for ranking.">
          <button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'history' })}>View or clear</button>
        </Row>
        <Row label="Profiles and sync" hint="Separate profiles for each person on this PC, and optional sync between your devices.">
          <span className="tag">Planned</span>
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
              <div className="meta-text">No model yet. Use the button below, or in a terminal: <code>ollama pull qwen3:4b</code></div>
            )}
          </div>
          <span className="grow" />
          <button className="btn btn-quiet btn-sm" onClick={async () => setAi(await bw().aiStatus(true))}>Re-check</button>
        </div>
        {!ai?.activeModel && (
          <Row label="One-click setup" hint="Installs Ollama (if needed) and downloads the model, about 2.5 GB. Takes a few minutes.">
            <AiSetupButton model={s.ai.models[0] || 'qwen3:4b'} onDone={async () => { const st = await bw().aiStatus(true); setAi(st); onAi(st) }} />
          </Row>
        )}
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

      <BackupPanel s={s} setS={setS} />
      <UpdatePanel s={s} setS={setS} packaged={!!info?.packaged} />

      <div className="panel about">
        <div className="about-mark"><BrandMark size={96} /></div>
        <div>
          <div className="about-name">Buffalo Wire</div>
          <div className="about-tag">Beyond the Headlines</div>
          <div className="meta-text">Version {info?.version ?? '…'}{info?.demo ? ' · demo mode' : ''} · a Buffalo Studios app, powered by the Truehorn engine</div>
          <div className="row about-actions">
            <button className="btn btn-quiet btn-sm" onClick={() => bw().openBrandFolder()}>Open logo folder</button>
            <span className="meta-text">Drop an animated logo here (splash.* and logo.*: MP4, WebM, GIF, SVG, PNG or Lottie JSON).</span>
          </div>
        </div>
      </div>
      <div className="save-bar">
        <button className="btn btn-accent" onClick={save}>Save changes</button>
        {saved && <span className="saved"><Icon name="check" size={14} /> Saved</span>}
      </div>
    </div>
  )
}
