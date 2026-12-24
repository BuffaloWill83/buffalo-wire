// Learning from corrected opinion labels. No model: a correction carries over to other articles that
// share something the publisher keeps fixed, such as a writer, a named series or a section of the site.

import type { OpinionVerdict } from './types'

export interface OpinionExample {
  url: string
  source: string
  title: string
  label: 'news' | 'opinion'
  byline?: string
}
export interface Learned {
  label: 'news' | 'opinion'
  /** How many of your corrections agree. */
  count: number
  why: string
}

const PLAIN_SECTION = /^(news|articles?|story|stories|world|us|usa|uk|nation(al)?|politics|sports?|business|tech(nology)?|science|health|local|latest|content|en|the-?latest|entertainment|p|a|post|posts|blog|index|video|amp|\d+|[a-z]{3})$/i
const NOBODY = /^(staff|admin|news ?(desk|room)|associated press|ap|reuters|afp|editors?|.*\b(staff|desk|newsroom|agenc(y|ies)|wire)\b.*)$/i

/** The named section of the site an article sits in, or null when it is one of the plain ones every story goes in. */
function sectionOf(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean).slice(0, -1)
    const named = parts.filter((p) => !PLAIN_SECTION.test(p) && p.length < 40)
    return named.length ? named[named.length - 1].toLowerCase() : null
  } catch {
    return null
  }
}
/** "Power Rankings: …", "Week 16 mailbag | …" */
function seriesOf(title: string): string | null {
  const m = /^\s*([^:|]{4,40}?)\s*[:|]\s+\S/.exec(title)
  if (!m) return null
  const s = m[1].toLowerCase().replace(/\d+/g, '#').trim()
  return s.split(/\s+/).length <= 5 ? s : null
}
/** Words in the byline of an outlet, not of a person: "Fox News", "The Canadian Press", "FRANCE 24". */
const OUTLET = /\d|\b(news|press|media|times|tv|radio|sports?|network|magazine|online|digital|editorial|contributors?|reporters?|correspondents?|team)\b/i
const letters = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '')
/** The person who wrote it. A byline that only names the outlet is on everything it publishes, so it says nothing. */
const writerOf = (b: string | undefined, source: string): string | null => {
  const s = (b ?? '').replace(/^by\s+/i, '').trim()
  if (s.length < 5 || s.length > 60 || !/\s/.test(s) || NOBODY.test(s) || OUTLET.test(s) || letters(s) === letters(source)) return null
  return s.toLowerCase()
}

/** What your corrections say about this article, or null when none of them is close enough or they disagree. */
export function learnFrom(a: { url: string; sourceId: string; title: string; byline?: string }, marks: OpinionExample[]): Learned | null {
  const [section, series, writer] = [sectionOf(a.url), seriesOf(a.title), writerOf(a.byline, a.sourceId)]
  const close: { label: 'news' | 'opinion'; how: string }[] = []
  for (const m of marks) {
    if (m.source !== a.sourceId || m.url === a.url) continue
    if (writer && writer === writerOf(m.byline, m.source)) close.push({ label: m.label, how: `by ${a.byline!.replace(/^by\s+/i, '').trim()}` })
    else if (series && series === seriesOf(m.title)) close.push({ label: m.label, how: `titled “${a.title.split(/[:|]/)[0].trim()}”` })
    else if (section && section === sectionOf(m.url)) close.push({ label: m.label, how: `in the site's “${section}” section` })
  }
  if (!close.length || close.some((c) => c.label !== close[0].label)) return null
  return { label: close[0].label, count: close.length, why: `You marked ${close.length === 1 ? 'an article' : `${close.length} articles`} ${close[0].how} as ${close[0].label === 'opinion' ? 'opinion' : 'news'}` }
}

const LEARNED = /^You marked .* as (opinion|news)$/
/** The verdict without your corrections: the publisher's label or the wording, then the model's answer if it was asked. */
const unlearned = (v: OpinionVerdict): OpinionVerdict => {
  const { learned: _l, ...rest } = v
  return { ...rest, reasons: v.reasons.filter((r) => !LEARNED.test(r)), isOpinion: rest.user ? rest.user === 'opinion' : rest.ai ? rest.ai === 'opinion' : rest.score >= 0.6 }
}

/**
 * Apply what was learned, or take it back with null. One correction settles only what the rules were
 * unsure about; two that agree settle anything but your own label on the article itself.
 */
export function withLearned(v: OpinionVerdict, l: Learned | null): OpinionVerdict {
  const base = v.learned ? unlearned(v) : v
  if (!l || base.user) return base
  const unsure = l.label === 'opinion' ? base.score >= 0.15 : base.score < 0.85
  if (l.count < 2 && !unsure) return base
  return { ...base, learned: l.label, isOpinion: l.label === 'opinion', reasons: [l.why, ...base.reasons] }
}
