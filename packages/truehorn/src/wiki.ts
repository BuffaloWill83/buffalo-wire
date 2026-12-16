// Wikipedia wikitext helpers, used for event lists that no free API covers:
// WWE premium live event results and the Power Slap schedule.
import { ART_UA } from './art'

const API = 'https://en.wikipedia.org/w/api.php'

export async function fetchWikitext(page: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const url = `${API}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*`
  const res = await fetchFn(url, { headers: { 'User-Agent': ART_UA, Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} for Wikipedia ${page}`)
  const j = (await res.json()) as { parse?: { wikitext?: string }; error?: { info?: string } }
  if (!j.parse?.wikitext) throw new Error(j.error?.info ?? `No wikitext for ${page}`)
  return j.parse.wikitext
}

/** First link target in a cell ("[[Target|Label]]" -> "Target"). */
export function linkTarget(cell: string): string | null {
  return cell.match(/\[\[([^\]|#]+)/)?.[1]?.trim() ?? null
}

/** Wikitext to plain text: links to labels, templates and refs removed. */
export function plain(s: string): string {
  let t = s
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
  // Keep the text of a few templates that wrap names; drop the rest.
  for (let i = 0; i < 4; i++) {
    t = t
      .replace(/\{\{(?:nowrap|nobr|small|sortname|ill)\|([^{}|]*)(?:\|([^{}|]*))?[^{}]*\}\}/gi, (_m, a, b) => (b && !/=/.test(b) ? `${a} ${b}` : a))
      .replace(/\{\{(?:dts|date|start date)\|([^{}]*)\}\}/gi, (_m, a: string) => a.split('|').filter((x) => !/=/.test(x)).join(' '))
      .replace(/\{\{[^{}]*\}\}/g, '')
  }
  return t
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:[^\s\]]+\s([^\]]+)\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Rows of every wikitable in the text, each row as raw cell strings. Header rows are skipped. */
export function wikiTables(text: string): string[][][] {
  const tables: string[][][] = []
  const re = /\{\|[^\n]*wikitable[\s\S]*?\n\|\}/g
  for (const m of text.match(re) ?? []) {
    const rows: string[][] = []
    for (const chunk of m.split(/\n\|-[^\n]*/).slice(1)) {
      const cells: string[] = []
      let header = false
      for (const line of chunk.split('\n')) {
        if (/^\|\}/.test(line)) break
        if (/^!/.test(line)) header = true
        if (!/^[|!]/.test(line)) {
          if (cells.length) cells[cells.length - 1] += ' ' + line
          continue
        }
        for (let c of line.replace(/^[|!]/, '').split(/\|\||!!/)) {
          // Drop attribute prefixes like 'style="..." | value' or 'rowspan=2 | value'.
          const attr = c.match(/^\s*(?:[a-z-]+\s*=\s*("[^"]*"|\S+)\s*)+\|(?!\|)/i)
          if (attr && !c.slice(0, attr[0].length).includes('[[')) c = c.slice(attr[0].length)
          cells.push(c.trim())
        }
      }
      if (!header && cells.length) rows.push(cells)
    }
    tables.push(rows)
  }
  return tables
}

function parseDay(s: string): number | null {
  const t = Date.parse(plain(s).replace(/(\d)(st|nd|rd|th)\b/g, '$1'))
  return Number.isFinite(t) ? t : null
}

// ---------------- Power Slap ----------------

export interface SlapEvent {
  number: number | null
  name: string
  day: number
  venue: string
  city: string
  url: string
}

/** Events table on the "Power Slap" article: # | Event | Date | Venue | Location. */
export function parsePowerSlapEvents(wikitext: string): SlapEvent[] {
  const out: SlapEvent[] = []
  for (const rows of wikiTables(wikitext)) {
    for (const r of rows) {
      if (r.length < 4) continue
      const ei = r.findIndex((c) => /power slap/i.test(plain(c)))
      if (ei < 0) continue
      const day = parseDay(r[ei + 1] ?? '')
      if (day == null) continue
      const num = Number(plain(r[0]))
      const target = linkTarget(r[ei])
      out.push({
        number: Number.isFinite(num) && ei > 0 ? num : null,
        name: plain(r[ei]),
        day,
        venue: plain(r[ei + 2] ?? ''),
        city: plain(r[ei + 3] ?? '').replace(/^(USA|UAE|CAN|GBR|AUS)\s+/, ''),
        url: target ? `https://en.wikipedia.org/wiki/${encodeURIComponent(target.replace(/ /g, '_'))}` : 'https://powerslap.com/'
      })
    }
  }
  const seen = new Set<string>()
  return out.filter((e) => !seen.has(e.name) && seen.add(e.name)).sort((a, b) => a.day - b.day)
}

