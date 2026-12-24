// The Self-check page: what is working right now, and what isn't. Every row says how it knows.
import type { Db } from './db'
import type { LiveCheck, SourceHealthRow } from './service'

/** ok = seen working; problem = tried and failed; manual = needs something from you; waiting = not known yet; off = switched off. */
export type CheckState = 'ok' | 'problem' | 'manual' | 'waiting' | 'off'
export interface CheckRow { group: string; name: string; state: CheckState; detail: string }
export interface SelfCheck { at: number; rows: CheckRow[] }
/** Something that happened and when, kept as proof that a feature ran. */
export interface Seen { at: number; text: string; ok: boolean }

export const seen = (db: Db, key: string): Seen | null => {
  try {
    return JSON.parse(db.getMeta('seen:' + key) ?? 'null') as Seen | null
  } catch {
    return null
  }
}
export const markSeen = (db: Db, key: string, text: string, ok = true): void => db.setMeta('seen:' + key, JSON.stringify({ at: Date.now(), text, ok }))

const ago = (t: number, now: number): string => {
  const m = Math.round((now - t) / 60_000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`
}

export function feedRows(health: SourceHealthRow[], names: Map<string, string>, lastRefresh: number | null, refreshMinutes: number, now = Date.now()): CheckRow[] {
  const group = 'News feeds'
  const on = health.filter((h) => h.health !== 'off')
  const bad = on.filter((h) => h.health === 'failing' || h.health === 'error')
  const quiet = on.filter((h) => h.health === 'stale')
  const checked = on.filter((h) => h.health !== 'waiting').length
  const late = !!lastRefresh && now - lastRefresh > Math.max(3 * refreshMinutes, 60) * 60_000
  return [
    {
      group,
      name: 'Feeds',
      state: !lastRefresh ? 'waiting' : late ? 'problem' : checked && bad.length === checked ? 'problem' : 'ok',
      detail: !lastRefresh ? 'No refresh yet.' : `${checked - bad.length} of ${on.length} answered. Last refresh ${ago(lastRefresh, now)}${late ? `, though it is set to every ${refreshMinutes} minutes` : ''}.`
    },
    ...bad.map((h): CheckRow => ({ group, name: names.get(h.id) ?? h.id, state: h.health === 'failing' ? 'problem' : 'waiting', detail: h.health === 'failing' ? h.note : `Missed its last check (${h.note}). It is tried again at the next refresh.` })),
    ...quiet.map((h): CheckRow => ({ group, name: names.get(h.id) ?? h.id, state: 'waiting', detail: `Answers, but has ${h.note}. It may just be quiet, or it may have moved.` }))
  ]
}

export function dealRows(items: { title: string; links: { store: string; lastRead: number | null; lastError: string | null; blocked?: boolean; typedAt?: number | null }[] }[], now = Date.now()): CheckRow[] {
  const group = 'Deal Watch'
  if (!items.length) return [{ group, name: 'Store prices', state: 'off', detail: 'Nothing watched yet.' }]
  return items.flatMap((i) =>
    i.links.map((l): CheckRow => {
      const name = `${l.store}: ${i.title}`.slice(0, 90)
      if (l.blocked) return { group, name, state: 'manual', detail: `This store turns away automated price checks.${l.typedAt ? ` You last typed its price ${ago(l.typedAt, now)}.` : ' Type its price in Deal Watch.'}` }
      if (l.lastError) return { group, name, state: 'problem', detail: l.lastError }
      if (!l.lastRead) return { group, name, state: 'waiting', detail: 'Not checked yet.' }
      const late = now - l.lastRead > 24 * 3600_000
      return { group, name, state: late ? 'problem' : 'ok', detail: `Price read ${ago(l.lastRead, now)}.` }
    })
  )
}

/** Things that leave a trace when they run: alerts, updates, backups. */
export function traceRow(group: string, name: string, on: boolean, s: Seen | null, never: string, now = Date.now()): CheckRow {
  if (!on) return { group, name, state: 'off', detail: 'Switched off in Settings.' }
  if (!s) return { group, name, state: 'waiting', detail: never }
  return { group, name, state: s.ok ? 'ok' : 'problem', detail: `${s.text} (${ago(s.at, now)})` }
}

export const liveRows = (checks: LiveCheck[]): CheckRow[] =>
  checks.map((c) => ({ group: c.group === 'Weather' ? 'Weather' : c.group === 'Images' ? 'Photos and logos' : 'Sports', name: c.name, state: c.ok ? 'ok' : 'problem', detail: c.detail }))

/** What broke since the last check. A single failed request is often a blip, so a problem counts only the second time in a row. */
export function newlyBroken(now: CheckRow[], last: CheckRow[], told: string[]): { broken: CheckRow[]; told: string[] } {
  const key = (r: CheckRow) => `${r.group}|${r.name}`
  const before = new Set(last.filter((r) => r.state === 'problem').map(key))
  // Single feeds have their own alert.
  const still = now.filter((r) => r.state === 'problem' && before.has(key(r)) && (r.group !== 'News feeds' || r.name === 'Feeds'))
  const known = new Set(told)
  return { broken: still.filter((r) => !known.has(key(r))), told: still.map(key) }
}
