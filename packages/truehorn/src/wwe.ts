// Upcoming WWE events from wwe.com/events (server-rendered page; no API key). Defensive: the
// page layout can change, so anything we cannot read is skipped, never guessed.

export interface WweEvent {
  id: string
  name: string
  url: string
  /** As wwe.com shows it, e.g. "Thu Dec 17". Venue-local; wwe.com gives no year or time zone. */
  date: string | null
  time: string | null
  city: string | null
  venue: string | null
  /** Sort key: midnight of the event date in the reader's time zone. */
  day: number
  /** Where it airs in the U.S., from WWE's own where-to-watch page; [] for non-televised live events. */
  tv: string[]
}

const DATE_RE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?$/i
const TIME_RE = /^\d{1,2}:\d{2}\s*[AP]\.?M\.?(\s+[A-Z]{2,4})?$/i
const CITY_RE = /^[A-Z][\p{L} .'-]+,\s*[A-Z]{2,4}$/u
const VENUE_RE = /\b(Arena|Center|Centre|Garden|Stadium|Field|Hall|Coliseum|Colosseum|Dome|Pavilion|Theat(er|re)|Auditorium|Amphitheat(er|re)|Forum|Fieldhouse|Palace|Park|Club|Casino|Ballroom|Expo|Events?\s+Center|Gardens|Bowl|Mall)\b/i
const SKIP_RE = /^(event details|tickets?|buy tickets?|more info|details|learn more|watch|sold out|on sale.*|presale.*|vip.*|\|)$/i
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim()

const titleFromSlug = (slug: string) =>
  slug.replace(/-\d+$/, '').split('-').map((w) => (/^(raw|nxt|aaa|wwe|ple)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')

/** WWE's U.S. TV homes (wwe.com/how-to-watch). Live tours and house shows are not televised. */
export function wweTv(name: string): string[] {
  const n = name.toLowerCase()
  if (/live tour|holiday tour|road to|supershow|house show|aaa|guerra de titanes|triplemania|lucha/.test(n)) return []
  if (/saturday night'?s main event/.test(n)) return ['Peacock']
  if (/two shows/.test(n)) return ['Netflix', 'USA Network']
  if (/smackdown/.test(n)) return ['USA Network']
  if (/\braw\b/.test(n)) return ['Netflix']
  if (/\bnxt\b|deadline|stand & deliver|stand and deliver|vengeance day|battleground|heatwave|no mercy|halloween havoc|new year'?s evil|great american bash|roadblock|worlds collide/.test(n)) return ['The CW']
  if (/royal rumble|elimination chamber|wrestlemania|backlash|night of champions|summerslam|clash in|wrestlepalooza|crown jewel|survivor series|money in the bank|king and queen|bad blood|evolution|saturday night|ple\b/.test(n)) return ['ESPN']
  return []
}

/** Midnight of "Thu Dec 17" in the next year that makes it upcoming (events up to 2 days past still count). */
function dayOf(date: string, now: number): number {
  const m = DATE_RE.exec(date)
  if (!m) return 0
  const mon = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase())
  const d = Number(m[3])
  const today = new Date(now)
  let t = new Date(today.getFullYear(), mon, d).getTime()
  if (t < now - 60 * 86_400_000) t = new Date(today.getFullYear() + 1, mon, d).getTime()
  return t
}

const WEEKDAY_RE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?$/i

/** The visible words of a piece of the page, with "Saturday" + "Dec 26" joined and "| Arena" unprefixed. */
function words(html: string): string[] {
  const out: string[] = []
  for (const t of html.split(/<[^>]+>/).map((x) => decode(x).replace(/^\|\s*/, ''))) {
    if (!t || SKIP_RE.test(t)) continue
    if (out.length && WEEKDAY_RE.test(out[out.length - 1]) && !WEEKDAY_RE.test(t)) out[out.length - 1] = `${out[out.length - 1].replace(',', '')} ${t}`
    else out.push(t)
  }
  return out
}

/** The "All Upcoming Events" table: one row per event. */
function parseRows(html: string, now: number): WweEvent[] {
  const out: WweEvent[] = []
  for (const [row] of html.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
    const slug = /href="(?:https?:\/\/(?:www\.)?wwe\.com)?\/event\/([a-z0-9-]+)/i.exec(row)?.[1]
    if (!slug || !/<time\b/i.test(row)) continue
    const all = words(row)
    const find = (re: RegExp) => all.find((t) => re.test(t)) ?? null
    const long = find(DATE_RE)
    const m = long && DATE_RE.exec(long)
    if (!m) continue
    const date = `${m[1]} ${m[2]} ${m[3]}`
    const at = all.findIndex((t) => TIME_RE.test(t))
    // Outside North America the row says "Brussels, Belgium", right before the time.
    const city = find(CITY_RE) ?? (all[at - 1]?.includes(',') && !DATE_RE.test(all[at - 1]) ? all[at - 1].replace(/,$/, '') : null)
    const named = [...row.matchAll(/<a\b[^>]*href="[^"]*\/event\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].flatMap((a) => words(a[1]))[0]
    const name = named ?? titleFromSlug(slug)
    out.push({ id: slug, url: `https://www.wwe.com/event/${slug}`, name, date, time: find(TIME_RE), city, venue: at < 0 ? null : all[at + 1] ?? null, day: dayOf(date, now), tv: wweTv(name + ' ' + slug) })
  }
  return out
}

export function parseWweEvents(html: string, now = Date.now()): WweEvent[] {
  const byId = new Map<string, WweEvent>()
  for (const e of parseRows(html, now)) if (!byId.has(e.id)) byId.set(e.id, e)
  const re = /<a\b[^>]*href="((?:https?:\/\/(?:www\.)?wwe\.com)?\/event\/([a-z0-9-]+))[^"]*"[^>]*>([\s\S]*?)<\/a>/gi
  const hits = [...html.matchAll(re)]
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i]
    const slug = h[2]
    const end = Math.min(hits[i + 1]?.index ?? html.length, (h.index ?? 0) + 4000)
    // The row/card that holds this link: a little before it (cells can precede the link) and up to the next event link.
    const start = Math.max(0, (h.index ?? 0) - 600)
    const chunk = html.slice(start, end)
    const own = chunk.slice((h.index ?? 0) - start)
    const tokens = own.split(/<[^>]+>/).map(decode).filter((t) => t && !SKIP_RE.test(t))
    const before = html.slice(start, h.index).split(/<\/(tr|li|article)>/i).pop() ?? ''
    // Cells before the link count only inside a table row; elsewhere they belong to the previous card.
    const pre = /<tr\b/i.test(before) ? before.split(/<[^>]+>/).map(decode).filter((t) => t && !SKIP_RE.test(t)) : []
    const all = [...pre, ...tokens]
    const inner = h[3].split(/<[^>]+>/).map(decode).filter(Boolean)
    const linkText = inner.find((t) => !DATE_RE.test(t) && !TIME_RE.test(t) && !CITY_RE.test(t) && !SKIP_RE.test(t) && t.length > 2) ?? ''
    const date = all.find((t) => DATE_RE.test(t)) ?? null
    const time = all.find((t) => TIME_RE.test(t)) ?? null
    const city = all.find((t) => CITY_RE.test(t)) ?? null
    const venue = all.find((t) => VENUE_RE.test(t) && t !== city && t.length < 60) ?? null
    const name = linkText || titleFromSlug(slug)
    const url = h[1].startsWith('http') ? h[1] : `https://www.wwe.com${h[1]}`
    const prev = byId.get(slug)
    const ev: WweEvent = {
      id: slug,
      url,
      // Prefer a real name over one rebuilt from the link address.
      name: prev && prev.name !== titleFromSlug(slug) ? prev.name : name,
      date: prev?.date ?? date,
      time: prev?.time ?? time,
      city: prev?.city ?? city,
      venue: prev?.venue ?? venue,
      day: 0,
      tv: []
    }
    ev.day = ev.date ? dayOf(ev.date, now) : 0
    ev.tv = wweTv(ev.name + ' ' + slug)
    byId.set(slug, ev)
  }
  const today = new Date(now)
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  return [...byId.values()].filter((e) => e.date && e.day >= midnight).sort((a, b) => a.day - b.day)
}

export async function fetchWweEvents(userAgent: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<WweEvent[]> {
  const r = await fetchFn('https://www.wwe.com/events', { headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`wwe.com unavailable (HTTP ${r.status})`)
  return parseWweEvents(await r.text(), now)
}
