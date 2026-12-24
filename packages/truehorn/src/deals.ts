// Deal Watch: read a product page's own price, keep a history, and judge a "sale" against that
// history instead of the store's claim. Free: reads the page the store already publishes.

import { parseHTML } from 'linkedom'

export interface PriceRead {
  title: string
  price: number | null
  currency: string
  /** The store's "was" or list price, when the page states one. */
  listPrice: number | null
  image: string | null
  inStock: boolean | null
  store: string
  brand: string | null
  /** Average star rating (0-5) and number of reviews, when the page states them. */
  rating: number | null
  reviews: number | null
  /** Product details the page lists (screen size, refresh rate, capacity...). */
  specs: Record<string, string>
}

export interface PricePoint { at: number; price: number; /** The store's claimed "was" price at that check. */ listPrice?: number | null }

export type DealKind = 'real-low' | 'good' | 'normal' | 'fake-sale' | 'always-sale' | 'raised-first' | 'learning' | 'no-price'

export interface DealVerdict {
  kind: DealKind
  /** One plain sentence explaining the verdict. */
  reason: string
  typical: number | null
  low90: number | null
  low90At: number | null
  high90: number | null
  /** Percent below the usual price (positive = cheaper). */
  belowTypical: number | null
  historyDays: number
  targetHit: boolean
}

const DAY = 86400_000

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.]/g, ''))
    return v.trim() && Number.isFinite(n) && n > 0 ? n : null
  }
  return null
}

export function storeName(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '')
    const known: Record<string, string> = { 'amazon.com': 'Amazon', 'bestbuy.com': 'Best Buy', 'walmart.com': 'Walmart', 'target.com': 'Target', 'newegg.com': 'Newegg', 'microcenter.com': 'Micro Center', 'bhphotovideo.com': 'B&H', 'homedepot.com': 'Home Depot', 'lowes.com': "Lowe's", 'costco.com': 'Costco', 'adorama.com': 'Adorama', 'gamestop.com': 'GameStop', 'kohls.com': "Kohl's", 'menards.com': 'Menards' }
    return known[h] ?? h
  } catch {
    return 'Store'
  }
}

function products(node: unknown, url: string, out: J[] = []): J[] {
  if (Array.isArray(node)) node.forEach((n) => products(n, url, out))
  else if (node && typeof node === 'object') {
    const n = node as J
    const t = n['@type']
    if (t === 'Product' || (Array.isArray(t) && t.includes('Product'))) out.push(n)
    // One page, several versions (size, color, bundle): the one the link names, else the first the store lists.
    else if (t === 'ProductGroup' && Array.isArray(n.hasVariant) && n.hasVariant.length) {
      const picked = new URL(url).searchParams
      const id = picked.get('variant') ?? picked.get('id') ?? picked.get('sku')
      const v: J = (id && n.hasVariant.find((x: J) => x?.sku === id || String(x?.offers?.url ?? x?.offers?.[0]?.url ?? '').includes(id))) || n.hasVariant[0]
      out.push({ ...v, name: n.name ?? v.name, brand: v.brand ?? n.brand, aggregateRating: v.aggregateRating ?? n.aggregateRating })
    }
    if (n['@graph']) products(n['@graph'], url, out)
  }
  return out
}

type Partly = Partial<Omit<PriceRead, 'store' | 'specs' | 'currency'>>

/** Amazon publishes no product data, but its buy box carries the price of a new one. */
function readAmazon(document: Document): Partly {
  const text = (sel: string) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() || null
  const price = num(document.querySelector('#twister-plus-price-data-price')?.getAttribute('value')) ?? num(text('#corePriceDisplay_desktop_feature_div .priceToPay .a-offscreen')) ?? num(text('#corePrice_feature_div .a-offscreen'))
  const basis = document.querySelector('.basisPrice')
  const stars = document.querySelector('#acrPopover')?.getAttribute('title')?.match(/^([\d.]+) out of 5/)
  const avail = text('#availability')
  return {
    title: text('#productTitle') ?? undefined,
    price,
    listPrice: /list price|was|typical/i.test(basis?.textContent ?? '') ? num(basis?.querySelector('.a-offscreen')?.textContent) : null,
    image: document.querySelector('#landingImage')?.getAttribute('src') ?? null,
    inStock: avail ? /in stock|left in stock|usually ships/i.test(avail) && !/unavailable/i.test(avail) : null,
    rating: stars ? Number(stars[1]) : null,
    reviews: num(text('#acrCustomerReviewText'))
  }
}

