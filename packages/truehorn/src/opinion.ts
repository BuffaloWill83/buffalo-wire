// Opinion detection without models.
// Article level: URL/section/title/byline cues are strong; subjective-language density is a weaker signal.
// Sentence level: subjectivity vs. factuality scores used by the summarizer to prefer checkable sentences.

import type { OpinionVerdict } from './types'
import { words } from './text'

const URL_CUES: [RegExp, number, string][] = [
  [/\/(opinion|opinions|commentisfree|op-?eds?|editorials?|commentary)(\/|$|-)/i, 0.95, 'URL is in an opinion section'],
  [/\/(columns?|columnists?|voices|perspectives?|letters(-to-the-editor)?|ideas|views)(\/|$)/i, 0.85, 'URL is in a column/letters section'],
  [/\/(blogs?|the-conversation)(\/|$)/i, 0.6, 'URL is in a blog section'],
  [/\/(analysis|explainer|news-analysis)(\/|$|-)/i, 0.45, 'URL marks it as analysis'],
  [/\/(reviews?|recipes?|horoscopes?|advice|lifestyle|style|puzzles?|sponsored|partner-content)(\/|$)/i, 0.7, 'URL is in a non-news section']
]

const TITLE_CUES: [RegExp, number, string][] = [
  [/^\s*(opinion|op-?ed|editorial|commentary|column|letters?|perspective|my view|our view|viewpoint)\s*[:|\-–—]/i, 0.95, 'Headline is labeled opinion'],
  [/^\s*the [\w\s]+ view on\b/i, 0.95, 'Headline is a house editorial'],
  [/^\s*(analysis|explainer|fact check)\s*[:|\-–—]/i, 0.4, 'Headline is labeled analysis'],
  [/\b(why (we|you) should|here'?s why|it'?s time to|we must|i'?m tired of|in defen[cs]e of)\b/i, 0.55, 'Headline argues a position'],
  [/\?\s*$/, 0.2, 'Headline is a question']
]

const SECTION_CUES = /\b(opinion|editorial|op-?ed|commentary|columns?|columnists?|letters|perspective|views?|comment is free|blog)\b/i
const BYLINE_CUES = /\b(editorial board|columnist|contributor|guest (essay|writer)|opinion writer|the editors)\b/i

// Subjective / evaluative words. Deliberately small and high precision.
const SUBJECTIVE = new Set(
  `absurd alarming amazing appalling arguably astonishing awful baffling bizarre brilliant catastrophic clearly cowardly dangerous deeply delusional desperate devastating disastrous disgraceful disgusting dishonest dreadful egregious embarrassing evil extraordinary fantastic foolish frankly glaring hapless heroic hopefully horrible hypocritical idiotic incompetent incredible inexcusable insane laughable lazy ludicrous magnificent mindless misguided naive nonsense obviously outrageous pathetic perhaps pointless preposterous reckless ridiculous sadly shameful shameless shocking silly sinister stunning stupid terrible tragic troubling unacceptable undoubtedly unfortunately unthinkable wonderful worrying wrongheaded beloved hateful heartbreaking`.split(
    /\s+/
  )
)
const MODALS = new Set(['should', 'must', 'ought', 'needs', 'need'])
const FIRST_PERSON = new Set(['i', 'me', 'my', 'mine', 'myself', "i'm", "i've", "i'd", "i'll"])
const SECOND_PERSON = new Set(['you', 'your', "you're", 'yourself'])

/** Remove quoted speech so a reporter quoting someone's opinion is not counted as opinion. */
export function stripQuotes(s: string): string {
  return s.replace(/[“"][^”"]{0,400}[”"]/g, ' ')
}

export function subjectivity(sentence: string): number {
  const w = words(stripQuotes(sentence))
  if (!w.length) return 0
  let hits = 0
  for (const t of w) {
    if (SUBJECTIVE.has(t)) hits += 1
    else if (FIRST_PERSON.has(t)) hits += 0.8
    else if (MODALS.has(t)) hits += 0.6
    else if (SECOND_PERSON.has(t)) hits += 0.5
  }
  if (/!\s*$/.test(sentence)) hits += 0.5
  return Math.min(1, hits / Math.max(4, w.length / 4))
}

const MONTHS = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|yesterday|today)\b/i
const ATTRIB = /\b(said|says|told|according to|announced|reported|confirmed|stated|testified|wrote in a statement)\b/i

/** How "checkable" a sentence is: numbers, dates, names, attribution. 0..1 */
export function factuality(sentence: string): number {
  let s = 0
  if (/\d/.test(sentence)) s += 0.3
  if (MONTHS.test(sentence)) s += 0.15
  if (ATTRIB.test(sentence)) s += 0.2
  const caps = sentence.slice(1).match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g) ?? []
  s += Math.min(0.25, caps.length * 0.07)
  if (/[“"][^”"]{8,}[”"]/.test(sentence) && ATTRIB.test(sentence)) s += 0.1
  return Math.min(1, s)
}

export interface OpinionInput {
  url: string
  title: string
  text: string
  byline?: string
  section?: string
  categories?: string[]
}

export function classifyOpinion(a: OpinionInput): OpinionVerdict {
  const reasons: string[] = []
  let structural = 0
  const bump = (score: number, why: string) => {
    if (score > 0.15) reasons.push(why)
    structural = Math.max(structural, score)
  }
  let path = a.url
  try {
    path = new URL(a.url).pathname
  } catch {
    /* keep raw */
  }
  for (const [re, score, why] of URL_CUES) if (re.test(path)) bump(score, why)
  for (const [re, score, why] of TITLE_CUES) if (re.test(a.title)) bump(score, why)
  const section = [a.section ?? '', ...(a.categories ?? [])].join(' | ')
  if (section && SECTION_CUES.test(section)) bump(0.9, `Section/category: ${section.slice(0, 60)}`)
  if (a.byline && BYLINE_CUES.test(a.byline)) bump(0.85, `Byline: ${a.byline.slice(0, 60)}`)

  // Lexical signal over the body.
  const sentences = a.text.split(/(?<=[.!?])\s+/).slice(0, 60)
  let lexical = 0
  if (sentences.length >= 3) {
    const subj = sentences.reduce((acc, s) => acc + subjectivity(s), 0) / sentences.length
    const allWords = words(stripQuotes(a.text))
    const fp = allWords.filter((w) => FIRST_PERSON.has(w)).length / Math.max(1, allWords.length)
    lexical = Math.min(1, subj * 1.6 + fp * 25)
    if (lexical > 0.45) reasons.push(`Subjective language (${Math.round(lexical * 100)}%)`)
  }

  const score = Math.min(1, Math.max(structural, lexical * 0.8, structural * 0.7 + lexical * 0.5))
  return { score: Math.round(score * 100) / 100, isOpinion: score >= 0.6, reasons }
}
