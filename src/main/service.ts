// App logic between the database, the Truehorn pipeline and the UI. No Electron imports here.

import { dealRows, feedRows, liveRows, markSeen, newlyBroken, seen, traceRow, type CheckRow, type SelfCheck } from './selfCheck'
import {
  fetchAlerts,
  fetchForecast,
  type Forecast,
  type WeatherAlert,
  resolveFeedInput,
  findDeadline,
  LEAGUES,
  BACKUPS,
  fetchFollowBoard,
  fetchGame,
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
  OllamaProvider, parseAnalysis, CHECK_MODEL, enoughToAnalyze, findProof, mixedUp, splitSentences, type Proof, learnFrom, withLearned, askTerms, findPassages, checkAnswer, type Passage, type AnswerLine, buildStories, isUnsure, withSecondOpinion, withUserLabel, StoreBlocked, titleFromUrl, type AnalysisSections, emergingTopics, type EmergingTopic, type FeedItem, interestMatch, rankStory, run, sunTimes, judgeDeal, readProduct, newsRegion, isFightStory, isFightSpoiler, isSportsStory, SPORTS_CATEGORIES, fetchRaces, RACE_SERIES, type RaceEvent, fetchFightCard, FIGHT_ORGS, type FightEvent, betterOptions, guessGroup, type BetterOption, shoppingEvent, storeName, USER_AGENT, type DealVerdict, type Article, type ModelStatus, fetchLeagueLogo, fetchTeams, matchTeam, wikiLogo, wikiPerson, CHANNEL_TITLES, type LeagueLogo, type TeamArt, fetchTeamInfo, type TeamInfo, BRAND_DOMAINS, siteIcon, fetchWweEvents, type WweEvent, fetchBoxingSchedule, fetchText, findWorkingFeed, isLiveFeed, fetchPowerSlapEvents, type SlapEvent, fetchWwePastEvents, type WwePastEvent, fetchWweResults, type WweMatch, fetchWweWikiEvents, type WweWikiEvent, withoutStandIns, wweTv, type Progress, type Source, type Story } from 'truehorn'
import { statSync } from 'node:fs'
import { DEFAULT_TEAM_ALERTS, type Db, type DealItem, type DealLink, type Followed, type Place, type Project, type Rumor, type SearchHit, type Settings, type StoredNote, type TeamAlertPrefs } from './db'
import { CENTERS, type CenterId } from './centers'
import { LiveGames, sideOf, type LiveGame } from './liveGames'

export { sideOf } from './liveGames'
export type { LiveGame } from './liveGames'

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
  /** Set while the local AI's analysis is ready or in line; absent otherwise. */
  ai?: 'ready' | 'waiting'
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
  kind: 'check' | 'breaking' | 'radar' | 'followed' | 'weather' | 'feeds' | 'watches' | 'deals' | 'scores'
  title: string
  body: string
  route: { page: string; storyId?: string }
}

export interface MyTeamCard {
  key: string
  league: string
  name: string
  abbr: string
  logo: string | null
  color: string | null
  record: string | null
  standing: string | null
  live: Game | null
  next: Game | null
  last: Game | null
}

export interface LiveCheck {
  group: string
  name: string
  ok: boolean
  ms: number
  detail: string
}

export interface FeedRepair {
  id: string
  name: string
  from: string
  to: string
  at: number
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
  /** National (US) news and news from outside the US. */
  us: StoryCard[]
  world: StoryCard[]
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

/** Where a story stands with the local AI. */
export type AiState = 'ready' | 'working' | 'waiting' | 'thin' | 'unclear' | 'idle' | 'off'
export interface AiStory { state: AiState; message: string }
/** Proof for each sentence of an analysis, by the sentence itself. Null means no article sentence comes close. */
export type Proofs = Record<string, Proof | null>
export interface NoteView { note: string; model: string; checked: string | null; sections: AnalysisSections; proofs: Proofs }

export interface AskPassage extends Passage { storyId: string | null }
export interface AskResult {
  question: string
  /** Checked lines written by the model. Empty when it wasn't used or nothing it wrote held up. */
  answer: AnswerLine[]
  passages: AskPassage[]
  model: string | null
  message: string
  /** The model could still be asked; it was left alone because something else has the graphics card. */
  canForce: boolean
  searched: number
  since: number | null
}

export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean; kind: OutletKind })[]
  /** Which kinds of outlets covered this story (one count per outlet). */
  balance: { kind: OutletKind; outlets: string[] }[]
  note: NoteView | null
  ai: AiStory
  feedback: number
  saved: boolean
  related: { id: string; title: string; badge: Story['badge']; lastUpdated: number; imageUrl?: string | null }[]
  category?: string
  rumor?: Rumor
  followed: boolean
}

/** Stories are built from this much recent news (the pipeline's default). */
const STORY_WINDOW_MS = 48 * 3600_000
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
  /** Include fight-sports results (only the Fights Results tab asks for these). */
  spoilers?: boolean
}

export interface FightsData { events: FightEvent[]; news: StoryCard[]; results: StoryCard[]; errors: string[]; illustrative: boolean }

export interface DealLinkView {
  link: DealLink
  points: { at: number; price: number; listPrice: number | null }[]
  current: number | null
  listPrice: number | null
  verdict: DealVerdict
}
export interface DealView {
  item: DealItem
  links: DealLinkView[]
  /** The link with the lowest current price. */
  best: DealLinkView | null
  lowestEver: { price: number; at: number; store: string } | null
  /** Other watched items of the same type that look like a better buy. */
  better: BetterOption[]
}
export interface DealsData { items: DealView[]; event: string | null; demo: boolean }

const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/** Illustrative Deal Watch items for demo mode: made-up stores and prices, labeled in the UI. */
function demoDeals(db: Db): void {
  const now = Date.now()
  const D = 86400_000
  const add = (title: string, links: { store: string; series: (day: number) => [number, number | null] | null }[], target: number | null, extra: Partial<DealItem> = {}) => {
    const item: DealItem = { id: newId('d'), title, createdAt: now - 120 * D, target, links: [], illustrative: true, group: guessGroup(title), ...extra }
    for (const l of links) {
      const link: DealLink = { id: newId('l'), url: 'https://example.com/illustrative', store: l.store, image: null, lastRead: now, lastError: null }
      for (let d = 120; d >= 0; d -= 1) {
        const v = l.series(d)
        if (v) db.addDealPrice(link.id, now - d * D - 3600_000, v[0], v[1])
      }
      item.links.push(link)
    }
    db.saveDealItem(item)
  }
  // A real low: steady around $349, now $279 at one store.
  add('Sample 65-inch 4K TV (illustrative)', [
    { store: 'Store A (sample)', series: (d) => [d === 0 ? 279 : d < 40 ? 349 : d < 70 ? 339 : 359, 449] },
    { store: 'Store B (sample)', series: (d) => [d < 30 ? 329 : 349, null] }
  ], 300, { brand: 'Brand X (sample)', rating: 4.2, reviews: 310, specs: { 'Screen size': '65 in', Resolution: '4K', 'Refresh rate': '60 Hz', HDR: 'HDR10', 'Smart platform': 'Built-in' } })
  // A better-rated TV at a similar price, for the compare view and "better options".
  add('Sample 65-inch 4K TV, Model B (illustrative)', [
    { store: 'Store B (sample)', series: (d) => [d < 20 ? 299 : 329, null] }
  ], null, { brand: 'Brand Y (sample)', rating: 4.6, reviews: 1240, specs: { 'Screen size': '65 in', Resolution: '4K', 'Refresh rate': '120 Hz', HDR: 'Dolby Vision, HDR10', 'Smart platform': 'Built-in' } })
  // Price raised a month before the sale, then "on sale" back to the old price.
  add('Sample air fryer (illustrative)', [
    { store: 'Store C (sample)', series: (d) => [d < 3 ? 99 : d < 32 ? 129 : 99, d < 3 ? 149 : null] }
  ], null)
  // Always on sale: a "was" price shown on almost every check.
  add('Sample hoodie (illustrative)', [
    { store: 'Store D (sample)', series: (d) => [d % 9 === 0 ? 31 : 29.99, 59.99] }
  ], null)
}

/** Made-up races for demo mode only. */
function demoRaces(series: string): RaceEvent[] {
  const D = 86400_000
  const names = ['A. Driver', 'B. Racer', 'C. Speed', 'D. Lap', 'E. Pit', 'F. Flag', 'G. Turn', 'H. Draft']
  return [
    { id: series + '-p', series, name: 'Sample Season Finale 400', start: Date.now() - 6 * D, track: 'Sample Speedway', state: 'post', results: names.map((name, i) => ({ pos: i + 1, name, car: String(10 + i * 3) })) },
    { id: series + '-n', series, name: 'Sample Opener 500', start: Date.now() + 40 * D, track: 'Sample International Raceway', state: 'pre', results: [], tv: ['Sample TV', 'Sample Stream'] },
    { id: series + '-n2', series, name: 'Sample Spring 300', start: Date.now() + 47 * D, track: 'Sample Motor Speedway', state: 'pre', results: [], tv: ['Sample TV'] }
  ]
}

/** Made-up fight cards for demo mode only (fictional fighters, labeled illustrative in the UI). */
function demoFights(): FightEvent[] {
  const D = 86400_000
  const day = (n: number) => { const d = new Date(Date.now() + n * D); d.setHours(22, 0, 0, 0); return d.getTime() }
  return [
    { id: 'df1', org: 'ufc', name: 'Sample Fight Night: Rivera vs. Okafor', start: day(4), venue: 'Sample Arena', state: 'pre', tv: ['Sample Stream'], bouts: [
      { red: 'Marco Rivera', blue: 'Daniel Okafor', note: 'Middleweight · main event', winner: null, method: null },
      { red: 'Lena Brandt', blue: 'Sofia Reyes', note: "Women's Flyweight", winner: null, method: null },
      { red: 'Tomas Hale', blue: 'Jin Park', note: 'Lightweight', winner: null, method: null }
    ] },
    { id: 'df0', org: 'ufc', name: 'Sample 330: Kade vs. Novak', start: day(-3), venue: 'Sample Center', state: 'post', bouts: [
      { red: 'Ryan Kade', blue: 'Ivan Novak', note: 'Heavyweight title', winner: 'Ivan Novak', method: 'KO/TKO, round 2' },
      { red: 'Ana Silva', blue: 'Mia Torres', note: "Women's Bantamweight", winner: 'Ana Silva', method: 'Decision (unanimous)' }
    ] }
  ]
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
  // Fictional teams with made-up colors. No real team names, logos or colors.
  const C: Record<string, [string, string]> = {
    RIV: ['#1f4e8c', '#d9a441'], LKP: ['#5b2a86', '#c0c0c0'], GCF: ['#7a2e1d', '#e0e0e0'], NSP: ['#0f6b5c', '#f2c14e'],
    RIC: ['#123c69', '#9ad1f5'], PHL: ['#2f5d2a', '#e8d9a8'], SBG: ['#d1495b', '#273043']
  }
  const t = (name: string, abbr: string, score: string | null, record: string, winner = false, periods?: string[]) =>
    ({ name, abbr, id: abbr, score, record, logo: null, winner, color: C[abbr]?.[0] ?? null, altColor: C[abbr]?.[1] ?? null, periods })
  const now = Date.now()
  const H = 3600_000
  if (league !== 'nfl' && league !== 'nhl') return []
  return league === 'nfl'
    ? [
        {
          id: 'd1', league, state: 'in', detail: '3rd · 8:42', start: now - 2 * H, home: t('Riverton Rapids', 'RIV', '20', '9-4', false, ['7', '6', '7']), away: t('Lakeport Owls', 'LKP', '17', '7-6', false, ['3', '14', '0']), venue: 'Harbor Field', broadcast: 'Sample TV',
          situation: { text: '2nd & 7 at LKP 34', possession: 'RIV', homeWin: 0.61, lastPlay: 'J. Mercer pass short right to D. Ames for 6 yards (illustrative).' },
          leaders: [{ category: 'PASS', name: 'J. Mercer', value: '18/26, 214 YDS, 2 TD', teamAbbr: 'RIV' }, { category: 'RUSH', name: 'T. Okafor', value: '14 CAR, 71 YDS', teamAbbr: 'LKP' }, { category: 'REC', name: 'D. Ames', value: '6 REC, 88 YDS', teamAbbr: 'RIV' }],
          headline: null
        },
        { id: 'd2', league, state: 'post', detail: 'Final', start: now - 20 * H, home: t('Granite City Forge', 'GCF', '13', '5-8', false, ['3', '7', '0', '3']), away: t('Northshore Pilots', 'NSP', '27', '10-3', true, ['7', '10', '7', '3']), venue: 'Forge Stadium', broadcast: null, leaders: [{ category: 'PASS', name: 'K. Lindqvist', value: '24/31, 281 YDS, 3 TD', teamAbbr: 'NSP' }], headline: 'Pilots pull away in the second half (illustrative).' },
        { id: 'd3', league, state: 'pre', detail: 'Sun 1:00 PM', start: now + 70 * H, home: t('Lakeport Owls', 'LKP', null, '7-6'), away: t('Granite City Forge', 'GCF', null, '5-8'), venue: 'Lakeport Dome', broadcast: 'Sample TV', tv: ['Sample TV', 'Sample Stream'], odds: 'LKP -2.5 · O/U 44.5 (illustrative)' }
      ]
    : [
        { id: 'd4', league, state: 'post', detail: 'Final/OT', start: now - 22 * H, home: t('Riverton Ice', 'RIC', '3', '15-9-3', true, ['1', '0', '1', '1']), away: t('Pine Hollow Lynx', 'PHL', '2', '12-11-4', false, ['0', '2', '0', '0']), venue: null, broadcast: null },
        { id: 'd5', league, state: 'pre', detail: 'Tonight 7:00 PM', start: now + 8 * H, home: t('Summit Bay Gulls', 'SBG', null, '14-10-2'), away: t('Riverton Ice', 'RIC', null, '15-9-3'), venue: null, broadcast: null }
      ]
}

