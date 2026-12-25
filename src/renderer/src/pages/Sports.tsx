import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Settings, type FightEvent, type FightsData, type RaceEvent, type StoryCard, type WweEvent, type SlapEvent, type WwePastEvent, type WweMatch } from '../api'
import type { Go } from '../nav'
import { Empty, Skeleton } from '../components/Bits'
import { Icon } from '../components/Icon'
import { Tile } from './Home'
import { Scores } from './Center'
import { TeamPanel } from '../components/TeamPanel'
import { Face, SportMark, TeamMark, TvList, useSportLogos } from '../components/SportArt'

type Kind = 'all' | 'team' | 'race' | 'fight'
interface Sport { id: string; /** Behind the More button unless it is picked or followed. */ more?: boolean; label: string; short?: string; kind: Kind; /** Stories matching this are not about this sport even if `re` matches. */ not?: RegExp; re?: RegExp; league?: string; org?: string }

/** The sport picker. Story matching is by league and team names in the headline and summary. */
const SPORTS: Sport[] = [
  { id: 'all', label: 'All sports', short: 'All', kind: 'all' },
  { id: 'nfl', label: 'NFL', kind: 'team', league: 'nfl', re: /\b(NFL|Super Bowl|Colts|Bears|Packers|Chiefs|Bills|Patriots|Cowboys|Eagles|Steelers|Ravens|Bengals|Browns|Texans|Titans|Jaguars|Broncos|Raiders|Chargers|49ers|Seahawks|Rams|Lions|Vikings|Saints|Falcons|Buccaneers|Commanders|Dolphins|Giants|Jets|Cardinals|Panthers|Bucs)\b/, not: /\b(college football|NCAA|CFP|Heisman|bowl game)\b/i },
  { id: 'ncaaf', label: 'College Football', short: 'NCAAF', kind: 'team', league: 'ncaaf', re: /\b(college football|CFP|Heisman|bowl game|Big Ten|SEC|Big 12|Notre Dame|Hoosiers|Purdue|Sycamores)\b/ },
  { id: 'nba', label: 'NBA', kind: 'team', league: 'nba', re: /\b(NBA|Pacers|Lakers|Celtics|Warriors|Knicks|Bulls|Bucks|Cavaliers|76ers|Raptors|Hornets|Wizards|Pistons|Thunder|Nuggets|Timberwolves|Mavericks|Rockets|Spurs|Grizzlies|Pelicans|Suns|Clippers|Trail Blazers)\b/ },
  { id: 'wnba', label: 'WNBA', kind: 'team', league: 'wnba', re: /\b(WNBA|Indiana Fever|Caitlin Clark|Las Vegas Aces|New York Liberty|Chicago Sky|Minnesota Lynx|Phoenix Mercury|Seattle Storm|Valkyries)\b/ },
  { id: 'nhl', label: 'NHL', kind: 'team', league: 'nhl', re: /\b(NHL|Stanley Cup|Blackhawks|Red Wings|Bruins|Maple Leafs|Canadiens|Penguins|Flyers|Islanders|Capitals|Lightning|Hurricanes|Blue Jackets|Predators|Avalanche|Oilers|Flames|Canucks|Kraken|Golden Knights|Sabres|hockey)\b/ },
  { id: 'mlb', label: 'MLB', kind: 'team', league: 'mlb', re: /\b(MLB|World Series|Cubs|White Sox|Yankees|Red Sox|Dodgers|Mets|Braves|Astros|Phillies|Padres|Mariners|Guardians|Brewers|Pirates|Orioles|Blue Jays|Diamondbacks|Marlins|baseball|pitcher|home run)\b/ },
  { id: 'mls', label: 'MLS', kind: 'team', league: 'mls', re: /\b(MLS|Major League Soccer|Inter Miami|Messi|LA Galaxy|LAFC|Sounders|Columbus Crew|FC Cincinnati|Chicago Fire|Atlanta United|Nashville SC|Portland Timbers|Real Salt Lake|NYCFC|Red Bulls|Philadelphia Union|Austin FC|Orlando City|St\. Louis City|Minnesota United|Toronto FC|Whitecaps|Houston Dynamo|FC Dallas|Sporting Kansas City|Colorado Rapids|Earthquakes|San Diego FC|D\.C\. United|New England Revolution|Charlotte FC)\b/ },
  { id: 'epl', label: 'Premier League', short: 'EPL', kind: 'team', league: 'epl', re: /\b(Premier League|EPL|Arsenal|Aston Villa|Bournemouth|Brentford|Brighton|Burnley|Chelsea|Crystal Palace|Everton|Fulham|Leeds United|Liverpool|Manchester City|Man City|Manchester United|Man United|Newcastle United|Nottingham Forest|Sunderland|Tottenham|Spurs|West Ham|Wolves|Wolverhampton)\b/ },
  { id: 'ncaam', label: "Men's College Basketball", short: 'NCAAM', kind: 'team', more: true, league: 'ncaam', re: /\b(college basketball|March Madness|Final Four|NCAA Tournament|Hoosiers|Boilermakers|Sycamores)\b/i, not: /\b(women'?s|WNBA|NBA|football|CFP)\b/i },
  { id: 'ncaaw', label: "Women's College Basketball", short: 'NCAAW', kind: 'team', more: true, league: 'ncaaw', re: /\bwomen'?s (college )?basketball\b/i, not: /\b(WNBA)\b/ },
  { id: 'laliga', label: 'La Liga', short: 'La Liga', kind: 'team', more: true, league: 'laliga', re: /\b(La Liga|LaLiga|Real Madrid|Barcelona|Atl[eé]tico Madrid|Sevilla|Villarreal|Real Sociedad|Real Betis)\b/ },
  { id: 'bundesliga', label: 'Bundesliga', short: 'Bundesliga', kind: 'team', more: true, league: 'bundesliga', re: /\b(Bundesliga|Bayern Munich|Borussia|Dortmund|Leverkusen|RB Leipzig)\b/ },
  { id: 'seriea', label: 'Serie A', short: 'Serie A', kind: 'team', more: true, league: 'seriea', re: /\b(Serie A|Juventus|Inter Milan|AC Milan|Napoli|AS Roma|Lazio|Atalanta)\b/ },
  { id: 'ligamx', label: 'Liga MX', short: 'Liga MX', kind: 'team', more: true, league: 'ligamx', re: /\b(Liga MX|Club Am[eé]rica|Chivas|Cruz Azul|Tigres UANL|Pumas UNAM)\b/ },
  { id: 'nwsl', label: 'NWSL', short: 'NWSL', kind: 'team', more: true, league: 'nwsl', re: /\bNWSL\b/ },
  { id: 'ufl', label: 'UFL', short: 'UFL', kind: 'team', more: true, league: 'ufl', re: /\bUFL\b/ },
  { id: 'nascar', label: 'NASCAR', kind: 'race', re: /\b(NASCAR|Daytona|Talladega|Cup Series|Xfinity|stock car)\b/i },
  { id: 'f1', label: 'Formula 1', short: 'F1', kind: 'race', re: /\b(F1|Formula 1|Formula One|Grand Prix|Verstappen|Leclerc|Piastri|Lando Norris|FIA)\b/ },
  { id: 'indycar', label: 'IndyCar', kind: 'race', re: /\b(IndyCar|Indy 500|Indianapolis 500|Indianapolis Motor Speedway)\b/i },
  { id: 'ufc', label: 'UFC / MMA', short: 'UFC', kind: 'fight', org: 'ufc', re: /\b(UFC|MMA|Bellator|PFL|Dana White|octagon)\b/ },
  { id: 'boxing', label: 'Boxing', kind: 'fight', re: /\b(boxing|boxer|WBC|WBA|IBF|WBO|heavyweight champion|Canelo|Usyk)\b/i, not: /\b(UFC|MMA|octagon|PFL|Bellator)\b/ },
  { id: 'wwe', label: 'WWE / Wrestling', short: 'WWE', kind: 'fight', re: /\b(WWE|AEW|NXT|SmackDown|Monday Night Raw|RAW|WrestleMania|SummerSlam|Royal Rumble|pro wrestling|professional wrestling|TNA Wrestling)\b/ },
  { id: 'slap', label: 'Power Slap', short: 'Slap', kind: 'fight', re: /\b(Power Slap|slap fight(ing|er)?)\b/i }
]
const GROUPS: [string, Kind[]][] = [['', ['all']], ['Teams', ['team']], ['Racing', ['race']], ['Fights', ['fight']]]

/** Which sport a story is about (first match), for the picture on stories without a photo. */
const matches = (sp: Sport, t: string) => !!sp.re && sp.re.test(t) && !(sp.not && sp.not.test(t))
const sportOf = (s: StoryCard): Sport => SPORTS.find((x) => matches(x, `${s.title} ${s.summary.join(' ')}`)) ?? SPORTS[0]
const plate = (s: StoryCard, logos: ReturnType<typeof useSportLogos>) => {
  const sp = sportOf(s)
  if (!logos[sp.id]) return undefined
  return <div className={'sport-plate k-' + sp.kind}><SportMark id={sp.id} logos={logos} size={64} /><span>{sp.label}</span></div>
}
const text = (s: StoryCard) => `${s.title} ${s.summary.join(' ')}`
const when = (t: number) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Sports: pick a sport, read its stories, then open Results / Standings for it. */
export function Sports({ go, version }: { go: Go; version: number }) {
  const [sportId, setSportId] = useState(localStorage.getItem('bw.sport') ?? 'all')
  const sport = SPORTS.find((s) => s.id === sportId) ?? SPORTS[0]
  const [tab, setTab] = useState<'stories' | 'results' | 'standings' | 'upcoming' | 'following'>(() => {
    // The command bar and Home's team cards can ask for a tab once.
    const t = localStorage.getItem('bw.sportTab')
    localStorage.removeItem('bw.sportTab')
    return (t as 'following') || 'stories'
  })
  const [stories, setStories] = useState<StoryCard[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [more, setMore] = useState(false)
  const logos = useSportLogos()
  useEffect(() => void bw().sportsStories().then(setStories, () => setStories([])), [version])
  useEffect(() => void bw().settings().then(setSettings), [])
  const pick = (id: string) => {
    const next = SPORTS.find((s) => s.id === id) ?? SPORTS[0]
    setSportId(id)
    localStorage.setItem('bw.sport', id)
    // Stay on the same tab (e.g. Results) unless the new sport does not have it.
    if (tab === 'standings' && next.kind !== 'team') setTab('results')
  }
  const follows = (settings?.sports.follows ?? []).filter((f) => sport.kind === 'all' || f.sport === sport.id)
  const followRe = follows.length ? new RegExp(`\\b(${follows.map((f) => f.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null
  const isFollowed = (s: StoryCard) => !!followRe && followRe.test(text(s))
  const mine = (stories ?? []).filter((s) => !sport.re || matches(sport, text(s)) || isFollowed(s)).sort((a, b) => Number(isFollowed(b)) - Number(isFollowed(a)))
  const followedStories = mine.filter(isFollowed)
  const open = (s: StoryCard) => go({ page: 'center', center: 'sports', storyId: s.id })
  const saveFollows = async (next: { sport: string; name: string }[], team?: { add?: string; remove?: string }) => {
    if (!settings) return
    let teams = settings.sports.teams
    if (team?.add && !teams.includes(team.add)) teams = [...teams, team.add]
    if (team?.remove) teams = teams.filter((t) => t !== team.remove)
    setSettings(await bw().saveSettings({ ...settings, sports: { ...settings.sports, follows: next, teams } }))
  }
  const addFollow = (name: string) => {
    const n = name.trim()
    if (!n || !settings || sport.kind === 'all') return
    if (settings.sports.follows.some((f) => f.sport === sport.id && f.name.toLowerCase() === n.toLowerCase())) return
    void saveFollows([...settings.sports.follows, { sport: sport.id, name: n }], sport.kind === 'team' ? { add: n } : undefined)
  }
  const removeFollow = (f: { sport: string; name: string }) => settings && void saveFollows(settings.sports.follows.filter((x) => x !== f), { remove: f.name })
  const followWhat = sport.kind === 'team' ? 'team or player' : sport.kind === 'race' ? 'driver or team' : sport.kind === 'fight' ? 'fighter or wrestler' : ''

  const tabs: [typeof tab, string][] = [
    ['stories', 'News'],
    ['upcoming', 'Upcoming'],
    ['results', 'Results'],
    ...(sport.kind === 'team' ? [['standings', 'Standings']] as [typeof tab, string][] : []),
    ['following', 'Following']
  ]

  return (
    <div className="page wide sports-page">
      <header className="masthead">
        <div className="eyebrow">Sports</div>
        <div className="masthead-row"><h1 className="page-title sport-title"><SportMark id={sport.id} logos={logos} size={40} />{sport.kind === 'all' ? 'Sports' : sport.label}</h1></div>
      </header>
      <nav className="sport-picker one-line" aria-label="Pick a sport">
        {GROUPS.map(([g, kinds], gi) => (
          <div key={g || 'all'} className="sport-group" title={g || undefined}>
            {gi > 0 && <span className="sport-sep" aria-hidden />}
            {SPORTS.filter((s) => kinds.includes(s.kind) && (!s.more || more || s.id === sport.id || settings?.sports.follows.some((f) => f.sport === s.id))).map((s) => (
              <button key={s.id} className={'chip sport-chip' + (s.id === sport.id ? ' on' : '')} title={s.label} onClick={() => pick(s.id)}>
                <SportMark id={s.id} logos={logos} />
                {s.short ?? s.label}
              </button>
            ))}
            {g === 'Teams' && <button className="chip sport-chip" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer' : 'More leagues'}</button>}
          </div>
        ))}
      </nav>
      <div className="tab-row" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'tab-btn' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
            {label}{t === 'stories' && stories && <span className="tab-count">{mine.length}</span>}{t === 'following' && <span className="tab-count">{follows.length}</span>}
          </button>
        ))}
        {sport.kind === 'fight' && <><span className="grow" /><span className="meta-text"><Icon name="shield" size={12} /> Spoiler-free: results only on the Results tab</span></>}
      </div>

      {tab === 'stories' && <p className="meta-text tab-note">{sport.kind === 'all' ? 'Every sports story, newest first. Pick a sport above to narrow it.' : `${sport.label} stories, newest first${follows.length ? ', with who you follow on top' : ''}.`}{sport.kind === 'fight' ? ' Result headlines are held back until you open Results.' : ''}</p>}
      {tab === 'stories' && (!stories ? <Skeleton lines={4} /> : !mine.length ? (
        <Empty icon="sports" title={`No ${sport.kind === 'all' ? 'sports' : sport.label} stories right now`}>Refresh to pull the latest. Turn on more sports sources on the Sources page.</Empty>
      ) : (
        <div className="grid-3 fill">{mine.slice(0, 45).map((s) => <Tile key={s.id} s={s} onOpen={open} why plate={plate(s, logos)} />)}</div>
      ))}
      {(tab === 'upcoming' || tab === 'results') && sport.kind === 'team' && <Scores key={sport.id + tab} only={sport.league} show={tab} />}
      {(tab === 'upcoming' || tab === 'results') && sport.kind === 'all' && <AllSports key={tab} followed={(settings?.sports.follows ?? []).map((f) => f.sport)} mode={tab} open={open} logos={logos} />}
      {tab === 'standings' && sport.kind === 'team' && <Scores key={sport.id + 's'} only={sport.league} startTab="standings" standingsOnly />}
      {(tab === 'upcoming' || tab === 'results') && sport.kind === 'race' && <Races key={sport.id + tab} series={sport.id} mode={tab} follows={follows.map((f) => f.name)} />}
      {sport.kind === 'fight' && (tab === 'upcoming' || tab === 'results') && <Fights key={sport.id + tab} sport={sport} mode={tab} open={open} news={mine} logos={logos} />}
      {tab === 'following' && (
        <div className="sport-follow">
          {sport.kind !== 'all' && <FollowBox key={sport.id} what={followWhat} onAdd={addFollow} league={sport.kind === 'team' ? sport.league : undefined} />}
          <div className="chips">
            {follows.map((f) => <span key={f.sport + f.name} className="chip on follow-chip">{SPORTS.find((x) => x.id === f.sport)?.kind === 'team' ? <TeamMark name={f.name} sport={f.sport} size={20} /> : <Face name={f.name} sport={f.sport} size={20} on />}{sport.kind === 'all' && <span className="meta-text">{SPORTS.find((s) => s.id === f.sport)?.label} · </span>}{f.name} <button className="chip-x" title="Stop following" onClick={() => removeFollow(f)}><Icon name="x" size={11} /></button></span>)}
          </div>
          {!follows.length ? (
            <p className="muted small-text">{sport.kind === 'all' ? 'Pick a sport above, then follow a team, driver, player or fighter.' : `Follow a ${followWhat} and their news, games and results gather here.`}</p>
          ) : (
            <>
              {sport.kind === 'team' && follows.map((f) => <TeamPanel key={f.name} league={sport.league!} name={f.name} />)}
              {sport.kind === 'team' && <p className="meta-text tab-note">Each team you follow gets its schedule, scores and division and conference standings. Players you follow show up in the news below.</p>}
              {sport.kind === 'race' && <><h2 className="wx-h">Latest race results</h2><Races key={sport.id + 'f'} series={sport.id} mode="results" follows={follows.map((f) => f.name)} /></>}
              {sport.kind === 'fight' && (sport.org || sport.id === 'boxing') && <FollowedFights sport={sport} names={follows.map((f) => f.name)} />}
              <h2 className="wx-h">News about who you follow</h2>
              {followedStories.length ? <div className="grid-3 fill">{followedStories.slice(0, 30).map((s) => <Tile key={s.id} s={s} onOpen={open} why plate={plate(s, logos)} />)}</div> : <p className="muted small-text">No stories mention them right now.</p>}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function FollowBox({ what, onAdd, league }: { what: string; onAdd: (name: string) => void; /** Suggests this league's teams while typing. */ league?: string }) {
  const [v, setV] = useState('')
  const [teams, setTeams] = useState<string[]>([])
  useEffect(() => {
    if (league) void bw().teamDirectory(league).then((t) => setTeams(t.map((x) => x.name)), () => null)
  }, [league])
  const add = () => (onAdd(v), setV(''))
  return (
    <div className="deal-add small">
      <Icon name="star" size={15} />
      <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={league ? 'Start typing a team or player name' : `Follow a ${what}, e.g. a name as headlines write it`} list={teams.length ? 'follow-teams' : undefined} />
      {teams.length > 0 && <datalist id="follow-teams">{teams.map((t) => <option key={t} value={t} />)}</datalist>}
      <button className="btn btn-sm btn-accent" disabled={!v.trim()} onClick={add}><Icon name="plus" size={13} /> Follow</button>
    </div>
  )
}

function Races({ series, mode, follows }: { series: string; mode: 'upcoming' | 'results'; follows: string[] }) {
  const [d, setD] = useState<{ events: RaceEvent[]; error: string | null; illustrative: boolean } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => void bw().races(series).then(setD, (e) => setErr(errMsg(e))), [series])
  if (err) return <p className="meta-text error">{err}</p>
  if (!d) return <Skeleton lines={3} />
  const past = d.events.filter((e) => e.state !== 'pre').reverse()
  const next = d.events.filter((e) => e.state === 'pre')
  return (
    <div className="races">
      {d.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up races for demo mode. Real schedules load from ESPN when online.</div>}
      {d.error && <p className="meta-text error">{d.error}</p>}
      {mode === 'results' && <div className="fight-grid">
        {past.slice(0, 6).map((e) => (
          <div key={e.id} className="fight-card">
            <div className="fight-org">{e.state === 'in' ? <span className="live-dot">live</span> : 'Final'}</div>
            <div className="fight-name">{e.name}</div>
            <div className="meta-text">{when(e.start)}{e.track ? ` · ${e.track}` : ''}</div>
            <ol className="race-results">{e.results.map((r) => <li key={r.pos} className={follows.some((f) => r.name.toLowerCase().includes(f.toLowerCase())) ? 'followed' : ''}><b>{r.pos}</b><Face name={r.name} src={r.photo} sport={series} size={26} />{r.name}{r.car ? <span className="meta-text car-no">#{r.car}</span> : null}</li>)}</ol>
          </div>
        ))}
      </div>}
      {mode === 'results' && !past.length && !d.error && <p className="muted small-text">No recent race results (off-season).</p>}
      {mode === 'upcoming' && next.length > 0 && <div className="fight-grid">{next.slice(0, 12).map((e, i) => (
        <div key={e.id} className={'fight-card event-card' + (i === 0 ? ' next' : '')}>
          <div className="fight-org">{i === 0 ? 'Next race' : 'Upcoming'}</div>
          <div className="fight-name">{e.name}</div>
          <div className="event-facts">
            <span><Icon name="clock" size={13} /> {when(e.start)}</span>
            {e.track && <span><Icon name="pin" size={13} /> {e.track}</span>}
          </div>
          <TvList names={e.tv} />
        </div>
      ))}</div>}
      {mode === 'upcoming' && !next.length && !d.error && <p className="muted small-text">No upcoming races in the schedule feed yet.</p>}
    </div>
  )
}

const PREVIEW = /\b(preview|card|lineup|set for|announced|booked|tonight|this weekend|Saturday|Sunday|Friday|PPV|pay-per-view|Premium Live Event|how to watch|start time|odds|tickets|press conference|weigh-ins?|face[- ]off)\b/i

function Fights({ sport, mode, open, news, logos }: { sport: Sport; mode: 'upcoming' | 'results'; open: (s: StoryCard) => void; news: StoryCard[]; logos: ReturnType<typeof useSportLogos> }) {
  const [d, setD] = useState<FightsData | null>(null)
  const [reveal, setReveal] = useState(false)
  useEffect(() => void bw().fights().then(setD), [])
  if (!d) return <Skeleton lines={3} />
  // ESPN only has MMA cards (UFC, PFL). WWE (wwe.com), boxing (ESPN's schedule page) and Power Slap (Wikipedia) have their own lists below.
  const events = sport.org ? d.events.filter((e) => e.org === sport.org || (sport.org === 'ufc' && e.org === 'pfl')).sort((a, b) => a.start - b.start) : []
  if (mode === 'upcoming') {
    const up = events.filter((e) => e.state !== 'post')
    const previews = news.filter((s) => PREVIEW.test(s.title)).slice(0, 15)
    return (
      <>
        {sport.id === 'wwe' && <WweEvents />}
        {sport.id === 'boxing' && <BoxingCards />}
        {sport.id === 'slap' && <SlapEvents mode="upcoming" />}
        {up.length > 0 && <div className="fight-grid">{up.map((e) => <Card key={e.id} e={e} showWinners={false} />)}</div>}
        {previews.length > 0 && <><h2 className="wx-h">Upcoming events in the news</h2><div className="grid-3 fill">{previews.map((s) => <Tile key={s.id} s={s} onOpen={open} plate={plate(s, logos)} />)}</div></>}
        {!up.length && !previews.length && !['wwe', 'boxing', 'slap'].includes(sport.id) && <p className="muted small-text">No upcoming {sport.label} events found yet.{sport.org ? '' : ' There is no free schedule feed for this one, so upcoming events come from the news.'}</p>}
      </>
    )
  }
  if (!reveal)
    return (
      <div className="fight-reveal">
        <p>{sport.label} results are hidden so nothing gets spoiled.</p>
        <button className="btn btn-accent" onClick={() => setReveal(true)}><Icon name="why" size={14} /> Show results</button>
      </div>
    )
  const past = events.filter((e) => e.state === 'post').reverse()
  const res = d.results.filter((s) => !sport.re || sport.re.test(text(s)))
  return (
    <>
      {d.illustrative && !['wwe', 'slap'].includes(sport.id) && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up fighters and results for demo mode.</div>}
      {sport.id === 'wwe' && <WweResults />}
      {sport.id === 'slap' && <SlapEvents mode="past" />}
      {past.length > 0 && <div className="fight-grid">{past.map((e) => <Card key={e.id} e={e} showWinners />)}</div>}
      {res.length > 0 && <ul className="fight-news">{res.map((s) => <li key={s.id}><button className="link-btn" onClick={() => open(s)}>{s.title}</button> <span className="meta-text">{s.sourceNames[0]} · {ago(s.lastUpdated)}</span></li>)}</ul>}
      {!past.length && !res.length && sport.id !== 'wwe' && sport.id !== 'slap' && <p className="muted small-text">No {sport.label} results yet.</p>}
    </>
  )
}

/** Every sport on one page: games (all leagues), races and fights, upcoming or results. */
function AllSports({ mode, open, logos, followed }: { followed: string[]; mode: 'upcoming' | 'results'; open: (s: StoryCard) => void; logos: ReturnType<typeof useSportLogos> }) {
  const sec = (sp: Sport) => <h2 className="wx-h sport-sec"><SportMark id={sp.id} logos={logos} size={20} />{sp.label}</h2>
  const S = (id: string) => SPORTS.find((x) => x.id === id)!
  return (
    <div className="all-sports">
      <Scores key={'all' + mode} show={mode} leagues={SPORTS.filter((x) => x.league && (!x.more || followed.includes(x.id))).map((x) => x.league!)} />
      {['nascar', 'f1', 'indycar'].map((id) => <section key={id}>{sec(S(id))}<Races series={id} mode={mode} follows={[]} /></section>)}
      <section>{sec(S('ufc'))}<Fights sport={S('ufc')} mode={mode} open={open} news={[]} logos={logos} /></section>
      {mode === 'upcoming' && <section>{sec(S('boxing'))}<BoxingCards /></section>}
      {mode === 'upcoming' && <section>{sec(S('wwe'))}<WweEvents /></section>}
      {mode === 'upcoming' && <section>{sec(S('slap'))}<SlapEvents mode="upcoming" /></section>}
    </div>
  )
}

/** Upcoming cards that include someone you follow (spoiler-free: no results here). */
function FollowedFights({ sport, names }: { sport: Sport; names: string[] }) {
  const [events, setEvents] = useState<FightEvent[] | null>(null)
  useEffect(() => {
    const p = sport.id === 'boxing' ? bw().boxing().then((d) => d.events) : bw().fights().then((d) => d.events.filter((e) => e.org === sport.org || (sport.org === 'ufc' && e.org === 'pfl')))
    void p.then(setEvents, () => setEvents([]))
  }, [sport.id])
  if (!events) return null
  const hit = (n: string) => names.some((f) => n.toLowerCase().includes(f.toLowerCase()) || f.toLowerCase().includes(n.toLowerCase()))
  const mine = events.filter((e) => e.state !== 'post' && e.bouts.some((b) => hit(b.red) || hit(b.blue))).map((e) => ({ ...e, bouts: e.bouts.filter((b) => hit(b.red) || hit(b.blue)) }))
  return (
    <>
      <h2 className="wx-h">Upcoming fights</h2>
      {mine.length ? <div className="fight-grid">{mine.map((e) => <Card key={e.id} e={e} showWinners={false} />)}</div> : <p className="muted small-text">No scheduled fights for them yet.</p>}
    </>
  )
}

/** Upcoming boxing cards from ESPN's boxing schedule page. */
function BoxingCards() {
  const [d, setD] = useState<{ events: FightEvent[]; error: string | null; illustrative: boolean } | null>(null)
  useEffect(() => void bw().boxing().then(setD, (e) => setD({ events: [], error: errMsg(e), illustrative: false })), [])
  if (!d) return <Skeleton lines={3} />
  return (
    <>
      {d.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up boxers for demo mode. Real cards load from ESPN's boxing schedule when online.</div>}
      {d.error && <p className="meta-text error">Couldn't read ESPN's boxing schedule: {d.error}</p>}
      {!d.error && !d.events.length && <p className="muted small-text">ESPN's boxing schedule lists no upcoming cards right now.</p>}
      {d.events.length > 0 && <div className="fight-grid">{d.events.slice(0, 18).map((e) => <Card key={e.id} e={e} showWinners={false} />)}</div>}
      {d.events.length > 0 && <p className="meta-text tab-note">From ESPN's boxing schedule. It lists dates and cities; start times are announced closer to fight night.</p>}
    </>
  )
}

/** Power Slap events from the events table on Wikipedia's Power Slap article. */
function SlapEvents({ mode }: { mode: 'upcoming' | 'past' }) {
  const [d, setD] = useState<{ upcoming: SlapEvent[]; past: SlapEvent[]; error: string | null; illustrative: boolean } | null>(null)
  useEffect(() => void bw().powerSlap().then(setD, (e) => setD({ upcoming: [], past: [], error: errMsg(e), illustrative: false })), [])
  if (!d) return <Skeleton lines={2} />
  const list = mode === 'upcoming' ? d.upcoming : d.past
  const day = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <>
      {d.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up events for demo mode. Real events load from Wikipedia when online.</div>}
      {d.error && <p className="meta-text error">Couldn't read the Power Slap schedule: {d.error}</p>}
      {!d.error && !list.length && <p className="muted small-text">{mode === 'upcoming' ? 'No upcoming Power Slap events are listed yet.' : 'No past Power Slap events found.'}</p>}
      {list.length > 0 && <div className="fight-grid">{list.map((e, i) => (
        <div key={e.name} className={'fight-card event-card' + (mode === 'upcoming' && i === 0 ? ' next' : '')}>
          <div className="fight-org">Power Slap{e.number ? ` ${e.number}` : ''}</div>
          <div className="fight-name">{e.name.replace(/^Power Slap \d+:\s*/, '')}</div>
          <div className="event-facts">
            <span><Icon name="clock" size={13} /> {day(e.day)}</span>
            {(e.venue || e.city) && <span><Icon name="pin" size={13} /> {[e.venue, e.city].filter(Boolean).join(', ')}</span>}
          </div>
          <div><button className="link-btn" onClick={() => void bw().openExternal(e.url)}>Event details <Icon name="external" size={12} /></button></div>
        </div>
      ))}</div>}
      {list.length > 0 && <p className="meta-text tab-note">From the events table on Wikipedia's Power Slap article. Start times and streaming are announced by Power Slap closer to the date.</p>}
    </>
  )
}

/** Recent WWE premium live events. Each card's matches load only when you ask for them. */
function WweResults() {
  const [d, setD] = useState<{ events: WwePastEvent[]; error: string | null; illustrative: boolean } | null>(null)
  const [open, setOpen] = useState<Record<string, { matches: WweMatch[]; error: string | null } | 'loading'>>({})
  useEffect(() => void bw().wweResults().then(setD, (e) => setD({ events: [], error: errMsg(e), illustrative: false })), [])
  if (!d) return <Skeleton lines={2} />
  const show = async (e: WwePastEvent) => {
    if (!e.page) return
    setOpen((o) => ({ ...o, [e.name]: 'loading' }))
    const r = await bw().wweMatches(e.page).catch((err) => ({ matches: [], error: errMsg(err) }))
    setOpen((o) => ({ ...o, [e.name]: r }))
  }
  return (
    <>
      {d.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up event and results for demo mode.</div>}
      {d.error && <p className="meta-text error">Couldn't read WWE results: {d.error}</p>}
      {!d.error && !d.events.length && <p className="muted small-text">No WWE premium live events in the last few weeks.</p>}
      <div className="wwe-results">
        {d.events.map((e) => {
          const o = open[e.name]
          return (
            <div key={e.name} className="fight-card event-card">
              <div className="fight-org">WWE · {new Date(e.day).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</div>
              <div className="fight-name">{e.name}</div>
              {(e.venue || e.city) && <div className="event-facts"><span><Icon name="pin" size={13} /> {[e.venue, e.city].filter(Boolean).join(', ')}</span></div>}
              {!o && e.page && <div><button className="btn btn-quiet btn-sm" onClick={() => void show(e)}>Show match results</button></div>}
              {o === 'loading' && <p className="meta-text">Loading…</p>}
              {o && o !== 'loading' && o.error && <p className="meta-text error">{o.error}</p>}
              {o && o !== 'loading' && !o.error && !o.matches.length && <p className="meta-text">No results table on this event's page yet.</p>}
              {o && o !== 'loading' && o.matches.length > 0 && (
                <ol className="wwe-matches">
                  {o.matches.map((m, i) => (
                    <li key={i}><span className="wm-result">{m.result}</span><span className="meta-text">{[m.preshow ? 'Pre-show' : '', m.stipulation, m.time].filter(Boolean).join(' · ')}</span></li>
                  ))}
                </ol>
              )}
            </div>
          )
        })}
      </div>
      {d.events.length > 0 && <p className="meta-text tab-note">Premium live events from Wikipedia's WWE event list; match results come from each event's article.</p>}
    </>
  )
}

/** Upcoming WWE shows from wwe.com: Raw, SmackDown, NXT, premium live events and live tours. */
function WweEvents() {
  const [d, setD] = useState<{ events: WweEvent[]; error: string | null; illustrative: boolean } | null>(null)
  useEffect(() => void bw().wweEvents().then(setD, (e) => setD({ events: [], error: errMsg(e), illustrative: false })), [])
  if (!d) return <Skeleton lines={3} />
  return (
    <>
      {d.illustrative && <div className="demo-banner"><Icon name="alert" size={14} /> Illustrative: made-up shows for demo mode. Real events load from wwe.com when online.</div>}
      {d.error && <p className="meta-text error">Couldn't read wwe.com/events: {d.error}</p>}
      {!d.error && !d.events.length && <p className="muted small-text">wwe.com lists no upcoming events right now.</p>}
      {d.events.length > 0 && <div className="fight-grid">{d.events.slice(0, 24).map((e, i) => (
        <div key={e.id} className={'fight-card event-card' + (i === 0 ? ' next' : '')}>
          <div className="fight-org">WWE{e.tv.length ? '' : ' · live event'}</div>
          <div className="fight-name">{e.name}</div>
          <div className="event-facts">
            <span><Icon name="clock" size={13} /> {e.date}{e.time ? `, ${e.time} local time` : ''}</span>
            {(e.venue || e.city) && <span><Icon name="pin" size={13} /> {[e.venue, e.city].filter(Boolean).join(', ')}</span>}
          </div>
          {e.tv.length ? <TvList names={e.tv} /> : <span className="meta-text">Not televised</span>}
          <div><button className="link-btn" onClick={() => void bw().openExternal(e.url)}>Event page and tickets <Icon name="external" size={12} /></button></div>
        </div>
      ))}</div>}
      <p className="meta-text tab-note">From wwe.com/events. TV is where WWE says each show airs in the U.S.</p>
    </>
  )
}

function Card({ e, showWinners }: { e: FightEvent; showWinners: boolean }) {
  const sport = e.org === 'boxing' ? 'boxing' : 'ufc' // photo search context: boxer or mixed martial artist
  const [all, setAll] = useState(false)
  return (
    <div className="fight-card">
      <div className="fight-org">{e.org === 'boxing' ? 'Boxing' : e.org.toUpperCase()}{e.state === 'in' && <span className="live-dot">live</span>}</div>
      <div className="fight-name">{e.name}</div>
      <div className="event-facts">
        <span><Icon name="clock" size={13} /> {e.dateOnly ? new Date(e.start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : when(e.start)}</span>
        {e.venue && <span><Icon name="pin" size={13} /> {e.venue}</span>}
      </div>
      <TvList names={e.tv} />
      <ul className="bouts">
        {e.bouts.slice(0, all ? e.bouts.length : 5).map((b, i) => (
          <li key={i}>
            <div className="bout-row">
              <span className={'fighter' + (showWinners && b.winner === b.red ? ' won' : '')}><Face name={b.red} src={b.redPhoto} sport={sport} size={i === 0 ? 40 : 30} />{b.red}</span>
              <i>vs</i>
              <span className={'fighter right' + (showWinners && b.winner === b.blue ? ' won' : '')}>{b.blue}<Face name={b.blue} src={b.bluePhoto} sport={sport} size={i === 0 ? 40 : 30} /></span>
            </div>
            {b.note && <div className="meta-text bout-note">{b.note}</div>}
            {showWinners && b.method && <div className="bout-result">{b.winner} · {b.method}</div>}
          </li>
        ))}
      </ul>
      {e.bouts.length > 5 && <button className="link-btn bouts-more" onClick={() => setAll(!all)}>{all ? 'Show main card only' : `Show all ${e.bouts.length} bouts`}</button>}
    </div>
  )
}