/** Walmart keeps the product in the page's own data. Other prices on the page belong to other items. */
function readWalmart(document: Document): Partly {
  let p: J | undefined
  try { p = JSON.parse(document.querySelector('#__NEXT_DATA__')?.textContent ?? '')?.props?.pageProps?.initialData?.data?.product } catch { /* layout changed */ }
  if (!p) return {}
  return {
    title: typeof p.name === 'string' ? p.name : undefined,
    price: num(p.priceInfo?.currentPrice?.price),
    listPrice: num(p.priceInfo?.wasPrice?.price),
    image: p.imageInfo?.thumbnailUrl ?? null,
    inStock: typeof p.availabilityStatus === 'string' ? p.availabilityStatus === 'IN_STOCK' : null,
    brand: typeof p.brand === 'string' ? p.brand : null,
    rating: num(p.averageRating),
    reviews: num(p.numberOfReviews)
  }
}

/** Read the price the page itself publishes: schema.org Product data first, then price meta tags. */
export function parseProductPage(html: string, url: string): PriceRead {
  const { document } = parseHTML(html) as unknown as { document: Document }
  const meta = (...names: string[]) => {
    for (const n of names) {
      const el = document.querySelector(`meta[property="${n}"], meta[name="${n}"], meta[itemprop="${n}"]`)
      const c = el?.getAttribute('content')
      if (c) return c
    }
    return null
  }
  let price: number | null = null
  let currency = ''
  let listPrice: number | null = null
  let inStock: boolean | null = null
  let title = ''
  let image: string | null = null
  let brand: string | null = null
  let rating: number | null = null
  let reviews: number | null = null
  const specs: Record<string, string> = {}
  const names = new Set<string>()
  let offersSeen = 0
  for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
    let data: unknown
    try { data = JSON.parse(s.textContent ?? '') } catch { continue }
    for (const p of products(data, url)) {
      title ||= String(p.name ?? '')
      if (p.name) names.add(String(p.name))
      brand ||= typeof p.brand === 'string' ? p.brand : p.brand?.name ? String(p.brand.name) : null
      const ar = p.aggregateRating
      if (ar && rating == null) {
        const best = num(ar.bestRating) ?? 5
        const r = num(ar.ratingValue)
        if (r != null && best > 0) rating = Math.round((r / best) * 5 * 10) / 10
        reviews = num(ar.reviewCount) ?? num(ar.ratingCount)
      }
      const props: J[] = Array.isArray(p.additionalProperty) ? p.additionalProperty : p.additionalProperty ? [p.additionalProperty] : []
      for (const ap of props) if (ap?.name && ap.value != null && Object.keys(specs).length < 30) specs[String(ap.name).slice(0, 60)] = String(ap.value).slice(0, 80)
      for (const k of ['model', 'color', 'size', 'material', 'weight']) if (typeof p[k] === 'string' && p[k] && !specs[k]) specs[k[0].toUpperCase() + k.slice(1)] = p[k].slice(0, 80)
      const img = Array.isArray(p.image) ? p.image[0] : p.image
      image ||= typeof img === 'string' ? img : img?.url ?? null
      const offers: J[] = Array.isArray(p.offers) ? p.offers : p.offers ? [p.offers] : []
      for (const o of offers) {
        const list: J[] = Array.isArray(o.offers) ? o.offers : [o]
        for (const x of list) {
          const v = num(x.price) ?? num(x.lowPrice) ?? num(x.priceSpecification?.price)
          if (v != null) offersSeen++
          if (v != null && (price == null || v < price)) {
            price = v
            currency = String(x.priceCurrency ?? x.priceSpecification?.priceCurrency ?? currency)
          }
          const specs: J[] = Array.isArray(x.priceSpecification) ? x.priceSpecification : x.priceSpecification ? [x.priceSpecification] : []
          for (const sp of specs) {
            const lp = num(sp.price)
            if (lp && /ListPrice|StrikethroughPrice|MSRP/i.test(String(sp.priceType ?? ''))) listPrice = Math.max(listPrice ?? 0, lp)
          }
          if (typeof x.availability === 'string') inStock = /InStock|LimitedAvailability|OnlineOnly/i.test(x.availability)
        }
      }
    }
  }
  // A sale or category page lists many products; the cheapest of them is not "the" price.
  if (names.size > 3) return { title: document.querySelector('title')?.textContent?.trim().slice(0, 200) ?? '', price: null, currency: 'USD', listPrice: null, image: null, inStock: null, store: storeName(url), brand: null, rating: null, reviews: null, specs: {} }
  // On Shopify stores the price tag comes from the store itself, while the product data is written by the
  // theme and can lag behind it (Elegoo's said $460 for a $465 printer).
  if (offersSeen === 1 && /cdn\.shopify\.com|\/cdn\/shop\//.test(html) && !/[?&]variant=/.test(url)) price = num(meta('og:price:amount')) ?? price
  if (price == null) {
    const store = storeName(url)
    const own: Partly = store === 'Amazon' ? readAmazon(document) : store === 'Walmart' ? readWalmart(document) : {}
    price = own.price ?? null
    listPrice = own.listPrice ?? listPrice
    title = own.title ?? title
    image = own.image ?? image
    inStock = own.inStock ?? inStock
    brand = own.brand ?? brand
    rating = own.rating ?? rating
    reviews = own.reviews ?? reviews
  }
  if (price == null) {
    price = num(meta('product:price:amount', 'og:price:amount', 'price'))
    currency ||= meta('product:price:currency', 'og:price:currency', 'priceCurrency') ?? ''
  }
  if (price == null) {
    const el = document.querySelector('[itemprop="price"]')
    price = num(el?.getAttribute('content') ?? el?.textContent ?? null)
  }
  title ||= meta('og:title', 'twitter:title') ?? document.querySelector('title')?.textContent?.trim() ?? ''
  image ||= meta('og:image', 'twitter:image')
  if (listPrice != null && price != null && listPrice <= price) listPrice = null
  return { title: title.trim().slice(0, 200), price, currency: currency || 'USD', listPrice, image, inStock, store: storeName(url), brand, rating, reviews, specs }
}

