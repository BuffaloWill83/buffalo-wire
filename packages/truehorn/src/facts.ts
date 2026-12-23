// Fact candidates: numeric claims and attributed quotes, with the context needed to
// match the same claim across outlets.

import type { Fact } from './types'
import { contentTokens, splitSentences } from './text'

const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, dozen: 12, dozens: 24, hundreds: 200, thousands: 2000, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, hundred: 100
}
const MULT: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, k: 1e3, m: 1e6, bn: 1e9 }

const NUM_RE =
  /(?<pre>at least|more than|over|nearly|almost|about|around|roughly|approximately|up to|some|fewer than|less than)?\s*(?<cur>[$£€])?(?<num>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|a dozen|dozens|hundreds|thousands)\b)(?:\s*(?<mult>thousand|million|billion|trillion|bn|k\b|m\b))?(?<pct>\s*(?:%|percent|per cent))?/gi

const APPROX = /^(at least|more than|over|nearly|almost|about|around|roughly|approximately|up to|some|fewer than|less than)$/i

export const OFFICIAL_ATTRIB =
  /\b(?:according to|said|says|told|confirmed by|announced by|statement from)\s+(?:the\s+)?((?:U\.?S\.?\s+|state\s+|federal\s+|local\s+)?(?:Department|Ministry|Office|Bureau|Agency|Police|Sheriff|Fire Department|Coast Guard|Pentagon|White House|Kremlin|Congress|Senate|Parliament|Court|Supreme Court|Census Bureau|CDC|FBI|FEMA|NASA|WHO|United Nations|UN|European Commission|Federal Reserve|Fed|Treasury|Army|Navy|military|government|officials?|authorities|prosecutors|spokes(?:man|woman|person))(?:\s+(?:of|for)\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)*)?)/

function parseNum(raw: string, mult?: string): number | null {
  const low = raw.toLowerCase().replace(/^a\s+/, '')
  let v = WORD_NUM[low] ?? Number(raw.replace(/,/g, ''))
  if (!Number.isFinite(v)) return null
  if (mult) v *= MULT[mult.toLowerCase()] ?? 1
  return v
}

/** Content words right after and around a number: "killed 12 people in the flood" -> [people, kill, flood] */
function contextAround(sentence: string, start: number, end: number): string[] {
  const after = contentTokens(sentence.slice(end, end + 50)).filter((t) => !/\d/.test(t))
  const before = contentTokens(sentence.slice(Math.max(0, start - 50), start)).filter((t) => !/\d/.test(t))
  // head noun first (closest word after the number), then nearby words
  return [...after.slice(0, 3), ...before.slice(-3)]
}

export interface NumberFact extends Fact {
  kind: 'number'
  value: number
  approx: boolean
  unit: string
}

export function extractNumbers(sentence: string): NumberFact[] {
  const out: NumberFact[] = []
  NUM_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = NUM_RE.exec(sentence))) {
    const g = m.groups ?? {}
    if (!g.num) continue
    const start = m.index
    const end = start + m[0].length
    const tail = sentence.slice(end, end + 6)
    const before = sentence.slice(Math.max(0, start - 12), start)
    const numDigits = /^\d+$/.test(g.num)
    // Scores and ranges (34-28), modifiers (22-yard, three-time) and page furniture (5 min read) aren't claims to check.
    if (!g.cur && (/^\s?[-–]\s?[\w]/.test(tail) || /\d\s?[-–]\s?$/.test(before) || /^\s*min(ute)?s?\s+read/i.test(sentence.slice(end, end + 14)))) continue
    // "one of the", "a day": counting words with nothing to check.
    if (/^one$/i.test(g.num) && !g.mult && !g.pct) continue
    // Skip years, times, dates, ordinals, ages-in-names, phone-ish things.
    if (numDigits && !g.cur && !g.pct && !g.mult) {
      const n = Number(g.num)
      if (n >= 1800 && n <= 2100) continue
      if (/^\s*(a\.?m\.?|p\.?m\.?|:\d)/i.test(tail)) continue
      if (/^(st|nd|rd|th)\b/i.test(tail)) continue
      if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*$/i.test(before)) continue
      if (/\b(no\.|number|route|interstate|i-|covid-|section|chapter|page|rule|article|flight|room)\s*$/i.test(before)) continue
    }
    const value = parseNum(g.num, g.mult)
    if (value == null) continue
    const ctx = contextAround(sentence, start, end)
    if (!ctx.length) continue
    const unit = g.pct ? '%' : g.cur ? g.cur : ctx[0]
    out.push({
      kind: 'number',
      sentence,
      text: m[0].trim() + (g.pct || g.cur ? '' : ' ' + (sentence.slice(end).match(/^\s*([A-Za-z-]+)/)?.[1] ?? '')).trimEnd(),
      value,
      approx: !!g.pre && APPROX.test(g.pre.trim()),
      unit,
      context: ctx
    })
  }
  return out
}

const QUOTE_RE = /[“"]([^”"]{25,400})[”"]/g
const SPEAKER_AFTER = /^[,.]?[”"]?\s*(?:said|says|told [\w\s]+?|added|wrote)\s+((?:[A-Z][\w.'-]+\s?){1,4})/
const SPEAKER_BEFORE = /((?:[A-Z][\w.'-]+\s?){1,4})\s+(?:said|says|told [\w\s]+?|added|wrote)[:,]?\s*$/

export function extractQuotes(sentence: string): Fact[] {
  const out: Fact[] = []
  QUOTE_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = QUOTE_RE.exec(sentence))) {
    const q = m[1].trim()
    if (q.split(/\s+/).length < 6) continue
    const after = sentence.slice(m.index + m[0].length)
    const before = sentence.slice(0, m.index)
    const speaker = (after.match(SPEAKER_AFTER)?.[1] ?? before.match(SPEAKER_BEFORE)?.[1] ?? '').trim().replace(/[.,;:]+$/, '')
    out.push({ kind: 'quote', sentence, text: q, context: contentTokens(q), speaker: speaker || undefined })
  }
  return out
}

export function extractFacts(text: string, maxSentences = 60): Fact[] {
  const facts: Fact[] = []
  for (const s of splitSentences(text).slice(0, maxSentences)) {
    if (s.length > 600) continue
    facts.push(...extractNumbers(s), ...extractQuotes(s))
  }
  return facts.slice(0, 80)
}

export function officialAttributions(text: string): string[] {
  const found = new Set<string>()
  for (const s of splitSentences(text).slice(0, 80)) {
    const m = s.match(OFFICIAL_ATTRIB)
    if (m) found.add(m[1].toLowerCase().replace(/\s+/g, ' ').trim())
  }
  return [...found]
}
