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

/** Escape bare "&" (common in feed URLs like ?a=1&b=2) so strict XML parsing doesn't fail. */
export function sanitizeXml(xml: string): string {
  return xml.replace(/&(?!(?:[a-z][a-z0-9]{1,31}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, '&amp;')
}

export async function parseFeed(xml: string, source: Source): Promise<FeedItem[]> {
  let feed: Awaited<ReturnType<typeof parser.parseString>>
  try {
    feed = await parser.parseString(xml)
  } catch (e) {
    const fixed = sanitizeXml(xml)
    if (fixed === xml) throw e
    feed = await parser.parseString(fixed)
  }
  const singleSiteGoogle = /news\.google\.com\/rss\/search\?[^#]*site(?::|%3A)/i.test(source.feedUrl)
  return (feed.items ?? [])
    .filter((it) => it.link && it.title)
    .map((it) => {
      const date = it.isoDate ?? it.pubDate
      const t = date ? Date.parse(date) : NaN
      const cats = (it.categories ?? []).map((c: unknown) => (typeof c === 'string' ? c : String((c as { _?: string })?._ ?? ''))).filter(Boolean)
      return {
        sourceId: source.id,
        url: canonicalUrl(it.link!),
        // Google News "site:" searches end every headline with " - Outlet"; the source already names it.
        title: singleSiteGoogle ? stripHtml(it.title!).replace(/\s+-\s+[^-]{2,60}$/, '') : stripHtml(it.title!),
        description: stripHtml(((it as unknown as Record<string, string | undefined>)['content:encoded']) ?? it.content ?? it.contentSnippet ?? it.summary ?? ''),
        publishedAt: Number.isFinite(t) ? t : null,
        categories: cats,
        author: (it.creator ?? (it as { author?: string }).author ?? undefined) as string | undefined,
        imageUrl: absolutize(feedImage(it as unknown as Record<string, unknown>), it.link!)
      }
    })
}

export async function fetchFeed(source: Source): Promise<FeedItem[]> {
  if (/(^|\.)reddit\.com$/i.test(hostOf(source.feedUrl))) throw new Error(REDDIT_CLOSED)
  const xml = await fetchText(source.feedUrl).catch(async (e: Error) => {
    // A dropped connection (not a refusal from the site) usually works a moment later.
    if (/^HTTP \d/.test(e.message)) throw e
    await new Promise((r) => setTimeout(r, 1500))
    return fetchText(source.feedUrl)
  })
  return parseFeed(xml, source)
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname
  } catch {
    return ''
  }
}

/** Reddit ended public RSS feeds in 2026; every subreddit feed now answers 404. */
export const REDDIT_CLOSED = 'Reddit shut off its public feeds in 2026, so Buffalo Wire can no longer read subreddits.'

function absolutize(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined
  try {
    const url = new URL(u.replace(/&amp;/g, '&'), base)
    return /^https?:$/.test(url.protocol) ? url.toString() : undefined
  } catch {
    return undefined
  }
}

export interface ResolvedFeed {
  feedUrl: string
  name: string
  owner: string
  community: boolean
  category?: string
}

/**
 * Turn what a person pastes into a feed: "r/LocalLLaMA", a GitHub repo, a YouTube channel,
 * a feed URL, or a web page that advertises a feed.
 */
export async function resolveFeedInput(input: string, getText: (url: string) => Promise<string> = (u) => fetchText(u, 15000)): Promise<ResolvedFeed> {
  const raw = input.trim()
  const sub = raw.match(/^(?:https?:\/\/(?:www\.|old\.)?reddit\.com)?\/?r\/([A-Za-z0-9_]+)/i)
  if (sub) throw new Error(REDDIT_CLOSED)
  const gh = raw.match(/^(?:https?:\/\/)?github\.com\/([\w.-]+)\/([\w.-]+)/i)
  if (gh) {
    const repo = gh[2].replace(/\.git$/, '')
    return { feedUrl: `https://github.com/${gh[1]}/${repo}/releases.atom`, name: `${repo} releases`, owner: gh[1], community: false, category: 'Software Development' }
  }
  const yt = raw.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(@[\w.-]+|channel\/UC[\w-]{22}|c\/[\w.-]+|user\/[\w.-]+)/i) ?? raw.match(/^(@[\w.-]+)$/)
  if (yt) {
    const direct = yt[1].match(/^channel\/(UC[\w-]{22})/)
    let id = direct?.[1]
    let name = yt[1].replace(/^channel\//, '')
    if (!id) {
      const html = await getText(`https://www.youtube.com/${yt[1]}`)
      id = html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/)?.[1] ?? html.match(/youtube\.com\/channel\/(UC[\w-]{22})/)?.[1]
      name = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? name
      if (!id) throw new Error("Couldn't find that YouTube channel")
    }
    return { feedUrl: `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, name: `${name} (YouTube)`, owner: `YouTube: ${name}`, community: true, category: 'Technology' }
  }
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  const body = await getText(url)
  if (/<(rss|feed|rdf:RDF)[\s>]/i.test(body.slice(0, 2000))) {
    const title = stripHtml(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? new URL(url).hostname)
    return { feedUrl: url, name: title.slice(0, 60), owner: title.slice(0, 60), community: false }
  }
  const link = body.match(/<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i)?.[0]
  const href = link?.match(/href=["']([^"']+)["']/i)?.[1]
  if (!href) throw new Error('No feed found on that page')
  const title = stripHtml(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? new URL(url).hostname).split(/\s[|–-]\s/)[0]
  return { feedUrl: new URL(href.replace(/&amp;/g, '&'), url).toString(), name: title.slice(0, 60), owner: title.slice(0, 60), community: false }
}
