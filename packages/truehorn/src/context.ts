// "Why it matters" and "The big picture": two short lines lifted from the coverage itself
// (extractive, never written by the app). Speculative sentences (could, might, may) are skipped
// for "Why it matters" so a guess is never shown as a consequence.

import type { Article } from './types'
import { splitSentences } from './text'

const WHY = /\b(will|means|meaning|affects?|affected|impact(s|ed)?|expected to|residents|customers|drivers|families|students|patients|workers|taxpayers|costs?|prices?|jobs|safety|deadline|starting|begins?|closed|closure|closing|required|must|ban(s|ned)?|recall(s|ed)?|funding|layoffs?)\b/i
const BIG = /\b(since|last (year|month|week|summer|spring|fall|winter)|first time|for the (first|second|third)|years? ago|record|history|previously|earlier this (year|month)|has been|have been|ongoing|latest in|amid|comes after|follows)\b/i
/** Reporter bios, station promos and other lines that are about the outlet, not the story. */
const OFF_TOPIC = /\b(award-winning|correspondent|anchor|reporter|journalist|joined (the station|us|our team)|is a (writer|producer|contributor)|has (built|earned) a reputation|our (newsroom|team|coverage)|download our|watch live|stream(ing)? now|contact (us|him|her)|email (him|her|us)|follow (him|her) on|tips? line)\b/i
const SPECULATIVE = /\b(could|might|may|possibly|reportedly|rumou?r)\b/i

export interface ContextLines {
  whyItMatters?: string
  bigPicture?: string
}

export function contextLines(articles: Article[], summary: string[]): ContextLines {
  const used = new Set(summary.map((s) => s.trim()))
  const seen = new Set<string>()
  const pool: string[] = []
  for (const a of articles) {
    if (a.opinion.isOpinion) continue
    for (const s of splitSentences(a.text).slice(0, 10)) {
      const t = s.trim()
      if (t.length < 60 || t.length > 260 || used.has(t) || seen.has(t)) continue
      if (/^["“'‘]|\?$|^(click|sign up|subscribe|read more|advertisement)/i.test(t) || OFF_TOPIC.test(t)) continue
      seen.add(t)
      pool.push(t)
    }
  }
  const score = (s: string, re: RegExp) => (s.match(new RegExp(re.source, 'gi')) ?? []).length
  const why = pool.filter((s) => !SPECULATIVE.test(s) && WHY.test(s)).sort((a, b) => score(b, WHY) - score(a, WHY))[0]
  const big = pool.filter((s) => s !== why && !SPECULATIVE.test(s) && BIG.test(s)).sort((a, b) => score(b, BIG) - score(a, BIG))[0]
  return { whyItMatters: why, bigPicture: big }
}
