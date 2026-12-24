import type { TeamInfo, Article, EmergingTopic, Game, Interest, ModelStatus, OpportunityKind, Progress, RumorStatus, Source, StandingGroup, Story } from 'truehorn'

export interface StoryCard extends Story {
  rank: number
  matched: string[]
  feedback: number
  sourceNames: string[]
  category: string
  saved: boolean
  live: boolean
  developing: boolean
  breaking: boolean
  reasons: string[]
  ai?: 'ready' | 'waiting'
  rumor?: { status: RumorStatus; reason: string }
  coverage: Partial<Record<OutletKind, number>>
}
export interface BlindspotStory extends StoryCard { onlyKind: OutletKind }
export interface Rumor {
  id: string
  storyId: string
  title: string
  status: RumorStatus
  reason: string
  firstSeen: number
  changedAt: number
  lastSeen: number
  history: { status: RumorStatus; reason: string; at: number }[]
  articleIds: string[]
  sourceIds: string[]
  sourceNames: string[]
  cues: string[]
  live: boolean
}
export interface Opportunity {
  story: StoryCard
  kinds: OpportunityKind[]
  deadline: { text: string; at: number } | null
  projects: string[]
}
export type CenterId = 'tech' | 'gaming' | 'printing' | 'sports'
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
export interface CustomCategory {
  name: string
  keywords: string[]
}
export interface Project {
  id: string
  name: string
  description: string
  keywords: string[]
  paused: boolean
}
export interface RadarHit {
  project: { id: string; name: string }
  story: StoryCard
  matchedKeywords: string[]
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
  rumors: Rumor[]
  opportunities: Opportunity[]
  demo: boolean
  followedIds: string[]
  /** Stories that match your interests, projects, followed categories or preferred sources. */
  forYou: StoryCard[]
  us?: StoryCard[]
  world?: StoryCard[]
  blindspot: BlindspotStory[]
  places: { place: Place; stories: StoryCard[] }[]
}
export type OutletKind = 'Official' | 'Wire service' | 'National' | 'International' | 'Local' | 'Specialist' | 'Community'
export interface CatchUp {
  since: number; newStories: StoryCard[]; newCount: number; updatedCount: number; newlyVerified: number
  rumorChanges: { title: string; status: string }[]; radarCount: number
}
export type SavedStory = Story & { at: number }
export type ThemeMode = 'dark' | 'light' | 'system' | 'black' | 'contrast' | 'dusk' | 'steel' | 'wabash' | 'ember' | 'paper' | 'coderain'
export interface CategoryPref {
  name: string
  hidden: boolean
  followed: boolean
}
export interface Note {
  note: string
  model: string
  /** The larger model that went over names and actions, if one has. */
  checked: string | null
  sections: { whyItMatters?: string; impact?: string; background?: string; outcomes?: string; raw: string }
  /** The article sentence behind each line, by the line itself. */
  proofs: Record<string, { articleId: string; sourceName: string; url: string; quote: string; match: 'close' | 'loose' } | null>
}
export interface WireItem {
  id: string
  title: string
  url: string
  sourceName: string
  category: string
  publishedAt: number
  mark?: 'news' | 'opinion'
  isOpinion: boolean
  storyId: string | null
  imageUrl?: string | null
}
export type AiState = 'ready' | 'working' | 'waiting' | 'thin' | 'unclear' | 'idle' | 'off'
export interface AiStory { state: AiState; message: string }
export interface AskResult {
  question: string
  answer: { text: string; passage: number; quote: string }[]
  passages: { articleId: string; sourceName: string; url: string; title: string; publishedAt: number; text: string; storyId?: string | null }[]
  model: string | null
  message: string
  canForce: boolean
  searched: number
  since: number | null
}

