import { channelsOf } from './art'
// Fight sports (UFC/MMA, boxing, WWE/pro wrestling) with spoiler protection: results and PPV outcomes
// are kept out of every news list and shown only when the reader opens a Results tab.

export const FIGHT_CATEGORY = 'Fight Sports'

const FIGHT_RE =
  /\b(UFC|MMA|mixed martial arts|Bellator|PFL|ONE Championship|Dana White|octagon|boxing|boxer|bout|undercard|main card|fight night|title fight|WWE|AEW|NXT|SmackDown|Monday Night Raw|WWE Raw|WrestleMania|SummerSlam|Royal Rumble|Survivor Series|Money in the Bank|Elimination Chamber|Dynamite|pro wrestling|wrestler|kickboxing|Power Slap|slap fight(ing|er)?|pay-per-view|PPV|Premium Live Event|PLE)\b/i

/** Words that give away who won, lost, or what happened at a fight or wrestling show. */
const RESULT_RE =
  /\b(def\.|defeats?|defeated|beats?|beaten|wins?|won|winner|loses|lost|retains?|retained|captures?|captured|crowned|new champion|dethrone[sd]?|submits?|submitted|submission (win|victory)|knocks? out|knocked out|knockout (win|victory)|KOs|TKOs?|stops|stopped|by (unanimous |split |majority )?decision|split decision|unanimous decision|draw|upset|stuns?|stunned|results?|recap|highlights|grades|takeaways|winners and losers|title change|cash(es|ed)? in|pinned|pins|eliminat(es|ed)|victory|triumphs?|falls to|edges)\b/i

/** True when a story is about fight sports or pro wrestling. */
export function isFightStory(text: string, category = ''): boolean {
  return category === FIGHT_CATEGORY || FIGHT_RE.test(text)
}

/** True when a fight-sports story would spoil a result. */
export function isFightSpoiler(text: string, category = ''): boolean {
  return isFightStory(text, category) && RESULT_RE.test(text)
}

export interface Bout {
  red: string
  blue: string
  redPhoto?: string | null
  bluePhoto?: string | null
  /** Weight class or title note, when the feed gives one. */
  note: string | null
  /** Set only after the bout; the UI hides it unless Results is open. */
  winner: string | null
  method: string | null
}

export interface FightEvent {
  id: string
  org: string
  name: string
  start: number
  venue: string | null
  tv?: string[]
  /** The source gives a date but no start time. */
  dateOnly?: boolean
  state: 'pre' | 'in' | 'post'
  bouts: Bout[]
}

export interface FightOrg {
  id: string
  name: string
  path: string
}

/** Organizations with ESPN's public scoreboard JSON (unofficial, no key). WWE/AEW have no free schedule feed; they get news only. */
export const FIGHT_ORGS: FightOrg[] = [
  { id: 'ufc', name: 'UFC', path: 'mma/ufc' },
  { id: 'pfl', name: 'PFL', path: 'mma/pfl' }
]

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** A competitor's ESPN headshot: the feed's own link, else ESPN's usual headshot path by athlete id. The UI falls back to initials when it fails to load. */
export function athletePhoto(c: J | undefined, sport: string): string | null {
  const href = c?.athlete?.headshot?.href ?? c?.athlete?.headshot
  if (typeof href === 'string' && /^https:\/\//.test(href)) return href
  const id = c?.athlete?.id ?? c?.id
  return id != null && /^\d+$/.test(String(id)) ? `https://a.espncdn.com/i/headshots/${sport}/players/full/${id}.png` : null
}

const fighter = (c: J | undefined): string => String(c?.athlete?.displayName ?? c?.athlete?.shortName ?? c?.team?.displayName ?? 'TBA')

/** Parse an ESPN MMA scoreboard. Defensive: anything unexpected becomes an empty list, never a guess. */
export function parseFightCard(json: unknown, org: string): FightEvent[] {
  const events = (json as J)?.events
  if (!Array.isArray(events)) return []
  const out: FightEvent[] = []
  for (const e of events as J[]) {
    const comps: J[] = Array.isArray(e.competitions) ? e.competitions : []
    const bouts: Bout[] = comps
      .map((c): Bout | null => {
        const cs: J[] = Array.isArray(c.competitors) ? c.competitors : []
        if (cs.length < 2) return null
        const done = c.status?.type?.completed === true
        const w = cs.find((x) => x.winner === true)
        return {
          red: fighter(cs[0]),
          blue: fighter(cs[1]),
          redPhoto: athletePhoto(cs[0], 'mma'),
          bluePhoto: athletePhoto(cs[1], 'mma'),
          note: typeof c.type?.abbreviation === 'string' ? c.type.abbreviation : typeof c.note === 'string' ? c.note : null,
          winner: done && w ? fighter(w) : null,
          method: done ? (c.status?.result?.displayName ?? c.status?.type?.detail ?? null) : null
        }
      })
      .filter((b): b is Bout => !!b)
      .reverse() // ESPN lists prelims first; show the main event on top
    const state = e.status?.type?.state
    out.push({
      id: String(e.id ?? e.uid ?? e.name),
      org,
      name: String(e.name ?? e.shortName ?? 'Fight card'),
      start: Date.parse(e.date) || 0,
      venue: e.competitions?.[0]?.venue?.fullName ?? null,
      tv: [...new Set(((e.competitions ?? []) as J[]).flatMap((c) => channelsOf(c)))].slice(0, 4),
      state: state === 'in' || state === 'post' ? state : 'pre',
      bouts
    })
  }
  return out
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')

/**
 * The plain scoreboard only covers the current event week, so ask for a date range first
 * (two weeks back for results, three months ahead for upcoming cards) and fall back to the plain one.
 */
export async function fetchFightCard(org: FightOrg, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<FightEvent[]> {
  const base = `https://site.api.espn.com/apis/site/v2/sports/${org.path}/scoreboard`
  const get = async (url: string) => {
    const r = await fetchFn(url, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`${org.name} schedule unavailable (${r.status})`)
    return parseFightCard(await r.json(), org.id)
  }
  const seen = new Map<string, FightEvent>()
  let lastErr: unknown = null
  for (const url of [`${base}?dates=${ymd(now - 14 * 86400_000)}-${ymd(now + 90 * 86400_000)}&limit=100`, base]) {
    try {
      for (const e of await get(url)) seen.set(e.id, e)
    } catch (e) {
      lastErr = e
    }
  }
  if (!seen.size && lastErr) throw lastErr
  return [...seen.values()]
}