const parseTeamsCount = (j: Record<string, any>): number => (j?.sports?.[0]?.leagues?.[0]?.teams ?? []).length // eslint-disable-line @typescript-eslint/no-explicit-any

type ScoreKind = 'soon' | 'start' | 'score' | 'final' | 'off'

/** What changed in a followed game since the last check, filtered by the team's alert choices. */
export function scoreChanges(prev: { state: Game['state']; home: string | null; away: string | null; soon: boolean }, g: Game, soon: boolean, prefs: TeamAlertPrefs, closeOnly = false): ScoreKind[] {
  const out: ScoreKind[] = []
  // A postponed game is filed as finished, but it has no result.
  if (g.calledOff) return prev.state !== 'post' && (prefs.start || prefs.final) ? ['off'] : []
  if (prefs.start && soon && !prev.soon && prev.state === 'pre') out.push('soon')
  if (prefs.start && prev.state === 'pre' && g.state === 'in') out.push('start')
  if (prefs.scores && g.state === 'in' && prev.state === 'in' && (prev.home !== g.home.score || prev.away !== g.away.score)) {
    const diff = Math.abs(Number(g.home.score ?? 0) - Number(g.away.score ?? 0))
    const late = /(4th|3rd period|OT|overtime|9th|8th|7th|2nd half|\b[89]\d')/i.test(g.detail)
    if (!closeOnly || (late && diff <= 8)) out.push('score')
  }
  if (prefs.final && prev.state !== 'post' && g.state === 'post') out.push('final')
  return out
}

function scoreAlert(g: Game, kind: ScoreKind, gameKey = g.id): AppAlert {
  const line = `${g.away.name} ${g.away.score ?? ''} at ${g.home.name} ${g.home.score ?? ''}`.replace(/\s+/g, ' ').trim()
  const tv = (g.tv ?? [g.broadcast]).filter(Boolean).slice(0, 2).join(', ')
  const time = new Date(g.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const body = { soon: `Starts at ${time}${tv ? ' on ' + tv : ''}`, start: `Underway${tv ? ' on ' + tv : ''}`, score: `${line} · ${g.detail}`, final: `Final: ${line}`, off: `${g.away.name} at ${g.home.name}` }[kind]
  const title = { soon: `${g.away.name} at ${g.home.name} starts soon`, start: `${g.away.name} at ${g.home.name} has started`, score: `Score: ${g.away.abbr || g.away.name} ${g.away.score} – ${g.home.abbr || g.home.name} ${g.home.score}`, final: `Final: ${g.away.abbr || g.away.name} ${g.away.score ?? ''}, ${g.home.abbr || g.home.name} ${g.home.score ?? ''}`, off: `Game off: ${g.detail || 'postponed'}` }[kind]
  // Home is where the live game card is.
  return { key: `score:${gameKey}:${kind}${kind === 'score' ? `:${g.home.score}-${g.away.score}` : ''}`, kind: 'scores', title, body, route: { page: 'home' } }
}

/** "Creality Ender-3 V3" is no alternative to "Creality Ender-3 V3 3D printer". */
function sameProduct(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
  return x.includes(y) || y.includes(x)
}

export class Service {
  private running: Promise<unknown> | null = null
  private ai: OllamaProvider
  private aiStatusCache: ModelStatus | null = null
  /** How sports pages are read. The app hands in Chromium's fetch, which holds up better on a crowded network. */
  sportsFetch: typeof fetch = (u, o) => fetch(u, o)

  constructor(
    readonly db: Db,
    private emit: (channel: string, payload: unknown) => void = () => {},
    /** Offline demo feed items; when set, no network is used. */
    private demoItems?: FeedItem[],
    /** Starts an installed Ollama that isn't running. */
    private startAi: (baseUrl: string) => Promise<boolean> = async () => false,
    /** False while another program needs the graphics card, so background AI work waits. */
    private aiHasRoom: (baseUrl: string) => Promise<boolean> = async () => true,
    /** The same, asked between stories in a longer job. */
    private aiMayGoOn: (baseUrl: string, quick?: boolean) => Promise<boolean> = aiHasRoom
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
      this.db.maintain(settings.keepDays)
      void this.repairFeeds().then((r) => r.length && this.emit('feedsRepaired', r)).catch(() => {})
      this.applyLearning()
      this.trackRumors()
      this.db.setMeta('lastRefresh', String(Date.now()))
      this.lastErrors = errs.size
      this.emit('refreshed', { newArticles: res.newArticles, stories: res.stories, errors: errs.size })
      if (!this.demoItems) void this.backgroundAi()
      return { newArticles: res.newArticles, stories: res.stories, errors: errs.size }
    } finally {
      this.running = null
    }
  }

  private reviewing = false
  private lastErrors = 0
  private aiRetry: ReturnType<typeof setTimeout> | null = null

  /** The AI work done after a refresh. While something else has the graphics card, it looks again every few minutes. */
  async backgroundAi(retryMs = 5 * 60_000): Promise<void> {
    if (this.aiRetry) clearTimeout(this.aiRetry)
    this.aiRetry = null
    await this.reviewOpinions().catch(() => {})
    const r = await this.analyzeAhead().catch(() => null)
    const c = r?.stopped === 'busy' ? null : await this.checkNotes().catch(() => null)
    if ((r?.stopped !== 'busy' && c?.stopped !== 'busy') || this.aiRetry) return
    this.aiRetry = setTimeout(() => void this.backgroundAi(retryMs), retryMs)
    this.aiRetry.unref()
  }

  /**
   * Ask the local model about recent articles the opinion rules were unsure of, newest first, then
   * rebuild the stories. Runs in the background after a refresh; anything left waits for the next one.
   */
  async reviewOpinions(limit = 40): Promise<{ asked: number; changed: number }> {
    const none = { asked: 0, changed: 0 }
    const settings = this.db.getSettings()
    if (this.reviewing || !settings.ai.enabled) return none
    this.reviewing = true
    try {
      const recent = () => this.db.recentArticles(Date.now() - STORY_WINDOW_MS)
      const queue = recent().filter((a) => !a.duplicateOf && isUnsure(a.opinion, a.text.length)).sort((a, b) => b.publishedAt - a.publishedAt).slice(0, limit)
      if (!queue.length || !(await this.aiMayGoOn(settings.ai.baseUrl)) || !(await this.aiStatus()).activeModel) return none
      let asked = 0
      let changed = 0
      for (const a of queue) {
        const answer = await this.ai.judgeOpinion(a.title, a.text, a.url)
        // Read again: a refresh may have added a photo while the model was thinking.
        const cur = this.db.getArticles([a.id])[0]
        if (!cur) continue
        const opinion = withSecondOpinion(cur.opinion, answer)
        this.db.saveArticle({ ...cur, opinion })
        asked++
        markSeen(this.db, 'opinion', `${asked} borderline ${asked === 1 ? 'article' : 'articles'} read by the model in the last run`)
        if (opinion.isOpinion !== cur.opinion.isOpinion) changed++
      }
      // A refresh in progress rebuilds the stories itself when it finishes.
      if (changed && !this.running) {
        const stories = buildStories(recent(), this.db.listSources())
        this.db.replaceStories(stories)
        this.emit('refreshed', { newArticles: 0, stories: stories.length, errors: this.lastErrors })
      }
      return { asked, changed }
    } finally {
      this.reviewing = false
    }
  }

  /**
   * Write the analysis of your top stories before you open them. One story at a time, asking again
   * before each whether the graphics card is free, and handing its memory back at the end.
   */
  async analyzeAhead(limit = 8): Promise<{ written: number; stopped: 'done' | 'busy' | 'off' }> {
    const ai = this.db.getSettings().ai
    if (!ai.enabled || !ai.ahead || this.analyzing || this.reviewing || this.demoItems) return { written: 0, stopped: 'off' }
    this.analyzing = true
    let written = 0
    let asked = false
    try {
      const home = this.home()
      const top = [home.lead, ...home.briefing, ...home.developing].filter((c): c is StoryCard => !!c)
      const failed = this.aiFailed()
      const todo = [...new Map(top.map((c) => [c.id, c])).values()].slice(0, limit).filter((c) => !this.db.getNote(c.id) && !failed[c.id])
      this.queue = new Set(todo.map((c) => c.id))
      if (!todo.length) return { written, stopped: 'done' }
      for (const c of todo) {
        if (!(await this.aiMayGoOn(ai.baseUrl))) return { written, stopped: 'busy' }
        if (!asked && !(await this.aiStatus()).activeModel) {
          this.queue.clear()
          return { written, stopped: 'off' }
        }
        asked = true
        try {
          await this.impactNote(c.id)
          written++
          this.emit('noteReady', c.id)
        } catch (e) {
          if (!/too little|didn't match/.test(String(e))) throw e
          // impactNote remembers it, so the card isn't spent on the same story again every refresh.
        }
        this.queue.delete(c.id)
      }
      return { written, stopped: 'done' }
    } finally {
      this.analyzing = false
      if (written) markSeen(this.db, 'ahead', `${written} top ${written === 1 ? 'story' : 'stories'} analyzed ahead of time`)
      if (asked) await this.ai.unload?.()
    }
  }
  /**
   * Have the larger model go over finished analyses and take out lines that swap who did what. It is several
   * times slower than the one that writes them, so it only runs in the background, and only if it is installed.
   */
  async checkNotes(limit = 12): Promise<{ checked: number; removed: number; stopped: 'done' | 'busy' | 'off' }> {
    const ai = this.db.getSettings().ai
    const out = { checked: 0, removed: 0 }
    let last = ''
    if (!ai.enabled || !ai.ahead || this.analyzing || this.reviewing || this.demoItems) return { ...out, stopped: 'off' }
    const todo = this.db.uncheckedNotes(limit)
    if (!todo.length) return { ...out, stopped: 'done' }
    this.analyzing = true
    let asked = false
    try {
      for (const id of todo) {
        if (!(await this.aiMayGoOn(ai.baseUrl))) return { ...out, stopped: 'busy' }
        if (!asked && !(await this.aiStatus(true)).models.includes(CHECK_MODEL)) return { ...out, stopped: 'off' }
        asked = true
        const before = this.db.getNote(id)
        if (!before) continue
        const wrong: string[] = []
        // Only lines with a close match: against a sentence that covers half of it, a good line would look wrong.
        for (const [line, proof] of Object.entries(this.viewNote(id, before).proofs))
          if (proof?.match === 'close' && !(await this.ai.sameRoles(line, proof.quote, CHECK_MODEL))) wrong.push(line)
        // Leave it alone if it was rewritten in the meantime.
        if (this.db.getNote(id)?.note !== before.note) continue
        const note = wrong.reduce((t, line) => t.replace(line, () => ''), before.note)
        this.db.saveCheckedNote(id, note, CHECK_MODEL)
        out.checked++
        out.removed += wrong.length
        last = wrong.at(-1) ?? last
        if (wrong.length) {
          const left = Object.values(this.viewNote(id, { ...before, note }).proofs).length
          if (!left) {
            this.db.deleteNote(id)
            this.rememberFailed(id, 'unclear')
          }
          this.emit('noteReady', id)
        }
      }
      return { ...out, stopped: 'done' }
    } finally {
      this.analyzing = false
      if (out.checked) markSeen(this.db, 'whoDidWhat', `${CHECK_MODEL} went over ${out.checked} ${out.checked === 1 ? 'analysis' : 'analyses'} and took out ${out.removed} ${out.removed === 1 ? 'line' : 'lines'}${last && `, such as “${last}”`}`)
      if (asked) await this.ai.unload?.(CHECK_MODEL)
    }
  }
  private analyzing = false
  /** Top stories whose analysis is still to be written. */
  private queue = new Set<string>()
  private writing: string | null = null

  /** Stories the model couldn't analyze, and why. (Before 0.10 this was a plain list of ids.) */
  private aiFailed(): Record<string, 'thin' | 'unclear'> {
    const v = JSON.parse(this.db.getMeta('aheadFailed') ?? '{}') as Record<string, 'thin' | 'unclear'>
    return Array.isArray(v) ? {} : v
  }

  private rememberFailed(id: string, why: 'thin' | 'unclear'): void {
    this.db.setMeta('aheadFailed', JSON.stringify(Object.fromEntries([...Object.entries(this.aiFailed()), [id, why]].slice(-200))))
  }

  private newsTexts(story: Story): string[] {
    return this.db.getArticles(story.articleIds).filter((a) => !a.opinion.isOpinion).slice(0, 4).map((a) => a.text)
  }

  /** What the story page says about its analysis. */
  aiState(id: string): AiStory {
    const s = this.db.getSettings().ai
    if (this.writing === id) return { state: 'working', message: 'Being written now.' }
    if (this.db.getNote(id)) return { state: 'ready', message: 'Ready to read.' }
    if (!s.enabled) return { state: 'off', message: 'Local AI is turned off in Settings.' }
    if (this.aiStatusCache && !this.aiStatusCache.activeModel) return { state: 'off', message: this.aiStatusCache.available ? this.aiStatusCache.message : 'Local AI isn\'t set up on this PC.' }
    const story = this.db.getStory(id)
    if (story && !enoughToAnalyze(this.newsTexts(story))) return { state: 'thin', message: 'Not enough information: only a headline or short teaser is available.' }
    if (this.aiFailed()[id] === 'unclear') return { state: 'unclear', message: 'The model tried, but nothing it wrote matched the articles, so it was thrown away.' }
    if (this.queue.has(id)) return { state: 'waiting', message: 'Waiting for the graphics card. It will be written by itself once nothing else is using it.' }
    return { state: 'idle', message: 'Not written yet.' }
  }

  /** An analysis as shown: with the article sentence behind each line, and without lines that give an action to the wrong side. */
  private viewNote(storyId: string, n: StoredNote): NoteView {
    const sections = parseAnalysis(n.note)
    const story = this.db.getStory(storyId) ?? this.db.listSaved().find((x) => x.id === storyId)
    const names = new Map(this.db.listSources().map((s) => [s.id, s.name]))
    const src = story ? this.db.getArticles(story.articleIds).filter((a) => !a.opinion.isOpinion).map((a) => ({ id: a.id, sourceName: names.get(a.sourceId) ?? a.sourceId, url: a.url, text: a.text })) : []
    const proofs: Proofs = {}
    // Articles are pruned after a while; then there is nothing left to check against.
    if (!src.length) return { ...n, sections, proofs }
    const all = src.map((s) => s.text).join('\n')
    for (const k of ['whyItMatters', 'impact', 'background', 'outcomes'] as const) {
      const text = sections[k]
      if (!text || /^Not enough information/.test(text)) continue
      const kept = splitSentences(text).filter((s) => !mixedUp(s, all))
      for (const s of kept) proofs[s] = findProof(s, src)
      sections[k] = kept.join(' ') || 'Not enough information.'
    }
    return { ...n, sections, proofs }
  }

  /** Carry your label corrections over to similar recent articles. Returns how many labels changed. */
  applyLearning(): number {
    const marks = this.db.listOpinionMarks()
    let changed = 0
    let touched = false
    for (const a of this.db.recentArticles(Date.now() - STORY_WINDOW_MS)) {
      if (!marks.length && !a.opinion.learned) continue
      const opinion = withLearned(a.opinion, learnFrom(a, marks))
      if (opinion.learned === a.opinion.learned && opinion.isOpinion === a.opinion.isOpinion && opinion.reasons[0] === a.opinion.reasons[0]) continue
      this.db.saveArticle({ ...a, opinion })
      touched = true
      if (opinion.isOpinion !== a.opinion.isOpinion) changed++
    }
    if (touched) this.db.replaceStories(buildStories(this.db.recentArticles(Date.now() - STORY_WINDOW_MS), this.db.listSources()))
    return changed
  }

  /** How many recent articles carry a label decided by your corrections. */
  learnedCount(): number {
    return this.db.recentArticles(Date.now() - STORY_WINDOW_MS).filter((a) => a.opinion.learned).length
  }

  /** Answer a question from the collected articles only. Without the model, or while the card is busy, you get the passages. */
  async ask(question: string, force = false): Promise<AskResult> {
    const q = question.trim().slice(0, 300)
    const settings = this.db.getSettings()
    const names = new Map(this.db.listSources().map((s) => [s.id, s]))
    const hide = settings.sports.spoilerFree
    const found = this.db
      .findAny(askTerms(q), Date.now() - settings.keepDays * 86400_000)
      .filter((a) => !a.opinion.isOpinion && !a.duplicateOf && !settings.blockedSources.includes(a.sourceId))
      .filter((a) => !hide || !isFightSpoiler(`${a.title} ${a.text.slice(0, 400)}`, names.get(a.sourceId)?.category))
    const storyOf = new Map(this.db.listStories().flatMap((s) => s.articleIds.map((id) => [id, s.id] as const)))
    const passages = findPassages(q, found.map((a) => ({ id: a.id, sourceName: names.get(a.sourceId)?.name ?? a.sourceId, url: a.url, title: a.title, publishedAt: a.publishedAt, text: a.text }))).map((p) => ({ ...p, storyId: storyOf.get(p.articleId) ?? null }))
    const { total, oldest } = this.db.articleSpan()
    const out: AskResult = { question: q, answer: [], passages, model: null, message: '', canForce: false, searched: total, since: oldest }
    if (!passages.length) return { ...out, message: 'None of the collected articles cover this. Try fewer or different words.' }
    const st = await this.aiStatus()
    if (!st.activeModel) return { ...out, message: 'These are the closest passages. Written answers need the local AI (Settings).' }
    if (!force && !(await this.aiMayGoOn(settings.ai.baseUrl, true)))
      return { ...out, canForce: true, message: 'Something else is using the graphics card, so here are the closest passages.' }
    try {
      const answer = checkAnswer(await this.ai.answerQuestion(q, passages), passages)
      if (answer.length) markSeen(this.db, 'ask', `Answered a question from ${new Set(answer.map((l) => passages[l.passage].articleId)).size} articles`)
      return { ...out, answer, model: st.activeModel, message: answer.length ? '' : 'The articles mention this but don\'t clearly answer it. These are the closest passages.' }
    } catch (e) {
      return { ...out, canForce: true, message: `The local AI couldn't answer (${e instanceof Error ? e.message : String(e)}). These are the closest passages.` }
    }
  }

  /** Your correction of an opinion label (null takes it back). Kept as an example, and it settles that article. */
  markOpinion(articleId: string, label: 'news' | 'opinion' | null): void {
    const a = this.db.getArticles([articleId])[0]
    if (!a) throw new Error('That article is no longer stored.')
    this.db.saveOpinionMark(label && { at: Date.now(), url: a.url, source: a.sourceId, title: a.title, text: a.text.slice(0, 6000), label, score: a.opinion.score, ai: a.opinion.ai ?? null, byline: a.byline }, articleId)
    this.db.saveArticle({ ...a, opinion: withUserLabel(a.opinion, label) })
    if (this.running) return // the refresh applies it to similar articles when it finishes
    this.applyLearning()
    const stories = buildStories(this.db.recentArticles(Date.now() - STORY_WINDOW_MS), this.db.listSources())
    this.db.replaceStories(stories)
    this.emit('refreshed', { newArticles: 0, stories: stories.length, errors: this.lastErrors })
  }

  lastRefresh(): number | null {
    const v = this.db.getMeta('lastRefresh')
    return v ? Number(v) : null
  }

  get isDemo(): boolean {
    return !!this.demoItems
  }

  private categoryOf(sourceIds: string[], sources: Map<string, Source>): string {
    const counts = new Map<string, number>()
    for (const id of sourceIds) {
      const c = sources.get(id)?.category
      if (c) counts.set(c, (counts.get(c) ?? 0) + (GENERAL_CATEGORIES.has(c) ? 0.5 : 1))
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'World'
  }

  /** Finds sports stories, wherever they were published, for when sports are switched off. */
  private sportsTest(): (s: Pick<Story, 'title' | 'sourceIds' | 'articleIds'>) => boolean {
    const sources = new Map<string, Source>(this.db.listSources().map((s) => [s.id, s]))
    const urls = this.db.articleUrls(Date.now() - 7 * 86400_000)
    return (s) => isSportsStory(s.title, this.categoryOf(s.sourceIds, sources), s.articleIds.map((id) => urls.get(id)).filter((u): u is string => !!u))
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
    const noted = this.db.noteIds()
    const now = Date.now()
    const sporty = settings.sports.on ? null : this.sportsTest()
    return this.db
      .listStories()
      .filter((s) => !s.sourceIds.every((id) => blocked.has(id)))
      .filter((s) => !mute.length || this.matchKeywords(this.haystack(s), mute).length === 0)
      .filter((s) => !(q.hideOpinion && s.opinionShare >= 0.999))
      .filter((s) => !settings.hideLowValue || !lowValueReason(s.title))
      .filter((s) => !sporty?.(s))
      .filter((s) => !q.onlyCorroborated || s.badge === 'corroborated')
      .map((s) => {
        const fb = feedback.get(s.id) ?? 0
        const category = this.categoryOf(s.sourceIds, sources)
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
        if (!reasons.length && s.independentOutlets > 1) reasons.push(`Covered by ${s.independentOutlets} outlets`)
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
          ai: noted.has(s.id) ? ('ready' as const) : this.queue.has(s.id) && settings.ai.enabled ? ('waiting' as const) : undefined,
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
      .filter((s) => q.spoilers || !settings.sports.spoilerFree || !isFightSpoiler(`${s.title} ${s.summary.join(' ')}`, s.category))
      .sort((a, b) => b.rank - a.rank)
  }

  private fightCache = new Map<string, { at: number; events: FightEvent[] }>()

  /** Fight sports: upcoming cards (no winners), spoiler-free news, and results kept apart. */
  async fights(force = false): Promise<FightsData> {
    const settings = this.db.getSettings()
    const all = this.stories({ hideOpinion: settings.hideOpinion, spoilers: true }).filter((c) => isFightStory(`${c.title} ${c.summary.join(' ')}`, c.category))
    const spoils = (c: StoryCard) => isFightSpoiler(`${c.title} ${c.summary.join(' ')}`, c.category)
    const errors: string[] = []
    let events: FightEvent[] = []
    if (this.demoItems) events = demoFights()
    else
      for (const org of FIGHT_ORGS) {
        const c = this.fightCache.get(org.id)
        if (c && !force && Date.now() - c.at < 30 * 60_000) { events.push(...c.events); continue }
        try {
          const ev = await fetchFightCard(org, this.sportsFetch)
          this.fightCache.set(org.id, { at: Date.now(), events: ev })
          events.push(...ev)
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e))
        }
      }
    events.sort((a, b) => a.start - b.start)
    return {
      events,
      news: all.filter((c) => !spoils(c)).sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 40),
      results: all.filter(spoils).sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 40),
      errors,
      illustrative: !!this.demoItems
    }
  }

  /** Stories from a place's local outlets or that name the place. */
  /** Every place you follow with all of its current stories, newest first, for the Local page. */
  local(): { place: Place; stories: StoryCard[] }[] {
    const settings = this.db.getSettings()
    const cards = this.stories({ hideOpinion: settings.hideOpinion })
    return settings.places.map((place) => ({ place, stories: this.placeStories(place, cards).sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 80) }))
  }

  /** National (US) news or news from outside the US, best first. */
  region(which: 'us' | 'world'): StoryCard[] {
    const settings = this.db.getSettings()
    return this.stories({ hideOpinion: settings.hideOpinion })
      .filter((c) => (which === 'world' || c.category !== 'Local') && newsRegion(`${c.title} ${c.summary.join(' ')}`, c.category) === which)
      .slice(0, 90)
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
      rumorChanges: this.shownRumors().filter((r) => r.changedAt > since).slice(0, 5).map((r) => ({ title: r.title, status: r.status })),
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
      us: rest.filter((c) => c.category !== 'Local' && newsRegion(`${c.title} ${c.summary.join(' ')}`, c.category) === 'us').slice(0, 24),
      world: rest.filter((c) => newsRegion(`${c.title} ${c.summary.join(' ')}`, c.category) === 'world').slice(0, 24),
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

  private shownRumors(): Rumor[] {
    const sporty = this.db.getSettings().sports.on ? null : this.sportsTest()
    return this.db.listRumors().filter((r) => !sporty?.({ title: r.title, sourceIds: r.sourceIds, articleIds: [] }))
  }

  rumors(): (Rumor & { live: boolean; sourceNames: string[] })[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s.name]))
    const live = new Set(this.db.listStories().map((s) => s.id))
    return this.shownRumors().map((r) => ({ ...r, live: live.has(r.storyId), sourceNames: r.sourceIds.map((id) => sources.get(id) ?? id) }))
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
      sections: [
        { title: 'Latest stories', hint: 'Newest first', stories: [...rest].sort((a, b) => b.lastUpdated - a.lastUpdated).slice(0, 12) },
        ...def.sections.map((r) => ({ title: r.title, hint: r.hint, stories: rest.filter((c) => r.test(c) && !(r.factual && unconfirmed(c))).slice(0, 6) }))
      ],
      trending: emergingTopics(cards, articles, Date.now(), 12, 72, 8),
      radar: this.radar(cards).slice(0, 6),
      total: cards.length
    }
  }

  // ---------------- Sports data ----------------

  private scoreCache = new Map<string, { at: number; board: ScoreBoard }>()

  /** Every sports and fight-sports story (spoiler-free unless asked), for the Sports page's sport picker. */
  sportsStories(spoilers = false): StoryCard[] {
    const settings = this.db.getSettings()
    const SPORTY = /\b(NFL|NBA|NHL|MLB|MLS|WNBA|NCAA|NASCAR|IndyCar|Formula 1|F1|Grand Prix|UFC|WWE|AEW|boxing|Power Slap|playoffs?|quarterback|touchdown)\b/
    return this.stories({ hideOpinion: settings.hideOpinion, spoilers })
      .filter((c) => c.category === 'Sports' || c.category === 'Fight Sports' || SPORTY.test(c.title))
      .slice(0, 300)
  }

  private raceCache = new Map<string, { at: number; events: RaceEvent[] }>()

  // ---- Real sports artwork (logos, headshots, channel logos), looked up on demand and cached.
  private artMem: Record<string, { url: string | null; at: number }> | null = null
  private artWait = new Map<string, Promise<string | null>>()
  private teamLists = new Map<string, { at: number; teams: TeamArt[] }>()
  private artStore(): Record<string, { url: string | null; at: number }> {
    if (!this.artMem) { try { this.artMem = JSON.parse(this.db.getMeta('artCache') ?? '{}') } catch { this.artMem = {} } }
    return this.artMem!
  }
  private artSaveTimer: NodeJS.Timeout | null = null
  private artPut(key: string, url: string | null): void {
    const m = this.artStore()
    m[key] = { url, at: Date.now() }
    if (this.artSaveTimer) return
    this.artSaveTimer = setTimeout(() => {
      this.artSaveTimer = null
      const keys = Object.keys(m)
      if (keys.length > 3000) for (const k of keys.sort((a, b) => m[a].at - m[b].at).slice(0, keys.length - 3000)) delete m[k]
      this.db.setMeta('artCache', JSON.stringify(m))
    }, 3000)
  }
  /** Cached lookup: hits kept 14 days, misses retried after 2 days, failures (offline) not cached. */
  private cachedArt(key: string, find: () => Promise<string | null>): Promise<string | null> {
    const hit = this.artStore()[key]
    if (hit && Date.now() - hit.at < (hit.url ? 14 : 2) * 86_400_000) return Promise.resolve(hit.url)
    const w = this.artWait.get(key)
    if (w) return w
    const p = find().then((url) => (this.artPut(key, url), url), () => hit?.url ?? null).finally(() => this.artWait.delete(key))
    this.artWait.set(key, p)
    return p
  }

  /** ESPN paths for every sport on the Sports page (league logos and team lists). */
  private static ESPN_PATH: Record<string, string> = {
    ...Object.fromEntries(LEAGUES.map((l) => [l.id, l.path])),
    nascar: 'racing/nascar-premier', f1: 'racing/f1', indycar: 'racing/irl', ufc: 'mma/ufc'
  }
  /** Sports ESPN has no feed for: their logo comes from Wikipedia/Wikidata. */
  private static WIKI_ORG: Record<string, string> = { wwe: 'WWE', slap: 'Power Slap', boxing: 'World Boxing Council' }

  private wweCache: { at: number; events: WweEvent[] } | null = null
  /** Upcoming WWE events from wwe.com/events (cached 3 hours). */
  async wweEvents(force = false): Promise<{ events: WweEvent[]; error: string | null; illustrative: boolean }> {
    if (this.demoItems) {
      const D = 86_400_000, d = (n: number) => { const x = new Date(Date.now() + n * D); x.setHours(0, 0, 0, 0); return x }
      const fmt = (x: Date) => x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')
      return { illustrative: true, error: null, events: [
        { id: 's1', name: 'Sample SmackDown', url: 'https://www.wwe.com/events', date: fmt(d(3)), time: '7:30 PM', city: 'Sample City, IN', venue: 'Sample Arena', day: d(3).getTime(), tv: ['USA Network'] },
        { id: 's2', name: 'Sample Holiday Live Tour', url: 'https://www.wwe.com/events', date: fmt(d(5)), time: '7:30 PM', city: 'Sample Town, IL', venue: 'Sample Center', day: d(5).getTime(), tv: [] },
        { id: 's3', name: 'Sample Monday Night RAW', url: 'https://www.wwe.com/events', date: fmt(d(6)), time: '7:00 PM', city: 'Sample City, OH', venue: 'Sample Fieldhouse', day: d(6).getTime(), tv: ['Netflix'] }
      ] }
    }
    const c = this.wweCache
    if (c && !force && Date.now() - c.at < 3 * 3_600_000) return { events: c.events, error: null, illustrative: false }
    let error: string | null = null
    let events: WweEvent[] = []
    try {
      events = await fetchWweEvents(USER_AGENT)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
    // wwe.com can come back empty when its page layout changes: fall back to Wikipedia's event articles.
    if (!events.length) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const wiki = (await this.wweWiki().catch(() => [] as WweWikiEvent[])).filter((e) => e.day >= today.getTime())
      events = wiki.map((e) => ({
        id: 'wiki-' + e.page, name: e.name, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(e.page.replace(/ /g, '_'))}`,
        date: new Date(e.day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', ''),
        time: null, city: e.city || null, venue: e.venue || null, day: e.day, tv: wweTv(e.name)
      }))
      if (events.length) error = null
    }
    if (!events.length && error) return { events: c?.events ?? [], error, illustrative: false }
    this.wweCache = { at: Date.now(), events }
    return { events, error: null, illustrative: false }
  }

  private wweWikiCache: { at: number; events: WweWikiEvent[] } | null = null
  /** WWE event articles on Wikipedia (cached 6 hours); backs up wwe.com and the supercards list. */
  private async wweWiki(): Promise<WweWikiEvent[]> {
    const c = this.wweWikiCache
    if (c && Date.now() - c.at < 6 * 3_600_000) return c.events
    const events = await fetchWweWikiEvents()
    this.wweWikiCache = { at: Date.now(), events }
    return events
  }

  private boxCache: { at: number; events: FightEvent[] } | null = null
  /** Upcoming boxing cards from ESPN's boxing schedule page (cached 6 hours). */
  async boxing(force = false): Promise<{ events: FightEvent[]; error: string | null; illustrative: boolean }> {
    if (this.demoItems) {
      const d = (n: number) => { const x = new Date(Date.now() + n * 86_400_000); x.setHours(0, 0, 0, 0); return x.getTime() }
      return { illustrative: true, error: null, events: [
        { id: 'b1', org: 'boxing', name: 'Sample Fighter vs. Example Boxer', start: d(4), venue: 'Sample City', state: 'pre', dateOnly: true, tv: ['Sample Stream'], bouts: [
          { red: 'Sample Fighter', blue: 'Example Boxer', note: 'Title fight · 12 rounds, for the sample welterweight title', winner: null, method: null },
          { red: 'Demo Puncher', blue: 'Test Contender', note: '10 rounds, middleweights', winner: null, method: null }
        ] }
      ] }
    }
    const c = this.boxCache
    if (c && !force && Date.now() - c.at < 6 * 3_600_000) return { events: c.events, error: null, illustrative: false }
    try {
      const events = await fetchBoxingSchedule(USER_AGENT)
      this.boxCache = { at: Date.now(), events }
      return { events, error: null, illustrative: false }
    } catch (e) {
      return { events: c?.events ?? [], error: e instanceof Error ? e.message : String(e), illustrative: false }
    }
  }

  // ---------------- Power Slap and WWE results (Wikipedia) ----------------

  private slapCache: { at: number; events: SlapEvent[] } | null = null
  /** Power Slap events from the events table on Wikipedia's "Power Slap" article (cached 12 hours). */
  async powerSlap(force = false): Promise<{ upcoming: SlapEvent[]; past: SlapEvent[]; error: string | null; illustrative: boolean }> {
    const split = (events: SlapEvent[]) => {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      return { upcoming: events.filter((e) => e.day >= today.getTime()), past: events.filter((e) => e.day < today.getTime()).reverse().slice(0, 8) }
    }
    if (this.demoItems) {
      const d = (n: number) => { const x = new Date(Date.now() + n * 86_400_000); x.setHours(0, 0, 0, 0); return x.getTime() }
      return { illustrative: true, error: null, ...split([
        { number: 98, name: 'Sample Slap 98: Example vs. Demo', day: d(-12), venue: 'Sample Hall', city: 'Las Vegas, Nevada', url: 'https://powerslap.com/' },
        { number: 99, name: 'Sample Slap 99: Test vs. Placeholder', day: d(9), venue: 'Sample Hall', city: 'Las Vegas, Nevada', url: 'https://powerslap.com/' }
      ]) }
    }
    const c = this.slapCache
    if (c && !force && Date.now() - c.at < 12 * 3_600_000) return { ...split(c.events), error: null, illustrative: false }
    try {
      const events = await fetchPowerSlapEvents()
      this.slapCache = { at: Date.now(), events }
      return { ...split(events), error: null, illustrative: false }
    } catch (e) {
      return { ...split(c?.events ?? []), error: e instanceof Error ? e.message : String(e), illustrative: false }
    }
  }

  private wwePastCache: { at: number; events: WwePastEvent[] } | null = null
  /** Recent WWE premium live events (names and dates only; results load on request). */
  async wweResults(force = false): Promise<{ events: WwePastEvent[]; error: string | null; illustrative: boolean }> {
    if (this.demoItems) {
      const d = (n: number) => { const x = new Date(Date.now() - n * 86_400_000); x.setHours(0, 0, 0, 0); return x.getTime() }
      return { illustrative: true, error: null, events: [{ name: 'Sample Survivor Night', day: d(10), venue: 'Sample Arena', city: 'Sample City, CA', page: 'sample' }] }
    }
    const c = this.wwePastCache
    if (c && !force && Date.now() - c.at < 6 * 3_600_000) return { events: c.events, error: null, illustrative: false }
    let error: string | null = null
    let events: WwePastEvent[] = []
    try {
      events = await fetchWwePastEvents()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
    if (!events.length) {
      const now = Date.now()
      const wiki = await this.wweWiki().catch(() => [] as WweWikiEvent[])
      events = wiki.filter((e) => e.day <= now && now - e.day <= 75 * 86_400_000).sort((a, b) => b.day - a.day)
      if (events.length) error = null
    }
    if (!events.length && error) return { events: c?.events ?? [], error, illustrative: false }
    this.wwePastCache = { at: Date.now(), events }
    return { events, error: null, illustrative: false }
  }

  /** Match results for one WWE event article. Only called after "Show results". */
  async wweMatches(page: string): Promise<{ matches: WweMatch[]; error: string | null }> {
    if (this.demoItems) return { error: null, matches: [
      { result: 'Sample Wrestler defeated Example Grappler (illustrative)', stipulation: 'Singles match', time: '12:04', preshow: false },
      { result: 'Demo Champion (c) defeated Test Challenger (illustrative)', stipulation: 'Singles match for the Sample Championship', time: '21:40', preshow: false }
    ] }
    try {
      return { matches: await fetchWweResults(page), error: null }
    } catch (e) {
      return { matches: [], error: e instanceof Error ? e.message : String(e) }
    }
  }

  // ---------------- My teams (Home strip) and score alerts ----------------

  /** Followed teams in leagues that have team schedules. */
  private teamFollows(s = this.db.getSettings()): { league: string; name: string }[] {
    const team = new Set(LEAGUES.map((l) => l.id))
    if (!s.sports.on) return []
    return s.sports.follows.filter((f) => team.has(f.sport) && Service.ESPN_PATH[f.sport]).map((f) => ({ league: f.sport, name: f.name }))
  }

  private boardCache = new Map<string, { at: number; games: Game[] }>()
  /** Today's scoreboard for one league, cached for `maxAge` ms. */
  private async board(leagueId: string, maxAge: number): Promise<Game[]> {
    if (this.demoItems) return demoGames(leagueId)
    const l = LEAGUES.find((x) => x.id === leagueId)
    if (!l) return []
    const c = this.boardCache.get(leagueId)
    if (c && Date.now() - c.at < maxAge) return c.games
    const games = await fetchFollowBoard(l, this.sportsFetch)
    this.boardCache.set(leagueId, { at: Date.now(), games })
    return games
  }

  /** One card per followed team: live game, else next game, plus the last result. */
  async myTeams(force = false): Promise<{ cards: MyTeamCard[]; illustrative: boolean }> {
    if (!this.db.getSettings().sports.on) return { cards: [], illustrative: false }
    if (this.demoItems) {
      const nfl = demoGames('nfl'), nhl = demoGames('nhl')
      const mk = (league: string, name: string, abbr: string, color: string, live: Game | null, next: Game | null, last: Game | null): MyTeamCard =>
        ({ key: league + ':' + name, league, name, abbr, logo: null, color, record: null, standing: null, live, next, last })
      return { illustrative: true, cards: [
        mk('nfl', 'Lakeport Owls (sample)', 'LKP', '#5b2a86', nfl[0], nfl[2], null),
        mk('nhl', 'Riverton Ice (sample)', 'RIC', '#123c69', null, nhl[1], nhl[0]),
        mk('nfl', 'Northshore Pilots (sample)', 'NSP', '#0f6b5c', null, null, nfl[1])
      ] }
    }
    const follows = this.teamFollows()
    const cards = await Promise.all(follows.map(async (f): Promise<MyTeamCard | null> => {
      const info = await this.teamInfo(f.league, f.name, force).catch(() => null)
      if (!info) return null
      const mine = (g: Game) => (g.home.id || g.away.id ? g.home.id === info.id || g.away.id === info.id : !!sideOf(g, info.name))
      const today = (await this.board(f.league, force ? 0 : 60_000).catch(() => [] as Game[])).filter(mine)
      const sched = info.schedule
      const now = Date.now()
      const live = today.find((g) => g.state === 'in') ?? null
      const next = [...today, ...sched].filter((g) => g.state === 'pre' && g.start > now - 3 * 3_600_000).sort((a, b) => a.start - b.start)[0] ?? null
      const last = [...today, ...sched].filter((g) => g.state === 'post').sort((a, b) => b.start - a.start)[0] ?? null
      return { key: f.league + ':' + f.name, league: f.league, name: info.name, abbr: info.abbr, logo: info.logo, color: info.color, record: info.record, standing: info.standing, live, next, last }
    }))
    const rank = (c: MyTeamCard) => (c.live ? 0 : c.next && c.next.start - Date.now() < 18 * 3_600_000 ? 1 : c.last && Date.now() - c.last.start < 36 * 3_600_000 ? 2 : 3)
    return { illustrative: false, cards: cards.filter((c): c is MyTeamCard => !!c).sort((a, b) => rank(a) - rank(b)) }
  }

  private live = new LiveGames({
    follows: () => this.teamFollows(),
    leagueName: (id) => LEAGUES.find((l) => l.id === id)?.name ?? id.toUpperCase(),
    teams: (id) => this.teamList(id),
    board: (id) => this.board(id, 20_000),
    game: (id, g) => fetchGame(LEAGUES.find((l) => l.id === id)!, g, this.sportsFetch)
  })
  private liveStarted = false
  private alerted = new Set<string>()
  private liveSeen = ''

  /** Reads the followed teams' games that are due, and returns alerts for starts, scores and finals. */
  async checkLive(now = Date.now()): Promise<AppAlert[]> {
    const s = this.db.getSettings()
    if (this.demoItems || !s.sports.on || (!s.sports.liveCard && !s.notify.scores)) return []
    const changes = await this.live.check(now)
    const firstRun = !this.liveStarted
    if (changes.length) this.liveStarted = true
    const out: AppAlert[] = []
    for (const c of changes) {
      const g = c.game
      if (g.state === 'in') {
        const text = `Read ${g.away.name} ${g.away.score ?? ''}, ${g.home.name} ${g.home.score ?? ''} live from ${g.source ?? 'ESPN'}`
        if (text !== this.liveSeen) markSeen(this.db, 'live', (this.liveSeen = text))
      }
      if (!s.notify.scores) continue
      const prefs = { ...DEFAULT_TEAM_ALERTS, ...(s.sports.alerts[c.league + ':' + c.follow] ?? {}) }
      const isSoon = (x: Game, at: number) => x.state === 'pre' && x.start > at && x.start - at < 30 * 60_000
      const soon = isSoon(g, now)
      const kinds: ScoreKind[] = c.prev
        ? scoreChanges({ state: c.prev.state, home: c.prev.home.score, away: c.prev.away.score, soon: this.alerted.has(`score:${c.key}:soon`) }, g, soon, prefs, s.sports.closeOnly)
        : !firstRun && soon && prefs.start ? ['soon'] : []
      for (const kind of kinds) {
        const a = scoreAlert(g, kind, c.key)
        // Once each, even when two followed teams meet or a source repeats an older score.
        if (this.alerted.has(a.key)) continue
        this.alerted.add(a.key)
        out.push(a)
      }
    }
    return out
  }

  /** The followed teams' games that are on now, about to start, or just finished. */
  liveGames(now = Date.now()): { games: LiveGame[]; illustrative: boolean } {
    const { on, liveCard } = this.db.getSettings().sports
    if (!on || !liveCard) return { games: [], illustrative: false }
    if (this.demoItems) return { illustrative: true, games: [{ key: 'd1', league: 'nfl', leagueName: 'Sample league', game: demoGames('nfl')[0], mine: ['away'], phase: 'live', checkedAt: now, stale: false }] }
    return { games: this.live.view(now), illustrative: false }
  }

  liveWait(visible: boolean): number {
    return this.live.wait(visible)
  }

  // ---------------- Diagnostics ----------------

  private imageFails: { url: string; at: number }[] = []
  reportImageFail(url: string): void {
    if (!/^https?:/i.test(url) || this.imageFails.some((f) => f.url === url)) return
    this.imageFails.push({ url, at: Date.now() })
    if (this.imageFails.length > 200) this.imageFails.shift()
  }

  /** Probe every outside source the app depends on and say which work from this PC. */
  async liveCheck(leagues = Object.keys(Service.ESPN_PATH), sports = true): Promise<LiveCheck[]> {
    const t = (ms: number) => AbortSignal.timeout(ms)
    const probe = async (group: string, name: string, fn: () => Promise<string>): Promise<LiveCheck | null> => {
      if (!sports && group !== 'Weather') return null // everything else here is for the Sports page
      const start = Date.now()
      try {
        const detail = await fn()
        // A source that answers but returns nothing usable counts as a problem.
        return { group, name, ok: !/^0 (?!ms)/.test(detail), ms: Date.now() - start, detail }
      } catch (e) {
        return { group, name, ok: false, ms: Date.now() - start, detail: e instanceof Error ? e.message : String(e) }
      }
    }
    const json = async (url: string) => {
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: t(15000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return (await r.json()) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    }
    const image = async (url: string) => {
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: t(15000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const type = r.headers.get('content-type') ?? ''
      if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'no type'})`)
      return `${type}, ${(await r.arrayBuffer()).byteLength} bytes`
    }
    const checks: Promise<LiveCheck | null>[] = [
      ...Object.entries(Service.ESPN_PATH).filter(([id]) => leagues.includes(id)).map(([id, path]) =>
        probe('Scores', `ESPN ${id.toUpperCase()} scoreboard`, async () => {
          const j = await json(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard`)
          if (!Array.isArray(j.events)) throw new Error('the answer has no games list')
          // No games is normal out of season.
          return `${j.events.length || 'no'} games listed today, league logo ${j.leagues?.[0]?.logos?.length ? 'yes' : 'missing'}`
        })),
      ...Object.keys(BACKUPS).filter((id) => leagues.includes(id)).map((id) =>
        probe('Scores', `${id.toUpperCase()} backup scores (${id === 'nhl' ? 'NHL.com' : 'MLB.com'})`, async () => `${(await BACKUPS[id](new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(Date.now()).replace(/-/g, ''), fetch)).length || 'no'} games listed today`)),
      probe('Scores', 'ESPN NFL teams list', async () => `${parseTeamsCount(await json('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams?limit=500'))} teams`),
      probe('Scores', 'ESPN NFL standings', async () => `${(await fetchStandings(LEAGUES.find((l) => l.id === 'nfl')!, this.sportsFetch, 3)).length} groups`),
      probe('Images', 'ESPN team logo', () => image('https://a.espncdn.com/i/teamlogos/nfl/500/kc.png')),
      probe('Images', 'ESPN player headshot', () => image('https://a.espncdn.com/i/headshots/nfl/players/full/3139477.png')),
      probe('Images', 'Wikipedia person photo lookup', async () => (await wikiPerson('Jon Jones', 'ufc')) ?? Promise.reject(new Error('no photo found'))),
      probe('Images', 'Wikidata logo lookup', async () => (await wikiLogo('WWE')) ?? Promise.reject(new Error('no logo found'))),
      probe('Images', 'Google site icon', () => image(siteIcon('netflix.com', 64))),
      probe('Fights', 'ESPN UFC cards', async () => `${(await fetchFightCard(FIGHT_ORGS.find((o) => o.id === 'ufc') ?? FIGHT_ORGS[0], this.sportsFetch)).length} cards`),
      probe('Fights', 'ESPN boxing schedule', async () => `${(await fetchBoxingSchedule(USER_AGENT)).length} cards`),
      probe('Fights', 'wwe.com events', async () => `${(await fetchWweEvents(USER_AGENT)).length} upcoming events`),
      // The app uses the list page and falls back to the event articles, so either one is enough.
      probe('Fights', 'WWE results (Wikipedia)', async () => {
        const list = (await fetchWwePastEvents().catch(() => [])).length
        if (list) return `${list} events in the last 75 days`
        const now = Date.now()
        return `${(await fetchWweWikiEvents()).filter((e) => e.day <= now && now - e.day < 75 * 86_400_000).length} events in the last 75 days`
      }),
      probe('Fights', 'Wikipedia Power Slap events', async () => `${(await fetchPowerSlapEvents()).length} events`),
      probe('Racing', 'ESPN NASCAR', async () => `${(await fetchRaces(RACE_SERIES[0], this.sportsFetch)).length} races`),
      probe('Weather', 'National Weather Service', async () => {
        const w = this.db.getSettings().weather
        const j = await json(`https://api.weather.gov/points/${w.lat.toFixed(4)},${w.lon.toFixed(4)}`)
        return `office ${j.properties?.cwa ?? '?'}, radar ${j.properties?.radarStation ?? '?'}`
      }),
      probe('Weather', 'Radar image', () => image('https://radar.weather.gov/ridge/standard/CONUS_0.gif'))
    ]
    return (await Promise.all(checks)).filter((c): c is LiveCheck => !!c)
  }

  /**
   * Everything the Self-check page shows. `ask` also puts a real question to the local AI, which can
   * mean loading the model, so the background run leaves it out.
   */
  async selfCheck(ask = false): Promise<SelfCheck> {
    const now = Date.now()
    const s = this.db.getSettings()
    const names = new Map(this.db.listSources().map((x) => [x.id, x.name]))
    const rows: CheckRow[] = feedRows(this.sourceHealth(now), names, this.lastRefresh(), s.refreshMinutes, now)

    const AI = 'Local AI'
    if (!s.ai.enabled) rows.push({ group: AI, name: 'Model', state: 'off', detail: 'Switched off in Settings.' })
    else {
      const st = await this.aiStatus(true)
      if (!st.activeModel) rows.push({ group: AI, name: 'Model', state: 'problem', detail: st.message })
      else if (!ask) rows.push({ group: AI, name: 'Model', state: 'ok', detail: `${st.activeModel} is installed and Ollama answers.` })
      else if (!(await this.aiHasRoom(s.ai.baseUrl))) rows.push({ group: AI, name: 'Model', state: 'waiting', detail: 'Another program is using the graphics card, so the test question was skipped.' })
      else {
        const began = Date.now()
        try {
          const a = await this.ai.askJson<{ answer: string }>('Which of these is a color: table, green, seven?', { type: 'object', properties: { answer: { type: 'string', enum: ['table', 'green', 'seven'] } }, required: ['answer'] }, 20, { temperature: 0, keepAlive: '5m' })
          const ok = a.answer === 'green'
          rows.push({ group: AI, name: 'Model', state: ok ? 'ok' : 'problem', detail: ok ? `${st.activeModel} answered a test question correctly in ${Math.round((Date.now() - began) / 1000)} s.` : `${st.activeModel} got an easy test question wrong.` })
        } catch (e) {
          rows.push({ group: AI, name: 'Model', state: 'problem', detail: e instanceof Error ? e.message : String(e) })
        }
      }
      rows.push(traceRow(AI, 'Story analysis', true, seen(this.db, 'analysis'), 'None written yet. Open a story and choose “Write the analysis”.', now))
      rows.push(traceRow(AI, 'Ask your news', true, seen(this.db, 'ask'), 'No question answered yet.', now))
      if (s.ai.ahead && this.aiRetry) rows.push({ group: AI, name: 'Top stories ahead of time', state: 'waiting', detail: 'Waiting while another program uses the graphics card. It looks again every 5 minutes.' })
      else rows.push(traceRow(AI, 'Top stories ahead of time', s.ai.ahead, seen(this.db, 'ahead'), 'None yet. It runs after a refresh when the graphics card is free.', now))
      if (st.models.includes(CHECK_MODEL)) rows.push(traceRow(AI, 'Who-did-what check', s.ai.ahead, seen(this.db, 'whoDidWhat'), `None yet. ${CHECK_MODEL} goes over finished analyses when the graphics card is free.`, now))
      rows.push(traceRow(AI, 'Second look at opinion', true, seen(this.db, 'opinion'), 'Has not run yet.', now))
    }
    const marks = this.db.listOpinionMarks()
    const learned = this.learnedCount()
    rows.push({ group: 'Opinion filter', name: 'Your corrections', state: marks.length ? 'ok' : 'waiting', detail: marks.length ? `${marks.length} saved. ${learned ? `They decided the label of ${learned} similar recent ${learned === 1 ? 'article' : 'articles'}.` : 'No similar recent articles to apply them to yet.'}` : 'None yet. Use “Wrong label?” on an article to add one.' })

    rows.push(...dealRows(this.db.listDealItems().filter((i) => !i.illustrative).map((i) => ({ title: i.title, links: i.links.map((l) => ({ ...l, typedAt: this.db.dealPrices(l.id).at(-1)?.at ?? null })) })), now))

    const anyAlert = Object.values(s.notify).some(Boolean)
    rows.push(traceRow('Alerts', 'Windows notifications', anyAlert, seen(this.db, 'alert'), 'None shown yet. Use "Send a test alert" to see one.', now))
    const followsTeams = this.teamFollows(s).length > 0
    rows.push(traceRow('Scores', 'Live game of a team you follow', s.sports.on && (s.sports.liveCard || s.notify.scores), seen(this.db, 'live'), !followsTeams ? 'You follow no teams. Pick one under Sports › Following.' : 'No game of theirs has been live while the app was running yet.', now))
    rows.push(traceRow('App', 'Updates', true, seen(this.db, 'update'), 'Not checked yet.', now))
    const lastBackup = Number(this.db.getMeta('lastBackup') ?? 0)
    rows.push(traceRow('App', 'Daily backup', s.backup.enabled, lastBackup ? { at: lastBackup, text: 'Backed up', ok: now - lastBackup < 3 * 86400_000 } : null, 'No backup yet.', now))

    if (!this.demoItems) {
      const follows = s.sports.follows.map((f) => f.sport)
      rows.push(...liveRows(await this.liveCheck([...new Set([...s.sports.leagues, ...follows])], s.sports.on)))
    }
    const out = { at: Date.now(), rows }
    this.db.setMeta('selfCheck', JSON.stringify(out))
    return out
  }

  lastSelfCheck(): SelfCheck | null {
    try {
      return JSON.parse(this.db.getMeta('selfCheck') ?? 'null') as SelfCheck | null
    } catch {
      return null
    }
  }

  /** The background run: one alert when something that worked has failed twice in a row. */
  async watchSelf(): Promise<AppAlert[]> {
    const last = this.lastSelfCheck()?.rows ?? []
    const { rows } = await this.selfCheck()
    const { broken, told } = newlyBroken(rows, last, JSON.parse(this.db.getMeta('selfCheckTold') ?? '[]') as string[])
    this.db.setMeta('selfCheckTold', JSON.stringify(told))
    if (!broken.length || !this.db.getSettings().notifyBroken) return []
    const names = broken.map((r) => r.name)
    return [{ key: 'check:' + names.join(), kind: 'check', title: broken.length === 1 ? `${names[0]} stopped working` : `${broken.length} things stopped working`, body: broken.length === 1 ? broken[0].detail : names.slice(0, 4).join(', '), route: { page: 'check' } }]
  }

  /** Plain-text report for Claude: versions, feed health, live checks, failed images, recent errors. */
  async diagnostics(appInfo: { version: string; platform: string; errorLog: string }): Promise<{ text: string; checks: LiveCheck[] }> {
    const checks = this.demoItems ? [] : await this.liveCheck()
    const s = this.db.getSettings()
    const health = this.sourceHealth()
    const srcs = new Map(this.db.listSources().map((x) => [x.id, x]))
    const lines: string[] = []
    const when = (t: number | null) => (t ? new Date(t).toLocaleString() : 'never')
    lines.push('Buffalo Wire diagnostics', `Made ${new Date().toLocaleString()}`, `Version ${appInfo.version} on ${appInfo.platform}`, `Last refresh ${when(this.lastRefresh())}, every ${s.refreshMinutes} min`)
    const c = this.db.counts()
    lines.push(`Database: ${c.articles} articles, ${c.stories} stories, ${c.saved} saved, ${c.history} history; keep ${s.keepDays} days`, '')
    lines.push('== Feeds that need attention ==')
    const bad = health.filter((h) => h.health === 'failing' || h.health === 'error' || h.health === 'stale')
    if (!bad.length) lines.push('none')
    for (const h of bad) {
      const src = srcs.get(h.id)
      lines.push(`[${h.health}] ${src?.name ?? h.id}  ${src?.feedUrl ?? ''}`, `    ${h.note}`)
    }
    const repairs = this.feedRepairs()
    if (repairs.length) {
      lines.push('', '== Feeds repaired automatically ==')
      for (const r of repairs) lines.push(`${new Date(r.at).toLocaleDateString()} ${r.name}: ${r.from} -> ${r.to}`)
    }
    lines.push('', '== Live checks from this PC ==')
    if (!checks.length) lines.push('skipped (sample data mode)')
    for (const k of checks) lines.push(`${k.ok ? 'OK  ' : 'FAIL'} ${k.group} / ${k.name} (${k.ms} ms): ${k.detail}`)
    lines.push('', `== Images that failed to load this session (${this.imageFails.length}) ==`)
    for (const f of this.imageFails.slice(-60)) lines.push(f.url)
    const marks = this.db.listOpinionMarks()
    lines.push('', `== Opinion labels you corrected (${marks.length}) ==`)
    for (const m of marks) lines.push(`${m.label.toUpperCase()} (rules ${m.score}, AI ${m.ai ?? 'not asked'}) ${m.source}: ${m.title}`, `    ${m.url}`)
    lines.push('', '== Followed sports ==', s.sports.follows.map((f) => `${f.sport}: ${f.name}`).join('; ') || 'none')
    lines.push('', '== Recent errors ==', appInfo.errorLog.trim() || 'none')
    return { text: lines.join('\n') + '\n', checks }
  }

  /** Clean up the database now (Settings > Storage). */
  cleanUp(): { removed: number; compacted: boolean } {
    return this.db.maintain(this.db.getSettings().keepDays, Date.now(), true)
  }

  storage(): { bytes: number; articles: number; stories: number; saved: number; history: number; lastCompact: number | null } {
    let bytes = 0
    for (const f of [this.db.file, this.db.file + '-wal']) {
      try {
        bytes += statSync(f).size
      } catch {
        /* none */
      }
    }
    const lc = this.db.getMeta('lastCompact')
    return { bytes, ...this.db.counts(), lastCompact: lc ? Number(lc) : null }
  }

  // ---------------- Feed self-repair ----------------

  feedRepairs(): FeedRepair[] {
    try {
      return JSON.parse(this.db.getMeta('feedRepairs') ?? '[]') as FeedRepair[]
    } catch {
      return []
    }
  }

  /**
   * For feeds that failed 3+ times in a row, look for the site's current feed address and switch
   * to it. Each feed is tried at most once a day. A feed that was moved goes back to its original
   * address once that works again.
   */
  async repairFeeds(getText: (url: string) => Promise<string> = (u) => fetchText(u, 15000), now = Date.now()): Promise<FeedRepair[]> {
    if (this.demoItems) return []
    const done: FeedRepair[] = []
    let tries: Record<string, number> = {}
    try {
      tries = JSON.parse(this.db.getMeta('feedRepairTries') ?? '{}')
    } catch {
      /* fresh */
    }
    const enabled = this.db.listSources().filter((s) => s.enabled)
    // Many feeds failing at once is a connection problem here, not sites moving their feeds.
    if (enabled.filter((s) => s.failCount > 0).length > Math.max(3, enabled.length / 4)) return []
    const back = new Set<string>()
    for (const s of enabled) {
      const moved = this.feedRepairs().filter((r) => r.id === s.id)
      const original = moved.at(-1)?.from
      if (!original || moved[0].to !== s.feedUrl || now - (tries['back:' + s.id] ?? 0) < 86_400_000) continue
      tries['back:' + s.id] = now
      if (!isLiveFeed(await getText(original).catch(() => ''), now)) continue
      this.db.upsertSource({ ...s, feedUrl: original })
      this.db.markSourceFetched(s.id, null)
      back.add(s.id)
    }
    if (back.size) this.db.setMeta('feedRepairs', JSON.stringify(this.feedRepairs().filter((r) => !back.has(r.id))))
    const failing = enabled.filter((s) => !back.has(s.id) && s.failCount >= 3 && now - (tries[s.id] ?? 0) > 86_400_000 && !/reddit\.com|youtube\.com|news\.google\.com/.test(s.feedUrl))
    for (const s of failing.slice(0, 6)) {
      tries[s.id] = now
      const r = await findWorkingFeed(s.feedUrl, getText).catch(() => ({ found: null, tried: [] as string[] }))
      if (!r.found || this.db.listSources().some((x) => x.feedUrl === r.found)) continue
      this.db.upsertSource({ ...s, feedUrl: r.found })
      this.db.markSourceFetched(s.id, null)
      done.push({ id: s.id, name: s.name, from: s.feedUrl, to: r.found, at: now })
    }
    this.db.setMeta('feedRepairTries', JSON.stringify(tries))
    if (done.length) this.db.setMeta('feedRepairs', JSON.stringify([...done, ...this.feedRepairs()].slice(0, 30)))
    return done
  }

  /** Every team in a league (name, abbreviation, logo), for first-run setup and team search. */
  async teamDirectory(leagueId: string): Promise<{ name: string; abbr: string; logo: string | null }[]> {
    if (this.demoItems) {
      const C = ['Lakeport Owls', 'Riverton Rapids', 'Granite City Forge', 'Northshore Pilots', 'Summit Bay Gulls', 'Pine Hollow Lynx']
      return C.map((name) => ({ name: name + ' (sample)', abbr: name.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase(), logo: null }))
    }
    const path = Service.ESPN_PATH[leagueId]
    if (!path) return []
    return (await this.teamList(leagueId)).map((t) => ({ name: t.name, abbr: t.abbr, logo: t.logo })).sort((a, b) => a.name.localeCompare(b.name))
  }

  private async teamList(leagueId: string): Promise<TeamArt[]> {
    const list = this.teamLists.get(leagueId)
    if (list && Date.now() - list.at < 86_400_000) return list.teams
    const teams = await fetchTeams(Service.ESPN_PATH[leagueId], this.sportsFetch)
    this.teamLists.set(leagueId, { at: Date.now(), teams })
    return teams
  }

  private teamInfoCache = new Map<string, { at: number; info: TeamInfo }>()
  /** A followed team's page (schedule, scores, division and conference tables), found by name. */
  async teamInfo(leagueId: string, name: string, force = false): Promise<TeamInfo | null> {
    const l = LEAGUES.find((x) => x.id === leagueId)
    const path = Service.ESPN_PATH[leagueId]
    if (!l || !path) return null
    if (this.demoItems) {
      // Illustrative only: fictional teams from the demo scoreboard.
      const games = demoGames('nfl')
      const row = (team: string, abbr: string, record: string, extra: string) => ({ team, abbr, record, pct: null, extra, logo: null, id: abbr })
      return { id: 'LKP', league: leagueId, name: 'Lakeport Owls (sample)', abbr: 'LKP', logo: null, color: '#5b2a86', record: '7-6', standing: '2nd in Sample North', schedule: games,
        division: { name: 'Sample North', rows: [row('Riverton Rapids', 'RIV', '9-4', 'W2'), row('Lakeport Owls', 'LKP', '7-6', 'L1'), row('Granite City Forge', 'GCF', '5-8', 'W1')] },
        conference: { name: 'Sample Conference', rows: [row('Northshore Pilots', 'NSP', '10-3', 'W4'), row('Riverton Rapids', 'RIV', '9-4', 'W2'), row('Lakeport Owls', 'LKP', '7-6', 'L1'), row('Granite City Forge', 'GCF', '5-8', 'W1')] } }
    }
    const t = matchTeam(await this.teamList(leagueId), name)
    if (!t?.id) return null
    const key = leagueId + ':' + t.id
    const c = this.teamInfoCache.get(key)
    if (c && !force && Date.now() - c.at < 5 * 60_000) return c.info
    const info = await fetchTeamInfo(l, t.id, this.sportsFetch)
    this.teamInfoCache.set(key, { at: Date.now(), info })
    return info
  }

  /** Real league logos for the sport picker, by sport id. */
  async sportLogos(): Promise<Record<string, LeagueLogo>> {
    if (this.demoItems) return {}
    const out: Record<string, LeagueLogo> = {}
    await Promise.all([
      ...Object.entries(Service.ESPN_PATH).map(async ([id, path]) => {
        const logo = await this.cachedArt('league:' + id, async () => {
          const l = await fetchLeagueLogo(path, this.sportsFetch)
          return l.logo || l.dark ? JSON.stringify(l) : null
        })
        if (logo) out[id] = JSON.parse(logo) as LeagueLogo
      }),
      ...Object.entries(Service.WIKI_ORG).map(async ([id, title]) => {
        const url = await this.cachedArt('org2:' + id, async () => (await wikiLogo(title).catch(() => null)) ?? (BRAND_DOMAINS[id] ? siteIcon(BRAND_DOMAINS[id], 128) : null))
        if (url) out[id] = { logo: url, dark: null }
      })
    ])
    return out
  }

  /** A real photo or logo: kind person (player/driver/fighter/wrestler), team, or channel. */
  async art(kind: 'person' | 'team' | 'channel', name: string, sport = ''): Promise<string | null> {
    if (this.demoItems || !name.trim()) return null
    const n = name.trim()
    if (kind === 'channel') {
      const base = n.replace(/\s+(PPV|Pay-Per-View)$/i, '')
      const title = CHANNEL_TITLES[n] ?? CHANNEL_TITLES[base]
      const domain = BRAND_DOMAINS[n] ?? BRAND_DOMAINS[base]
      if (!title && !domain) return null
      return this.cachedArt('channel2:' + n, async () => (title ? await wikiLogo(title).catch(() => null) : null) ?? (domain ? siteIcon(domain) : null))
    }
    if (kind === 'team') {
      const path = Service.ESPN_PATH[sport]
      if (!path) return null
      return this.cachedArt(`team:${sport}:${n.toLowerCase()}`, async () => {
        return matchTeam(await this.teamList(sport), n)?.logo ?? null
      })
    }
    return this.cachedArt(`person:${sport}:${n.toLowerCase()}`, () => wikiPerson(n, sport))
  }


  async races(seriesId: string, force = false): Promise<{ events: RaceEvent[]; error: string | null; illustrative: boolean }> {
    const s = RACE_SERIES.find((x) => x.id === seriesId)
    if (!s) throw new Error('Unknown racing series')
    if (this.demoItems) return { events: demoRaces(seriesId), error: null, illustrative: true }
    const c = this.raceCache.get(s.id)
    if (c && !force && Date.now() - c.at < 10 * 60_000) return { events: c.events, error: null, illustrative: false }
    try {
      const events = await fetchRaces(s, this.sportsFetch)
      this.raceCache.set(s.id, { at: Date.now(), events })
      return { events, error: null, illustrative: false }
    } catch (e) {
      return { events: c?.events ?? [], error: e instanceof Error ? e.message : String(e), illustrative: false }
    }
  }

  async scores(force = false, only?: string[], window?: 'upcoming' | 'results'): Promise<ScoreBoard[]> {
    const { teams } = this.db.getSettings().sports
    const leagues = only?.length ? only : this.db.getSettings().sports.leagues
    const fav = teams.map((t) => t.toLowerCase())
    const isFav = (g: Game) => fav.some((f) => [g.home.name, g.away.name, g.home.abbr, g.away.abbr].some((n) => n.toLowerCase().includes(f)))
    const boards = await Promise.all(
      LEAGUES.filter((l) => leagues.includes(l.id)).map(async (l): Promise<ScoreBoard> => {
        if (this.demoItems) return { league: l.id, name: l.name, games: demoGames(l.id), error: null, illustrative: true }
        const key = l.id + (window ? ':' + window : '')
        const c = this.scoreCache.get(key)
        if (c && !force && Date.now() - c.at < (window === 'upcoming' ? 10 : 2) * 60_000) return c.board
        try {
          const games = await fetchScoreboard(l, this.sportsFetch, window)
          const board = { league: l.id, name: l.name, games, error: null, illustrative: false }
          this.scoreCache.set(key, { at: Date.now(), board })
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
    // Divisions where the league has them (level 3); falls back to the default tables.
    const l = LEAGUES.find((x) => x.id === leagueId)
    if (!l) throw new Error('Unknown league')
    if (this.demoItems) return { groups: [], illustrative: true }
    const groups = await fetchStandings(l, this.sportsFetch, 3).catch(() => fetchStandings(l, this.sportsFetch))
    return { groups, illustrative: false }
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
      // Software release feeds can go months between versions.
      const staleDays = /releases\.atom$/.test(s.feedUrl) ? 120 : s.community ? 14 : 7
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

  // ---------------- Deal Watch ----------------

  deals(): DealsData {
    if (this.demoItems && !this.db.getMeta('dealsDemo2')) {
      for (const i of this.db.listDealItems()) if (i.illustrative) this.deleteDeal(i.id)
      demoDeals(this.db)
      this.db.setMeta('dealsDemo2', '1')
    }
    const items = this.db.listDealItems().map((item): DealView => {
      const links = item.links.map((link): DealLinkView => {
        const points = this.db.dealPrices(link.id)
        const last = points.at(-1)
        return { link, points, current: last?.price ?? null, listPrice: last?.listPrice ?? null, verdict: judgeDeal(points, { listPrice: last?.listPrice, target: item.target }) }
      })
      const priced = links.filter((l) => l.current != null)
      const best = [...priced].sort((a, b) => a.current! - b.current!)[0] ?? null
      let lowestEver: DealView['lowestEver'] = null
      for (const l of links) for (const p of l.points) if (!lowestEver || p.price < lowestEver.price) lowestEver = { price: p.price, at: p.at, store: l.link.store }
      return { item, links, best, lowestEver, better: [] as BetterOption[] }
    })
    const cand = (v: DealView) => ({ id: v.item.id, title: v.item.title, price: v.best?.current ?? null, rating: v.item.rating ?? null, reviews: v.item.reviews ?? null, kind: v.best?.verdict.kind ?? 'no-price' as const })
    for (const v of items) {
      const g = (v.item.group ?? '').toLowerCase()
      if (g) v.better = betterOptions(cand(v), items.filter((o) => (o.item.group ?? '').toLowerCase() === g).map(cand))
    }
    return { items, event: shoppingEvent(), demo: !!this.demoItems }
  }

  /** Read one store link now; record the price if it changed or the last one is over 12 hours old. */
  private async readLink(item: DealItem, link: DealLink): Promise<void> {
    if (this.demoItems || link.manual) return
    try {
      const r = await readProduct(link.url, USER_AGENT)
      if (r.price == null) throw new Error('This page has no price the app can read. Type its price in here.')
      const last = this.db.dealPrices(link.id).at(-1)
      if (!last || last.price !== r.price || (last.listPrice ?? null) !== r.listPrice || Date.now() - last.at > 12 * 3600_000) this.db.addDealPrice(link.id, Date.now(), r.price, r.listPrice)
      link.lastRead = Date.now()
      link.lastError = null
      link.blocked = false
      link.image ||= r.image
      if (r.brand) item.brand = r.brand
      if (r.rating != null) { item.rating = r.rating; item.reviews = r.reviews }
      if (Object.keys(r.specs).length) item.specs = { ...item.specs, ...r.specs }
      if (r.title && (!item.title || item.title === link.url || item.title.endsWith(' item'))) item.title = r.title
    } catch (e) {
      // One refusal from a store that has been answering is a hiccup; two in a row is a no.
      const worked = !!link.lastRead && !link.lastError && !link.blocked
      link.lastRead = Date.now()
      link.lastError = e instanceof Error ? e.message : String(e)
      link.blocked = e instanceof StoreBlocked && !worked
      if (item.title.endsWith(' item')) item.title = titleFromUrl(link.url) ?? item.title
    }
  }

  async addDeal(url: string): Promise<DealItem> {
    const u = new URL(url.trim())
    const item: DealItem = { id: newId('d'), title: storeName(u.href) + ' item', createdAt: Date.now(), target: null, links: [] }
    const link: DealLink = { id: newId('l'), url: u.href, store: storeName(u.href), image: null, lastRead: null, lastError: null }
    item.links.push(link)
    await this.readLink(item, link)
    item.group ||= guessGroup(item.title)
    this.db.saveDealItem(item)
    return item
  }

  async addDealLink(itemId: string, url: string): Promise<void> {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    if (!item) throw new Error('Item not found')
    const u = new URL(url.trim())
    const link: DealLink = { id: newId('l'), url: u.href, store: storeName(u.href), image: null, lastRead: null, lastError: null }
    item.links.push(link)
    await this.readLink(item, link)
    this.db.saveDealItem(item)
  }

  removeDealLink(itemId: string, linkId: string): void {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    if (!item) return
    item.links = item.links.filter((l) => l.id !== linkId)
    this.db.deleteDealPrices(linkId)
    if (item.links.length) this.db.saveDealItem(item)
    else this.db.deleteDealItem(itemId)
  }

  updateDeal(itemId: string, patch: { title?: string; target?: number | null; group?: string }): void {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    if (!item) return
    if (patch.title != null && patch.title.trim()) item.title = patch.title.trim()
    if (patch.target !== undefined) item.target = patch.target && patch.target > 0 ? patch.target : null
    if (patch.group !== undefined) item.group = patch.group.trim().slice(0, 40)
    this.db.saveDealItem(item)
  }

  deleteDeal(itemId: string): void {
    this.db.deleteDealItem(itemId)
  }

  /** Reviews and buying guides already in your news that mention this kind of item. */
  dealReviews(itemId: string): (SearchHit & { sourceName: string })[] {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    if (!item) return []
    const words = item.title.replace(/\(illustrative\)|sample/gi, '').split(/[^A-Za-z0-9-]+/).filter((w) => w.length > 2).slice(0, 5)
    const kind = item.group || words.slice(-2).join(' ')
    const seen = new Set<string>()
    const out: (SearchHit & { sourceName: string })[] = []
    for (const q of [`${kind} review`, `best ${kind}`, [item.brand, ...words.slice(0, 3)].filter(Boolean).join(' ')]) {
      try {
        for (const h of this.search(q)) if (!seen.has(h.id) && !h.isOpinion) (seen.add(h.id), out.push(h))
      } catch {
        /* bad query text */
      }
    }
    return out.slice(0, 6)
  }

  /** Optional local-AI ideas for alternatives. Labeled unverified in the UI; prices are never taken from the model. */
  async dealIdeas(itemId: string): Promise<string[]> {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    if (!item) throw new Error('Item not found')
    const st = await this.aiStatus(true)
    if (!st.enabled || !st.activeModel) throw new Error('Local AI is off. Turn it on in Settings → AI (optional).')
    const specs = Object.entries(item.specs ?? {}).map(([k, v]) => `${k}: ${v}`).join('; ')
    const { products } = await this.ai.askJson<{ products: { name: string; reason: string }[] }>(
      `Someone is shopping for: "${item.title}"${item.brand ? ` by ${item.brand}` : ''}.${specs ? ` Details: ${specs}.` : ''}\n` +
        'Name up to 4 specific alternative products (brand and model) that are often considered better value or better quality in the same price range. ' +
        'Give each a short reason. Do not state prices. If you are not sure a product exists, leave it out; an empty list is fine.',
      { type: 'object', properties: { products: { type: 'array', maxItems: 4, items: { type: 'object', properties: { name: { type: 'string' }, reason: { type: 'string' } }, required: ['name', 'reason'] } } }, required: ['products'] }
    )
    const ideas = products.filter((p) => p.name.trim().length > 2 && !/[$£€]\s?\d/.test(p.name + p.reason) && !sameProduct(p.name, item.title))
    if (!ideas.length) throw new Error('The model had no suggestions it was sure about.')
    return ideas.slice(0, 4).map((p) => `${p.name.trim()} - ${p.reason.trim()}`)
  }

  /** A price typed in by hand, for stores that block automated checks. */
  addManualPrice(itemId: string, linkId: string, price: number, listPrice: number | null): void {
    const item = this.db.listDealItems().find((i) => i.id === itemId)
    const link = item?.links.find((l) => l.id === linkId)
    if (!item || !link || !(price > 0)) return
    this.db.addDealPrice(link.id, Date.now(), price, listPrice && listPrice > price ? listPrice : null)
    link.lastRead = Date.now()
    link.lastError = null
    this.db.saveDealItem(item)
  }

  /** Check every link (each at most every 6 hours unless forced). Returns alerts for real lows and targets reached. */
  async checkDeals(force = false): Promise<AppAlert[]> {
    for (const item of this.db.listDealItems()) {
      // A store that refuses is asked again only once a week, in case it changed its mind.
      for (const link of item.links) if ((force && !link.blocked) || !link.lastRead || Date.now() - link.lastRead > (link.blocked ? 7 * 24 : 6) * 3600_000) await this.readLink(item, link)
      this.db.saveDealItem(item)
    }
    const alerts: AppAlert[] = []
    for (const d of this.deals().items) {
      const b = d.best
      if (!b || b.current == null || d.item.illustrative) continue
      if (b.verdict.kind === 'real-low' || b.verdict.targetHit)
        alerts.push({ key: `deal:${b.link.id}:${b.current}`, kind: 'deals', title: `${b.verdict.targetHit ? 'Target price reached' : 'Real price drop'} · ${d.item.title}`.slice(0, 120), body: `$${b.current} at ${b.link.store}. ${b.verdict.reason}`, route: { page: 'deals' } })
    }
    const seen = this.notified('deals')
    const fresh = alerts.filter((a) => !seen.has(a.key))
    this.markNotified('deals', fresh.map((a) => a.key))
    return this.db.getSettings().notify.deals ? fresh : []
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
    const take = (kind: Exclude<AppAlert['kind'], 'check'>, items: AppAlert[]) => {
      const seen = this.notified(kind)
      const fresh = items.filter((a) => !seen.has(a.key))
      this.markNotified(kind, fresh.map((a) => a.key))
      if (primed && settings.notify[kind]) out.push(...fresh)
    }
    // Polls, signings and previews spread as fast as real news, so sports only interrupts for teams and people you follow.
    const mine = [...settings.sports.follows.map((f) => f.name), ...settings.sports.teams]
    const sporty = (c: StoryCard) => c.category === 'Sports' || c.category === 'Fight Sports'
    take('breaking', cards.filter((c) => c.breaking && !(c.rumor && c.rumor.status !== 'confirmed') && (!sporty(c) || this.matchKeywords(this.haystack(c), mine).length > 0)).map((c) => ({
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
    const categories = new Map(this.db.listSources().map((x) => [x.id, x.category]))
    take('feeds', this.sourceHealth().filter((h) => h.health === 'failing' && (settings.sports.on || !SPORTS_CATEGORIES.has(categories.get(h.id) ?? ''))).map((h) => {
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
    // Only the first few pop up on their own, so a storm warning must not end up behind "13 more updates".
    const order: AppAlert['kind'][] = ['weather', 'breaking', 'scores', 'deals', 'followed', 'watches', 'radar', 'feeds']
    return out.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind))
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
      .map(({ s }) => ({ id: s.id, title: s.title, badge: s.badge, lastUpdated: s.lastUpdated, imageUrl: s.imageUrl ?? null }))
  }

  /** Newest articles across all sources, for the Live Monitor wire. */
  latest(limit = 150): { id: string; title: string; url: string; sourceName: string; category: string; publishedAt: number; isOpinion: boolean; mark?: 'news' | 'opinion'; storyId: string | null; imageUrl: string | null }[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const storyOf = new Map<string, string>()
    for (const st of this.db.listStories()) for (const a of st.articleIds) storyOf.set(a, st.id)
    const sportsOff = !this.db.getSettings().sports.on
    return withoutStandIns(this.db.recentArticles(Date.now() - 48 * 3600_000))
      .filter((a) => !sportsOff || !isSportsStory(a.title, sources.get(a.sourceId)?.category ?? 'World', [a.url]))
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
        mark: a.opinion.user,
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
    return { story, articles, balance, category, rumor, followed, note: n ? this.viewNote(id, n) : null, ai: this.aiState(id), feedback: this.db.feedbackMap().get(id) ?? 0, saved: this.db.savedIds().has(id), related: this.related(story) }
  }

  search(q: string, spoilers = false): (SearchHit & { sourceName: string })[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const hide = !spoilers && this.db.getSettings().sports.spoilerFree
    return this.db
      .search(q)
      .map((h) => ({ ...h, sourceName: sources.get(h.sourceId)?.name ?? h.sourceId }))
      .filter((h) => !hide || !isFightSpoiler(`${h.title} ${h.snippet}`, sources.get(h.sourceId)?.category))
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
    if (!this.aiStatusCache || force || !this.aiStatusCache.activeModel) {
      await this.startAi(this.db.getSettings().ai.baseUrl)
      this.aiStatusCache = await this.ai.detect()
    }
    return { ...this.aiStatusCache, enabled }
  }

  async impactNote(storyId: string, regenerate = false): Promise<NoteView> {
    if (!regenerate) {
      const cached = this.db.getNote(storyId)
      if (cached) return this.viewNote(storyId, cached)
    }
    const st = await this.aiStatus(true)
    if (!st.enabled || !st.activeModel) throw new Error(st.message)
    const story = this.db.getStory(storyId)
    if (!story) throw new Error('Story not found')
    const began = Date.now()
    this.writing = storyId
    try {
      const note = await this.ai.impactNote(story, this.newsTexts(story))
      this.db.saveNote(storyId, st.activeModel, note)
      this.queue.delete(storyId)
      markSeen(this.db, 'analysis', `${st.activeModel} wrote an analysis in ${Math.round((Date.now() - began) / 1000)} s`)
      return this.viewNote(storyId, { note, model: st.activeModel, checked: null })
    } catch (e) {
      const why = /too little/.test(String(e)) ? 'thin' : /didn't match/.test(String(e)) ? 'unclear' : null
      if (why) this.rememberFailed(storyId, why)
      throw e
    } finally {
      this.writing = null
    }
  }
}
