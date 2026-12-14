// Group articles about the same event into stories (greedy centroid clustering on TF-IDF).

import type { Article } from './types'
import { contentTokens, splitSentences } from './text'
import { cosine } from './summarize'

type Vec = Map<string, number>

function features(a: Article): string[] {
  const lead = splitSentences(a.text).slice(0, 3).join(' ')
  const title = contentTokens(a.title)
  return [...title, ...title, ...contentTokens(lead)]
}

export interface ClusterOptions {
  threshold?: number
  /** Max hours between an article and the cluster's newest article. */
  windowHours?: number
  /**
   * Max hours a single story may span from its first article. Ongoing news (a war, a trial)
   * becomes a new story each day instead of one ever-growing story stuck at the top.
   */
  maxSpanHours?: number
}

export function clusterArticles(articles: Article[], opts: ClusterOptions = {}): Article[][] {
  const threshold = opts.threshold ?? 0.3
  const windowMs = (opts.windowHours ?? 48) * 3600_000
  const spanMs = (opts.maxSpanHours ?? 30) * 3600_000
  const sorted = [...articles].sort((a, b) => a.publishedAt - b.publishedAt)
  const toks = sorted.map(features)
  const df = new Map<string, number>()
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1)
  const N = sorted.length
  const vecs: Vec[] = toks.map((t) => {
    const v: Vec = new Map()
    for (const w of t) v.set(w, (v.get(w) ?? 0) + 1)
    for (const [w, c] of v) {
      const d = df.get(w) ?? 1
      // words in a single doc can't link anything; very common words are noise
      v.set(w, d <= 1 ? c * 0.3 : c * Math.log(1 + N / d))
    }
    return v
  })

  interface C {
    members: number[]
    centroid: Vec
    newest: number
    oldest: number
    /** title words of all members, to require a shared headline topic */
    titleWords: Map<string, number>
  }
  const titleToks = sorted.map((a) => new Set(contentTokens(a.title)))
  // Only words that run through the cluster's headlines count. Counting every word ever seen let
  // a big story keep absorbing unrelated articles as its vocabulary grew.
  const sharedTitle = (c: C, i: number) => {
    const need = Math.max(1, Math.ceil(c.members.length * 0.25))
    let n = 0
    for (const t of titleToks[i]) if ((c.titleWords.get(t) ?? 0) >= need) n++
    return n
  }
  const clusters: C[] = []
  sorted.forEach((a, i) => {
    // syndicated copies go with what they copy
    if (a.duplicateOf) {
      const host = clusters.find((c) => c.members.some((m) => sorted[m].id === a.duplicateOf))
      if (host) {
        add(host, i)
        return
      }
    }
    let best: C | null = null
    let bestSim = threshold
    for (const c of clusters) {
      if (a.publishedAt - c.newest > windowMs) continue
      if (a.publishedAt - c.oldest > spanMs) continue
      if (sharedTitle(c, i) < 2) continue
      const s = cosine(vecs[i], c.centroid)
      if (s > bestSim) {
        bestSim = s
        best = c
      }
    }
    if (best) add(best, i)
    else {
      const c: C = { members: [], centroid: new Map(), newest: a.publishedAt, oldest: a.publishedAt, titleWords: new Map() }
      clusters.push(c)
      add(c, i)
    }
  })

  function add(c: C, i: number) {
    c.members.push(i)
    for (const t of titleToks[i]) c.titleWords.set(t, (c.titleWords.get(t) ?? 0) + 1)
    c.newest = Math.max(c.newest, sorted[i].publishedAt)
    const n = c.members.length
    const next: Vec = new Map()
    for (const [w, x] of c.centroid) next.set(w, (x * (n - 1)) / n)
    for (const [w, x] of vecs[i]) next.set(w, (next.get(w) ?? 0) + x / n)
    c.centroid = next
  }

  return clusters.map((c) => c.members.map((i) => sorted[i]))
}

export function topKeywords(articles: Article[], k = 6): string[] {
  const counts = new Map<string, number>()
  for (const a of articles) for (const w of new Set(contentTokens(a.title))) counts.set(w, (counts.get(w) ?? 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([w]) => w)
}
