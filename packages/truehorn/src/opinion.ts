// Opinion detection without models.
// Article level: URL/section/title/byline cues are strong; subjective-language density is a weaker signal.
// Sentence level: subjectivity vs. factuality scores used by the summarizer to prefer checkable sentences.

import type { OpinionVerdict } from './types'
import { words } from './text'

const URL_CUES: [RegExp, number, string][] = [
  [/\/(opinion|opinions|commentisfree|op-?eds?|editorials?|commentary)(\/|$|-)/i, 0.95, 'URL is in an opinion section'],
  [/\/(columns?|columnists?|voices|perspectives?|letters(-to-the-editor)?|ideas|views)(\/|$)/i, 0.85, 'URL is in a column/letters section'],
  [/\/(blogs?|the-conversation)(\/|$)/i, 0.4, 'URL is in a blog section'],
  [/-(opinion-review|column)(-|\/|$)/i, 0.85, 'URL marks it as a column or review'],
  [/\/(analysis|explainer|news-analysis)(\/|$|-)/i, 0.45, 'URL marks it as analysis'],
  [/\/(reviews?|recipes?|horoscopes?|advice|lifestyle|style|puzzles?|sponsored|partner-content)(\/|$)/i, 0.7, 'URL is in a non-news section']
]

const TITLE_CUES: [RegExp, number, string][] = [
  [/^\s*(opinion|op-?ed|editorial|commentary|column|letters?|perspective|my view|our view|viewpoint)\s*[:|\-–—]/i, 0.95, 'Headline is labeled opinion'],
  [/\bcolumn\s*:/i, 0.85, 'Headline is labeled a column'],
  [/\bthings we (hated|loved)\b/i, 0.85, 'Headline is a review'],
  [/^\s*the [\w\s]+ view on\b/i, 0.95, 'Headline is a house editorial'],
  [/^\s*(analysis|explainer|fact check)\s*[:|\-–—]/i, 0.4, 'Headline is labeled analysis'],
  [/\b(why (we|you) should|here'?s why|it'?s time to|we must|i'?m tired of|in defen[cs]e of)\b/i, 0.55, 'Headline argues a position'],
  [/\?\s*$/, 0.2, 'Headline is a question']
]

// Matches a whole section or category name. Tags that only mention a section ("fox-news/opinion/media" on a TV story) don't count.
const SECTION_CUES = /^\W*(opinions?|editorials?|op-?eds?|commentary|columnists?|letters( to the editor)?|perspectives?|views|comment is free|(opinion|commentary)\b.*|[\w-]+\/opinions?)\W*$/i
const BYLINE_CUES = /\b(editorial board|columnist|guest (essay|writer)|opinion writer|the editors)\b/i

// Subjective / evaluative words. Deliberately small and high precision.
const SUBJECTIVE = new Set(
  `absurd alarming amazing appalling arguably astonishing awful baffling bizarre brilliant catastrophic clearly cowardly dangerous deeply delusional desperate devastating disastrous disgraceful disgusting dishonest dreadful egregious embarrassing evil extraordinary fantastic foolish frankly glaring hapless heroic hopefully horrible hypocritical idiotic incompetent incredible inexcusable insane laughable lazy ludicrous magnificent mindless misguided naive nonsense obviously outrageous pathetic perhaps pointless preposterous reckless ridiculous sadly shameful shameless shocking silly sinister stunning stupid terrible tragic troubling unacceptable undoubtedly unfortunately unthinkable wonderful worrying wrongheaded beloved hateful heartbreaking`.split(
    /\s+/
  )
)
const MODALS = new Set(['should', 'must', 'ought', 'needs', 'need'])
const FIRST_PERSON = new Set(['i', 'me', 'my', 'myself', "i'm", "i've", "i'd", "i'll"])
const SECOND_PERSON = new Set(['you', 'your', "you're", 'yourself'])

/** Remove quoted speech so a reporter quoting someone's opinion is not counted as opinion. */
export function stripQuotes(s: string): string {
  return s
    .replace(/\b(?:[A-Z]\.){2,}/g, ' ') // "A.I." is not "I"
    .replace(/\bI-\d+/g, ' ') // the highway
    .replace(/^\s*[“"][^”"\n]*$/gm, ' ') // a quoted paragraph that carries on into the next has no closing mark
    .replace(/“[^”]{0,1200}”|"[^"\n]{0,800}"|(?<![A-Za-z])‘[^\n]{2,800}?’(?![A-Za-z])/g, ' ')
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
  const section = [...(a.section ?? '').split(/,\s*/), ...(a.categories ?? [])].find((s) => s && SECTION_CUES.test(s))
  if (section) bump(0.9, `Section/category: ${section.slice(0, 60)}`)
  if (a.byline && BYLINE_CUES.test(a.byline)) bump(0.85, `Byline: ${a.byline.slice(0, 60)}`)

  // Lexical signal over the body.
  // Quotes come out first: a quote can span several sentences, and the speaker's "I" isn't the writer's.
  const own = stripQuotes(a.text)
  const sentences = own.split(/(?<=[.!?])\s+/).filter((s) => /[a-z]{2}/i.test(s)).slice(0, 60)
  let lexical = 0
  // Too little text (a headline and a teaser) can't be judged by its wording.
  if (sentences.length >= 3 && own.length >= 250) {
    const subj = sentences.reduce((acc, s) => acc + subjectivity(s), 0) / sentences.length
    const allWords = words(own)
    const fp = allWords.filter((w) => FIRST_PERSON.has(w)).length / Math.max(1, allWords.length)
    lexical = Math.min(1, subj * 1.6 + fp * 25)
    // "Coach says…", "'I can play free'": an interview, where the first person is the speaker.
    if (/[“"‘]|(^|\s)'|\b(says?|said|explains?|comments?|transcript|insists|admits|recalls)\b/i.test(a.title)) lexical *= 0.6
    if (lexical > 0.45) reasons.push(`Subjective language (${Math.round(lexical * 100)}%)`)
  }

  const score = Math.min(1, Math.max(structural, lexical * 0.8, structural * 0.7 + lexical * 0.5))
  return { score: Math.round(score * 100) / 100, isOpinion: score >= 0.6, reasons }
}

/**
 * True when the rules can't tell: some sign of opinion, but no label from the publisher
 * (an opinion section, a columnist's byline) that settles it. These are worth asking a model about.
 */
export function isUnsure(v: OpinionVerdict, textLength: number): boolean {
  return !v.ai && !v.user && !v.learned && textLength >= 400 && v.score >= 0.15 && v.score < 0.85
}

/** Apply a model's answer to a verdict the rules were unsure about. */
export function withSecondOpinion(v: OpinionVerdict, ai: 'news' | 'opinion'): OpinionVerdict {
  if (v.user) return v
  const isOpinion = ai === 'opinion'
  return { ...v, ai, isOpinion, reasons: [`Local AI read it as ${isOpinion ? "the writer's own views" : 'reporting'}`, ...v.reasons] }
}

/** Apply your own correction, or take it back with null: the model's or the rules' answer then counts again. */
export function withUserLabel(v: OpinionVerdict, user: 'news' | 'opinion' | null): OpinionVerdict {
  const { user: _was, ...rest } = v
  if (user) return { ...rest, user, isOpinion: user === 'opinion' }
  return { ...rest, isOpinion: rest.learned ? rest.learned === 'opinion' : rest.ai ? rest.ai === 'opinion' : rest.score >= 0.6 }
}
