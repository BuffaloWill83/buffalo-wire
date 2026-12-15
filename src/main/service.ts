// App logic between the database, the Truehorn pipeline and the UI. No Electron imports here.

import {
  fetchAlerts,
  fetchForecast,
  type Forecast,
  type WeatherAlert,
  resolveFeedInput,
  findDeadline,
  LEAGUES,
  fetchScoreboard,
  fetchStandings,
  type Game,
  opportunityKinds,
  type OpportunityKind,
  rumorEvidence,
  rumorStatus,
  type RumorArticle,
  type StandingGroup,
  GENERAL_CATEGORIES,
  lowValueReason,
  OllamaProvider, parseAnalysis, type AnalysisSections, emergingTopics, type EmergingTopic, type FeedItem, interestMatch, rankStory, run, sunTimes, type Article, type ModelStatus, type Progress, type Source, type Story } from 'truehorn'
import type { Db, Followed, Place, Project, Rumor, SearchHit, Settings } from './db'
import { CENTERS, type CenterId } from './centers'

export interface StoryCard extends Story {
  rank: number
  matched: string[]
  feedback: number
  sourceNames: string[]
  category: string
  saved: boolean
  /** Updated within the last hour. */
  live: boolean
  /** New coverage keeps arriving (multiple articles, latest in the last 3 hours). */
  developing: boolean
  /** Fast-spreading: first seen in the last 3 hours and already 3+ independent outlets. */
  breaking: boolean
  /** Plain-language reasons this story is shown to you, most personal first. */
  reasons: string[]
  /** Set when Rumor Watch tracks this story; the UI shows the rumor status instead of "corroborated". */
  rumor?: { status: Rumor['status']; reason: string }
  /** How many of the story's outlets are of each kind (local, national, wire, official...). */
  coverage: Partial<Record<OutletKind, number>>
}

export interface Opportunity {
  story: StoryCard
  kinds: OpportunityKind[]
  deadline: { text: string; at: number } | null
  projects: string[]
}

export interface CenterData {
  id: CenterId
  title: string
  blurb: string
  lead: StoryCard | null
  sections: { title: string; hint: string; stories: StoryCard[] }[]
  trending: EmergingTopic[]
  radar: RadarHit[]
  total: number
}

export interface ScoreBoard {
  league: string
  name: string
  games: Game[]
  error: string | null
  illustrative: boolean
}

export interface UniversalResults {
  articles: (SearchHit & { sourceName: string })[]
  projects: Project[]
  categories: string[]
  rumors: Rumor[]
}

export type FeedHealth = 'ok' | 'failing' | 'error' | 'stale' | 'waiting' | 'off'

export interface SourceHealthRow {
  id: string
  health: FeedHealth
  note: string
  newest: number | null
}

export interface WeatherData {
  place: string
  alerts: WeatherAlert[]
  forecast: Forecast | null
  error: string | null
  illustrative: boolean
  updated: number
  /** Sunrise and sunset today at the weather place, computed locally. */
  sun?: { sunrise: number | null; sunset: number | null }
}

/** A desktop notification to show. `route` is where clicking it goes. */
export interface AppAlert {
  key: string
  kind: 'breaking' | 'radar' | 'followed' | 'weather' | 'feeds' | 'watches'
  title: string
  body: string
  route: { page: string; storyId?: string }
}

export interface FollowedRow extends Followed {
  live: boolean
  current: StoryCard | null
}

export interface RadarHit {
  project: Pick<Project, 'id' | 'name'>
  story: StoryCard
  matchedKeywords: string[]
}

export interface BlindspotStory extends StoryCard {
  /** The only kind of outlet covering it so far. */
  onlyKind: OutletKind
}

/**
 * Stories covered by three or more outlets that are all the same kind, e.g. only national outlets
 * with no local pickup, or only specialist sites. A hint of what one part of the press is missing.
 */
export function blindspots(cards: StoryCard[]): BlindspotStory[] {
  return cards
    .filter((c) => c.sourceIds.length >= 3 && Object.keys(c.coverage).length === 1)
    .map((c) => ({ ...c, onlyKind: Object.keys(c.coverage)[0] as OutletKind }))
}

export interface TabData {
  breaking: { breaking: StoryCard[]; developing: StoryCard[]; live: StoryCard[]; latest: StoryCard[] }
  discover: { specialist: StoryCard[]; releases: StoryCard[]; development: StoryCard[]; reviews: StoryCard[]; underRadar: StoryCard[]; blindspot: BlindspotStory[] }
  briefing: StoryCard[]
}

export interface HomeData {
  lead: StoryCard | null
  developing: StoryCard[]
  briefing: StoryCard[]
  trending: EmergingTopic[]
  categories: { name: string; stories: StoryCard[] }[]
  discoveries: StoryCard[]
  verified: StoryCard[]
  radar: RadarHit[]
  releases: StoryCard[]
  reviews: StoryCard[]
  development: StoryCard[]
  live: StoryCard[]
  breaking: StoryCard[]
  totals: { stories: number; corroborated: number; conflicting: number; outlets: number }
  rumors: (Rumor & { live: boolean; sourceNames: string[] })[]
  followedIds: string[]
  /** Stories that match your interests, projects, followed categories or preferred sources. */
  forYou: StoryCard[]
  blindspot: BlindspotStory[]
  opportunities: Opportunity[]
  demo: boolean
  places: { place: Place; stories: StoryCard[] }[]
}

export type OutletKind = 'Official' | 'Wire service' | 'National' | 'International' | 'Local' | 'Specialist' | 'Community'

/** What changed since the window was last in use. */
export interface CatchUp {
  since: number
  newStories: StoryCard[]
  newCount: number
  updatedCount: number
  newlyVerified: number
  rumorChanges: { title: string; status: string }[]
  radarCount: number
}

export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean; kind: OutletKind })[]
  /** Which kinds of outlets covered this story (one count per outlet). */
  balance: { kind: OutletKind; outlets: string[] }[]
  note: { note: string; model: string; sections: AnalysisSections } | null
  feedback: number
  saved: boolean
  related: { id: string; title: string; badge: Story['badge']; lastUpdated: number }[]
  category?: string
  rumor?: Rumor
  followed: boolean
}

const WIRES = new Set(['Associated Press', 'Reuters', 'Agence France-Presse'])
const INTERNATIONAL = new Set(['BBC', 'Guardian Media Group', 'Al Jazeera Media Network', 'Deutsche Welle', 'France Médias Monde', 'CBC/Radio-Canada', 'United Nations', 'WHO'])
const GENERAL = new Set(['World', 'United States', 'Politics', 'Business', 'Finance'])
export function outletKind(src: Source | undefined): OutletKind {
  if (!src) return 'National'
  if (src.community) return 'Community'
  if (src.official) return 'Official'
  if (WIRES.has(src.owner)) return 'Wire service'
  if (src.category === 'Local') return 'Local'
  if (INTERNATIONAL.has(src.owner)) return 'International'
  if (src.category && !GENERAL.has(src.category)) return 'Specialist'
  return 'National'
}

