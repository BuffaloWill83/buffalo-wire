import type { Article, Interest, ModelStatus, Progress, Source, Story } from 'truehorn'

export interface StoryCard extends Story {
  rank: number
  matched: string[]
  feedback: number
  sourceNames: string[]
}
export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean })[]
  note: { note: string; model: string } | null
  feedback: number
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
  refreshMinutes: number
  hideOpinion: boolean
  extractPages: boolean
  keepDays: number
  ai: { enabled: boolean; baseUrl: string; models: string[] }
}
export type AiStatus = ModelStatus & { enabled: boolean }
export type { Progress, Story, Interest }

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
  impactNote(id: string, regen?: boolean): Promise<{ note: string; model: string }>
  openExternal(url: string): Promise<void>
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

export function badgeTone(b: string): 'ok' | 'warn' | 'bad' {
  return b === 'corroborated' ? 'ok' : b === 'conflicting' ? 'bad' : 'warn'
}
