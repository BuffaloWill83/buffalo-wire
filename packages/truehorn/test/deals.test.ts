import { describe, expect, it } from 'vitest'
import { betterOptions, guessGroup, judgeDeal, parseProductPage, shoppingEvent, type PricePoint } from '../src/deals'

const D = 86400_000
const NOW = Date.UTC(2026, 11, 16, 12)
/** One price per day for `days` days, ending today. */
const series = (days: number, f: (daysAgo: number) => [number, number | null]): PricePoint[] => {
  const out: PricePoint[] = []
  for (let d = days; d >= 0; d--) {
    const [price, listPrice] = f(d)
    out.push({ at: NOW - d * D, price, listPrice })
  }
  return out
}

describe('parseProductPage', () => {
  it('reads JSON-LD price, list price, rating, brand and specs', () => {
    const html = `<html><head><script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Product', name: 'Test TV 65', image: 'https://x/img.jpg',
      brand: { '@type': 'Brand', name: 'Acme' },
      aggregateRating: { ratingValue: 9, bestRating: 10, reviewCount: 120 },
      additionalProperty: [{ name: 'Refresh rate', value: '120 Hz' }],
      offers: { '@type': 'Offer', price: '299.99', priceCurrency: 'USD', availability: 'https://schema.org/InStock',
        priceSpecification: [{ '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/ListPrice', price: 449.99 }] }
    })}</script></head></html>`
    const r = parseProductPage(html, 'https://www.bestbuy.com/site/x')
    expect(r.price).toBe(299.99)
    expect(r.listPrice).toBe(449.99)
    expect(r.title).toBe('Test TV 65')
    expect(r.brand).toBe('Acme')
    expect(r.rating).toBe(4.5)
    expect(r.reviews).toBe(120)
    expect(r.specs['Refresh rate']).toBe('120 Hz')
    expect(r.inStock).toBe(true)
  })
  it('falls back to meta tags', () => {
    const r = parseProductPage('<meta property="product:price:amount" content="19.50"><meta property="og:title" content="Mug">', 'https://shop.example.com/mug')
    expect(r.price).toBe(19.5)
    expect(r.title).toBe('Mug')
  })
})

describe('judgeDeal', () => {
  it('needs two weeks of history first', () => {
    expect(judgeDeal(series(5, () => [100, null]), { now: NOW }).kind).toBe('learning')
  })
  it('spots a real low', () => {
    const v = judgeDeal(series(90, (d) => [d === 0 ? 80 : 100, null]), { now: NOW })
    expect(v.kind).toBe('real-low')
  })
  it('spots an always-on-sale store', () => {
    const v = judgeDeal(series(60, () => [29.99, 59.99]), { now: NOW, listPrice: 59.99 })
    expect(v.kind).toBe('always-sale')
  })
  it('spots a price raised before a sale', () => {
    const v = judgeDeal(series(90, (d) => [d < 3 ? 99 : d < 32 ? 129 : 99, d < 3 ? 149 : null]), { now: NOW, listPrice: 149 })
    expect(v.kind).toBe('raised-first')
  })
  it('flags a target price', () => {
    expect(judgeDeal(series(30, () => [50, null]), { now: NOW, target: 55 }).targetHit).toBe(true)
  })
})

describe('compare helpers', () => {
  it('guesses a product type', () => {
    expect(guessGroup('Acme 65" 4K OLED TV')).toBe('TVs')
    expect(guessGroup('Ninja 6-qt Air Fryer')).toBe('Air fryers')
    expect(guessGroup('Mystery gadget')).toBe('')
  })
  it('suggests a better-rated item at a similar price and ignores thin ratings', () => {
    const t = { id: 'a', title: 'A', price: 300, rating: 4.1, reviews: 300, kind: 'normal' as const }
    const better = betterOptions(t, [
      t,
      { id: 'b', title: 'B', price: 320, rating: 4.7, reviews: 900, kind: 'normal' },
      { id: 'c', title: 'C', price: 310, rating: 5, reviews: 3, kind: 'normal' },
      { id: 'd', title: 'D', price: 600, rating: 4.9, reviews: 900, kind: 'normal' }
    ])
    expect(better.map((b) => b.id)).toEqual(['b'])
  })
  it('suggests a cheaper item with a similar rating', () => {
    const t = { id: 'a', title: 'A', price: 300, rating: 4.5, reviews: 300, kind: 'normal' as const }
    expect(betterOptions(t, [{ id: 'b', title: 'B', price: 250, rating: 4.5, reviews: 500, kind: 'real-low' }])[0].reasons.join(' ')).toContain('$50 less')
  })
})