export interface StoryQuery {
  hideOpinion?: boolean
  onlyCorroborated?: boolean
  category?: string
}

/** Made-up weather for demo mode only, labeled Illustrative in the UI. */
function demoWeather(place: string): WeatherData {
  const now = Date.now()
  return {
    place,
    illustrative: true,
    updated: now,
    error: null,
    alerts: [
      {
        id: 'demo-winter-weather',
        event: 'Winter Weather Advisory',
        headline: 'Winter Weather Advisory until Thursday 7:00 PM (illustrative sample)',
        severity: 'Moderate',
        urgency: 'Expected',
        areas: 'Sample County',
        effective: now - 2 * 3600_000,
        ends: now + 30 * 3600_000,
        description: 'Illustrative sample alert for demo mode. Snow and patchy freezing drizzle expected; total accumulations of 1 to 3 inches.',
        instruction: 'Illustrative sample. Real alerts come from the National Weather Service when online.',
        sender: 'National Weather Service (sample)'
      }
    ],
    forecast: {
      place,
      periods: [
        { name: 'Tonight', temperature: 24, unit: 'F', short: 'Snow showers', detail: 'Illustrative sample: snow showers, low around 24.', wind: '15 mph WSW', isDaytime: false, precip: 60 },
        { name: 'Thursday', temperature: 29, unit: 'F', short: 'Light snow', detail: 'Illustrative sample: light snow, high near 29.', wind: '20 mph W', isDaytime: true, precip: 50 },
        { name: 'Thursday Night', temperature: 21, unit: 'F', short: 'Snow showers likely', detail: '', wind: '10 mph W', isDaytime: false, precip: 60 },
        { name: 'Friday', temperature: 31, unit: 'F', short: 'Mostly cloudy', detail: '', wind: '5 mph SW', isDaytime: true, precip: 20 },
        { name: 'Friday Night', temperature: 22, unit: 'F', short: 'Partly cloudy', detail: '', wind: '5 mph S', isDaytime: false, precip: null },
        { name: 'Saturday', temperature: 38, unit: 'F', short: 'Sunny', detail: '', wind: '10 mph S', isDaytime: true, precip: null },
        { name: 'Saturday Night', temperature: 30, unit: 'F', short: 'Chance rain', detail: '', wind: '10 mph S', isDaytime: false, precip: 40 },
        { name: 'Sunday', temperature: 44, unit: 'F', short: 'Rain likely', detail: '', wind: '15 mph SW', isDaytime: true, precip: 70 }
      ],
      hourly: Array.from({ length: 24 }, (_, i) => ({
        start: Math.floor(now / 3600_000) * 3600_000 + i * 3600_000,
        temperature: Math.round(26 - 4 * Math.sin(((i + 4) / 24) * Math.PI * 2)),
        short: i < 8 ? 'Snow showers' : i < 16 ? 'Light snow' : 'Cloudy',
        precip: i < 8 ? 60 : i < 16 ? 40 : 15,
        wind: '15 mph W',
        humidity: i < 16 ? 88 : 75,
        dewpointF: 20
      })),
      current: { station: 'Sample station (illustrative)', at: now - 20 * 60_000, text: 'Light snow', tempF: 25, feelsF: 14, dewpointF: 21, humidity: 84, windMph: 16, gustMph: 28, windDir: 'WSW', pressureInHg: 30.02, visibilityMi: 2.5 },
      radarStation: 'KIND'
    }
  }
}

/** Made-up games for demo mode only, with fictional teams, labeled Illustrative in the UI. */
function demoGames(league: string): Game[] {
  // Real team names so the team art shows, but the games, scores, players and records are made up.
  // The UI labels all of it Illustrative.
  const C: Record<string, [string, string]> = {
    IND: ['#002c5f', '#a2aaad'], HOU: ['#03202f', '#a71930'], PIT: ['#000000', '#ffb612'], BAL: ['#241773', '#9e7c0c'],
    GB: ['#203731', '#ffb612'], CHI: ['#0b162a', '#c83803'], DET: ['#0076b6', '#b0b7bc'], TOR: ['#00205b', '#ffffff'], CHIh: ['#cf0a2c', '#000000']
  }
  const t = (name: string, abbr: string, location: string, score: string | null, record: string, winner = false, periods?: string[], ck = abbr) =>
    ({ name, abbr, id: abbr, location, score, record, logo: null, winner, color: C[ck]?.[0] ?? null, altColor: C[ck]?.[1] ?? null, periods })
  const now = Date.now()
  const H = 3600_000
  if (league !== 'nfl' && league !== 'nhl') return []
  return league === 'nfl'
    ? [
        {
          id: 'd1', league, state: 'in', detail: '3rd · 8:42', start: now - 2 * H, home: t('Indianapolis Colts', 'IND', 'Indianapolis', '20', '9-4', false, ['7', '6', '7']), away: t('Houston Texans', 'HOU', 'Houston', '17', '7-6', false, ['3', '14', '0']), venue: 'Sample Stadium', broadcast: 'Sample TV',
          situation: { text: '2nd & 7 at HOU 34', possession: 'IND', lastPlay: 'Sample play: short pass right for 6 yards (illustrative).' },
          leaders: [{ category: 'PASS', name: 'Sample QB', value: '18/26, 214 YDS, 2 TD', teamAbbr: 'IND' }, { category: 'RUSH', name: 'Sample RB', value: '14 CAR, 71 YDS', teamAbbr: 'HOU' }],
          headline: null
        },
        { id: 'd2', league, state: 'post', detail: 'Final', start: now - 20 * H, home: t('Pittsburgh Steelers', 'PIT', 'Pittsburgh', '13', '5-8', false, ['3', '7', '0', '3']), away: t('Baltimore Ravens', 'BAL', 'Baltimore', '27', '10-3', true, ['7', '10', '7', '3']), venue: null, broadcast: null, headline: 'Illustrative recap line; not a real game.' },
        { id: 'd3', league, state: 'pre', detail: 'Sun 1:00 PM', start: now + 70 * H, home: t('Chicago Bears', 'CHI', 'Chicago', null, '7-6'), away: t('Green Bay Packers', 'GB', 'Green Bay', null, '8-5'), venue: null, broadcast: 'Sample TV' }
      ]
    : [
        { id: 'd4', league, state: 'post', detail: 'Final/OT', start: now - 22 * H, home: t('Detroit Red Wings', 'DET', 'Detroit', '3', '15-9-3', true, ['1', '0', '1', '1']), away: t('Chicago Blackhawks', 'CHI', 'Chicago', '2', '12-11-4', false, ['0', '2', '0', '0'], 'CHIh'), venue: null, broadcast: null },
        { id: 'd5', league, state: 'pre', detail: 'Tonight 7:00 PM', start: now + 8 * H, home: t('Toronto Maple Leafs', 'TOR', 'Toronto', null, '14-10-2'), away: t('Detroit Red Wings', 'DET', 'Detroit', null, '15-9-3'), venue: null, broadcast: null }
      ]
}

