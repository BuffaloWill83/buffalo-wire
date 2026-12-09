// App logic between the database, the Truehorn pipeline and the UI. No Electron imports here.

import { GENERAL_CATEGORIES, OllamaProvider, parseAnalysis, type AnalysisSections, emergingTopics, type EmergingTopic, type FeedItem, interestMatch, rankStory, run, type Article, type ModelStatus, type Progress, type Source, type Story } from 'truehorn'
import type { Db, Project, SearchHit, Settings } from './db'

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
}

export interface RadarHit {
  project: Pick<Project, 'id' | 'name'>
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
  demo: boolean
}

export interface StoryDetail {
  story: Story
  articles: (Omit<Article, 'minhash' | 'simhash'> & { sourceName: string; official: boolean })[]
  note: { note: string; model: string; sections: AnalysisSections } | null
  feedback: number
  saved: boolean
  related: { id: string; title: string; badge: Story['badge']; lastUpdated: number }[]
  category?: string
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

  get isDemo(): boolean {
    return !!this.demoItems
  }

  stories(q: StoryQuery = {}): StoryCard[] {
    const interests = this.db.listInterests()
    const feedback = this.db.feedbackMap()
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const saved = this.db.savedIds()
    const hidden = new Set(this.db.getSettings().categories.filter((c) => c.hidden).map((c) => c.name))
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
      .filter((s) => !(q.hideOpinion && s.opinionShare >= 0.999))
      .filter((s) => !q.onlyCorroborated || s.badge === 'corroborated')
      .map((s) => {
        const fb = feedback.get(s.id) ?? 0
        const category = categoryOf(s)
        return {
          ...s,
          category,
          saved: saved.has(s.id),
          live: now - s.lastUpdated < 3600_000,
          developing: s.articleIds.length >= 2 && now - s.lastUpdated < 3 * 3600_000 && s.lastUpdated - s.firstSeen > 30 * 60_000,
          breaking: now - s.firstSeen < 3 * 3600_000 && s.independentOutlets >= 3,
          rank: rankStory(s, { interests, now }) + fb * 0.5,
          matched: interestMatch(s, interests).matched,
          feedback: fb,
          sourceNames: s.sourceIds.map((id) => sources.get(id)?.name ?? id)
        }
      })
      .filter((s) => s.feedback >= 0)
      .filter((s) => !q.category || s.category === q.category)
      .filter((s) => q.category || !hidden.has(s.category))
      .sort((a, b) => b.rank - a.rank)
  }

  radar(cards = this.stories({ hideOpinion: false })): RadarHit[] {
    const hits: (RadarHit & { score: number })[] = []
    for (const p of this.db.listProjects().filter((p) => !p.paused)) {
      for (const st of cards) {
        const hay = ' ' + [st.title, ...st.summary].join(' ').toLowerCase() + ' '
        const matched = p.keywords.filter((k) => {
          const kw = k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          return new RegExp(`(^|[^a-z0-9])${kw}([^a-z0-9]|$)`).test(hay)
        })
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
    const lead = cards.slice(0, 4).find((c) => c.imageUrl) ?? cards[0] ?? null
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
      releases: all.filter((c) => c.kinds.includes('release')).slice(0, 5),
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
      demo: this.isDemo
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
  latest(limit = 150): { id: string; title: string; url: string; sourceName: string; category: string; publishedAt: number; isOpinion: boolean; storyId: string | null }[] {
    const sources = new Map(this.db.listSources().map((s) => [s.id, s]))
    const storyOf = new Map<string, string>()
    for (const st of this.db.listStories()) for (const a of st.articleIds) storyOf.set(a, st.id)
    return this.db
      .recentArticles(Date.now() - 48 * 3600_000)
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
        storyId: storyOf.get(a.id) ?? null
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
      official: !!sources.get(a.sourceId)?.official
    }))
    const n = this.db.getNote(id)
    const category = this.stories({ hideOpinion: false }).find((c) => c.id === id)?.category
    return { story, articles, category, note: n ? { ...n, sections: parseAnalysis(n.note) } : null, feedback: this.db.feedbackMap().get(id) ?? 0, saved: this.db.savedIds().has(id), related: this.related(story) }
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
