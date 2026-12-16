// Upcoming boxing cards from ESPN's boxing schedule story (espn.com/boxing/story/_/id/12508267),
// which ESPN keeps updated: "Dec. 19: San Francisco (DAZN)" headings with one bullet per bout.
import type { Bout, FightEvent } from './fights'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const HEAD_RE = /^(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\s*:\s*(.+?)(?:\s*\(([^)]+)\))?$/i
const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

/** "Title fight: A vs. B, 12 rounds, for A's WBO welterweight title" → a bout (no winners: these are upcoming). */
export function parseBoxingBout(line: string): Bout | null {
  const l = line.replace(/^title fight\s*:\s*/i, '')
  const m = /^(.+?)\s+vs\.?\s+(.+?)(?:,\s*(.+))?$/i.exec(l)
  if (!m) return null
  const note = m[3] ? (/^title fight/i.test(line) ? 'Title fight · ' : '') + m[3] : null
  return { red: m[1].trim(), blue: m[2].trim(), note, winner: null, method: null }
}

export function parseBoxingSchedule(html: string, now = Date.now()): FightEvent[] {
  const out = new Map<string, FightEvent>()
  const today = new Date(now)
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  // Split on headings; each block is a heading followed by its bullet list.
  const parts = html.split(/<h[2-4]\b[^>]*>/i).slice(1)
  for (const part of parts) {
    const head = text(part.split(/<\/h[2-4]>/i)[0])
    const m = HEAD_RE.exec(head)
    if (!m) continue
    const body = part.split(/<\/h[2-4]>/i)[1] ?? ''
    const items = [...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((x) => text(x[1]))
    const bouts = items.map(parseBoxingBout).filter((b): b is Bout => !!b)
    if (!bouts.length) continue
    const mon = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase())
    let start = new Date(today.getFullYear(), mon, Number(m[2])).getTime()
    if (start < now - 60 * 86_400_000) start = new Date(today.getFullYear() + 1, mon, Number(m[2])).getTime()
    if (start < midnight - 86_400_000) continue
    const city = m[3].trim()
    const tv = m[4] ? m[4].split(/\s*(?:,|\band\b|\/)\s*/).map((s) => s.trim()).filter(Boolean) : []
    const key = `${start}|${city.toLowerCase()}`
    const prev = out.get(key)
    if (prev && prev.bouts.length >= bouts.length) continue
    out.set(key, { id: 'box-' + key, org: 'boxing', name: `${bouts[0].red} vs. ${bouts[0].blue}`, start, venue: city, state: 'pre', bouts, tv, dateOnly: true })
  }
  return [...out.values()].sort((a, b) => a.start - b.start)
}

export async function fetchBoxingSchedule(userAgent: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<FightEvent[]> {
  const r = await fetchFn('https://www.espn.com/boxing/story/_/id/12508267/boxing-schedule', { headers: { 'User-Agent': userAgent, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`ESPN boxing schedule unavailable (HTTP ${r.status})`)
  return parseBoxingSchedule(await r.text(), now)
}
