// Motor racing schedules and finishing orders from ESPN's public JSON (unofficial, no key).

import { athletePhoto } from './fights'
import { channelsOf } from './art'
export interface RaceSeries {
  id: string
  name: string
  path: string
}

export const RACE_SERIES: RaceSeries[] = [
  { id: 'nascar', name: 'NASCAR Cup', path: 'racing/nascar-premier' },
  { id: 'f1', name: 'Formula 1', path: 'racing/f1' },
  { id: 'indycar', name: 'IndyCar', path: 'racing/irl' }
]

export interface RaceFinisher {
  pos: number
  name: string
  car: string | null
  photo?: string | null
}

export interface RaceEvent {
  id: string
  series: string
  name: string
  start: number
  track: string | null
  state: 'pre' | 'in' | 'post'
  /** Top finishers (or running order while live). Empty before the race. */
  results: RaceFinisher[]
  tv?: string[]
}

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** Parse an ESPN racing scoreboard. Uses the race session (not practice or qualifying) when sessions are listed. */
export function parseRaceBoard(json: unknown, series: string): RaceEvent[] {
  const events = (json as J)?.events
  if (!Array.isArray(events)) return []
  return (events as J[]).map((e): RaceEvent => {
    const comps: J[] = Array.isArray(e.competitions) ? e.competitions : []
    const race = comps.find((c) => /race/i.test(String(c.type?.abbreviation ?? c.type?.text ?? ''))) ?? comps[comps.length - 1] ?? {}
    const st = race.status?.type ?? e.status?.type ?? {}
    const state = st.state === 'in' || st.state === 'post' ? st.state : 'pre'
    const cs: J[] = Array.isArray(race.competitors) ? race.competitors : []
    const results =
      state === 'pre'
        ? []
        : cs
            .map((c, i) => ({ pos: Number(c.order ?? c.position ?? i + 1), name: String(c.athlete?.displayName ?? c.athlete?.shortName ?? c.team?.displayName ?? '?'), car: c.vehicle?.number ? String(c.vehicle.number) : null, photo: athletePhoto(c, 'rpm') }))
            .sort((a, b) => a.pos - b.pos)
            .slice(0, 10)
    return {
      id: String(e.id ?? e.name),
      series,
      name: String(e.name ?? e.shortName ?? 'Race'),
      start: Date.parse(race.date ?? e.date) || 0,
      track: e.circuit?.fullName ?? race.venue?.fullName ?? e.competitions?.[0]?.venue?.fullName ?? null,
      state,
      results,
      tv: channelsOf(race).length ? channelsOf(race) : channelsOf(e.competitions?.[0])
    }
  })
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')

/** The last month of results and the next four months of races. */
export async function fetchRaces(s: RaceSeries, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<RaceEvent[]> {
  const base = `https://site.api.espn.com/apis/site/v2/sports/${s.path}/scoreboard`
  const seen = new Map<string, RaceEvent>()
  let lastErr: unknown = null
  for (const url of [`${base}?dates=${ymd(now - 31 * 86400_000)}-${ymd(now + 120 * 86400_000)}&limit=100`, base]) {
    try {
      const r = await fetchFn(url, { signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error(`${s.name} schedule unavailable (${r.status})`)
      for (const e of parseRaceBoard(await r.json(), s.id)) seen.set(e.id, e)
    } catch (e) {
      lastErr = e
    }
  }
  if (!seen.size && lastErr) throw lastErr
  return [...seen.values()].sort((a, b) => a.start - b.start)
}
