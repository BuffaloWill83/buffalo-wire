// Cross-reference facts across independent outlets in a story.
// Independence = different ownership group, and not a syndicated copy of another outlet's text.

import { contextLines } from './context'
import type { Article, Fact, Source, Story, StoryFact } from './types'
import type { NumberFact } from './facts'
import { officialAttributions } from './facts'
import { summarize } from './summarize'
import { topKeywords } from './cluster'
import { contentTokens, hash32 } from './text'
import { storyKinds } from './topics'

interface Support {
  /** independence key (owner group) */
  key: string
  sourceId: string
  official: boolean
}

interface ValueBucket {
  value: number
  /** When each report was published, so an updated toll isn't called a dispute. */
  times: number[]
  words: Set<string>
  approx: boolean
  text: string
  supports: Support[]
}

interface NumberGroup {
  unit: string
  ctx: Set<string>
  /** Content words of the first sentence that made this claim. */
  words: Set<string>
  buckets: ValueBucket[]
  sentence: string
}

interface QuoteGroup {
  toks: Set<string>
  text: string
  speaker?: string
  supports: Support[]
}

function overlap(a: Set<string>, b: string[]): number {
  let n = 0
  for (const x of b) if (a.has(x)) n++
  return n
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  return inter / Math.max(1, a.size + b.size - inter)
}

function sameValue(a: number, aApprox: boolean, b: number, bApprox: boolean): boolean {
  if (a === b) return true
  const tol = aApprox || bApprox ? 0.35 : 0.05
  return Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b)) <= tol
}

/**
 * Things outlets really do count differently: deaths, injuries, people, money, shares.
 * A mismatch on anything else (yards, overs, drives, seasons) is nearly always two different facts.
 */
const DISPUTABLE = new Set(['death', 'injur', 'people', 'person', 'worker', 'job', 'arrest', 'victim', 'patient', 'passenger', 'student', 'child', 'children', 'soldier', 'troop', 'hostage', 'prisoner', 'home', 'building', 'civilian', 'protester', 'case', '%', '$', '£', '€'])
/** Two reports this far apart are an update, not a disagreement. */
const DISPUTE_WINDOW_MS = 12 * 3600_000
const OUTCOMES = ['death', 'injur', 'arrest', 'rescu', 'miss', 'evacuat', 'detain']

/** Do two sentences state the same claim, going by their other words? */
function sameSentenceTopic(a: Set<string>, b: Set<string>, share: number): boolean {
  let n = 0
  for (const x of b) if (a.has(x)) n++
  return n >= 3 && n / Math.max(1, Math.min(a.size, b.size)) >= share
}

const outcomes = (ws: Iterable<string>) => {
  const s = new Set(ws)
  return OUTCOMES.filter((o) => s.has(o)).join()
}

/** Community posts (forums, Reddit) and video channels are leads, never confirmation. */
const COMMUNITY = 'community:'

function distinctKeys(s: Support[]): string[] {
  return [...new Set(s.map((x) => x.key).filter((k) => !k.startsWith(COMMUNITY)))]
}

