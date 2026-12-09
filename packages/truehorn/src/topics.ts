// Dashboard sections (releases / reviews / in development) and emerging topics. Rules only.

import type { Article, Story, StoryKind } from './types'
import { STOPWORDS, stem } from './text'

const RELEASE = /\b(launch(es|ed|ing)?|releas(e|es|ed|ing)|release date|unveil(s|ed|ing)?|debut(s|ed)?|now available|available now|rolls? out|rolled out|ships|shipping|goes on sale|on sale|premiere(s|d)?|out now|opens? (to the public|today))\b/i
const REVIEW = /(\breviews?\b|\bhands-on\b|\bfirst look\b|\btested\b:|\bverdict\b|\brated\b|\branked\b|\bbest .{0,30} (of|for) 20\d\d\b)/i
const REVIEW_URL = /\/(reviews?|product-reviews?|hands-on)(\/|-|$)/i
const DEVELOPMENT = /\b(in development|under development|in the works|developing|delay(s|ed)?|postpone(s|d)?|roadmap|beta|prototype|early access|plans? to|planning to|working on|coming (soon|later|next)|expected to|upcoming|set to (open|launch|begin)|under construction|pilot program|clinical trial|trials?\b|proposal|proposed)\b/i

export function storyKinds(story: Pick<Story, 'title' | 'summary'>, articles: Pick<Article, 'title' | 'url'>[]): StoryKind[] {
  const text = [story.title, ...articles.map((a) => a.title)].join(' \n ')
  const body = story.summary.join(' ')
  const kinds: StoryKind[] = []
  if (articles.some((a) => REVIEW_URL.test(a.url)) || REVIEW.test(text)) kinds.push('review')
  if (RELEASE.test(text) || RELEASE.test(body.slice(0, 300))) kinds.push('release')
  if (DEVELOPMENT.test(text) || DEVELOPMENT.test(body.slice(0, 300))) kinds.push('development')
  return kinds
}

export interface EmergingTopic {
  term: string
  /** stories mentioning it in the recent window */
  stories: number
  outlets: number
  /** recent mentions per hour vs. the earlier baseline (1 = flat) */
  growth: number
  storyIds: string[]
}

const GENERIC = new Set(
  'says said after amid over will could would year years week report reports update live latest watch video photos what why how first more people officials state government city world news new'.split(' ')
)

function terms(title: string): { key: string; display: string }[] {
  const out: { key: string; display: string }[] = []
  // Capitalized phrases (names, places, organizations), e.g. "Federal Reserve", "Riverton"
  for (const m of title.matchAll(/\b([A-Z][a-zA-Z'’.-]+(?:\s+(?:of|de|the)?\s*[A-Z][a-zA-Z'’.-]+){0,3})/g)) {
    const phrase = m[1].replace(/['’]s$/, '').trim()
    const first = phrase.split(/\s+/)[0].toLowerCase()
    if (phrase.length < 3 || (m.index === 0 && !phrase.includes(' ') && (STOPWORDS.has(first) || GENERIC.has(first)))) continue
    if (GENERIC.has(phrase.toLowerCase())) continue
    out.push({ key: phrase.toLowerCase(), display: phrase })
  }
  // Plain topic words (e.g. "floods", "tariffs")
  for (const w of title.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
    if (STOPWORDS.has(w) || GENERIC.has(w)) continue
    out.push({ key: 'w:' + stem(w), display: w })
  }
  return out
}

/**
 * Topics showing up across more stories and outlets in the last `recentHours` than before.
 */
export function emergingTopics(stories: Story[], articles: Map<string, Pick<Article, 'title' | 'sourceId' | 'publishedAt'>>, now = Date.now(), recentHours = 12, baselineHours = 72, limit = 12): EmergingTopic[] {
  const recentStart = now - recentHours * 3600_000
  const baseStart = now - baselineHours * 3600_000
  interface Acc { display: Map<string, number>; recent: Set<string>; base: Set<string>; outlets: Set<string>; storyIds: Set<string> }
  const acc = new Map<string, Acc>()
  for (const s of stories) {
    for (const id of s.articleIds) {
      const a = articles.get(id)
      if (!a || a.publishedAt < baseStart) continue
      const isRecent = a.publishedAt >= recentStart
      for (const t of terms(a.title)) {
        let e = acc.get(t.key)
        if (!e) acc.set(t.key, (e = { display: new Map(), recent: new Set(), base: new Set(), outlets: new Set(), storyIds: new Set() }))
        e.display.set(t.display, (e.display.get(t.display) ?? 0) + 1)
        if (isRecent) {
          e.recent.add(s.id)
          e.outlets.add(a.sourceId)
          e.storyIds.add(s.id)
        } else e.base.add(s.id)
      }
    }
  }
  const out: (EmergingTopic & { score: number; isWord: boolean })[] = []
  for (const [key, e] of acc) {
    if (e.outlets.size < (key.startsWith('w:') ? 3 : 2)) continue
    const recentRate = e.recent.size / recentHours
    const baseRate = e.base.size / Math.max(1, baselineHours - recentHours)
    const growth = (recentRate + 0.02) / (baseRate + 0.02)
    const display = [...e.display.entries()].sort((a, b) => b[1] - a[1])[0][0]
    out.push({
      term: display,
      stories: e.recent.size,
      outlets: e.outlets.size,
      growth: Math.round(growth * 10) / 10,
      storyIds: [...e.storyIds],
      score: e.outlets.size * Math.log2(1 + growth) * (key.startsWith('w:') ? 0.8 : 1),
      isWord: key.startsWith('w:')
    })
  }
  out.sort((a, b) => b.score - a.score)
  // Drop single words already covered by a phrase ("reserve" when "Federal Reserve" is listed)
  const picked: EmergingTopic[] = []
  for (const t of out) {
    if (t.isWord && picked.some((p) => p.term.toLowerCase().includes(t.term.toLowerCase().slice(0, 5)))) continue
    picked.push({ term: t.term, stories: t.stories, outlets: t.outlets, growth: t.growth, storyIds: t.storyIds })
    if (picked.length >= limit) break
  }
  return picked
}
