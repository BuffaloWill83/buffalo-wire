import type { Article, EmergingTopic, Game, Interest, ModelStatus, OpportunityKind, Progress, RumorStatus, Source, StandingGroup, Story } from 'truehorn'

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
  rumor?: { status: RumorStatus; reason: string }
}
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
}
export type SavedStory = Story & { at: number }
export type ThemeMode = 'dark' | 'light' | 'system'
export interface CategoryPref {
  name: string
  hidden: boolean
  followed: boolean
}
export interface Note {
  note: string
  model: string
  sections: { whyItMatters?: string; impact?: string; background?: string; outcomes?: string; raw: string }
}
export interface WireItem {
  id: string
  title: string
  url: string
  sourceName: string
  category: string
  publishedAt: number
  isOpinion: boolean
  storyId: string | null
}
export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean })[]
  note: Note | null
  feedback: number
  saved: boolean
  related: { id: string; title: string; badge: Story['badge']; lastUpdated: number }[]
  category?: string
  rumor?: Rumor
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
export type SourceRow = Source & { lastFetched: number | null; lastError: string | null }
export interface Settings {
  theme: ThemeMode
  glass: boolean
  categories: CategoryPref[]
  refreshMinutes: number
  hideOpinion: boolean
  extractPages: boolean
  keepDays: number
  ai: { enabled: boolean; baseUrl: string; models: string[] }
  preferredSources: string[]
  blockedSources: string[]
  customCategories: CustomCategory[]
  sports: { leagues: string[]; teams: string[] }
}
export interface UniversalResults {
  articles: SearchHit[]
  projects: Project[]
  categories: string[]
  rumors: Rumor[]
}
export type AiStatus = ModelStatus & { enabled: boolean }
export type { Progress, Story, Interest, EmergingTopic, Game, StandingGroup, RumorStatus, OpportunityKind }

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
  appInfo(): Promise<{ demo: boolean; version: string; nativeGlass: boolean }>
  setTitleBar(light: boolean): Promise<void>
  rumors(): Promise<Rumor[]>
  deleteRumor(id: string): Promise<void>
  opportunities(): Promise<Opportunity[]>
  center(id: CenterId): Promise<CenterData>
  scores(force?: boolean): Promise<ScoreBoard[]>
  standings(league: string): Promise<{ groups: StandingGroup[]; illustrative: boolean }>
  universalSearch(q: string): Promise<UniversalResults>
  exportData(): Promise<string | null>
  on(channel: 'progress' | 'refreshed' | 'error', cb: (payload: unknown) => void): () => void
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
