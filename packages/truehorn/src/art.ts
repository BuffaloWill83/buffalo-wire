// Real sports artwork, found at runtime (never bundled): league and team logos from ESPN's own
// feeds, and photos/logos from Wikipedia/Wikidata (free images on Wikimedia Commons) for what
// ESPN does not cover (wrestlers, boxers, WWE, Power Slap, TV channels).

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports'
const WIKI = 'https://en.wikipedia.org/w/api.php'
const WIKIDATA = 'https://www.wikidata.org/w/api.php'
/** Wikimedia asks API clients to send a descriptive User-Agent. Generic, no personal details. */
export const ART_UA = 'BuffaloWire/0.7 (personal news reader; desktop app)'

const get = async (url: string, fetchFn: typeof fetch): Promise<J> => {
  const r = await fetchFn(url, { headers: { 'User-Agent': ART_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as J
}

export interface LeagueLogo { logo: string | null; dark: string | null }

/** The league's own logo as ESPN's scoreboard lists it (`leagues[0].logos`). */
export function parseLeagueLogo(json: unknown): LeagueLogo {
  const logos: J[] = (json as J)?.leagues?.[0]?.logos ?? []
  const href = (l: J | undefined) => (typeof l?.href === 'string' ? l.href : null)
  const rel = (l: J) => (Array.isArray(l.rel) ? l.rel.join(' ') : '')
  const dark = logos.find((l) => /dark/.test(rel(l)))
  const plain = logos.find((l) => !/dark/.test(rel(l))) ?? logos[0]
  return { logo: href(plain), dark: href(dark) }
}

export async function fetchLeagueLogo(path: string, fetchFn: typeof fetch = fetch): Promise<LeagueLogo> {
  return parseLeagueLogo(await get(`${ESPN}/${path}/scoreboard`, fetchFn))
}

export interface TeamArt { id?: string; name: string; short: string; nick: string; abbr: string; logo: string | null }

export function parseTeams(json: unknown): TeamArt[] {
  const teams: J[] = (json as J)?.sports?.[0]?.leagues?.[0]?.teams ?? []
  return teams.map((x) => x.team ?? x).map((t: J) => ({
    id: t.id != null ? String(t.id) : undefined,
    name: String(t.displayName ?? ''), short: String(t.shortDisplayName ?? ''), nick: String(t.name ?? t.nickname ?? ''), abbr: String(t.abbreviation ?? ''),
    logo: typeof t.logos?.[0]?.href === 'string' ? t.logos[0].href : null
  }))
}

export async function fetchTeams(path: string, fetchFn: typeof fetch = fetch): Promise<TeamArt[]> {
  return parseTeams(await get(`${ESPN}/${path}/teams?limit=1000`, fetchFn))
}

/** "Colts", "Indianapolis Colts" and "IND" all find the Colts. */
export function matchTeam(teams: TeamArt[], q: string): TeamArt | null {
  const n = q.trim().toLowerCase()
  if (!n) return null
  return teams.find((t) => [t.name, t.short, t.nick, t.abbr].some((x) => x.toLowerCase() === n)) ?? teams.find((t) => t.name.toLowerCase().includes(n)) ?? null
}

const commons = (file: string, width = 160) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}?width=${width}`

/**
 * An organization's or channel's logo: its Wikidata logo (P154) on Commons, else the page's
 * free lead image. Null when Wikipedia has neither.
 */
export async function wikiLogo(title: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const q = await get(`${WIKI}?action=query&format=json&redirects=1&prop=pageprops|pageimages&piprop=thumbnail&pithumbsize=200&titles=${encodeURIComponent(title)}`, fetchFn)
  const page: J | undefined = Object.values(q?.query?.pages ?? {})[0] as J | undefined
  if (!page || page.missing !== undefined) return null
  const qid = page.pageprops?.wikibase_item
  if (qid) {
    const c = await get(`${WIKIDATA}?action=wbgetclaims&format=json&property=P154&entity=${encodeURIComponent(qid)}`, fetchFn).catch(() => null)
    const file = c?.claims?.P154?.[0]?.mainsnak?.datavalue?.value
    if (typeof file === 'string') return commons(file)
  }
  return typeof page.thumbnail?.source === 'string' ? page.thumbnail.source : null
}

/** Words that steer a Wikipedia search to the right person for each sport. */
export const PERSON_CONTEXT: Record<string, string> = {
  nfl: 'American football player', ncaaf: 'American football player', nba: 'basketball player', ncaam: 'basketball player', ncaaw: 'basketball player', ufl: 'American football player', wnba: 'basketball player',
  nhl: 'ice hockey player', mlb: 'baseball player', mls: 'soccer player', epl: 'footballer', laliga: 'footballer', bundesliga: 'footballer', seriea: 'footballer', ligamx: 'footballer', nwsl: 'soccer player', nascar: 'NASCAR driver', f1: 'Formula One driver',
  indycar: 'IndyCar driver', ufc: 'mixed martial artist', boxing: 'boxer', wwe: 'professional wrestler', slap: 'Power Slap'
}

/**
 * A person's photo from Wikipedia: searches "<name> <sport words>" and takes the first article
 * whose title holds the person's surname, so a common name does not pull a stranger's photo.
 */
export async function wikiPerson(name: string, sport: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const clean = name.replace(/[^\p{L}\p{N} .'-]/gu, ' ').trim()
  const surname = clean.split(/\s+/).pop()?.replace(/\./g, '').toLowerCase()
  if (!surname || surname.length < 2) return null
  const term = `${clean} ${PERSON_CONTEXT[sport] ?? ''}`.trim()
  const q = await get(`${WIKI}?action=query&format=json&generator=search&gsrlimit=4&gsrsearch=${encodeURIComponent(term)}&prop=pageimages&piprop=thumbnail&pithumbsize=200`, fetchFn)
  const pages = (Object.values(q?.query?.pages ?? {}) as J[]).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const hit = pages.find((p) => typeof p.title === 'string' && !/disambiguation|list of/i.test(p.title) && fold(p.title).includes(fold(surname)) && p.thumbnail?.source)
  return hit ? String(hit.thumbnail.source) : null
}

/** Wikipedia article titles for TV channels and streamers as ESPN names them. */
export const CHANNEL_TITLES: Record<string, string> = {
  ESPN: 'ESPN', ESPN2: 'ESPN2', ESPNU: 'ESPNU', 'ESPN+': 'ESPN+', ESPNEWS: 'ESPNews', SECN: 'SEC Network', 'SEC Network': 'SEC Network', ACCN: 'ACC Network', 'ACC Network': 'ACC Network',
  ABC: 'American Broadcasting Company', CBS: 'CBS', NBC: 'NBC', FOX: 'Fox Broadcasting Company', FS1: 'Fox Sports 1', FS2: 'Fox Sports 2', 'Big Ten Network': 'Big Ten Network', BTN: 'Big Ten Network',
  TNT: 'TNT (American TV network)', TBS: 'TBS (American TV channel)', truTV: 'TruTV', 'Prime Video': 'Amazon Prime Video', Peacock: 'Peacock (streaming service)', Netflix: 'Netflix',
  'NFL Network': 'NFL Network', 'NFL+': 'NFL+', 'NBA TV': 'NBA TV', 'NHL Network': 'NHL Network', 'MLB Network': 'MLB Network', 'MLB.TV': 'MLB.tv', 'Apple TV': 'Apple TV+', 'Apple TV+': 'Apple TV+', 'MLS Season Pass': 'MLS Season Pass',
  'USA Net': 'USA Network', USA: 'USA Network', 'USA Network': 'USA Network', CW: 'The CW', 'The CW': 'The CW', Max: 'Max (streaming service)', 'CBS Sports Network': 'CBS Sports Network', CBSSN: 'CBS Sports Network',
  'Paramount+': 'Paramount+', ION: 'Ion Television', 'Fox One': 'Fox One', DAZN: 'DAZN', 'UFC Fight Pass': 'UFC Fight Pass', 'Fight Pass': 'UFC Fight Pass', 'F1 TV': 'F1 TV', 'NBA League Pass': 'NBA League Pass'
}

/** One entry per channel from ESPN's `broadcasts` / `geoBroadcasts` blocks, national first. */
export function channelsOf(comp: J | undefined): string[] {
  const out: string[] = []
  const add = (n: unknown) => { const s = typeof n === 'string' ? n.trim() : ''; if (s && !out.includes(s)) out.push(s) }
  for (const b of (comp?.broadcasts ?? []) as J[]) for (const n of (b.names ?? []) as unknown[]) add(n)
  const geo = ((comp?.geoBroadcasts ?? []) as J[]).sort((a, b) => Number(b.market?.type === 'National') - Number(a.market?.type === 'National'))
  for (const g of geo) add(g.media?.shortName)
  return out.slice(0, 4)
}

/** The betting line as ESPN shows it ("KC -3.5 · O/U 47.5"), or null. */
export function oddsOf(comp: J | undefined): string | null {
  const o: J | undefined = comp?.odds?.[0]
  if (!o) return null
  const parts = [typeof o.details === 'string' ? o.details : null, o.overUnder != null ? `O/U ${o.overUnder}` : null].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** Official sites, for the site's own icon when Wikipedia has no free logo. */
export const BRAND_DOMAINS: Record<string, string> = {
  ESPN: 'espn.com', ESPN2: 'espn.com', ESPNU: 'espn.com', 'ESPN+': 'plus.espn.com', ESPNEWS: 'espn.com', 'SEC Network': 'secsports.com', SECN: 'secsports.com', 'ACC Network': 'theacc.com', ACCN: 'theacc.com',
  ABC: 'abc.com', CBS: 'cbs.com', NBC: 'nbc.com', FOX: 'fox.com', FS1: 'foxsports.com', FS2: 'foxsports.com', 'Big Ten Network': 'btn.com', BTN: 'btn.com', TNT: 'tntdrama.com', TBS: 'tbs.com', truTV: 'trutv.com',
  'Prime Video': 'primevideo.com', Peacock: 'peacocktv.com', Netflix: 'netflix.com', 'NFL Network': 'nfl.com', 'NFL+': 'nfl.com', 'NBA TV': 'nba.com', 'NHL Network': 'nhl.com', 'MLB Network': 'mlb.com', 'MLB.TV': 'mlb.com',
  'Apple TV': 'tv.apple.com', 'Apple TV+': 'tv.apple.com', 'MLS Season Pass': 'mlssoccer.com', 'USA Net': 'usanetwork.com', USA: 'usanetwork.com', 'USA Network': 'usanetwork.com', CW: 'cwtv.com', 'The CW': 'cwtv.com',
  Max: 'max.com', 'HBO Max': 'hbomax.com', 'CBS Sports Network': 'cbssports.com', CBSSN: 'cbssports.com', 'Paramount+': 'paramountplus.com', ION: 'iontelevision.com', 'Fox One': 'fox.com', DAZN: 'dazn.com',
  'UFC Fight Pass': 'ufcfightpass.com', 'Fight Pass': 'ufcfightpass.com', 'F1 TV': 'formula1.com', 'NBA League Pass': 'nba.com',
  wwe: 'wwe.com', slap: 'powerslap.com', boxing: 'wbcboxing.com', ufc: 'ufc.com', nascar: 'nascar.com', f1: 'formula1.com', indycar: 'indycar.com'
}

/** The official site's own icon (via Google's public favicon service). */
export const siteIcon = (domain: string, size = 64) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`
