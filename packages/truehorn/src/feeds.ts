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
  if (/(^|\.)reddit\.com$/i.test(hostOf(source.feedUrl))) return parseFeed(await fetchReddit(source.feedUrl), source)
  return parseFeed(await fetchText(source.feedUrl), source)
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname
  } catch {
    return ''
  }
}

// Reddit rate-limits hard (HTTP 429) when several feeds are asked for at once or the client looks
// like a browser. Its API rules ask for a descriptive User-Agent, so Reddit feeds are fetched one at a
// time, a few seconds apart, and after a 429 Reddit is left alone until its Retry-After (or 30 min).
export const REDDIT_UA = 'windows:buffalo-wire:0.8 (personal RSS reader)'
let redditQueue: Promise<unknown> = Promise.resolve()
let redditPausedUntil = 0
const REDDIT_GAP_MS = 3000

export function fetchReddit(url: string, fetchFn: typeof fetch = fetch, gapMs = REDDIT_GAP_MS): Promise<string> {
  const job = redditQueue.then(async () => {
    if (Date.now() < redditPausedUntil) throw new Error(`Reddit asked Buffalo Wire to slow down; trying again after ${new Date(redditPausedUntil).toLocaleTimeString()}`)
    try {
      let res = await fetchFn(url, { headers: { 'User-Agent': REDDIT_UA, Accept: 'application/atom+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(20000) })
      // www.reddit.com sometimes refuses scripts that old.reddit.com still serves.
      if ((res.status === 403 || res.status === 404) && /\/\/www\.reddit\.com\//.test(url)) {
        res = await fetchFn(url.replace('//www.reddit.com/', '//old.reddit.com/'), { headers: { 'User-Agent': REDDIT_UA }, redirect: 'follow', signal: AbortSignal.timeout(20000) })
      }
      if (res.status === 429) {
        const wait = Number(res.headers.get('retry-after'))
        redditPausedUntil = Date.now() + (Number.isFinite(wait) && wait > 0 ? Math.min(wait, 6 * 3600) * 1000 : 30 * 60_000)
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
      return await res.text()
    } finally {
      await new Promise((r) => setTimeout(r, gapMs))
    }
  })
  redditQueue = job.catch(() => undefined)
  return job
}

/** For tests. */
export function resetRedditPause(): void {
  redditPausedUntil = 0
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
  if (sub) return { feedUrl: `https://www.reddit.com/r/${sub[1]}/top/.rss?t=day`, name: `r/${sub[1]}`, owner: 'Reddit', community: true }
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