describe('shoppingEvent', () => {
  it('knows Black Friday week', () => {
    expect(shoppingEvent(new Date(2026, 10, 27))).toBe('Black Friday and Cyber Monday')
    expect(shoppingEvent(new Date(2026, 11, 16))).toBeNull()
  })
})

import { newsRegion } from '../src/region'
describe('newsRegion', () => {
  it('splits US and world news', () => {
    expect(newsRegion('Senate passes Indiana farm bill', 'United States')).toBe('us')
    expect(newsRegion('Ukraine and Russia hold talks in Geneva', '')).toBe('world')
    expect(newsRegion('Election results in France', 'United States')).toBe('world')
    expect(newsRegion('New GPU benchmarks released', 'Technology')).toBeNull()
    expect(newsRegion('Storm hits Texas coast', 'World')).toBe('us')
  })
})

import { contextLines } from '../src/context'
describe('Why it matters skips reporter bios', () => {
  it('drops an award-winning correspondent line', () => {
    const a = { id: 'a', sourceId: 's', url: 'u', title: 't', text: 'Jonah Kaplan is an award-winning correspondent who has built a strong reputation for balanced reporting affecting the communities.', publishedAt: 0, fetchedAt: 0, opinion: { isOpinion: false, score: 0, reasons: [] } } as never
    expect(contextLines([a], []).whyItMatters).toBeUndefined()
  })
})

import { isFightSpoiler, isFightStory, parseFightCard } from '../src/fights'
describe('fight sports spoilers', () => {
  it('spots results but not previews', () => {
    expect(isFightSpoiler('Novak knocks out Kade to win UFC heavyweight title')).toBe(true)
    expect(isFightSpoiler('WWE Raw results: new champion crowned')).toBe(true)
    expect(isFightSpoiler('UFC 330 main card set: Kade vs. Novak on Saturday')).toBe(false)
    expect(isFightSpoiler('Lakers beat Celtics 110-102')).toBe(false)
    expect(isFightStory('Boxing: undercard announced')).toBe(true)
  })
  it('parses a card and keeps winners only for finished bouts', () => {
    const ev = parseFightCard({ events: [{ id: '1', name: 'UFC Test', date: '2026-12-20T03:00Z', status: { type: { state: 'pre' } }, competitions: [
      { competitors: [{ athlete: { displayName: 'A One' } }, { athlete: { displayName: 'B Two' }, winner: true }], status: { type: { completed: false } } }
    ] }] }, 'ufc')
    expect(ev[0].bouts[0]).toMatchObject({ red: 'A One', blue: 'B Two', winner: null })
  })
})

import { fetchFightCard } from '../src/fights'
describe('fetchFightCard', () => {
  it('asks for a date range and merges with the plain scoreboard', async () => {
    const urls: string[] = []
    const ev = (id: string) => ({ events: [{ id, name: 'UFC ' + id, date: '2026-12-20T03:00Z', competitions: [] }] })
    const f = (async (u: string) => (urls.push(u), { ok: true, json: async () => ev(u.includes('dates=') ? 'a' : 'b') })) as unknown as typeof fetch
    const out = await fetchFightCard({ id: 'ufc', name: 'UFC', path: 'mma/ufc' }, f, Date.UTC(2026, 11, 16))
    expect(urls[0]).toContain('dates=20261202-20270316')
    expect(out.map((e) => e.id).sort()).toEqual(['a', 'b'])
  })
})

