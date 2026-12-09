// Extractive summaries: LexRank centrality + lead bias + factuality, minus subjectivity.
// For multi-outlet stories, centrality across outlets naturally favours facts several outlets share.

import { contentTokens, splitSentences } from './text'
import { factuality, subjectivity } from './opinion'

const BOILERPLATE =
  /(sign up|subscribe|newsletter|click here|follow us|all rights reserved|copyright|read more|watch:|listen:|download the app|this article (was|has been) (updated|amended)|contributed to this report|advertisement|image caption|getty images|photograph:|share this|cookie)/i

export interface ScoredSentence {
  text: string
  /** index of the source document, for multi-doc summaries */
  doc: number
  pos: number
  score: number
}

type Vec = Map<string, number>

function tfidf(sents: string[][], idf: Map<string, number>): Vec[] {
  return sents.map((toks) => {
    const v: Vec = new Map()
    for (const t of toks) v.set(t, (v.get(t) ?? 0) + 1)
    for (const [t, c] of v) v.set(t, c * (idf.get(t) ?? 1))
    return v
  })
}

export function cosine(a: Vec, b: Vec): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (const [, x] of a) na += x * x
  for (const [, y] of b) nb += y * y
  const [small, big] = a.size < b.size ? [a, b] : [b, a]
  for (const [t, x] of small) {
    const y = big.get(t)
    if (y) dot += x * y
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

function lexrank(vecs: Vec[], threshold = 0.1, damping = 0.85, iters = 40): number[] {
  const n = vecs.length
  if (n === 0) return []
  const adj: number[][] = Array.from({ length: n }, () => new Array(n).fill(0))
  const deg = new Array(n).fill(0)
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const c = cosine(vecs[i], vecs[j])
      if (c > threshold) {
        adj[i][j] = adj[j][i] = c
        deg[i] += c
        deg[j] += c
      }
    }
  let p = new Array(n).fill(1 / n)
  for (let k = 0; k < iters; k++) {
    const next = new Array(n).fill((1 - damping) / n)
    for (let i = 0; i < n; i++) {
      if (!deg[i]) {
        for (let j = 0; j < n; j++) next[j] += (damping * p[i]) / n
        continue
      }
      for (let j = 0; j < n; j++) if (adj[i][j]) next[j] += (damping * p[i] * adj[i][j]) / deg[i]
    }
    p = next
  }
  const max = Math.max(...p)
  return p.map((x) => (max ? x / max : 0))
}

function usable(s: string): boolean {
  const n = s.split(/\s+/).length
  return n >= 7 && n <= 70 && !BOILERPLATE.test(s) && /[a-z]/.test(s)
}

/**
 * Summarize one or more documents (each a plain text body).
 * @param docs texts; when several, the summary covers what they share.
 * @param k number of sentences
 */
export function summarize(docs: string[], k = 3, opts: { leadSentences?: number } = {}): string[] {
  const lead = opts.leadSentences ?? 5
  const cands: ScoredSentence[] = []
  docs.forEach((d, doc) => {
    splitSentences(d)
      .slice(0, 40)
      .forEach((text, pos) => {
        if (usable(text)) cands.push({ text, doc, pos, score: 0 })
      })
  })
  if (!cands.length) return []
  const toks = cands.map((c) => contentTokens(c.text))
  const df = new Map<string, number>()
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1)
  const idf = new Map<string, number>()
  for (const [w, c] of df) idf.set(w, Math.log(1 + cands.length / c))
  const vecs = tfidf(toks, idf)
  const lr = lexrank(vecs)

  cands.forEach((c, i) => {
    const leadBonus = c.pos < lead ? (lead - c.pos) / lead : 0
    c.score = 0.45 * lr[i] + 0.25 * leadBonus + 0.3 * factuality(c.text) - 0.5 * subjectivity(c.text)
  })

  // Greedy selection with redundancy control (MMR-style).
  const order = cands.map((_, i) => i).sort((a, b) => cands[b].score - cands[a].score)
  const picked: number[] = []
  for (const i of order) {
    if (picked.length >= k) break
    if (cands[i].score <= 0) continue
    if (picked.some((j) => cosine(vecs[i], vecs[j]) > (docs.length > 1 ? 0.3 : 0.45))) continue
    picked.push(i)
  }
  // Keep reading order for single-doc; score order for multi-doc.
  if (docs.length === 1) picked.sort((a, b) => cands[a].pos - cands[b].pos)
  return picked.map((i) => cands[i].text)
}