export function buildStory(articles: Article[], sources: Map<string, Source>): Story {
  const byId = new Map(articles.map((a) => [a.id, a]))
  const indepKey = (a: Article): string => {
    // A syndicated copy counts as the outlet it copied.
    let root = a
    const seen = new Set<string>()
    while (root.duplicateOf && byId.has(root.duplicateOf) && !seen.has(root.id)) {
      seen.add(root.id)
      root = byId.get(root.duplicateOf)!
    }
    const src = sources.get(root.sourceId)
    if (src?.community) return COMMUNITY + root.sourceId
    return src?.owner ?? root.sourceId
  }

  const news = articles.filter((a) => !a.opinion.isOpinion)
  const basis = news.length ? news : articles

  const numberGroups: NumberGroup[] = []
  const quoteGroups: QuoteGroup[] = []

  for (const a of basis) {
    const src = sources.get(a.sourceId)
    const sup: Support = { key: indepKey(a), sourceId: a.sourceId, official: !!src?.official }
    const seenInArticle = new Set<object>()
    for (const f of a.facts) {
      if (f.kind === 'number') {
        const nf = f as NumberFact
        const ws = new Set(contentTokens(nf.sentence))
        // Compared with the first report only: letting a group absorb every match's words made it drift onto other facts.
        let g = numberGroups.find((g) => g.unit === nf.unit && overlap(g.ctx, nf.context) >= 2 && (sameSentenceTopic(g.words, ws, 0.35) || (nf.value >= 100 && g.buckets.some((b) => b.value === nf.value))) && outcomes(g.ctx) === outcomes(nf.context))
        if (!g) {
          g = { unit: nf.unit, ctx: new Set(nf.context), words: ws, buckets: [], sentence: nf.sentence }
          numberGroups.push(g)
        }
        let b = g.buckets.find((b) => sameValue(b.value, b.approx, nf.value, nf.approx))
        if (!b) {
          b = { value: nf.value, times: [], words: ws, approx: nf.approx, text: nf.text, supports: [] }
          g.buckets.push(b)
        }
        if (!seenInArticle.has(b)) {
          b.supports.push(sup)
          b.times.push(a.publishedAt)
          seenInArticle.add(b)
        }
      } else if (f.kind === 'quote') {
        const toks = new Set(contentTokens(f.text))
        let g = quoteGroups.find((g) => jaccard(g.toks, toks) >= 0.5)
        if (!g) {
          g = { toks, text: f.text, speaker: f.speaker, supports: [] }
          quoteGroups.push(g)
        }
        if (!g.speaker && f.speaker) g.speaker = f.speaker
        if (!seenInArticle.has(g)) {
          g.supports.push(sup)
          seenInArticle.add(g)
        }
      }
    }
  }

  const facts: StoryFact[] = []
  for (const g of numberGroups) {
    // ignore buckets that are only one outlet repeating itself within a conflict check
    const buckets = g.buckets.filter((b) => b.supports.length).sort((a, b) => distinctKeys(b.supports).length - distinctKeys(a.supports).length)
    const main = buckets[0]
    const mainKeys = distinctKeys(main.supports)
    // A conflict needs a different value from a *different* outlet, not one outlet citing two numbers.
    // Neither side may also report the other's number, and both must be from about the same time.
    const others = !DISPUTABLE.has(g.unit) ? [] : buckets.slice(1).filter((b) => {
      const keys = distinctKeys(b.supports)
      return sameSentenceTopic(main.words, b.words, 0.6) && keys.length > 0 && !keys.some((k) => mainKeys.includes(k)) && mainKeys.length > 0 && b.times.some((t) => main.times.some((u) => Math.abs(t - u) <= DISPUTE_WINDOW_MS))
    })
    const conflicting = others.length > 0
    const status = conflicting ? 'conflicting' : mainKeys.length >= 2 ? 'corroborated' : 'single-source'
    facts.push({
      kind: 'number',
      text: shortClaim(g.sentence, main.text),
      status,
      outlets: mainKeys,
      sourceIds: [...new Set(main.supports.map((s) => s.sourceId))],
      official: main.supports.some((s) => s.official),
      conflicts: conflicting ? others.map((b) => ({ text: b.text, sourceIds: [...new Set(b.supports.map((s) => s.sourceId))] })) : undefined
    })
  }
  for (const g of quoteGroups) {
    const keys = distinctKeys(g.supports)
    facts.push({
      kind: 'quote',
      text: (g.speaker ? `${g.speaker}: ` : '') + `“${g.text}”`,
      status: keys.length >= 2 ? 'corroborated' : 'single-source',
      outlets: keys,
      sourceIds: [...new Set(g.supports.map((s) => s.sourceId))],
      official: g.supports.some((s) => s.official)
    })
  }
  const rank = { conflicting: 3, corroborated: 2, 'single-source': 0 } as const
  facts.sort((a, b) => rank[b.status] - rank[a.status] || b.outlets.length - a.outlets.length || (a.kind === 'number' ? -1 : 1))
  // Several numbers in one sentence produce the same display line; keep the strongest.
  const seenText = new Set<string>()
  const uniqueFacts = facts.filter((f) => !seenText.has(f.text) && !!seenText.add(f.text))

  const indep = new Set(basis.map(indepKey).filter((k) => !k.startsWith(COMMUNITY)))
  const officialOutlets = new Set(articles.filter((a) => sources.get(a.sourceId)?.official).map((a) => a.sourceId))
  const officialAttr = new Set(basis.flatMap((a) => officialAttributions(a.text)))
  const hasConflict = uniqueFacts.some((f) => f.status === 'conflicting')
  const badge = hasConflict ? 'conflicting' : indep.size >= 2 ? 'corroborated' : 'single-source'

  const ordered = [...articles].sort((a, b) => a.publishedAt - b.publishedAt)
  const titleArticle = pickTitle(basis)
  const summary =
    basis.length === 1 ? basis[0].summary.length ? basis[0].summary : summarize([basis[0].text], 3) : summarize(basis.map((a) => a.text), 4)

  return {
    id: 's' + hash32(ordered[0].id),
    title: titleArticle.title,
    articleIds: ordered.map((a) => a.id),
    sourceIds: [...new Set(ordered.map((a) => a.sourceId))],
    independentOutlets: indep.size,
    officialSources: officialOutlets.size + officialAttr.size,
    firstSeen: ordered[0].publishedAt,
    lastUpdated: ordered[ordered.length - 1].publishedAt,
    summary,
    facts: uniqueFacts.slice(0, 15),
    badge,
    keywords: topKeywords(articles),
    opinionShare: articles.filter((a) => a.opinion.isOpinion).length / articles.length,
    imageUrl: (titleArticle.imageUrl ? titleArticle : basis.find((a) => a.imageUrl) ?? articles.find((a) => a.imageUrl))?.imageUrl,
    kinds: storyKinds({ title: titleArticle.title, summary }, articles),
    ...contextLines(basis, summary)
  }
}

/** Trim a sentence to the clause around the number so the facts list stays readable. */
function shortClaim(sentence: string, numText: string): string {
  if (sentence.length <= 180) return sentence
  const i = sentence.indexOf(numText)
  if (i < 0) return sentence.slice(0, 177) + '…'
  const start = Math.max(0, sentence.lastIndexOf(',', i - 1) + 1, i - 90)
  const endComma = sentence.indexOf(',', i + numText.length)
  const end = Math.min(sentence.length, endComma > 0 ? endComma : i + 90)
  return (start > 0 ? '…' : '') + sentence.slice(start, end).trim() + (end < sentence.length ? '…' : '')
}

function pickTitle(articles: Article[]): Article {
  // Newest wins ties, so a story's headline follows the latest development.
  const byTime = [...articles].sort((a, b) => a.publishedAt - b.publishedAt)
  if (byTime.length <= 2) return byTime[byTime.length - 1]
  articles = byTime
  const toks = articles.map((a) => new Set(contentTokens(a.title)))
  let best = 0
  let bestScore = -1
  toks.forEach((t, i) => {
    const s = toks.reduce((acc, u, j) => (i === j ? acc : acc + jaccard(t, u)), 0)
    if (s >= bestScore) {
      bestScore = s
      best = i
    }
  })
  return articles[best]
}

export type { Fact }
