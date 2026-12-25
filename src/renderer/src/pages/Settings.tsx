import { RAIN_COLORS } from '../components/CodeRain'
import { useEffect, useState } from 'react'
import { bw, type AiStatus, type HomeSection, type Settings, type ThemeMode } from '../api'
import { sectionOrder } from './Home'
import { WallpaperPanel } from '../wallpapers/WallpaperPanel'
import { PlacesPanel } from '../components/Places'
import type { Go } from '../nav'
import { Icon } from '../components/Icon'
import { AiSetupButton, BackupPanel, PlaceSearch, Row, Switch, UpdatePanel } from '../components/SetupBits'
import { BrandMark } from '../components/BrandMark'
import { DiagnosticsPanel, ScoreAlertsPanel, StoragePanel } from '../components/SettingsExtra'

const THEMES: [ThemeMode, string, [string, string, string]][] = [
  ['dark', 'Buffalo Bronze', ['#171615', '#2a2825', '#e9a53c']],
  ['light', 'Light', ['#f4f1ec', '#ffffff', '#b9771a']],
  ['black', 'Pure Black', ['#000000', '#111111', '#e9a53c']],
  ['contrast', 'High Contrast', ['#000000', '#ffffff', '#ffc04d']],
  ['dusk', 'Prairie Dusk', ['#1d1519', '#2e2228', '#e0864f']],
  ['steel', 'Midnight Steel', ['#0e1217', '#1b222b', '#8fb4d9']],
  ['wabash', 'Wabash', ['#111a1c', '#1d2a2d', '#4fb3a9']],
  ['ember', 'Ember', ['#0d0b0a', '#1c1513', '#f0603a']],
  ['paper', 'Paper', ['#f3ede2', '#fbf7f0', '#a8662d']],
  ['coderain', 'Code Rain', ['#020503', '#0a140d', '#3ddc84']],
  ['system', 'Match Windows', ['linear-gradient(135deg,#171615 50%,#f4f1ec 50%)', 'transparent', '#e9a53c']]
]
const SECTION_LABEL: Record<HomeSection, [string, string]> = {
  myteams: ['My teams', 'Live games, next games and last scores for the teams you follow, above the lead story.'],
  today: ['Today', 'Greeting, what changed since your last visit, and one line of weather.'],
  tabs: ['For you · Local · Following', 'Three tabs of stories picked for you.'],
  developing: ['Developing', 'Stories still changing.'],
  briefing: ['Your briefing and trending', 'The top stories, numbered, with rising topics.'],
  blindspot: ['Blindspot', 'Stories only one kind of outlet is covering.'],
  topics: ['Your topics', 'Up to three of your categories.']
}

const ACCENTS = ['#e9a53c', '#c98b4e', '#d2694a', '#5fa8d3', '#6bbf7a', '#b48ee0']

const LEAGUES: [string, string][] = [['nfl', 'NFL'], ['nhl', 'NHL'], ['nba', 'NBA'], ['mlb', 'MLB'], ['ncaaf', 'College Football'], ['mls', 'MLS'], ['wnba', 'WNBA'], ['ncaam', "Men's College Basketball"], ['ncaaw', "Women's College Basketball"], ['epl', 'Premier League'], ['laliga', 'La Liga'], ['bundesliga', 'Bundesliga'], ['seriea', 'Serie A'], ['ligamx', 'Liga MX'], ['nwsl', 'NWSL'], ['ufl', 'UFL']]

