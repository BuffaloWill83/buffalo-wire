// The Truehorn pipeline: feeds -> extraction -> opinion check -> summary/facts -> dedupe -> stories.
// Storage is supplied by the host app through TruehornStore, so the engine stays reusable.

import { withoutStandIns } from './photos'
import type { Article, FeedItem, Source, Story } from './types'
import { fetchFeed, fetchText } from './feeds'
import { extractArticle } from './extract'
import { classifyOpinion } from './opinion'
import { summarize } from './summarize'
import { extractFacts } from './facts'
import { jaccardEstimate, minhash, simhash, hamming, SYNDICATION_THRESHOLD } from './dedupe'
import { clusterArticles } from './cluster'
import { buildStory } from './corroborate'
import { hash32, splitSentences, cleanBody } from './text'

export interface TruehornStore {
  /** Return the subset of urls already stored. */
  knownUrls(urls: string[]): Set<string>
  saveArticle(a: Article): void
  recentArticles(sinceMs: number): Article[]
  replaceStories(stories: Story[]): void
}

export interface Progress {
  phase: 'feeds' | 'articles' | 'stories' | 'done'
  done: number
  total: number
  message?: string
}

export interface RunOptions {
  sources: Source[]
  store: TruehornStore
  /** Download full pages (default true). Off = use RSS descriptions only. */
  extractPages?: boolean
  maxPerFeed?: number
  concurrency?: number
  /** How many recent photo-less articles to retry for a photo per run (default 25). */
  photoBackfill?: number
  /** How far back stories are rebuilt from. */
  windowHours?: number
  onProgress?: (p: Progress) => void
  /** For tests / offline: override network. */
  fetchFeedItems?: (s: Source) => Promise<FeedItem[]>
  fetchPage?: (url: string) => Promise<string>
}

export interface RunResult {
  newArticles: number
  stories: number
  feedErrors: { sourceId: string; error: string }[]
}

async function pool<T>(items: T[], n: number, fn: (t: T, i: number) => Promise<void>): Promise<void> {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        await fn(items[i], i)
      }
    })
  )
}

/** Turn a feed item (+ optional page HTML) into an analyzed Article. Pure and synchronous. */
export function processItem(item: FeedItem, html: string | null, now = Date.now()): Article {
  const ex = html ? extractArticle(html, item.url) : null
  const useFeed = !ex || ex.text.length < 400
  const rawText = useFeed ? (item.description.length > (ex?.text.length ?? 0) ? item.description : ex?.text ?? '') : ex!.text
  const title = item.title || ex?.title || ''
  const text = cleanBody(rawText, title)
  const opinion = classifyOpinion({
    url: item.url,
    title,
    text,
    byline: ex?.byline || item.author,
    section: ex?.section,
    categories: item.categories
  })
  if (ex?.schemaOpinion && opinion.score < 0.9) {
    opinion.score = 0.9
    opinion.isOpinion = true
    opinion.reasons.unshift('Publisher marks it as opinion/review')
  }
  const lead = splitSentences(text).slice(0, 3).join(' ')
  return {
    id: 'a' + hash32(item.url) + hash32(item.sourceId),
    url: item.url,
    sourceId: item.sourceId,
    title,
    byline: ex?.byline || item.author || '',
    publishedAt: item.publishedAt ?? ex?.publishedAt ?? now,
    fetchedAt: now,
    text,
    textFromFeed: useFeed,
    categories: item.categories,
    section: ex?.section || undefined,
    opinion,
    summary: summarize([text], 3),
    facts: extractFacts(text),
    simhash: simhash(title + ' ' + lead),
    minhash: minhash(text),
    duplicateOf: null,
    imageUrl: ex?.imageUrl || item.imageUrl || undefined
  }
}