import { parseRaceBoard } from '../src/racing'
describe('parseRaceBoard', () => {
  it('reads the race session finishing order and nothing before the race', () => {
    const ev = parseRaceBoard({ events: [
      { id: 'r1', name: 'Test 500', date: '2026-02-15T19:00Z', competitions: [
        { type: { abbreviation: 'Qual' }, status: { type: { state: 'post' } }, competitors: [{ order: 1, athlete: { displayName: 'Pole Guy' } }] },
        { type: { abbreviation: 'Race' }, status: { type: { state: 'post' } }, competitors: [{ order: 2, athlete: { displayName: 'B' } }, { order: 1, athlete: { displayName: 'A' }, vehicle: { number: '24' } }] }
      ] },
      { id: 'r2', name: 'Next 400', date: '2026-03-01T19:00Z', competitions: [{ type: { abbreviation: 'Race' }, status: { type: { state: 'pre' } }, competitors: [{ order: 1, athlete: { displayName: 'X' } }] }] }
    ] }, 'nascar')
    expect(ev[0].results.map((r) => r.name)).toEqual(['A', 'B'])
    expect(ev[0].results[0].car).toBe('24')
    expect(ev[1].results).toEqual([])
  })
})

describe('stores that keep the price in their own markup', () => {
  it('reads the Amazon buy box, not the prices of other items on the page', () => {
    const r = parseProductPage(`<title>Amazon.com: Fryer</title><div><span class="a-price"><span class="a-offscreen">$239.95</span></span></div>
      <span id="productTitle"> Test Fryer </span><i id="acrPopover" title="4.7 out of 5 stars"></i><span id="acrCustomerReviewText">(59,603)</span>
      <input type="hidden" id="twister-plus-price-data-price" value="89.99"><span class="basisPrice">List Price: <span class="a-price"><span class="a-offscreen">$119.99</span></span></span>
      <div id="availability"><span> In Stock </span></div>`, 'https://www.amazon.com/dp/B0')
    expect(r).toMatchObject({ title: 'Test Fryer', price: 89.99, listPrice: 119.99, rating: 4.7, reviews: 59603, inStock: true })
  })
  it('reads the Walmart product, not a recommended one', () => {
    const product = { name: 'Test Fryer', brand: 'Acme', availabilityStatus: 'IN_STOCK', priceInfo: { currentPrice: { price: 85.66 }, wasPrice: { price: 99.99 } } }
    const r = parseProductPage(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ ads: { currentPrice: { price: 139.95 } }, props: { pageProps: { initialData: { data: { product } } } } })}</script>`, 'https://www.walmart.com/ip/1')
    expect(r).toMatchObject({ title: 'Test Fryer', price: 85.66, listPrice: 99.99, inStock: true })
  })
  it('takes the version the link names from a product group', () => {
    const v = (sku: string, price: number) => ({ '@type': 'Product', sku, name: 'P ' + sku, offers: { '@type': 'Offer', price, priceCurrency: 'USD', url: 'https://s.example/p?id=' + sku } })
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'ProductGroup', name: 'Printer', hasVariant: [v('a', 219), v('b', 199)] })}</script>`
    expect(parseProductPage(html, 'https://s.example/p').price).toBe(219)
    expect(parseProductPage(html, 'https://s.example/p?id=b').price).toBe(199)
  })
})

describe('store pages seen in the wild', () => {
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`
  const product = (name: string, price: number) => ({ '@type': 'Product', name, offers: { '@type': 'Offer', price, priceCurrency: 'USD' } })
  it("trusts a Shopify store's own price tag over the theme's product data", () => {
    const html = `<html><head><meta property="og:price:amount" content="465.00"><link href="https://us.elegoo.com/cdn/shop/files/x.css">${ld(product('Saturn 3', 460))}</head><body></body></html>`
    expect(parseProductPage(html, 'https://us.elegoo.com/products/saturn-3').price).toBe(465)
    expect(parseProductPage(html, 'https://us.elegoo.com/products/saturn-3?variant=1').price).toBe(460)
  })
  it('gives no price for a page that lists many products', () => {
    const html = `<html><head><title>Holiday sale</title>${[1, 2, 3, 4, 5].map((i) => ld(product('Thing ' + i, i))).join('')}</head><body></body></html>`
    expect(parseProductPage(html, 'https://www.prusa3d.com/p/holiday-sale/').price).toBeNull()
  })
})