export class Service {
  private running: Promise<unknown> | null = null
  private ai: OllamaProvider
  private aiStatusCache: ModelStatus | null = null

  constructor(
    readonly db: Db,
    private emit: (channel: string, payload: unknown) => void = () => {},
    /** Offline demo feed items; when set, no network is used. */
    private demoItems?: FeedItem[]
  ) {
    this.ai = this.makeProvider(db.getSettings())
  }

  private makeProvider(s: Settings): OllamaProvider {
    return new OllamaProvider({ baseUrl: s.ai.baseUrl, models: s.ai.models })
  }

  get isRefreshing(): boolean {
    return !!this.running
  }

  async refresh(): Promise<{ newArticles: number; stories: number; errors: number }> {
    if (this.running) {
      await this.running
      return { newArticles: 0, stories: this.db.listStories().length, errors: 0 }
    }
    const settings = this.db.getSettings()
    const blocked = new Set(settings.blockedSources)
    const sources = this.db.listSources().filter((s) => !blocked.has(s.id))
    const p = run({
      sources,
      store: this.db,
      extractPages: this.demoItems ? false : settings.extractPages,
      fetchFeedItems: this.demoItems ? async (s) => this.demoItems!.filter((i) => i.sourceId === s.id) : undefined,
      onProgress: (pr: Progress) => this.emit('progress', pr)
    })
    this.running = p
    try {
      const res = await p
      const errs = new Map(res.feedErrors.filter((e) => !e.error.startsWith('http')).map((e) => [e.sourceId, e.error]))
      for (const s of sources.filter((s) => s.enabled)) this.db.markSourceFetched(s.id, errs.get(s.id) ?? null)
      this.db.prune(settings.keepDays)
      this.trackRumors()
      this.db.setMeta('lastRefresh', String(Date.now()))
      this.emit('refreshed', { newArticles: res.newArticles, stories: res.stories, errors: errs.size })
      return { newArticles: res.newArticles, stories: res.stories, errors: errs.size }
    } finally {
      this.running = null
    }
  }

  lastRefresh(): number | null {
    const v = this.db.getMeta('lastRefresh')
    return v ? Number(v) : null
  }

  get isDemo(): boolean {
    return !!this.demoItems
  }

  stories(q: StoryQuery = {}): StoryCard[] {
    const interests = this.db.listInterests()
    const feedback = this.db.feedbackMap()
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const saved = this.db.savedIds()
    const settings = this.db.getSettings()
    const hidden = new Set(settings.categories.filter((c) => c.hidden).map((c) => c.name))
    const followed = new Set(settings.categories.filter((c) => c.followed).map((c) => c.name))
    const preferred = new Set(settings.preferredSources)
    const blocked = new Set(settings.blockedSources)
    const projects = this.db.listProjects().filter((p) => !p.paused && p.keywords.length)
    const custom = settings.customCategories.find((c) => c.name === q.category)
    const rumorOf = new Map(this.db.listRumors().map((r) => [r.storyId, { status: r.status, reason: r.reason }]))
    const mute = settings.muteWords.map((w) => w.trim()).filter(Boolean)
    const now = Date.now()
    const categoryOf = (s: Story): string => {
      const counts = new Map<string, number>()
      for (const id of s.sourceIds) {
        const c = sources.get(id)?.category
        if (c) counts.set(c, (counts.get(c) ?? 0) + (GENERAL_CATEGORIES.has(c) ? 0.5 : 1))
      }
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'World'
    }
    return this.db
      .listStories()
      .filter((s) => !s.sourceIds.every((id) => blocked.has(id)))
      .filter((s) => !mute.length || this.matchKeywords(this.haystack(s), mute).length === 0)
      .filter((s) => !(q.hideOpinion && s.opinionShare >= 0.999))
      .filter((s) => !settings.hideLowValue || !lowValueReason(s.title))
      .filter((s) => !q.onlyCorroborated || s.badge === 'corroborated')
      .map((s) => {
        const fb = feedback.get(s.id) ?? 0
        const category = categoryOf(s)
        const rumor = rumorOf.get(s.id)
        const unconfirmed = !!rumor && rumor.status !== 'confirmed'
        const matched = interestMatch(s, interests).matched
        const prefs = s.sourceIds.filter((id) => preferred.has(id)).map((id) => sources.get(id)?.name ?? id)
        const hay = this.haystack(s)
        const onRadar = projects.filter((p) => this.matchKeywords(hay, p.keywords).length).map((p) => p.name)
        const reasons = [
          ...onRadar.slice(0, 2).map((n) => `Project Radar: ${n}`),
          ...(matched.length ? [`Matches your interest${matched.length > 1 ? 's' : ''}: ${matched.slice(0, 3).join(', ')}`] : []),
          ...(followed.has(category) ? [`You follow ${category}`] : []),
          ...(prefs.length ? [`From ${prefs[0]}, a preferred source`] : []),
          ...(fb > 0 ? ['You liked this story'] : []),
          ...(unconfirmed ? [`Rumor Watch: ${rumor!.reason}`] : s.badge === 'corroborated' ? [`Details match across ${s.independentOutlets} independent outlets`] : []),
          ...(now - s.firstSeen < 3 * 3600_000 && s.independentOutlets >= 3 ? ['Spreading fast across outlets'] : []),
          ...(s.independentOutlets >= 3 && s.badge !== 'corroborated' ? [`Covered by ${s.independentOutlets} independent outlets`] : [])
        ]
        if (!reasons.length) reasons.push(s.independentOutlets === 1 ? 'Recent, from one outlet' : `Covered by ${s.independentOutlets} outlets`)
        return {
          reasons,
          rumor,
          ...s,
          category,
          saved: saved.has(s.id),
          live: now - s.lastUpdated < 3600_000,
          developing: s.articleIds.length >= 2 && now - s.lastUpdated < 3 * 3600_000 && s.lastUpdated - s.firstSeen > 30 * 60_000,
          breaking: now - s.firstSeen < 3 * 3600_000 && s.independentOutlets >= 3,
          rank: rankStory(s, { interests, now }) + fb * 0.5 + (prefs.length ? 0.3 : 0) + (onRadar.length ? 0.2 : 0),
          matched,
          feedback: fb,
          sourceNames: s.sourceIds.map((id) => sources.get(id)?.name ?? id),
          coverage: s.sourceIds.reduce<Partial<Record<OutletKind, number>>>((m, id) => {
            const k = outletKind(sources.get(id))
            m[k] = (m[k] ?? 0) + 1
            return m
          }, {})
        }
      })
      .filter((s) => s.feedback >= 0)
      .filter((s) => !q.category || (custom ? this.matchKeywords(this.haystack(s), custom.keywords).length > 0 : s.category === q.category))
      .filter((s) => q.category || !hidden.has(s.category))
      .sort((a, b) => b.rank - a.rank)
  }