/** Mark articles whose text is a near-copy of an earlier article (wire syndication / re-posts). */
export function markDuplicates(fresh: Article[], pool: Article[]): void {
  const sorted = [...pool].sort((a, b) => a.publishedAt - b.publishedAt)
  for (const a of fresh) {
    for (const b of sorted) {
      if (b.id === a.id || b.publishedAt > a.publishedAt) continue
      const sameHeadline = hamming(a.simhash, b.simhash) <= 3
      const sameBody = a.text.length > 300 && b.text.length > 300 && jaccardEstimate(a.minhash, b.minhash) >= SYNDICATION_THRESHOLD
      if (sameBody || (sameHeadline && a.sourceId === b.sourceId)) {
        a.duplicateOf = b.duplicateOf ?? b.id
        break
      }
    }
  }
}

export function buildStories(articles: Article[], sources: Source[], windowHours = 48): Story[] {
  const srcMap = new Map(sources.map((s) => [s.id, s]))
  return clusterArticles(withoutStandIns(articles), { windowHours }).map((c) => buildStory(c, srcMap))
}

/** Articles already retried for a photo in this session, so each is only fetched once more. */
const photoTried = new Set<string>()

export async function run(opts: RunOptions): Promise<RunResult> {
  const { store, onProgress } = opts
  const sources = opts.sources.filter((s) => s.enabled !== false)
  const maxPerFeed = opts.maxPerFeed ?? 25
  const getItems = opts.fetchFeedItems ?? fetchFeed
  const getPage = opts.fetchPage ?? ((u: string) => fetchText(u, 15000))
  const feedErrors: RunResult['feedErrors'] = []
  const items: FeedItem[] = []

  let done = 0
  await pool(sources, 6, async (s) => {
    try {
      const got = (await getItems(s)).slice(0, maxPerFeed)
      items.push(...got)
    } catch (e) {
      feedErrors.push({ sourceId: s.id, error: (e as Error).message })
    }
    onProgress?.({ phase: 'feeds', done: ++done, total: sources.length, message: s.name })
  })

  const known = store.knownUrls(items.map((i) => i.url))
  const seen = new Set<string>()
  const fresh = items.filter((i) => !known.has(i.url) && !seen.has(i.url) && seen.add(i.url))
  const now = Date.now()
  const created: Article[] = []
  done = 0
  await pool(fresh, opts.concurrency ?? 6, async (item) => {
    let html: string | null = null
    if (opts.extractPages !== false) {
      try {
        html = await getPage(item.url)
      } catch {
        html = null
      }
    }
    try {
      created.push(processItem(item, html, now))
    } catch (e) {
      feedErrors.push({ sourceId: item.sourceId, error: `${item.url}: ${(e as Error).message}` })
    }
    onProgress?.({ phase: 'articles', done: ++done, total: fresh.length, message: item.title })
  })

  const windowHours = opts.windowHours ?? 48
  // Stories are built from the last window only; older articles stay searchable but don't make stories.
  const since = now - windowHours * 3600_000
  const recentBefore = store.recentArticles(since)
  markDuplicates(created, [...recentBefore, ...created])
  for (const a of created) store.saveArticle(a)

  // Photo backfill: retry a few recent articles that came in without a photo (page was slow,
  // blocked, or extracted before the body-image fallback existed). Bounded so refresh stays quick.
  if (opts.extractPages !== false) {
    const missing = recentBefore
      .filter((a) => !a.imageUrl && !a.duplicateOf && !photoTried.has(a.id) && now - a.publishedAt < 24 * 3600_000 && !/news\.google\.com|reddit\.com/.test(a.url))
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, opts.photoBackfill ?? 25)
    await pool(missing, opts.concurrency ?? 6, async (a) => {
      photoTried.add(a.id)
      try {
        const img = extractArticle(await getPage(a.url), a.url).imageUrl
        if (img) store.saveArticle({ ...a, imageUrl: img })
      } catch {
        /* leave it without a photo */
      }
    })
  }

  onProgress?.({ phase: 'stories', done: 0, total: 1 })
  const recent = store.recentArticles(since)
  const stories = buildStories(recent, opts.sources, windowHours)
  store.replaceStories(stories)
  onProgress?.({ phase: 'done', done: 1, total: 1 })
  return { newArticles: created.length, stories: stories.length, feedErrors }
}