/** The store refuses automated checks. Trying harder would be rude and pointless; the price has to be typed in. */
export class StoreBlocked extends Error {
  constructor(store: string) {
    super(`${store} turns away automated price checks. Type its price in here.`)
    this.name = 'StoreBlocked'
  }
}

const ROBOT_CHECK = /<title>[^<]*(access denied|robot or human|are you a human|just a moment|attention required|pardon our interruption|security check|captcha)[^<]*<\/title>/i

export async function readProduct(url: string, userAgent: string, fetchFn: typeof fetch = fetch): Promise<PriceRead> {
  const store = storeName(url)
  let html = ''
  try {
    const r = await fetchFn(url, {
      headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000)
    })
    if ([401, 403, 429, 503].includes(r.status)) throw new StoreBlocked(store)
    if (r.status === 404 || r.status === 410) throw new Error(`${store} says this page no longer exists.`)
    if (!r.ok) throw new Error(`${store} answered with an error (HTTP ${r.status}).`)
    html = await r.text()
  } catch (e) {
    // Best Buy, for one, never refuses: it just leaves the request hanging.
    if ((e as Error).name === 'TimeoutError') throw new StoreBlocked(store)
    if (e instanceof TypeError) throw new Error(`Couldn't reach ${store}. Check the link and your connection.`)
    throw e
  }
  const read = parseProductPage(html, url)
  if (read.price == null && ROBOT_CHECK.test(html)) throw new StoreBlocked(store)
  return read
}

