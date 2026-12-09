// App logic between the database, the Truehorn pipeline and the UI. No Electron imports here.

import { OllamaProvider, type FeedItem, interestMatch, rankStory, run, type Article, type ModelStatus, type Progress, type Source, type Story } from 'truehorn'
import type { Db, SearchHit, Settings } from './db'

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

export interface StoryQuery {
  hideOpinion?: boolean
  onlyCorroborated?: boolean
  category?: string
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
    const sources = this.db.listSources()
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

  stories(q: StoryQuery = {}): StoryCard[] {
    const interests = this.db.listInterests()
    const feedback = this.db.feedbackMap()
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const now = Date.now()
    return this.db
      .listStories()
      .filter((s) => !(q.hideOpinion && s.opinionShare >= 0.999))
      .filter((s) => !q.onlyCorroborated || s.badge === 'corroborated')
      .filter((s) => !q.category || s.sourceIds.some((id) => sources.get(id)?.category === q.category))
      .map((s) => {
        const fb = feedback.get(s.id) ?? 0
        return {
          ...s,
          rank: rankStory(s, { interests, now }) + fb * 0.5,
          matched: interestMatch(s, interests).matched,
          feedback: fb,
          sourceNames: s.sourceIds.map((id) => sources.get(id)?.name ?? id)
        }
      })
      .filter((s) => s.feedback >= 0)
      .sort((a, b) => b.rank - a.rank)
  }

  story(id: string): StoryDetail | null {
    const story = this.db.getStory(id)
    if (!story) return null
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const articles = this.db.getArticles(story.articleIds).map(({ minhash: _m, simhash: _s, ...a }) => ({
      ...a,
      sourceName: sources.get(a.sourceId)?.name ?? a.sourceId,
      official: !!sources.get(a.sourceId)?.official
    }))
    return { story, articles, note: this.db.getNote(id), feedback: this.db.feedbackMap().get(id) ?? 0 }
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

  async impactNote(storyId: string, regenerate = false): Promise<{ note: string; model: string }> {
    if (!regenerate) {
      const cached = this.db.getNote(storyId)
      if (cached) return cached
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
    return { note, model: st.activeModel }
  }
}
