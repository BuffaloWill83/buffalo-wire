// Feed self-repair: when a feed keeps failing, look for the same site's current feed address.
// Sites move feeds (WordPress /feed/, BLOX /search/?f=rss, /rss.xml ...) and advertise them in <link rel="alternate">.

/** Addresses worth trying for a site, best first. */
export function feedCandidates(feedUrl: string, homepageHtml?: string): string[] {
  let origin: string
  try {
    origin = new URL(feedUrl).origin
  } catch {
    return []
  }
  const out: string[] = []
  const add = (u: string | null | undefined) => {
    if (!u) return
    try {
      const abs = new URL(u.replace(/&amp;/g, '&'), origin + '/').toString()
      if (abs !== feedUrl && !out.includes(abs)) out.push(abs)
    } catch {
      /* skip */
    }
  }
  if (homepageHtml) {
    for (const tag of homepageHtml.match(/<link\b[^>]*>/gi) ?? []) {
      if (!/type=["']application\/(?:rss|atom)\+xml["']/i.test(tag)) continue
      if (/comments/i.test(tag)) continue // WordPress comment feeds
      add(tag.match(/href=["']([^"']+)["']/i)?.[1])
    }
  }
  for (const p of ['/feed/', '/rss', '/rss.xml', '/feed.xml', '/index.xml', '/atom.xml', '/news/rss', '/search/?f=rss&t=article&l=50&s=start_time&sd=desc', '/rss/', '/feeds/all.rss'])
    add(origin + p)
  return out
}

/** True when the text looks like an RSS/Atom feed with at least one item. */
export function looksLikeFeed(text: string): boolean {
  const head = text.slice(0, 3000)
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(head)) return false
  return /<(item|entry)[\s>]/i.test(text)
}

/** Date of the newest item in a feed, or null when it gives no dates. */
export function newestInFeed(text: string): number | null {
  const at = [...text.matchAll(/<(?:pubDate|updated|published|dc:date)[^>]*>\s*(?:<!\[CDATA\[)?([^<\]]+)/gi)].map((m) => Date.parse(m[1].trim())).filter(Number.isFinite)
  return at.length ? Math.max(...at) : null
}

/** A real feed that is still being added to. A site's old or side feeds can answer for years after anyone stops using them. */
export const isLiveFeed = (text: string, now = Date.now(), days = 30): boolean => looksLikeFeed(text) && now - (newestInFeed(text) ?? now) < days * 86_400_000

export interface RepairResult {
  found: string | null
  tried: string[]
}

/**
 * Try the site's homepage links, then common feed paths. Stops at the first address
 * that returns a real feed with recent items. Tries at most `limit` addresses.
 */
export async function findWorkingFeed(feedUrl: string, getText: (url: string) => Promise<string>, limit = 8): Promise<RepairResult> {
  let home: string | undefined
  try {
    home = await getText(new URL(feedUrl).origin + '/')
  } catch {
    /* homepage may be down too; still try the usual paths */
  }
  const tried: string[] = []
  for (const u of feedCandidates(feedUrl, home).slice(0, limit)) {
    tried.push(u)
    try {
      if (isLiveFeed(await getText(u))) return { found: u, tried }
    } catch {
      /* next */
    }
  }
  return { found: null, tried }
}
