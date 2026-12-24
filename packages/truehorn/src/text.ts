// Plain-text helpers: normalization, tokens, stopwords, a light stemmer, sentence splitting.

export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves said says say told tell new news one two also last first year years week weeks day days time according may might must us mr mrs ms dr like get got make made many much via per percent including include includes around still even back well`.split(
    /\s+/
  )
)

export function normalizeWhitespace(s: string): string {
  return s
    .replace(/ /g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

export function stripHtml(html: string): string {
  return normalizeWhitespace(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#039;|&rsquo;|&lsquo;/g, "'")
      .replace(/&ldquo;|&rdquo;/g, '"')
      .replace(/&mdash;/g, '—')
      .replace(/&ndash;/g, '–')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  )
}

/** Very small suffix-stripping stemmer. Good enough for matching "killed"/"kills"/"killing". */
export function stem(w: string): string {
  if (w.length <= 4) return w
  if (w.endsWith('ies') && w.length > 5) return w.slice(0, -3) + 'y'
  if (w.endsWith('sses')) return w.slice(0, -2)
  if (/(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2)
  for (const suf of ['ations', 'ation', 'ings', 'ing', 'edly', 'ed', 'ly', 's']) {
    if (w.endsWith(suf) && !w.endsWith('ss') && w.length - suf.length >= 3) return w.slice(0, -suf.length)
  }
  return w
}

export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'\-]*[a-z]|[a-z]/g) ?? []).map((w) => w.replace(/'s$/, ''))
}

// Words news outlets use interchangeably for the same fact, mapped to one token.
const CANON: Record<string, string> = {
  die: 'death', died: 'death', dies: 'death', dead: 'death', death: 'death', deaths: 'death', kill: 'death', killed: 'death',
  killing: 'death', kills: 'death', fatalities: 'death', fatality: 'death', toll: 'death',
  injured: 'injur', injuries: 'injur', injury: 'injur', wounded: 'injur', hurt: 'injur',
  flooding: 'flood', floods: 'flood', flooded: 'flood',
  rose: 'rise', risen: 'rise', rising: 'rise', rises: 'rise', climbed: 'rise', increased: 'rise', jumped: 'rise',
  fell: 'fall', fallen: 'fall', falling: 'fall', dropped: 'fall', declined: 'fall', decreased: 'fall',
  cut: 'cut', cuts: 'cut', lowered: 'cut', lowers: 'cut', lower: 'cut', reduced: 'cut',
  residents: 'people', persons: 'people', individuals: 'people',
  jobs: 'job', workers: 'worker', employees: 'worker'
}

/** Lowercased, stopword-free, stemmed content tokens. */
export function contentTokens(text: string): string[] {
  return words(text)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map((w) => CANON[w] ?? stem(w))
}

const ABBREV = new Set(
  'mr mrs ms dr prof sr jr st gen col lt sgt capt gov govs sen sens rep reps rev inc ltd corp co jan feb mar apr jun jul aug sep sept oct nov dec no vs etc u.s u.k e.g i.e a.m p.m'.split(' ')
)

/** Split text into sentences, respecting common abbreviations, initials and decimals. */
export function splitSentences(text: string): string[] {
  const out: string[] = []
  for (const para of normalizeWhitespace(text).split('\n')) {
    let start = 0
    const re = /([.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/g
    let m: RegExpExecArray | null
    while ((m = re.exec(para))) {
      const end = m.index + m[1].length
      const before = para.slice(start, m.index + 1)
      const lastWord = (before.match(/([A-Za-z.]+)\.$/)?.[1] ?? '').toLowerCase()
      if (lastWord && (ABBREV.has(lastWord) || /^[a-z]$/.test(lastWord) || /^([a-z]\.)+[a-z]?$/.test(lastWord))) continue
      out.push(para.slice(start, end).trim())
      start = m.index + m[0].length
    }
    const tail = para.slice(start).trim()
    if (tail) out.push(tail)
  }
  return out.filter((s) => s.length > 1)
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** Stable short hash (FNV-1a 32-bit) as hex. */
export function hash32(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url)
    u.hash = ''
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ocid|cmpid|smid|at_|ito|xtor)/i.test(k)) u.searchParams.delete(k)
    }
    return u.toString()
  } catch {
    return url
  }
}

/** Lines that are about the page, not the story: read times, syndication credits, photo captions, embedded posts, author bios. */
const PAGE_LINES =
  /^\W*\d+\s*min(ute)?s?\s+read\W*$|\b(first appeared on|appeared first on|originally (appeared|published) (on|in|by))\b|^\W*(read more|related|watch|listen|see also|more from|check out|explore all|sign up|subscribe)\b.{0,160}$|\b[A-Z][a-z]{2}, [A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d\d|\|\s*(Photo|Source|Credit):|\b(?:Imagn Images|IMAGN IMAGES)\b|\b(Getty Images|AP Photo|via Getty|Photo by|Photo credit|Image credit)\b|;\s*[A-Z][\w. ]+,\s*[A-Z][\w. ]+,\s*USA;|\(@\w+\)\s+[A-Z][a-z]+ \d{1,2}, \d{4}|\b(?:is|(?:currently )?works as) an? (?:[\w-]+ ){0,4}(writer|reporter|editor|correspondent|contributor|columnist)\b.{0,30}\b(at|for|with|covering|based)\b/

/** Drop page furniture and a repeated headline so summaries and facts come from the reporting itself. */
export function cleanBody(text: string, title = ''): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const t = norm(title)
  const out: string[] = []
  for (const line of text.split('\n')) {
    let l = line.trim().replace(/^NEW\s?You can now listen to Fox News articles!\s*/i, '')
    // All-caps lines are links to other stories ("CLICK HERE FOR MORE COVERAGE").
    if (l.split(/\s+/).length >= 5 && l === l.toUpperCase() && /[A-Z]{3}/.test(l)) continue
    if (title && l.length > title.length && l.startsWith(title)) l = l.slice(title.length).replace(/^[\s:.\-–—|]+/, '')
    if (!l || (t && norm(l) === t)) continue
    if (!PAGE_LINES.test(l)) {
      out.push(l)
      continue
    }
    // Feeds often put a whole article on one line; only the offending sentences go.
    const kept = splitSentences(l).filter((s) => !PAGE_LINES.test(s))
    if (kept.length) out.push(kept.join(' '))
  }
  return out.join('\n')
}
