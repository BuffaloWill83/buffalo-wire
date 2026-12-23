// Article text extraction with Mozilla Readability on a lightweight DOM (linkedom).

import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import { normalizeWhitespace } from './text'

export interface Extracted {
  title: string
  text: string
  byline: string
  section: string
  publishedAt: number | null
  /** schema.org type said this is opinion/review/satire etc. */
  schemaOpinion: boolean
  canonical: string | null
  imageUrl: string | null
}

function meta(doc: Document, ...names: string[]): string {
  for (const n of names) {
    const el = doc.querySelector(`meta[property="${n}"], meta[name="${n}"], meta[itemprop="${n}"]`)
    const v = el?.getAttribute('content')
    if (v) return v.trim()
  }
  return ''
}

function jsonLd(doc: Document): { types: string[]; section: string; author: string; date: string; image: string } {
  const out = { types: [] as string[], section: '', author: '', date: '', image: '' }
  for (const s of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const data = JSON.parse(s.textContent ?? '')
      const nodes: unknown[] = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data]
      for (const n of nodes as Record<string, unknown>[]) {
        if (!n || typeof n !== 'object') continue
        const t = n['@type']
        const types = Array.isArray(t) ? t.map(String) : t ? [String(t)] : []
        if (!types.some((x) => /Article|Posting|Report|Opinion|Review|Blog/i.test(x))) continue
        out.types.push(...types)
        const sec = n['articleSection']
        if (sec && !out.section) out.section = Array.isArray(sec) ? sec.join(', ') : String(sec)
        const au = n['author'] as unknown
        if (au && !out.author) {
          const list = Array.isArray(au) ? au : [au]
          out.author = list.map((x) => (typeof x === 'string' ? x : (x as { name?: string })?.name ?? '')).filter(Boolean).join(', ')
        }
        if (!out.date && n['datePublished']) out.date = String(n['datePublished'])
        const img = n['image'] as unknown
        if (img && !out.image) {
          const first = Array.isArray(img) ? img[0] : img
          out.image = typeof first === 'string' ? first : (first as { url?: string })?.url ?? ''
        }
      }
    } catch {
      /* ignore bad JSON-LD */
    }
  }
  return out
}

/** First real photo in the article body, skipping logos, icons, avatars and tracking pixels. */
function contentImage(document: Document): string | null {
  const scope = document.querySelector('article') ?? document.querySelector('main') ?? document.body
  if (!scope) return null
  for (const img of Array.from(scope.querySelectorAll('img')).slice(0, 15)) {
    const src = img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || ''
    if (!src || src.startsWith('data:') || /logo|icon|avatar|sprite|pixel|badge|spacer|\.svg(\?|$)|\.gif(\?|$)/i.test(src)) continue
    const w = Number(img.getAttribute('width') ?? 0)
    if (w && w < 300) continue
    return src
  }
  return null
}

export function extractArticle(html: string, url: string): Extracted {
  const { document } = parseHTML(html) as unknown as { document: Document }
  const ld = jsonLd(document)
  const section = ld.section || meta(document, 'article:section', 'parsely-section', 'section', 'og:article:section', 'category')
  const date = ld.date || meta(document, 'article:published_time', 'datePublished', 'pubdate', 'date', 'parsely-pub-date')
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null
  let imageUrl: string | null =
    meta(document, 'og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src', 'thumbnailUrl') ||
    ld.image ||
    document.querySelector('link[rel="image_src"]')?.getAttribute('href') ||
    contentImage(document) ||
    null
  if (imageUrl) {
    try {
      imageUrl = new URL(imageUrl, url).toString()
    } catch {
      imageUrl = null
    }
  }
  let title = meta(document, 'og:title') || document.title || ''
  let text = ''
  let byline = ld.author || meta(document, 'author', 'article:author', 'byl', 'parsely-author')
  try {
    const reader = new Readability(document as unknown as Document, { charThreshold: 300 })
    const art = reader.parse()
    if (art) {
      title = art.title || title
      byline = byline || art.byline || ''
      // textContent loses paragraph breaks; rebuild from <p> where possible
      const { document: inner } = parseHTML(`<html><body>${art.content ?? ''}</body></html>`) as unknown as { document: Document }
      const paras = Array.from(inner.querySelectorAll('p, h2, h3, li'))
        .map((p) => normalizeWhitespace(p.textContent ?? ''))
        .filter((p) => p.length > 0)
      text = paras.length ? paras.join('\n') : normalizeWhitespace(art.textContent ?? '')
    }
  } catch {
    /* fall through with empty text */
  }
  const t = date ? Date.parse(date) : NaN
  return {
    title: normalizeWhitespace(title),
    text,
    byline: normalizeWhitespace(byline),
    section,
    publishedAt: Number.isFinite(t) ? t : null,
    // BlogPosting and LiveBlogPosting describe the page format (live news coverage, agency posts), not opinion.
    schemaOpinion: ld.types.some((x) => /Opinion|Review|Satir/i.test(x)),
    canonical,
    imageUrl
  }
}
