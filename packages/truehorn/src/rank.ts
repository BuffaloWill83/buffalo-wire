// Personal ranking: recency, independent coverage, your interests, minus opinion.

import type { Story } from './types'
import { contentTokens } from './text'

export interface Interest {
  term: string
  weight: number
}

export interface RankPrefs {
  interests: Interest[]
  mutedSources?: string[]
  now?: number
  halfLifeHours?: number
}

export function interestMatch(story: Pick<Story, 'title' | 'summary' | 'keywords'>, interests: Interest[]): { score: number; matched: string[] } {
  const bag = new Set([...contentTokens(story.title), ...contentTokens(story.summary.join(' ')), ...story.keywords])
  let score = 0
  const matched: string[] = []
  for (const it of interests) {
    const toks = contentTokens(it.term)
    if (!toks.length) continue
    const hit = toks.filter((t) => bag.has(t)).length / toks.length
    if (hit >= 0.99 || (toks.length > 2 && hit >= 0.66)) {
      score += it.weight
      if (it.weight > 0) matched.push(it.term)
    }
  }
  return { score, matched }
}

export function rankStory(story: Story, prefs: RankPrefs): number {
  const now = prefs.now ?? Date.now()
  const ageH = Math.max(0, (now - story.lastUpdated) / 3600_000)
  const recency = Math.pow(0.5, ageH / (prefs.halfLifeHours ?? 12))
  // A long-running story keeps getting fresh articles, so lastUpdated alone would keep it on top
  // for days. Fade it by how long ago it first appeared too (after a day's grace, half per day).
  const firstH = Math.max(0, (now - story.firstSeen) / 3600_000)
  const staleness = Math.pow(0.5, Math.max(0, firstH - 24) / 24)
  const coverage = 1 + 0.35 * Math.log2(1 + story.independentOutlets)
  const interest = interestMatch(story, prefs.interests).score
  const official = story.officialSources > 0 ? 0.1 : 0
  return recency * staleness * coverage * (1 + Math.max(-0.9, interest)) + official - 0.5 * story.opinionShare
}