export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean; kind: OutletKind })[]
  balance: { kind: OutletKind; outlets: string[] }[]
  note: Note | null
  ai: AiStory
  feedback: number
  saved: boolean
  related: { id: string; title: string; badge: Story['badge']; lastUpdated: number; imageUrl?: string | null }[]
  category?: string
  rumor?: Rumor
  followed: boolean
}
export interface SearchHit {
  id: string
  title: string
  url: string
  sourceId: string
  sourceName: string
  publishedAt: number
  isOpinion: boolean
  snippet: string
  score: number
  storyId: string | null
}
export type SourceRow = Source & { lastFetched: number | null; lastError: string | null; failCount?: number; lastOk?: number | null }
export type HomeSection = 'myteams' | 'today' | 'tabs' | 'developing' | 'briefing' | 'blindspot' | 'topics'
export const HOME_SECTIONS: HomeSection[] = ['myteams', 'today', 'tabs', 'developing', 'briefing', 'blindspot', 'topics']

export interface Settings {
  theme: ThemeMode
  glass: boolean
  categories: CategoryPref[]
  refreshMinutes: number
  /** Hide promo codes, deals, puzzle hints, lottery numbers, how-to-watch guides and sponsored posts. */
  hideLowValue: boolean
  /** Used in the Home greeting ("Good evening, Will"). */
  yourName: string
  /** Home section order and which ones are hidden. */
  home: { order: HomeSection[]; hidden: HomeSection[] }
  /** Menu order, and the entries and page tabs taken out of it. Entries go by the key of their first page. */
  nav: { order: string[]; hidden: string[]; hiddenTabs: string[] }
  hideOpinion: boolean
  extractPages: boolean
  keepDays: number
  ai: { enabled: boolean; baseUrl: string; models: string[]; ahead: boolean }
  preferredSources: string[]
  blockedSources: string[]
  customCategories: CustomCategory[]
  sports: { /** Off = no sports anywhere: menu, Home, stories, scores and alerts. Teams are kept. */ on: boolean; leagues: string[]; teams: string[]; spoilerFree: boolean; /** Teams, drivers, players and fighters you follow, by sport. */ follows: { sport: string; name: string }[]; alerts: Record<string, TeamAlertPrefs>; closeOnly: boolean; liveCard: boolean }
  quietHours: { on: boolean; from: string; to: string }
  notify: { breaking: boolean; radar: boolean; followed: boolean; weather: boolean; feeds: boolean; briefings: boolean; watches: boolean; deals: boolean; scores: boolean }
  closeToTray: boolean
  startWithWindows: boolean
  briefings: { morning: string; evening: string }
  weather: { enabled: boolean; place: string; lat: number; lon: number }
  backup: { enabled: boolean; keep: number; folder: string | null }
  updateUrl: string
  autoInstall: boolean
  notifyBroken: boolean
  setupDone: boolean
  accent: string | null
  glassByTheme: Partial<Record<ThemeMode, boolean>>
  density: 'roomy' | 'compact'
  /** Code Rain theme only: how visible the falling characters are. */
  rain: 'subtle' | 'normal' | 'bold'
  rainSpeed: 'slow' | 'normal' | 'fast'
  /** Hex color of the falling characters; default green. */
  rainColor: string
  /** Animated wallpaper behind the app; null until one is picked. */
  wallpaper: { scene: string; see: number; fps: 30 | 60; pauseAway: boolean; options: Record<string, Record<string, number | boolean | string>> } | null
  places: Place[]
  muteWords: string[]
  watches: string[]
}
export interface Place { id: string; name: string; lat: number | null; lon: number | null; keywords: string[]; country: string; sources: string[] }
export type FeedHealth = 'ok' | 'failing' | 'error' | 'stale' | 'waiting' | 'off'
export interface SourceHealthRow { id: string; health: FeedHealth; note: string; newest: number | null }
export interface WeatherAlert {
  id: string; event: string; headline: string; severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown'
  urgency: string; areas: string; effective: number; ends: number | null; description: string; instruction: string | null; sender?: string
}
export interface ForecastPeriod { name: string; temperature: number; unit: string; short: string; detail: string; wind: string; isDaytime: boolean; precip?: number | null; icon?: string; start?: number }
export interface HourlyPeriod { start: number; temperature: number; short: string; precip: number | null; wind: string; icon?: string; humidity?: number | null; dewpointF?: number | null }
export interface Conditions {
  station: string; at: number; text: string; tempF: number | null; feelsF: number | null; dewpointF: number | null; humidity: number | null
  windMph: number | null; gustMph: number | null; windDir: string | null; pressureInHg: number | null; visibilityMi: number | null; icon?: string
}
export interface WeatherData {
  place: string; alerts: WeatherAlert[]; forecast: { place: string; periods: ForecastPeriod[]; hourly?: HourlyPeriod[]; current?: Conditions | null; radarStation?: string | null } | null
  error: string | null; illustrative: boolean; updated: number
  sun?: { sunrise: number | null; sunset: number | null }
}
export interface FollowedRow {
  storyId: string; title: string; articleIds: string[]; knownFacts: string[]; rumorStatus: RumorStatus | null
  followedAt: number; lastNews: number | null; live: boolean; current: StoryCard | null
}
export interface SetupProgress { step: 'check' | 'install' | 'start' | 'pull' | 'done' | 'error' | 'installer'; message: string; fraction?: number }
export interface UpdateState { state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error' | 'unsupported'; message: string; version?: string; fraction?: number }
export interface BrandAsset { kind: 'video' | 'image' | 'lottie'; url: string; file: string }
export interface BrandInfo { splash: BrandAsset | null; logo: BrandAsset | null; folder: string }
export interface BackupInfo { folder: string; list: { file: string; name: string; at: number; bytes: number }[]; last: number | null }
export interface UniversalResults {
  articles: SearchHit[]
  projects: Project[]
  categories: string[]
  rumors: Rumor[]
}
export type DealKind = 'real-low' | 'good' | 'normal' | 'fake-sale' | 'always-sale' | 'raised-first' | 'learning' | 'no-price'
export interface DealVerdict { kind: DealKind; reason: string; typical: number | null; low90: number | null; low90At: number | null; high90: number | null; belowTypical: number | null; historyDays: number; targetHit: boolean }
export interface DealLink { id: string; url: string; store: string; image: string | null; lastRead: number | null; lastError: string | null; blocked?: boolean; manual?: boolean }
export interface DealItem { id: string; title: string; createdAt: number; target: number | null; links: DealLink[]; illustrative?: boolean; group?: string; brand?: string | null; rating?: number | null; reviews?: number | null; specs?: Record<string, string> }
export interface BetterOption { id: string; title: string; price: number; reasons: string[]; score: number }
export interface DealLinkView { link: DealLink; points: { at: number; price: number; listPrice: number | null }[]; current: number | null; listPrice: number | null; verdict: DealVerdict }
export interface DealView { item: DealItem; links: DealLinkView[]; best: DealLinkView | null; lowestEver: { price: number; at: number; store: string } | null; better: BetterOption[] }
export interface DealsData { items: DealView[]; event: string | null; demo: boolean }
export interface Bout { red: string; blue: string; redPhoto?: string | null; bluePhoto?: string | null; note: string | null; winner: string | null; method: string | null }
export interface FightEvent { id: string; org: string; name: string; start: number; venue: string | null; state: 'pre' | 'in' | 'post'; bouts: Bout[]; tv?: string[]; dateOnly?: boolean }
export interface FightsData { events: FightEvent[]; news: StoryCard[]; results: StoryCard[]; errors: string[]; illustrative: boolean }
export interface WweEvent { id: string; name: string; url: string; date: string | null; time: string | null; city: string | null; venue: string | null; day: number; tv: string[] }
export interface RaceEvent { id: string; series: string; name: string; start: number; track: string | null; state: 'pre' | 'in' | 'post'; results: { pos: number; name: string; car: string | null; photo?: string | null }[]; tv?: string[] }
export interface TeamAlertPrefs { start: boolean; scores: boolean; final: boolean }
export const DEFAULT_TEAM_ALERTS: TeamAlertPrefs = { start: true, scores: false, final: true }
export interface LiveGame { key: string; league: string; leagueName: string; game: Game; mine: ('home' | 'away')[]; phase: 'soon' | 'live' | 'final'; checkedAt: number; stale: boolean }
export interface LiveGames { games: LiveGame[]; illustrative: boolean }
export interface MyTeamCard { key: string; league: string; name: string; abbr: string; logo: string | null; color: string | null; record: string | null; standing: string | null; live: Game | null; next: Game | null; last: Game | null }
export interface SlapEvent { number: number | null; name: string; day: number; venue: string; city: string; url: string }
export interface WwePastEvent { name: string; day: number; venue: string; city: string; page: string | null }
export interface WweMatch { result: string; stipulation: string; time: string; preshow: boolean }
export interface LiveCheck { group: string; name: string; ok: boolean; ms: number; detail: string }
export type CheckState = 'ok' | 'problem' | 'manual' | 'waiting' | 'off'
export interface CheckRow { group: string; name: string; state: CheckState; detail: string }
export interface SelfCheck { at: number; rows: CheckRow[] }
export interface FeedRepair { id: string; name: string; from: string; to: string; at: number }
export interface StorageInfo { bytes: number; articles: number; stories: number; saved: number; history: number; lastCompact: number | null }
export type AiStatus = ModelStatus & { enabled: boolean }
export type { TeamInfo, Progress, Story, Interest, EmergingTopic, Game, StandingGroup, RumorStatus, OpportunityKind }

interface Bw {
  stories(q: { hideOpinion?: boolean; onlyCorroborated?: boolean; category?: string }): Promise<StoryCard[]>
  story(id: string): Promise<StoryDetail | null>
  refresh(): Promise<{ newArticles: number; stories: number; errors: number }>
  status(): Promise<{ refreshing: boolean; lastRefresh: number | null }>
  search(q: string): Promise<SearchHit[]>
  sources(): Promise<SourceRow[]>
  saveSource(s: Source): Promise<void>
  deleteSource(id: string): Promise<void>
  interests(): Promise<(Interest & { learned: boolean })[]>
  setInterest(term: string, weight: number): Promise<void>
  removeInterest(term: string): Promise<void>
  feedback(id: string, v: number): Promise<void>
  settings(): Promise<Settings>
  saveSettings(s: Settings): Promise<Settings>
  aiStatus(force?: boolean): Promise<AiStatus>
  impactNote(id: string, regen?: boolean): Promise<Note>
  openExternal(url: string): Promise<void>
  home(): Promise<HomeData>
  deals(): Promise<DealsData>
  addDeal(url: string): Promise<DealItem>
  addDealLink(id: string, url: string): Promise<void>
  removeDealLink(id: string, linkId: string): Promise<void>
  updateDeal(id: string, patch: { title?: string; target?: number | null; group?: string }): Promise<void>
  dealReviews(id: string): Promise<(SearchHit & { sourceName: string })[]>
  dealIdeas(id: string): Promise<string[]>
  deleteDeal(id: string): Promise<void>
  addManualPrice(id: string, linkId: string, price: number, listPrice: number | null): Promise<void>
  checkDeals(): Promise<DealsData>
  tabs(): Promise<TabData>
  today(): Promise<CatchUp>
  region(w: 'us' | 'world'): Promise<StoryCard[]>
  fights(force?: boolean): Promise<FightsData>
  local(): Promise<{ place: Place; stories: StoryCard[] }[]>
  latest(): Promise<WireItem[]>
  radar(): Promise<RadarHit[]>
  projects(): Promise<Project[]>
  saveProject(p: Project): Promise<Project>
  deleteProject(id: string): Promise<void>
  setSaved(id: string, on: boolean): Promise<void>
  saved(): Promise<SavedStory[]>
  history(): Promise<SavedStory[]>
  clearHistory(): Promise<void>
  openStory(id: string): Promise<void>
  appInfo(): Promise<{ demo: boolean; version: string; nativeGlass: boolean; packaged: boolean; restored: boolean }>
  setTitleBar(light: boolean): Promise<void>
  rumors(): Promise<Rumor[]>
  deleteRumor(id: string): Promise<void>
  opportunities(): Promise<Opportunity[]>
  center(id: CenterId): Promise<CenterData>
  scores(force?: boolean, only?: string[], window?: 'upcoming' | 'results'): Promise<ScoreBoard[]>
  teamInfo(league: string, name: string, force?: boolean): Promise<TeamInfo | null>
  boxing(force?: boolean): Promise<{ events: FightEvent[]; error: string | null; illustrative: boolean }>
  wweEvents(force?: boolean): Promise<{ events: WweEvent[]; error: string | null; illustrative: boolean }>
  liveGames(): Promise<LiveGames>
  sportLogos(): Promise<Record<string, { logo: string | null; dark: string | null }>>
  art(kind: 'person' | 'team' | 'channel', name: string, sport?: string): Promise<string | null>
  races(id: string, force?: boolean): Promise<{ events: RaceEvent[]; error: string | null; illustrative: boolean }>
  sportsStories(spoilers?: boolean): Promise<StoryCard[]>
  standings(league: string): Promise<{ groups: StandingGroup[]; illustrative: boolean }>
  universalSearch(q: string): Promise<UniversalResults>
  teamDirectory(league: string): Promise<{ name: string; abbr: string; logo: string | null }[]>
  myTeams(force?: boolean): Promise<{ cards: MyTeamCard[]; illustrative: boolean }>
  powerSlap(force?: boolean): Promise<{ upcoming: SlapEvent[]; past: SlapEvent[]; error: string | null; illustrative: boolean }>
  wweResults(force?: boolean): Promise<{ events: WwePastEvent[]; error: string | null; illustrative: boolean }>
  wweMatches(page: string): Promise<{ matches: WweMatch[]; error: string | null }>
  reportImageFail(url: string): Promise<void>
  storage(): Promise<StorageInfo>
  cleanUp(): Promise<{ removed: number; compacted: boolean }>
  feedRepairs(): Promise<FeedRepair[]>
  repairFeeds(): Promise<FeedRepair[]>
  ask(question: string, force?: boolean): Promise<AskResult>
  aiState(id: string): Promise<AiStory>
  markOpinion(articleId: string, label: 'news' | 'opinion' | null): Promise<void>
  selfCheck(run?: boolean): Promise<SelfCheck | null>
  testAlert(): Promise<void>
  liveCheck(): Promise<LiveCheck[]>
  diagnostics(save?: boolean): Promise<{ checks: LiveCheck[]; saved: string | null; file: string }>
  exportData(): Promise<string | null>
  sourceHealth(): Promise<SourceHealthRow[]>
  addFeed(input: string, category?: string): Promise<Source>
  follow(id: string, on: boolean): Promise<void>
  followed(): Promise<FollowedRow[]>
  weather(force?: boolean): Promise<WeatherData>
  geocode(q: string, anyCountry?: boolean): Promise<{ place: string; lat: number; lon: number; country: string }[]>
  catchUp(): Promise<CatchUp | null>
  dismissCatchUp(): Promise<void>
  addPlace(p: { name: string; lat: number | null; lon: number | null; country: string }): Promise<Settings>
  removePlace(id: string): Promise<Settings>
  aiSetup(): Promise<boolean>
  backups(): Promise<BackupInfo>
  backupNow(): Promise<string>
  openBackups(): Promise<string>
  restoreBackup(): Promise<boolean>
  checkUpdates(): Promise<void>
  installUpdate(): Promise<void>
  brand(): Promise<BrandInfo>
  openBrandFolder(): Promise<string>
  on(channel: 'progress' | 'live' | 'refreshed' | 'error' | 'navigate' | 'weather' | 'aiSetup' | 'update' | 'away' | 'feedsRepaired' | 'noteReady', cb: (payload: unknown) => void): () => void
}

declare global {
  interface Window {
    bw: Bw
  }
}

export const bw = (): Bw => window.bw

export function ago(t: number | null | undefined): string {
  if (!t) return 'never'
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

export function errMsg(e: unknown): string {
  const s = e instanceof Error ? e.message : String(e)
  return s.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

export function hueFor(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h % 360
}

export function todayLabel(): string {
  return new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

export function clockTime(t: number): string {
  return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function badgeTone(b: string): 'ok' | 'warn' | 'bad' {
  return b === 'corroborated' ? 'ok' : b === 'conflicting' ? 'bad' : 'warn'
}