/** A name for an item whose page can't be read: ".../sony-wh-1000xm5-headphones/6505727.p" is "Sony wh 1000xm5 headphones". */
export function titleFromUrl(url: string): string | null {
  const parts = decodeURIComponent(new URL(url).pathname).split('/').map((x) => x.replace(/\.\w+$/, ''))
  const best = parts.filter((x) => (x.match(/[-_][a-z0-9]/gi) ?? []).length >= 2 && /[a-z]{3}/i.test(x)).sort((a, b) => b.length - a.length)[0]
  if (!best) return null
  const t = best.replace(/[-_+]+/g, ' ').trim()
  return t[0].toUpperCase() + t.slice(1, 90)
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Daily prices (the lowest of each day), weighted by time, so a price that held for weeks counts
 * more than one that lasted an hour.
 */
function dailyPrices(points: PricePoint[], from: number, to: number): number[] {
  const out: number[] = []
  const sorted = [...points].sort((a, b) => a.at - b.at)
  let last: number | null = null
  let i = 0
  for (let d = Math.floor(from / DAY) * DAY; d < to; d += DAY) {
    let dayMin: number | null = null
    while (i < sorted.length && sorted[i].at < d + DAY) {
      last = sorted[i].price
      dayMin = dayMin == null ? last : Math.min(dayMin, last)
      i++
    }
    const v = dayMin ?? last
    if (v != null) out.push(v)
  }
  return out
}

const money = (n: number) => '$' + (n >= 100 || Number.isInteger(n) ? Math.round(n).toLocaleString('en-US') : n.toFixed(2))

/** Judge the current price against this item's own history. Never against the store's claim alone. */
export function judgeDeal(points: PricePoint[], opts: { now?: number; listPrice?: number | null; target?: number | null } = {}): DealVerdict {
  const now = opts.now ?? Date.now()
  const sorted = [...points].sort((a, b) => a.at - b.at)
  const cur = sorted.at(-1)?.price ?? null
  const base: DealVerdict = { kind: 'no-price', reason: 'No price read yet.', typical: null, low90: null, low90At: null, high90: null, belowTypical: null, historyDays: 0, targetHit: false }
  if (cur == null) return base
  const historyDays = Math.round((now - sorted[0].at) / DAY)
  const targetHit = opts.target != null && cur <= opts.target
  // History before the last two days is the yardstick, so today's price is not compared with itself.
  const before = sorted.filter((p) => p.at >= now - 90 * DAY && p.at < now - 2 * DAY)
  const daily = dailyPrices(before, now - 90 * DAY, now - 2 * DAY)
  const typical = median(daily)
  const lowPoint = before.reduce<PricePoint | null>((m, p) => (!m || p.price < m.price ? p : m), null)
  const low90 = lowPoint?.price ?? null
  const high90 = before.length ? Math.max(...before.map((p) => p.price)) : null
  const belowTypical = typical ? Math.round((1 - cur / typical) * 100) : null
  const v = { ...base, typical, low90, low90At: lowPoint?.at ?? null, high90, belowTypical, historyDays, targetHit }
  if (historyDays < 14 || daily.length < 7 || typical == null) {
    return { ...v, kind: 'learning', reason: `Still learning this item's normal price: ${historyDays} ${historyDays === 1 ? 'day' : 'days'} of history so far. Verdicts start after two weeks.` }
  }
  // Raised before the "sale": the month before was clearly pricier than the two months before that.
  const recent = median(dailyPrices(sorted, now - 32 * DAY, now - 2 * DAY))
  const older = median(dailyPrices(sorted, now - 90 * DAY, now - 32 * DAY))
  if (recent && older && recent > older * 1.08 && cur >= older * 0.97) {
    return { ...v, kind: 'raised-first', reason: `The price went up about ${Math.round((recent / older - 1) * 100)}% in the month before this, so today's ${money(cur)} is no better than its earlier usual of ${money(older)}.` }
  }
  if (low90 != null && cur <= low90 && cur <= typical * 0.95) {
    return { ...v, kind: 'real-low', reason: `Lowest price in the last 90 days, ${belowTypical}% below its usual ${money(typical)}.` }
  }
  if (cur <= typical * 0.95) {
    return { ...v, kind: 'good', reason: `${belowTypical}% below its usual ${money(typical)}, but it was ${money(low90!)} on ${new Date(lowPoint!.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` }
  }
  // "Always on sale": the store has claimed a markdown on most checks, so the sale price is simply the price.
  const claims = sorted.filter((p) => p.at >= now - 60 * DAY)
  const onSale = claims.filter((p) => p.listPrice && p.listPrice > p.price * 1.05).length
  if (claims.length >= 5 && onSale / claims.length >= 0.7) {
    return { ...v, kind: 'always-sale', reason: `This store has shown a "sale" on ${Math.round((onSale / claims.length) * 100)}% of checks over ${Math.min(historyDays, 60)} days. The "sale" price is really its normal price (about ${money(typical)}).` }
  }
  if (opts.listPrice && opts.listPrice > cur * 1.05) {
    return { ...v, kind: 'fake-sale', reason: `The store shows a "was" price of ${money(opts.listPrice)}, but this item has usually sold for about ${money(typical)}. Not a real deal.` }
  }
  return { ...v, kind: 'normal', reason: `About its usual price (${money(typical)}).${low90 != null && low90 < cur ? ` Lowest in 90 days was ${money(low90)}.` : ''}` }
}

/** Big US shopping events, computed for any year. Returns the event a date falls in, if any. */
export function shoppingEvent(date = new Date()): string | null {
  const y = date.getFullYear()
  const nth = (month: number, weekday: number, n: number) => {
    const d = new Date(y, month, 1)
    const shift = (weekday - d.getDay() + 7) % 7
    return new Date(y, month, 1 + shift + (n - 1) * 7)
  }
  const last = (month: number, weekday: number) => {
    const d = new Date(y, month + 1, 0)
    return new Date(y, month, d.getDate() - ((d.getDay() - weekday + 7) % 7))
  }
  const within = (start: Date, days: number) => date >= start && date < new Date(start.getTime() + days * DAY)
  const thanksgiving = nth(10, 4, 4)
  if (within(new Date(thanksgiving.getTime() - 7 * DAY), 12)) return 'Black Friday and Cyber Monday'
  if (date.getMonth() === 11 && date.getDate() >= 26) return 'After-Christmas sales'
  if (within(new Date(nth(1, 1, 3).getTime() - 3 * DAY), 4)) return "Presidents' Day sales"
  if (within(new Date(last(4, 1).getTime() - 3 * DAY), 4)) return 'Memorial Day sales'
  if (date.getMonth() === 6 && date.getDate() <= 5) return 'Fourth of July sales'
  if (within(new Date(nth(8, 1, 1).getTime() - 3 * DAY), 4)) return 'Labor Day sales'
  return null
}

const GROUPS: [RegExp, string][] = [
  [/\b(tv|television|oled|qled)\b/i, 'TVs'],
  [/\b(laptop|notebook|chromebook|macbook)\b/i, 'Laptops'],
  [/\bmonitor\b/i, 'Monitors'],
  [/\b(headphones?|earbuds?|headset)\b/i, 'Headphones'],
  [/\bair fryer\b/i, 'Air fryers'],
  [/\b(coffee|espresso)\b/i, 'Coffee makers'],
  [/\b(vacuum|robot vac)/i, 'Vacuums'],
  [/\b(3d printer|printer)\b/i, 'Printers'],
  [/\b(phone|iphone|pixel|galaxy s)\b/i, 'Phones'],
  [/\b(tablet|ipad)\b/i, 'Tablets'],
  [/\b(console|playstation|xbox|switch)\b/i, 'Game consoles'],
  [/\b(ssd|hard drive|nvme)\b/i, 'Storage'],
  [/\b(gpu|graphics card|geforce|radeon)\b/i, 'Graphics cards'],
  [/\b(raspberry pi|arduino)\b/i, 'Boards'],
  [/\b(hoodie|shirt|jeans|dress|jacket|shoes?|sneakers?)\b/i, 'Clothing']
]

/** A rough product type from the title, used to compare like items. Empty when unknown. */
export function guessGroup(title: string): string {
  return GROUPS.find(([re]) => re.test(title))?.[1] ?? ''
}

export interface DealCandidate {
  id: string
  title: string
  price: number | null
  rating: number | null
  reviews: number | null
  kind: DealKind
}
export interface BetterOption { id: string; title: string; price: number; reasons: string[]; score: number }

/**
 * Other watched items of the same type that look like a better buy than `target`:
 * cheaper at a similar rating, rated clearly higher for about the same money, or on a real deal now.
 * Ratings with fewer than 20 reviews are ignored.
 */
export function betterOptions(target: DealCandidate, others: DealCandidate[]): BetterOption[] {
  if (target.price == null) return []
  const tp = target.price
  const rated = (c: DealCandidate) => (c.rating != null && (c.reviews ?? 0) >= 20 ? c.rating : null)
  const tr = rated(target)
  const out: BetterOption[] = []
  for (const c of others) {
    if (c.id === target.id || c.price == null) continue
    const cr = rated(c)
    const reasons: string[] = []
    let score = 0
    const diff = c.price - tp
    const sameOrBetter = tr == null || cr == null || cr >= tr - 0.1
    if (diff <= -tp * 0.03 && sameOrBetter) {
      reasons.push(`${money(-diff)} less${cr != null && tr != null ? `, rated ${cr} vs ${tr}` : ''}`)
      score += -diff / tp
    }
    if (cr != null && tr != null && cr >= tr + 0.2 && diff <= tp * 0.15 && !(diff <= -tp * 0.03)) {
      reasons.push(`Rated ${cr} vs ${tr}${diff > 0 ? ` for ${money(diff)} more` : diff < 0 ? ` and ${money(-diff)} less` : ' for the same price'}`)
      score += (cr - tr) / 2
    }
    if (reasons.length && c.kind === 'real-low' && target.kind !== 'real-low') {
      reasons.push('At a real low right now')
      score += 0.1
    }
    if (reasons.length) out.push({ id: c.id, title: c.title, price: c.price, reasons, score })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3)
}