export async function fetchPowerSlapEvents(fetchFn: typeof fetch = fetch): Promise<SlapEvent[]> {
  return parsePowerSlapEvents(await fetchWikitext('Power Slap', fetchFn))
}

// ---------------- WWE results ----------------

export interface WwePastEvent {
  name: string
  day: number
  venue: string
  city: string
  /** Wikipedia article for the event, when it has one. */
  page: string | null
}

export interface WweMatch {
  result: string
  stipulation: string
  time: string
  preshow: boolean
}

/** Rows of the yearly tables on "List of WWE pay-per-view and livestreaming supercards": Date | Event | Venue | Location | ... */
export function parseWweSupercards(wikitext: string, now = Date.now(), backDays = 75): WwePastEvent[] {
  const out: WwePastEvent[] = []
  for (const rows of wikiTables(wikitext)) {
    for (const r of rows) {
      if (r.length < 4) continue
      const day = parseDay(r[0])
      if (day == null || day > now || now - day > backDays * 86400_000) continue
      out.push({ name: plain(r[1]), day, venue: plain(r[2]), city: plain(r[3]), page: linkTarget(r[1]) })
    }
  }
  return out.filter((e) => e.name).sort((a, b) => b.day - a.day)
}

/** The {{Pro Wrestling results table}} on an event article. */
export function parseWweResults(wikitext: string): WweMatch[] {
  const start = wikitext.search(/\{\{\s*Pro[ _]Wrestling results table/i)
  if (start < 0) return []
  // Find the end of the template by brace depth.
  let depth = 0
  let end = wikitext.length
  for (let i = start; i < wikitext.length - 1; i++) {
    if (wikitext[i] === '{' && wikitext[i + 1] === '{') (depth++, i++)
    else if (wikitext[i] === '}' && wikitext[i + 1] === '}') {
      depth--
      i++
      if (depth === 0) {
        end = i + 1
        break
      }
    }
  }
  const body = wikitext.slice(start, end)
  const fields = new Map<string, string>()
  // Split on top-level "|name =" parameters.
  for (const m of body.matchAll(/\|\s*([a-z]+\d+)\s*=([\s\S]*?)(?=\n\s*\|\s*[a-z]+\d+\s*=|\}\}\s*$)/gi)) fields.set(m[1].toLowerCase(), m[2])
  const out: WweMatch[] = []
  for (let i = 1; i <= 40; i++) {
    const match = fields.get(`match${i}`)
    if (!match) continue
    out.push({
      result: plain(match),
      stipulation: plain(fields.get(`stip${i}`) ?? ''),
      time: plain(fields.get(`time${i}`) ?? ''),
      preshow: /\S/.test(fields.get(`pre${i}`) ?? '')
    })
  }
  return out
}

export async function fetchWwePastEvents(fetchFn: typeof fetch = fetch, now = Date.now()): Promise<WwePastEvent[]> {
  return parseWweSupercards(await fetchWikitext('List of WWE pay-per-view and livestreaming supercards', fetchFn), now)
}

export async function fetchWweResults(page: string, fetchFn: typeof fetch = fetch): Promise<WweMatch[]> {
  return parseWweResults(await fetchWikitext(page, fetchFn))
}