export function SettingsPage({ go, onAi, section }: { go: Go; onAi: (a: AiStatus) => void; section?: string }) {
  const [s, setS] = useState<Settings | null>(null)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [saved, setSaved] = useState(false)
  const [models, setModels] = useState('')
  const [teams, setTeams] = useState('')
  const [exported, setExported] = useState<string | null>(null)
  const [mute, setMute] = useState('')
  const [watches, setWatches] = useState('')
  const [info, setInfo] = useState<{ version: string; packaged: boolean; demo: boolean } | null>(null)

  useEffect(() => {
    void bw().settings().then((x) => {
      setS(x)
      setModels(x.ai.models.join(', '))
      setTeams(x.sports.teams.join(', '))
      setMute(x.muteWords.join(', '))
      setWatches(x.watches.join(', '))
    })
    void bw().aiStatus(true).then(setAi)
    void bw().appInfo().then(setInfo)
  }, [])

  useEffect(() => {
    if (!s || !section) return
    setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
  }, [!!s, section]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <div className="page" />

  const list = (x: string) => x.split(',').map((t) => t.trim()).filter(Boolean)
  const look = async (next: Settings) => {
    setS(next)
    await bw().saveSettings({ ...next, ai: { ...next.ai, models: models.split(',') } })
    window.dispatchEvent(new Event('bw-look'))
  }
  const save = async () => {
    const next = await bw().saveSettings({ ...s, muteWords: list(mute), watches: list(watches), ai: { ...s.ai, models: models.split(',') }, sports: { ...s.sports, teams: list(teams) } })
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
      <SectionMenu />

      <div className="panel">
        <div className="panel-title">Appearance</div>
        <Row label="Theme" hint="Glass is remembered separately for each theme.">
          <div className="theme-picker">
            {THEMES.map(([m, label, sw]) => (
              <button key={m} className={'theme-card' + (s.theme === m ? ' on' : '')} onClick={() => look({ ...s, theme: m })}>
                <span className="theme-swatch" style={{ background: sw[0] }}><i style={{ background: sw[1] }} /><i style={{ background: s.accent ?? sw[2] }} /></span>
                {label}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Accent color" hint="Buttons, highlights and the active menu item.">
          <div className="row">
            {ACCENTS.map((c) => (
              <button key={c} className={'accent-dot' + ((s.accent ?? '#e9a53c') === c ? ' on' : '')} style={{ background: c }} title={c} onClick={() => look({ ...s, accent: c === '#e9a53c' ? null : c })} />
            ))}
            <label className="accent-dot custom" title="Pick any color">
              <input type="color" value={s.accent ?? '#e9a53c'} onChange={(e) => look({ ...s, accent: e.target.value })} />
            </label>
            {s.accent && <button className="link-btn" onClick={() => look({ ...s, accent: null })}>Reset</button>}
          </div>
        </Row>
        <Row label="Glass effect" hint="Frosted, translucent panels. On Windows 11 the desktop shows through, softly blurred. Turn off for solid matte surfaces.">
          <Switch checked={s.glassByTheme?.[s.theme] ?? s.glass} onChange={(v) => look({ ...s, glass: v, glassByTheme: { ...s.glassByTheme, [s.theme]: v } })} />
        </Row>
        {s.theme === 'coderain' && (
          <Row label="Rain intensity" hint="How visible the falling characters are behind pages. Text always stays readable.">
            <div className="segmented">
              {(['subtle', 'normal', 'bold'] as const).map((r) => (
                <button key={r} className={(s.rain ?? 'normal') === r ? 'on' : ''} onClick={() => look({ ...s, rain: r })}>{r[0].toUpperCase() + r.slice(1)}</button>
              ))}
            </div>
          </Row>
        )}
        {s.theme === 'coderain' && (
          <Row label="Rain speed" hint="How fast the characters fall.">
            <div className="segmented">
              {(['slow', 'normal', 'fast'] as const).map((r) => (
                <button key={r} className={(s.rainSpeed ?? 'normal') === r ? 'on' : ''} onClick={() => look({ ...s, rainSpeed: r })}>{r[0].toUpperCase() + r.slice(1)}</button>
              ))}
            </div>
          </Row>
        )}
        {s.theme === 'coderain' && (
          <Row label="Rain color" hint="Color of the falling characters. Green is the default.">
            <div className="row">
              {RAIN_COLORS.map(([c, name]) => (
                <button key={c} className={'accent-dot' + ((s.rainColor ?? '#3ddc84') === c ? ' on' : '')} style={{ background: c }} title={name} aria-label={name} onClick={() => look({ ...s, rainColor: c })} />
              ))}
            </div>
          </Row>
        )}
        <Row label="Layout" hint="Compact fits more stories on screen.">
          <div className="segmented">
            {(['roomy', 'compact'] as const).map((d) => (
              <button key={d} className={s.density === d ? 'on' : ''} onClick={() => look({ ...s, density: d })}>{d === 'roomy' ? 'Roomy' : 'Compact'}</button>
            ))}
          </div>
        </Row>
      </div>

      <WallpaperPanel s={s} setS={setS} />

      <PlacesPanel s={s} setS={setS} />

      <div className="panel">
        <div className="panel-title"><Icon name="block" size={16} /> Mute and saved searches</div>
        <Row label="Mute words" hint="Stories mentioning any of these are hidden everywhere: spoilers, topics or people you're tired of. Comma-separated.">
          <input className="wide-input" value={mute} onChange={(e) => setMute(e.target.value)} placeholder="e.g. spoilers, celebrity gossip" />
        </Row>
        <Row label="Saved searches" hint="Get an alert when a new story mentions one. Comma-separated. You can also add one from Search.">
          <input className="wide-input" value={watches} onChange={(e) => setWatches(e.target.value)} placeholder="e.g. Godot 5, Colts playoff" />
        </Row>
      </div>

      <div className="panel" id="home-layout">
        <div className="panel-title"><Icon name="home" size={16} /> Home</div>
        <p className="muted panel-intro">The lead story is always first. Reorder or hide the sections below it. Changes apply right away.</p>
        <Row label="Your name" hint="Used in the greeting on Home. Leave empty for no name.">
          <input value={s.yourName ?? ''} placeholder="e.g. Will" onChange={(e) => setS({ ...s, yourName: e.target.value })} onBlur={() => look(s)} />
        </Row>
        <ul className="home-layout">
          {sectionOrder(s).map((id, i, arr) => {
            const hidden = s.home.hidden.includes(id)
            const move = (d: number) => {
              const next = [...arr]
              ;[next[i], next[i + d]] = [next[i + d], next[i]]
              void look({ ...s, home: { ...s.home, order: next } })
            }
            return (
              <li key={id} className={hidden ? 'off' : ''}>
                <span className="hl-n">{i + 1}</span>
                <div className="hl-main"><b>{SECTION_LABEL[id][0]}</b><span className="meta-text">{SECTION_LABEL[id][1]}</span></div>
                <button className="icon-btn" title="Move up" disabled={i === 0} onClick={() => move(-1)}><Icon name="up" size={14} /></button>
                <button className="icon-btn" title="Move down" disabled={i === arr.length - 1} onClick={() => move(1)}><Icon name="down" size={14} /></button>
                <Switch checked={!hidden} onChange={(v) => void look({ ...s, home: { ...s.home, hidden: v ? s.home.hidden.filter((x) => x !== id) : [...s.home.hidden, id] } })} />
              </li>
            )
          })}
        </ul>
      </div>

      <div className="panel">
        <div className="panel-title">Topics and projects</div>
        <Row label="Categories" hint="Follow, hide, reorder, and make your own from keywords."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'categories' })}>Edit categories</button></Row>
        <Row label="Projects" hint="What Project Radar watches for."><button className="btn btn-quiet btn-sm" onClick={() => go({ page: 'radar' })}>Edit projects</button></Row>
      </div>

      <div className="panel" id="alerts-startup">
        <div className="panel-title"><Icon name="bell" size={16} /> Alerts and startup</div>
        <p className="muted panel-intro">Windows notifications. Each alert is shown once; nothing is shown for stories you have already seen.</p>
        {([
          ['breaking', 'Breaking news', 'A story spreading fast across independent outlets.'],
          ['radar', 'Project Radar', 'New matches for your projects.'],
          ['followed', 'Followed stories', 'New confirmed details, or a rumor changing status.'],
          ['weather', 'Weather alerts', 'National Weather Service warnings for your place.'],
          ['briefings', 'Briefings', 'Your morning and evening briefing is ready.'],
          ['watches', 'Saved searches', 'A new story mentions one of your saved searches.'],
          ['deals', 'Deal Watch', 'An item you watch hits a real low (not just a "sale" tag) or your target price.'],
          ['feeds', 'Feed problems', 'A source has failed several times in a row.']
        ] as const).map(([k, label, hint]) => (
          <Row key={k} label={label} hint={hint}><Switch checked={s.notify[k]} onChange={(v) => setS({ ...s, notify: { ...s.notify, [k]: v } })} /></Row>
        ))}
        <Row label="Something stopped working" hint="When a line on the Self-check page fails twice in a row."><Switch checked={s.notifyBroken} onChange={(v) => setS({ ...s, notifyBroken: v })} /></Row>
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

      <ScoreAlertsPanel s={s} setS={setS} />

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
        <Row label="Hide low-value items" hint="Promo codes, shopping deals, puzzle hints, lottery numbers, how-to-watch guides and sponsored posts.">
          <Switch checked={s.hideLowValue ?? true} onChange={(v) => setS({ ...s, hideLowValue: v })} />
        </Row>
        <Row label="Download full articles" hint="Better summaries and fact checks. Off uses only the feed's short description.">
          <Switch checked={s.extractPages} onChange={(v) => setS({ ...s, extractPages: v })} />
        </Row>
      </div>

      <div className="panel">
        <div className="panel-title"><Icon name="sports" size={16} /> Sports Center</div>
        <Row label="Spoiler-free fight sports" hint="Hide UFC, boxing and WWE results and PPV outcomes everywhere. They stay under Sports → Fight sports → Results."><Switch checked={s.sports.spoilerFree} onChange={(v) => setS({ ...s, sports: { ...s.sports, spoilerFree: v } })} /></Row>
        <Row label="Leagues" hint="Scores and standings to show.">
          <div className="chips">
            {LEAGUES.map(([id, name]) => (
              <button key={id} className={'chip' + (s.sports.leagues.includes(id) ? ' on' : '')} onClick={() => setS({ ...s, sports: { ...s.sports, leagues: s.sports.leagues.includes(id) ? s.sports.leagues.filter((l) => l !== id) : [...s.sports.leagues, id] } })}>{name}</button>
            ))}
          </div>
        </Row>
        <Row label="Favorite teams" hint="Their games are listed first. Comma-separated names or abbreviations.">
          <input className="wide-input" value={teams} onChange={(e) => setTeams(e.target.value)} placeholder="e.g. Colts, Pacers, Sycamores" />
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
      </div>

      <div className="panel" id="local-ai">
        <div className="panel-title"><Icon name="spark" size={16} /> Local AI <span className="tag">optional</span></div>
        <p className="muted panel-intro">
          Everything works without this. If <a onClick={() => bw().openExternal('https://ollama.com/download')}>Ollama</a> is installed on this PC, Buffalo
          Wire starts it for you. A small local model then writes short “why it matters” notes, checking each line against the article, and
          helps spot opinion pieces the rules are unsure about. That second job waits while a game or other program needs the graphics
          card. Nothing leaves your computer.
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
        <Row label="Analyze top stories ahead of time" hint="After a refresh, writes the analysis for your top 8 stories, only while no game or other program is using the graphics card. If qwen3:8b is installed, it then checks them for mixed-up names.">
          <Switch checked={s.ai.ahead} onChange={(v) => setS({ ...s, ai: { ...s.ai, ahead: v } })} />
        </Row>
        <Row label="Models" hint="In order of preference. The first one installed is used.">
          <input className="wide-input" value={models} onChange={(e) => setModels(e.target.value)} />
        </Row>
        <Row label="Ollama address">
          <input className="wide-input" value={s.ai.baseUrl} onChange={(e) => setS({ ...s, ai: { ...s.ai, baseUrl: e.target.value } })} />
        </Row>
      </div>

      <StoragePanel />
      <BackupPanel s={s} setS={setS} />
      <UpdatePanel s={s} setS={setS} packaged={!!info?.packaged} />
      <DiagnosticsPanel />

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

/** Jump list built from the panels on the page, so a new panel shows up here by itself. */
function SectionMenu() {
  const [items, setItems] = useState<{ el: Element; label: string }[]>([])
  useEffect(() => {
    const t = setTimeout(() => setItems([...document.querySelectorAll('.content-inner .panel > .panel-title')].map((el) => ({ el: el.parentElement!, label: [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('').trim() })).filter((x) => x.label)), 50)
    return () => clearTimeout(t)
  }, [])
  return <div className="chips settings-menu">{items.map((x) => <button key={x.label} className="chip" onClick={() => x.el.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{x.label}</button>)}</div>
}