  /** Stories from a place's local outlets or that name the place. */
  /** Every place you follow with all of its current stories, newest first, for the Local page. */
  local(): { place: Place; stories: StoryCard[] }[] {
    const settings = this.db.getSettings()
    const cards = this.stories({ hideOpinion: settings.hideOpinion })
    return settings.places.map((place) => ({ place, stories: this.placeStories(place, cards).sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 80) }))
  }

  placeStories(place: Place, cards: StoryCard[]): StoryCard[] {
    const local = new Set(place.sources)
    const words = [place.name.split(',')[0], ...place.keywords].filter(Boolean)
    return cards.filter((c) => c.sourceIds.some((id) => local.has(id)) || this.matchKeywords(this.haystack(c), words).length > 0)
  }

  /** What changed since `since`. */
  catchUp(since: number): CatchUp {
    const cards = this.stories({ hideOpinion: this.db.getSettings().hideOpinion })
    const fresh = cards.filter((c) => c.firstSeen > since)
    return {
      since,
      newStories: fresh.slice(0, 5),
      newCount: fresh.length,
      updatedCount: cards.filter((c) => c.firstSeen <= since && c.lastUpdated > since).length,
      newlyVerified: cards.filter((c) => c.badge === 'corroborated' && c.lastUpdated > since && !(c.rumor && c.rumor.status !== 'confirmed')).length,
      rumorChanges: this.db.listRumors().filter((r) => r.changedAt > since).slice(0, 5).map((r) => ({ title: r.title, status: r.status })),
      radarCount: this.radar(cards).filter((h) => h.story.firstSeen > since).length
    }
  }

  /** Adds a place: a Google News search feed for it (an aggregator, so it never counts as confirmation). */
  addPlace(input: { name: string; lat: number | null; lon: number | null; country: string }): Settings {
    const settings = this.db.getSettings()
    const id = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'place'
    if (settings.places.some((p) => p.id === id)) return settings
    const city = input.name.split(',')[0].trim()
    const srcId = `place-${id}`
    const q = encodeURIComponent(`"${city}"`)
    this.db.upsertSource({ id: srcId, name: `${city} (Google News)`, feedUrl: `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`, owner: 'Google News', category: 'Local', community: true, enabled: true }, 999)
    const place: Place = { id, name: input.name, lat: input.lat, lon: input.lon, country: input.country, keywords: [city], sources: [srcId] }
    const next = { ...settings, places: [...settings.places, place] }
    this.db.saveSettings(next)
    return next
  }

  removePlace(id: string): Settings {
    const settings = this.db.getSettings()
    const place = settings.places.find((p) => p.id === id)
    if (place) for (const sid of place.sources.filter((x) => x.startsWith('place-'))) this.db.deleteSource(sid)
    const next = { ...settings, places: settings.places.filter((p) => p.id !== id) }
    this.db.saveSettings(next)
    return next
  }

  private haystack(s: Pick<Story, 'title' | 'summary'>): string {
    return ' ' + [s.title, ...s.summary].join(' ').toLowerCase() + ' '
  }

  /** Keywords found as whole words in a lowercase haystack. */
  private matchKeywords(hay: string, keywords: string[]): string[] {
    return keywords.filter((k) => {
      const kw = k.toLowerCase().trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return kw && new RegExp(`(^|[^a-z0-9])${kw}([^a-z0-9]|$)`).test(hay)
    })
  }

  radar(cards = this.stories({ hideOpinion: false })): RadarHit[] {
    const hits: (RadarHit & { score: number })[] = []
    for (const p of this.db.listProjects().filter((p) => !p.paused)) {
      for (const st of cards) {
        const matched = this.matchKeywords(this.haystack(st), p.keywords)
        if (matched.length) hits.push({ project: { id: p.id, name: p.name }, story: st, matchedKeywords: matched, score: matched.length + st.rank })
      }
    }
    return hits.sort((a, b) => b.score - a.score).map(({ score: _s, ...h }) => h)
  }

  home(): HomeData {
    const settings = this.db.getSettings()
    const cards = this.stories({ hideOpinion: settings.hideOpinion })
    const all = this.stories({ hideOpinion: false })
    const byRecent = [...cards].sort((a, b) => b.lastUpdated - a.lastUpdated)
    // Lead: a top story with a photo that is new today. Older stories can still rank high, but the
    // lead should move on, so anything first seen more than 18 hours ago is skipped while newer ones exist.
    const fresh = cards.filter((c) => Date.now() - c.firstSeen < 18 * 3600_000)
    const lead = fresh.slice(0, 6).find((c) => c.imageUrl) ?? fresh[0] ?? cards.slice(0, 4).find((c) => c.imageUrl) ?? cards[0] ?? null
    const rest = cards.filter((c) => c.id !== lead?.id)
    const followed = settings.categories.filter((c) => c.followed && !c.hidden).map((c) => c.name)
    const order = settings.categories.filter((c) => !c.hidden).map((c) => c.name)
    const count = (name: string) => rest.filter((c) => c.category === name).length
    const present = order.filter((name) => count(name) >= (followed.includes(name) ? 1 : 2))
    const catNames = (followed.length ? followed.filter((f) => present.includes(f)) : present).slice(0, 6)
    const articles = new Map<string, { title: string; sourceId: string; publishedAt: number }>()
    for (const a of this.db.recentArticles(Date.now() - 72 * 3600_000)) articles.set(a.id, a)
    return {
      lead,
      developing: byRecent.filter((c) => c.developing && c.id !== lead?.id).slice(0, 5),
      briefing: rest.slice(0, 6),
      trending: emergingTopics(cards, articles, Date.now(), 12, 72, 10),
      categories: [
        ...catNames.map((name) => ({ name, stories: rest.filter((c) => c.category === name).slice(0, 4) })),
        // Categories with a single story share one section instead of leaving half-empty rows.
        ...(() => {
          const singles = rest.filter((c) => !catNames.includes(c.category) && !followed.length).slice(0, 8)
          return singles.length ? [{ name: 'Across categories', stories: singles }] : []
        })()
      ],
      discoveries: rest.filter((c) => !GENERAL_CATEGORIES.has(c.category) && (c.kinds.length > 0 || c.independentOutlets === 1)).slice(0, 6),
      verified: byRecent.filter((c) => c.badge === 'corroborated').slice(0, 6),
      radar: this.radar(all).slice(0, 8),
      releases: all.filter((c) => c.kinds.includes('release') && !(c.rumor && c.rumor.status !== 'confirmed')).slice(0, 5),
      reviews: all.filter((c) => c.kinds.includes('review')).slice(0, 5),
      development: all.filter((c) => c.kinds.includes('development')).slice(0, 5),
      live: byRecent.filter((c) => c.live).slice(0, 8),
      breaking: cards.filter((c) => c.breaking),
      totals: {
        stories: cards.length,
        corroborated: cards.filter((c) => c.badge === 'corroborated').length,
        conflicting: cards.filter((c) => c.badge === 'conflicting').length,
        outlets: new Set(cards.flatMap((c) => c.sourceIds)).size
      },
      followedIds: this.db.listFollowed().map((f) => f.storyId),
      forYou: rest.filter((c) => c.matched.length > 0 || c.reasons.some((r) => /^(Project Radar|You follow|From .* preferred|You liked)/.test(r))).slice(0, 8),
      blindspot: blindspots(cards).slice(0, 6),
      places: settings.places.map((place) => ({ place, stories: this.placeStories(place, cards).slice(0, 4) })),
      rumors: this.rumors().filter((r) => !['confirmed', 'debunked', 'unresolved'].includes(r.status) || Date.now() - r.changedAt < 24 * 3600_000).slice(0, 5),
      opportunities: this.opportunities().slice(0, 4),
      demo: this.isDemo
    }
  }

  /**
   * Deeper, page-specific lists for Breaking, Discover and Briefing, so those pages are not
   * just the few stories already on Home. Photo-bearing stories are preferred where the rank ties.
   */
  tabs(): TabData {
    const settings = this.db.getSettings()
    const cards = this.stories({ hideOpinion: settings.hideOpinion })
    const all = this.stories({ hideOpinion: false })
    const home = this.home()
    const onHome = new Set([home.lead, ...home.briefing, ...home.developing].filter(Boolean).map((c) => c!.id))
    const byRecent = [...cards].sort((a, b) => b.lastUpdated - a.lastUpdated)
    const photoFirst = (list: StoryCard[]) => [...list.filter((c) => c.imageUrl), ...list.filter((c) => !c.imageUrl)]
    const notHome = (list: StoryCard[]) => list.filter((c) => !onHome.has(c.id))
    const specialist = cards.filter((c) => !GENERAL_CATEGORIES.has(c.category))

    // Briefing: the biggest story in each category first (breadth), then the next biggest overall.
    const seenCat = new Set<string>()
    const breadth: StoryCard[] = []
    for (const c of cards) if (!seenCat.has(c.category) && c.independentOutlets >= 2) (seenCat.add(c.category), breadth.push(c))
    const briefing = [...breadth, ...cards.filter((c) => !breadth.includes(c))].slice(0, 12)

    const breaking = byRecent.filter((c) => c.breaking)
    const live = byRecent.filter((c) => c.live && !c.breaking)
    const developing = byRecent.filter((c) => c.developing && !c.breaking && !c.live)
    // The next most-covered recent stories, so Breaking is never a near-empty copy of Home.
    const latestBig = byRecent.filter((c) => !c.breaking && !c.developing && !c.live && c.independentOutlets >= 2 && Date.now() - c.lastUpdated < 12 * 3600_000)

    return {
      breaking: { breaking: breaking.slice(0, 20), developing: developing.slice(0, 20), live: live.slice(0, 20), latest: latestBig.slice(0, 20) },
      discover: {
        specialist: photoFirst(notHome(specialist.filter((c) => c.kinds.length === 0))).slice(0, 12),
        releases: photoFirst(all.filter((c) => c.kinds.includes('release') && !(c.rumor && c.rumor.status !== 'confirmed'))).slice(0, 8),
        development: photoFirst(all.filter((c) => c.kinds.includes('development'))).slice(0, 8),
        reviews: photoFirst(all.filter((c) => c.kinds.includes('review'))).slice(0, 8),
        underRadar: photoFirst(notHome(cards.filter((c) => c.independentOutlets === 1 && !c.breaking))).slice(0, 12),
        blindspot: blindspots(cards).slice(0, 12)
      },
      briefing
    }
  }

  // ---------------- Rumor Watch ----------------

  /** Re-check every current story for rumor cues and update tracked rumors and their history. */
  trackRumors(now = Date.now()): void {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const tracked = this.db.listRumors()
    const touched = new Set<string>()
    for (const story of this.db.listStories()) {
      if (story.opinionShare >= 0.999) continue
      const prev = tracked.find((r) => r.storyId === story.id || r.articleIds.some((id) => story.articleIds.includes(id)))
      const arts: RumorArticle[] = this.db.getArticles(story.articleIds).map((a) => ({
        id: a.id,
        title: a.title,
        lead: a.summary.slice(0, 2).join(' ') || a.text.slice(0, 400),
        sourceId: a.sourceId,
        owner: sources.get(a.sourceId)?.owner ?? a.sourceId,
        official: !!sources.get(a.sourceId)?.official,
        publishedAt: a.publishedAt
      }))
      const ev = rumorEvidence(arts)
      if (!ev.isRumor && !prev) continue
      const v = rumorStatus(ev, story, { now, lastChange: prev?.changedAt })
      const changed = !prev || prev.status !== v.status
      const r: Rumor = {
        id: prev?.id ?? 'r' + story.id,
        storyId: story.id,
        title: prev?.title ?? story.title,
        status: v.status,
        reason: v.reason,
        firstSeen: prev?.firstSeen ?? ev.firstRumorAt ?? story.firstSeen,
        changedAt: changed ? now : prev!.changedAt,
        lastSeen: now,
        history: changed ? [...(prev?.history ?? []), { status: v.status, reason: v.reason, at: now }] : prev!.history,
        articleIds: [...new Set([...(prev?.articleIds ?? []), ...story.articleIds])],
        sourceIds: [...new Set([...(prev?.sourceIds ?? []), ...story.sourceIds])],
        cues: [...new Set([...(prev?.cues ?? []), ...ev.rumorCues])]
      }
      this.db.saveRumor(r)
      touched.add(r.id)
    }
    // Claims that dropped out of the news keep their last status, then go Unresolved after 3 quiet days.
    for (const r of tracked) {
      if (touched.has(r.id) || ['confirmed', 'debunked', 'unresolved'].includes(r.status)) continue
      if (now - r.changedAt > 72 * 3600_000) {
        const reason = 'No new evidence in 3 days'
        this.db.saveRumor({ ...r, status: 'unresolved', reason, changedAt: now, history: [...r.history, { status: 'unresolved', reason, at: now }] })
      }
    }
  }

  rumors(): (Rumor & { live: boolean; sourceNames: string[] })[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s.name]))
    const live = new Set(this.db.listStories().map((s) => s.id))
    return this.db.listRumors().map((r) => ({ ...r, live: live.has(r.storyId), sourceNames: r.sourceIds.map((id) => sources.get(id) ?? id) }))
  }

  // ---------------- Opportunities ----------------

  opportunities(now = Date.now()): Opportunity[] {
    const cards = this.stories({ hideOpinion: true })
    const projects = this.db.listProjects().filter((p) => !p.paused && p.keywords.length)
    const out: (Opportunity & { score: number })[] = []
    for (const st of cards) {
      const t = st.title + ' \n ' + st.summary.slice(0, 3).join(' ')
      const kinds = opportunityKinds(t)
      if (!kinds.length) continue
      const deadline = findDeadline(st.summary.join(' ') + ' ' + st.title, now)
      if (deadline && deadline.at < now) continue
      const hay = this.haystack(st)
      const matchedProjects = projects.filter((p) => this.matchKeywords(hay, p.keywords).length).map((p) => p.name)
      const soon = deadline ? Math.max(0, 1 - (deadline.at - now) / (30 * 86400_000)) : 0
      out.push({ story: st, kinds, deadline, projects: matchedProjects, score: matchedProjects.length * 2 + soon + st.rank })
    }
    return out.sort((a, b) => b.score - a.score).map(({ score: _s, ...o }) => o)
  }

  // ---------------- Category centers ----------------

  center(id: CenterId): CenterData {
    const def = CENTERS[id]
    if (!def) throw new Error('Unknown center')
    const cards = this.stories({ hideOpinion: this.db.getSettings().hideOpinion }).filter(
      (c) => def.categories.includes(c.category) || (def.match ? def.match.test(c.title + ' ' + c.summary[0]) : false)
    )
    const lead = cards.find((c) => c.imageUrl) ?? cards[0] ?? null
    const rest = cards.filter((c) => c.id !== lead?.id)
    const unconfirmed = (c: StoryCard) => !!c.rumor && c.rumor.status !== 'confirmed'
    const articles = new Map<string, { title: string; sourceId: string; publishedAt: number }>()
    const ids = new Set(cards.flatMap((c) => c.articleIds))
    for (const a of this.db.recentArticles(Date.now() - 72 * 3600_000)) if (ids.has(a.id)) articles.set(a.id, a)
    return {
      id,
      title: def.title,
      blurb: def.blurb,
      lead,
      sections: def.sections.map((r) => ({ title: r.title, hint: r.hint, stories: rest.filter((c) => r.test(c) && !(r.factual && unconfirmed(c))).slice(0, 6) })),
      trending: emergingTopics(cards, articles, Date.now(), 12, 72, 8),
      radar: this.radar(cards).slice(0, 6),
      total: cards.length
    }
  }

  // ---------------- Sports data ----------------

  private scoreCache = new Map<string, { at: number; board: ScoreBoard }>()

  async scores(force = false): Promise<ScoreBoard[]> {
    const { leagues, teams } = this.db.getSettings().sports
    const fav = teams.map((t) => t.toLowerCase())
    const isFav = (g: Game) => fav.some((f) => [g.home.name, g.away.name, g.home.abbr, g.away.abbr].some((n) => n.toLowerCase().includes(f)))
    const boards = await Promise.all(
      LEAGUES.filter((l) => leagues.includes(l.id)).map(async (l): Promise<ScoreBoard> => {
        if (this.demoItems) return { league: l.id, name: l.name, games: demoGames(l.id), error: null, illustrative: true }
        const c = this.scoreCache.get(l.id)
        if (c && !force && Date.now() - c.at < 2 * 60_000) return c.board
        try {
          const games = await fetchScoreboard(l)
          const board = { league: l.id, name: l.name, games, error: null, illustrative: false }
          this.scoreCache.set(l.id, { at: Date.now(), board })
          return board
        } catch (e) {
          return { league: l.id, name: l.name, games: [], error: e instanceof Error ? e.message : String(e), illustrative: false }
        }
      })
    )
    const order = { in: 0, pre: 1, post: 2 }
    for (const b of boards) b.games = [...b.games].sort((a, b2) => Number(isFav(b2)) - Number(isFav(a)) || order[a.state] - order[b2.state] || a.start - b2.start)
    return boards
  }

  async standings(leagueId: string): Promise<{ groups: StandingGroup[]; illustrative: boolean }> {
    const l = LEAGUES.find((x) => x.id === leagueId)
    if (!l) throw new Error('Unknown league')
    if (this.demoItems) return { groups: [], illustrative: true }
    return { groups: await fetchStandings(l), illustrative: false }
  }

  // ---------------- Universal search & export ----------------

  universalSearch(q: string): UniversalResults {
    const needle = q.trim().toLowerCase()
    if (!needle) return { articles: [], projects: [], categories: [], rumors: [] }
    const settings = this.db.getSettings()
    return {
      articles: this.search(q),
      projects: this.db.listProjects().filter((p) => [p.name, p.description, ...p.keywords].some((x) => x.toLowerCase().includes(needle))),
      categories: [...settings.categories.map((c) => c.name), ...settings.customCategories.map((c) => c.name)].filter((c) => c.toLowerCase().includes(needle)),
      rumors: this.db.listRumors().filter((r) => r.title.toLowerCase().includes(needle)).slice(0, 10)
    }
  }

  exportData(): Record<string, unknown> {
    return this.db.exportAll()
  }

  // ---------------- Feed health ----------------

  sourceHealth(now = Date.now()): SourceHealthRow[] {
    const newest = this.db.newestBySource()
    const blocked = new Set(this.db.getSettings().blockedSources)
    return this.db.listSources().map((s) => {
      const n = newest.get(s.id) ?? null
      const staleDays = s.community ? 14 : 7
      let health: FeedHealth = 'ok'
      let note = n ? `newest item ${Math.round((now - n) / 3600_000)}h old` : 'no items yet'
      if (!s.enabled || blocked.has(s.id)) [health, note] = ['off', blocked.has(s.id) ? 'blocked' : 'turned off']
      else if (s.failCount >= 3) [health, note] = ['failing', `failed ${s.failCount} times in a row: ${s.lastError ?? ''}`]
      else if (s.failCount > 0) [health, note] = ['error', s.lastError ?? 'last check failed']
      else if (!s.lastOk) [health, note] = ['waiting', 'not checked yet']
      else if (n && now - n > staleDays * 86400_000) [health, note] = ['stale', `nothing new in ${Math.round((now - n) / 86400_000)} days`]
      else if (!n && s.lastOk && now - s.lastOk < 86400_000) [health, note] = ['ok', 'reachable; no recent items']
      return { id: s.id, health, note, newest: n }
    })
  }

  async addFeed(input: string, category?: string): Promise<Source> {
    const r = await resolveFeedInput(input)
    const id = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'src-' + Date.now()
    if (this.db.listSources().some((s) => s.feedUrl === r.feedUrl)) throw new Error('You already have that feed')
    const src: Source = { id, name: r.name, feedUrl: r.feedUrl, owner: r.owner, community: r.community, category: category || r.category || 'Technology', enabled: true }
    this.db.upsertSource(src)
    return src
  }

  // ---------------- Follow a story ----------------

  private findCurrent(f: Pick<Followed, 'storyId' | 'articleIds'>, cards: StoryCard[]): StoryCard | null {
    return cards.find((c) => c.id === f.storyId) ?? cards.find((c) => c.articleIds.some((a) => f.articleIds.includes(a))) ?? null
  }

  follow(storyId: string, on: boolean): void {
    if (!on) return this.db.unfollow(storyId)
    const s = this.db.getStory(storyId)
    if (!s) throw new Error('Story not found')
    const rumor = this.db.listRumors().find((r) => r.storyId === storyId)
    this.db.saveFollowed({
      storyId,
      title: s.title,
      articleIds: s.articleIds,
      knownFacts: s.facts.filter((f) => f.status === 'corroborated').map((f) => f.text),
      rumorStatus: rumor?.status ?? null,
      followedAt: Date.now(),
      lastNews: null
    })
  }

  followed(): FollowedRow[] {
    const cards = this.stories({ hideOpinion: false })
    return this.db
      .listFollowed()
      .map((f) => {
        const current = this.findCurrent(f, cards)
        return { ...f, live: !!current, current }
      })
      .sort((a, b) => (b.lastNews ?? b.followedAt) - (a.lastNews ?? a.followedAt))
  }

  // ---------------- Weather (NWS) ----------------

  private weatherCache: WeatherData | null = null

  async weather(force = false): Promise<WeatherData | null> {
    const w = this.db.getSettings().weather
    if (!w.enabled) return null
    if (this.demoItems) return { ...demoWeather(w.place), sun: sunTimes(w.lat, w.lon) }
    if (!force && this.weatherCache && this.weatherCache.place === w.place && Date.now() - this.weatherCache.updated < 15 * 60_000) return this.weatherCache
    const [alerts, forecast] = await Promise.allSettled([fetchAlerts(w.lat, w.lon), fetchForecast(w.lat, w.lon)])
    const err = [alerts, forecast].find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined
    this.weatherCache = {
      place: w.place,
      alerts: alerts.status === 'fulfilled' ? alerts.value : this.weatherCache?.alerts ?? [],
      forecast: forecast.status === 'fulfilled' ? forecast.value : this.weatherCache?.forecast ?? null,
      error: err ? String(err.reason instanceof Error ? err.reason.message : err.reason) : null,
      illustrative: false,
      updated: Date.now(),
      sun: sunTimes(w.lat, w.lon)
    }
    return this.weatherCache
  }

  // ---------------- Alerts ----------------

  private notified(kind: string): Set<string> {
    return new Set(JSON.parse(this.db.getMeta('notified:' + kind) ?? '[]') as string[])
  }

  private markNotified(kind: string, keys: Iterable<string>): void {
    const all = [...this.notified(kind), ...keys]
    this.db.setMeta('notified:' + kind, JSON.stringify(all.slice(-600)))
  }

  /**
   * What's new since the last check: breaking stories, Project Radar matches, new confirmed details
   * on followed stories, new weather alerts and feeds that stopped working. The first call only
   * records the current state, so a fresh install doesn't fire a burst of old alerts.
   */
  async collectAlerts(): Promise<AppAlert[]> {
    const settings = this.db.getSettings()
    const primed = this.db.getMeta('alertsPrimed') === '1'
    const out: AppAlert[] = []
    const cards = this.stories({ hideOpinion: true })
    const take = (kind: AppAlert['kind'], items: AppAlert[]) => {
      const seen = this.notified(kind)
      const fresh = items.filter((a) => !seen.has(a.key))
      this.markNotified(kind, fresh.map((a) => a.key))
      if (primed && settings.notify[kind]) out.push(...fresh)
    }
    take('breaking', cards.filter((c) => c.breaking && !(c.rumor && c.rumor.status !== 'confirmed')).map((c) => ({
      key: c.id, kind: 'breaking', title: 'Breaking: ' + c.title, body: `${c.independentOutlets} independent outlets · ${c.summary[0] ?? ''}`.slice(0, 220), route: { page: 'breaking', storyId: c.id }
    })))
    take('radar', this.radar(cards).map((h) => ({
      key: h.project.id + ':' + h.story.id, kind: 'radar', title: `Project Radar · ${h.project.name}`, body: h.story.title, route: { page: 'radar', storyId: h.story.id }
    })))
    // Followed stories: new verified facts or a rumor status change.
    const rumors = new Map(this.db.listRumors().map((r) => [r.storyId, r]))
    const followedAlerts: AppAlert[] = []
    for (const f of this.db.listFollowed()) {
      const cur = this.findCurrent(f, this.stories({ hideOpinion: false }))
      if (!cur) continue
      const unconfirmed = !!cur.rumor && cur.rumor.status !== 'confirmed'
      const verified = unconfirmed ? [] : cur.facts.filter((x) => x.status === 'corroborated').map((x) => x.text)
      const fresh = verified.filter((t) => !f.knownFacts.includes(t))
      const rs = rumors.get(cur.id)?.status ?? null
      const stamp = Date.now()
      for (const t of fresh) followedAlerts.push({ key: `${f.storyId}:${t}`, kind: 'followed', title: 'New confirmed detail · ' + cur.title, body: t, route: { page: 'following', storyId: cur.id } })
      if (rs && rs !== f.rumorStatus) followedAlerts.push({ key: `${f.storyId}:rumor:${rs}`, kind: 'followed', title: 'Rumor Watch update · ' + cur.title, body: `Status is now ${rs.replace('-', ' ')}.`, route: { page: 'rumors' } })
      if (fresh.length || rs !== f.rumorStatus || cur.id !== f.storyId)
        this.db.saveFollowed({ ...f, storyId: cur.id, articleIds: cur.articleIds, knownFacts: [...f.knownFacts, ...fresh], rumorStatus: rs, lastNews: fresh.length || rs !== f.rumorStatus ? stamp : f.lastNews })
      if (cur.id !== f.storyId) this.db.unfollow(f.storyId)
    }
    take('followed', followedAlerts)
    take('feeds', this.sourceHealth().filter((h) => h.health === 'failing').map((h) => {
      const src = this.db.listSources().find((s) => s.id === h.id)
      return { key: h.id + ':' + (src?.lastOk ?? 0), kind: 'feeds', title: `${src?.name ?? h.id} stopped working`, body: h.note, route: { page: 'sources' } }
    }))
    const watches = settings.watches.map((w) => w.trim()).filter(Boolean)
    take('watches', cards.flatMap((c) => this.matchKeywords(this.haystack(c), watches).map((w) => ({
      key: `${w}:${c.id}`, kind: 'watches' as const, title: `Saved search “${w}”`, body: c.title, route: { page: 'home', storyId: c.id }
    }))))
    if (settings.weather.enabled) {
      const w = await this.weather().catch(() => null)
      const wx: AppAlert[] = (w?.alerts ?? []).filter((a) => a.severity !== 'Minor').map((a) => ({
        key: a.id, kind: 'weather', title: `${a.event} · ${w!.place}`, body: a.headline, route: { page: 'weather' }
      }))
      // Other US places the user follows (NWS covers the US only).
      if (!this.demoItems)
        for (const p of settings.places.filter((p) => p.lat != null && p.lon != null && /united states|^us$|usa/i.test(p.country) && p.name !== settings.weather.place)) {
          const alerts = await fetchAlerts(p.lat!, p.lon!).catch(() => [])
          wx.push(...alerts.filter((a) => a.severity !== 'Minor').map((a): AppAlert => ({ key: a.id, kind: 'weather', title: `${a.event} · ${p.name}`, body: a.headline, route: { page: 'weather' } })))
        }
      take('weather', wx)
    }
    this.db.setMeta('alertsPrimed', '1')
    return out
  }

  /** Text for a scheduled briefing notification. */
  briefingDigest(slot: 'morning' | 'evening'): { title: string; body: string } {
    const h = this.home()
    const top = [h.lead, ...h.briefing].filter(Boolean).slice(0, 3) as StoryCard[]
    return {
      title: `Your ${slot} briefing is ready`,
      body: top.length ? top.map((s) => '• ' + s.title).join('\n') : 'Nothing new since last time.'
    }
  }

  /** Other current stories sharing headline keywords. */
  related(story: Story): StoryDetail['related'] {
    const kw = new Set(story.keywords)
    return this.db
      .listStories()
      .filter((s) => s.id !== story.id)
      .map((s) => ({ s, n: s.keywords.filter((k) => kw.has(k)).length }))
      .filter((x) => x.n >= 2)
      .sort((a, b) => b.n - a.n || b.s.lastUpdated - a.s.lastUpdated)
      .slice(0, 5)
      .map(({ s }) => ({ id: s.id, title: s.title, badge: s.badge, lastUpdated: s.lastUpdated }))
  }

  /** Newest articles across all sources, for the Live Monitor wire. */
  latest(limit = 150): { id: string; title: string; url: string; sourceName: string; category: string; publishedAt: number; isOpinion: boolean; storyId: string | null; imageUrl: string | null }[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const storyOf = new Map<string, string>()
    for (const st of this.db.listStories()) for (const a of st.articleIds) storyOf.set(a, st.id)
    return this.db
      .recentArticles(Date.now() - 48 * 3600_000)
      .filter((a) => !this.db.getSettings().hideLowValue || !lowValueReason(a.title, a.url))
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, limit)
      .map((a) => ({
        id: a.id,
        title: a.title,
        url: a.url,
        sourceName: sources.get(a.sourceId)?.name ?? a.sourceId,
        category: sources.get(a.sourceId)?.category ?? 'World',
        publishedAt: a.publishedAt,
        isOpinion: a.opinion.isOpinion,
        storyId: storyOf.get(a.id) ?? null,
        imageUrl: a.imageUrl ?? null
      }))
  }

  openStory(id: string): void {
    const s = this.db.getStory(id)
    if (s) this.db.recordOpen(s)
  }

  setSaved(id: string, on: boolean): void {
    const s = this.db.getStory(id) ?? this.db.listSaved().find((x) => x.id === id)
    if (s) this.db.saveStory(s, on)
  }

  story(id: string): StoryDetail | null {
    const story = this.db.getStory(id) ?? this.db.listSaved().find((x) => x.id === id) ?? this.db.listHistory().find((x) => x.id === id) ?? null
    if (!story) return null
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const articles = this.db.getArticles(story.articleIds).map(({ minhash: _m, simhash: _s, ...a }) => ({
      ...a,
      sourceName: sources.get(a.sourceId)?.name ?? a.sourceId,
      official: !!sources.get(a.sourceId)?.official,
      kind: outletKind(sources.get(a.sourceId))
    }))
    const byKind = new Map<OutletKind, Set<string>>()
    for (const a of articles) byKind.set(a.kind, (byKind.get(a.kind) ?? new Set()).add(a.sourceName))
    const balance = [...byKind.entries()].map(([kind, o]) => ({ kind, outlets: [...o] })).sort((a, b) => b.outlets.length - a.outlets.length)
    const n = this.db.getNote(id)
    const category = this.stories({ hideOpinion: false }).find((c) => c.id === id)?.category
    const rumor = this.db.listRumors().find((r) => r.storyId === id)
    const followed = this.db.listFollowed().some((f) => f.storyId === id)
    return { story, articles, balance, category, rumor, followed, note: n ? { ...n, sections: parseAnalysis(n.note) } : null, feedback: this.db.feedbackMap().get(id) ?? 0, saved: this.db.savedIds().has(id), related: this.related(story) }
  }

  search(q: string): (SearchHit & { sourceName: string })[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    return this.db.search(q).map((h) => ({ ...h, sourceName: sources.get(h.sourceId)?.name ?? h.sourceId }))
  }

  saveSource(s: Source): void {
    if (!/^https?:\/\//i.test(s.feedUrl)) throw new Error('Feed URL must start with http:// or https://')
    const id = s.id || s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'src-' + Date.now()
    this.db.upsertSource({ ...s, id })
  }

  saveSettings(s: Settings): Settings {
    const clean: Settings = {
      ...s,
      refreshMinutes: Math.max(5, Math.min(24 * 60, Math.round(s.refreshMinutes || 30))),
      keepDays: Math.max(1, Math.min(90, Math.round(s.keepDays || 14))),
      ai: { ...s.ai, models: s.ai.models.map((m) => m.trim()).filter(Boolean) }
    }
    this.db.saveSettings(clean)
    this.ai = this.makeProvider(clean)
    this.aiStatusCache = null
    return clean
  }

  async aiStatus(force = false): Promise<ModelStatus & { enabled: boolean }> {
    const enabled = this.db.getSettings().ai.enabled
    if (!enabled) return { enabled, available: false, provider: 'Ollama', models: [], activeModel: null, message: 'AI notes are turned off in Settings.' }
    if (!this.aiStatusCache || force) this.aiStatusCache = await this.ai.detect()
    return { ...this.aiStatusCache, enabled }
  }

  async impactNote(storyId: string, regenerate = false): Promise<{ note: string; model: string; sections: AnalysisSections }> {
    if (!regenerate) {
      const cached = this.db.getNote(storyId)
      if (cached) return { ...cached, sections: parseAnalysis(cached.note) }
    }
    const st = await this.aiStatus(true)
    if (!st.enabled || !st.activeModel) throw new Error(st.message)
    const story = this.db.getStory(storyId)
    if (!story) throw new Error('Story not found')
    const texts = this.db
      .getArticles(story.articleIds)
      .filter((a) => !a.opinion.isOpinion)
      .slice(0, 4)
      .map((a) => a.text)
    const note = await this.ai.impactNote(story, texts)
    this.db.saveNote(storyId, st.activeModel, note)
    return { note, model: st.activeModel, sections: parseAnalysis(note) }
  }
}
