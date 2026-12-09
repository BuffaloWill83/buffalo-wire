// RSS/Atom fetching and parsing.

import Parser from 'rss-parser'
import type { FeedItem, Source } from './types'
import { canonicalUrl, stripHtml } from './text'

export const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BuffaloWire/0.1 (personal news reader)'

const parser = new Parser({
  timeout: 20000,
  customFields: { item: [['media:content', 'mediaContent', { keepArray: true }], ['media:thumbnail', 'mediaThumb', { keepArray: true }], ['media:group', 'mediaGroup']] }
})

type Media = { $?: { url?: string; width?: string; medium?: string; type?: string } }

/** Best image URL in an RSS item: media:content/thumbnail, enclosure, or the first <img> in the HTML. */
export function feedImage(it: Record<string, unknown>): string | undefined {
  const pick = (arr: unknown): string | undefined => {
    const list = (Array.isArray(arr) ? arr : arr ? [arr] : []) as Media[]
    const imgs = list.filter((m) => m?.$?.url && (!m.$.medium || m.$.medium === 'image') && !/video|audio/.test(m.$.type ?? ''))
    imgs.sort((a, b) => Number(b.$?.width ?? 0) - Number(a.$?.width ?? 0))
    return imgs[0]?.$?.url
  }
  const group = it.mediaGroup as Record<string, unknown> | undefined
  const enc = it.enclosure as { url?: string; type?: string } | undefined
  const html = String(it['content:encoded'] ?? it.content ?? '')
  return (
    pick(it.mediaContent) ??
    pick(group?.['media:content']) ??
    pick(it.mediaThumb) ??
    (enc?.url && (!enc.type || enc.type.startsWith('image')) ? enc.url : undefined) ??
    html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
  )
}

export async function fetchText(url: string, timeoutMs = 20000): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml;q=0.9,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return await res.text()
}

export async function parseFeed(xml: string, source: Source): Promise<FeedItem[]> {
  const feed = await parser.parseString(xml)
  return (feed.items ?? [])
    .filter((it) => it.link && it.title)
    .map((it) => {
      const date = it.isoDate ?? it.pubDate
      const t = date ? Date.parse(date) : NaN
      const cats = (it.categories ?? []).map((c: unknown) => (typeof c === 'string' ? c : String((c as { _?: string })?._ ?? ''))).filter(Boolean)
      return {
        sourceId: source.id,
        url: canonicalUrl(it.link!),
        title: stripHtml(it.title!),
        description: stripHtml(((it as unknown as Record<string, string | undefined>)['content:encoded']) ?? it.content ?? it.contentSnippet ?? it.summary ?? ''),
        publishedAt: Number.isFinite(t) ? t : null,
        categories: cats,
        author: (it.creator ?? (it as { author?: string }).author ?? undefined) as string | undefined,
        imageUrl: absolutize(feedImage(it as unknown as Record<string, unknown>), it.link!)
      }
    })
}

export async function fetchFeed(source: Source): Promise<FeedItem[]> {
  return parseFeed(await fetchText(source.feedUrl), source)
}

function absolutize(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined
  try {
    const url = new URL(u.replace(/&amp;/g, '&'), base)
    return /^https?:$/.test(url.protocol) ? url.toString() : undefined
  } catch {
    return undefined
  }
}
