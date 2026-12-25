import type { Article } from './types'

// Outlets give pages without a photo of their own a stand-in: a logo, a "default" card, a house ad. Those
// say nothing about the story, and look absurd blown up as its lead photo.

/** Google News links open a Google page, so the picture found there is always the Google News logo. */
const GOOGLE_NEWS = /^https?:\/\/news\.google\.com\//i
/** "facebook-default-wide.jpg" is a stand-in. Plain "default.jpg" is how CBC, YouTube and others name real photos. */
const NAMED = /(?:^|[-_.])(?:default|placeholder|fallback|no[-_]?image)(?:[-_.]|$)/i
/** The same picture on this many different headlines is not about any of them. */
const REPEATS = 4

function namedStandIn(url: string): boolean {
  try {
    const file = new URL(url).pathname.split('/').pop() ?? ''
    return NAMED.test(file) && !/^default\.\w+$/i.test(file)
  } catch {
    return false
  }
}

/** The same articles, with stand-in pictures taken off. What is stored stays as it was. */
export function withoutStandIns(articles: Article[]): Article[] {
  const headlines = new Map<string, Set<string>>()
  for (const a of articles) {
    if (!a.imageUrl || a.duplicateOf) continue
    const set = headlines.get(a.imageUrl) ?? new Set()
    headlines.set(a.imageUrl, set.add(a.title))
  }
  return articles.map((a) =>
    a.imageUrl && (GOOGLE_NEWS.test(a.url) || (headlines.get(a.imageUrl)?.size ?? 0) >= REPEATS || namedStandIn(a.imageUrl))
      ? { ...a, imageUrl: undefined }
      : a
  )
}
