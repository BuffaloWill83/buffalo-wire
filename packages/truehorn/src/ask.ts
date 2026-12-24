// "Ask your news": finds the passages in collected articles that bear on a question. The model, if there
// is one, only gets these passages, and every line it writes is checked against them.

import { keepGrounded } from './ai/ollama'
import { findProof, mixedUp, type ProofSource } from './ai/evidence'
import { splitSentences } from './text'

export interface AskArticle {
  id: string
  sourceName: string
  url: string
  title: string
  publishedAt: number
  text: string
}
export interface Passage {
  articleId: string
  sourceName: string
  url: string
  title: string
  publishedAt: number
  text: string
}
export interface AnswerLine {
  text: string
  /** Index into the passages. */
  passage: number
  quote: string
}

const FILLER = new Set('a about an and announce announced announcement announcements announces any are article articles as at be been by can could did do does ever explain find for from get give going had happen happened happening happens has have how i in is it its know last latest many me most much my new news now of on or our please recent say saying show so story stories summarize tell that the their them there these they this to today up update updates us was we week were what whats when where which who whos whose why will with would you your'.split(' '))

/** The words in a question worth searching for. */
export function askTerms(q: string): string[] {
  const w = q.toLowerCase().replace(/[’‘]/g, "'").replace(/'s\b/g, '').match(/[\p{L}\d]+/gu) ?? []
  return [...new Set(w.filter((x) => (x.length > 1 || /\d/.test(x)) && !FILLER.has(x)))].slice(0, 12)
}

const root = (w: string): string => (w.length > 4 ? w.replace(/(ing|ers?|ed|es|s)$/, '') : w)

/** The best passages for a question, best first. Empty when the articles don't cover most of what it asks about. */
export function findPassages(question: string, articles: AskArticle[], max = 8, now = Date.now()): Passage[] {
  const terms = [...new Set(askTerms(question).map(root))]
  if (!terms.length) return []
  const has = (text: string): boolean[] => {
    const set = new Set((text.toLowerCase().replace(/[’‘]/g, "'").replace(/'s\b/g, '').match(/[\p{L}\d]+/gu) ?? []).map(root))
    return terms.map((t) => set.has(t))
  }
  const docs = articles.map((a) => ({ a, title: has(a.title), all: has(`${a.title} ${a.text}`) }))
  // A word found in every article says little about which one answers.
  const weight = terms.map((_, i) => Math.log(1 + docs.length / (1 + docs.filter((d) => d.all[i]).length)) + 0.3)
  const total = weight.reduce((x, y) => x + y, 0)
  const sum = (m: boolean[]) => m.reduce((n, v, i) => n + (v ? weight[i] : 0), 0) / total
  const found: (Passage & { score: number })[] = []
  for (const d of docs) {
    // The article as a whole has to be about the question, not only share a word with it.
    if (sum(d.all) < 0.6) continue
    const days = Math.max(0, now - d.a.publishedAt) / 86400_000
    const s = splitSentences(d.a.text).filter((x) => x.length > 25)
    const options = s.map((x, i) => {
      const text = s[i + 1] && x.length + s[i + 1].length < 480 ? `${x} ${s[i + 1]}` : x
      const own = has(text)
      return { i, text, cover: sum(own.map((v, k) => v || d.title[k])), score: sum(own) + sum(d.title) * 0.5 + (i < 3 ? 0.1 : 0) + 0.25 / (1 + days / 2) }
    })
    options.sort((x, y) => y.score - x.score)
    const taken: number[] = []
    for (const o of options) {
      if (o.cover < 0.5) continue
      if (taken.length === 2) break
      if (taken.some((t) => Math.abs(t - o.i) < 2)) continue
      taken.push(o.i)
      found.push({ articleId: d.a.id, sourceName: d.a.sourceName, url: d.a.url, title: d.a.title, publishedAt: d.a.publishedAt, text: o.text, score: o.score - (taken.length - 1) * 0.15 })
    }
  }
  const out: Passage[] = []
  const seen = new Set<string>()
  for (const { score: _s, ...p } of found.sort((x, y) => y.score - x.score)) {
    const key = p.text.toLowerCase().replace(/[^\p{L}\d]+/gu, '').slice(0, 80) // the same agency copy at two outlets
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
    if (out.length === max) break
  }
  return out
}

/** Keep only the lines of an answer that a passage backs, each tied to that passage. */
export function checkAnswer(lines: string[], passages: Passage[]): AnswerLine[] {
  const sources: ProofSource[] = passages.map((p, i) => ({ id: String(i), sourceName: p.sourceName, url: p.url, text: p.text }))
  const all = passages.map((p) => `${p.title}. ${p.text}`).join('\n')
  const out: AnswerLine[] = []
  for (const raw of lines.flatMap((l) => splitSentences(l))) {
    const text = keepGrounded(raw.replace(/\s*[[(]\d+(,\s*\d+)*[\])]/g, '').trim(), all)
    if (!text || out.some((o) => o.text === text)) continue
    const proof = findProof(text, sources)
    if (!proof || mixedUp(text, all)) continue
    out.push({ text, passage: Number(proof.articleId), quote: proof.quote })
  }
  return out
}
