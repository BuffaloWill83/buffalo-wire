import { describe, expect, it } from 'vitest'
import { buildStory, parseAlerts, parseForecast, resolveFeedInput } from 'truehorn'
import type { Article, Source } from 'truehorn'

describe('NWS weather parsing', () => {
  it('parses alerts and sorts by severity', () => {
    const alerts = parseAlerts({
      features: [
        { properties: { id: 'a', event: 'Wind Advisory', headline: 'Wind Advisory until 6 PM', severity: 'Moderate', effective: '2026-12-09T10:00:00-05:00', ends: '2026-12-09T18:00:00-05:00', areaDesc: 'Vigo' } },
        { properties: { id: 'b', event: 'Lake Effect Snow Warning', headline: 'Lake Effect Snow Warning', severity: 'Severe', instruction: 'Avoid travel.' } }
      ]
    })
    expect(alerts.map((a) => a.event)).toEqual(['Lake Effect Snow Warning', 'Wind Advisory'])
    expect(alerts[1].ends).toBe(Date.parse('2026-12-09T18:00:00-05:00'))
    expect(alerts[0].instruction).toBe('Avoid travel.')
  })
  it('rejects unexpected data', () => {
    expect(() => parseAlerts({})).toThrow()
    expect(() => parseForecast({}, {})).toThrow()
  })
  it('parses a forecast', () => {
    const f = parseForecast(
      { properties: { relativeLocation: { properties: { city: 'Terre Haute', state: 'IN' } } } },
      { properties: { periods: [{ name: 'Tonight', temperature: 24, temperatureUnit: 'F', shortForecast: 'Snow Showers', windSpeed: '15 mph', windDirection: 'W', isDaytime: false }] } }
    )
    expect(f.place).toBe('Terre Haute, IN')
    expect(f.periods[0]).toMatchObject({ name: 'Tonight', temperature: 24, short: 'Snow Showers', wind: '15 mph W' })
  })
})

describe('adding feeds from a link', () => {
  const never = async () => {
    throw new Error('no network expected')
  }
  it('handles subreddits as community sources', async () => {
    expect(await resolveFeedInput('r/LocalLLaMA', never)).toMatchObject({ feedUrl: 'https://www.reddit.com/r/LocalLLaMA/top/.rss?t=day', community: true })
    expect((await resolveFeedInput('https://www.reddit.com/r/Buffalo/', never)).name).toBe('r/Buffalo')
  })
  it('handles GitHub repos as release feeds', async () => {
    expect(await resolveFeedInput('github.com/ollama/ollama', never)).toMatchObject({ feedUrl: 'https://github.com/ollama/ollama/releases.atom', owner: 'ollama', community: false })
  })
  it('looks up YouTube handles', async () => {
    const html = '<meta property="og:title" content="Tech Channel"><script>{"channelId":"UCabcdefghijklmnopqrstuv"}</script>'
    const r = await resolveFeedInput('@techchannel', async () => html)
    expect(r).toMatchObject({ feedUrl: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv', community: true })
    expect(r.name).toContain('Tech Channel')
  })
  it('accepts a feed URL or finds the feed link on a page', async () => {
    const feed = await resolveFeedInput('https://example.com/feed', async () => '<?xml version="1.0"?><rss><channel><title>Example News</title></channel></rss>')
    expect(feed).toMatchObject({ feedUrl: 'https://example.com/feed', name: 'Example News' })
    const page = await resolveFeedInput('example.org', async () => '<html><head><title>Example Org | Home</title><link rel="alternate" type="application/rss+xml" href="/rss.xml"></head></html>')
    expect(page).toMatchObject({ feedUrl: 'https://example.org/rss.xml', name: 'Example Org' })
    await expect(resolveFeedInput('example.net', async () => '<html></html>')).rejects.toThrow('No feed found')
  })
})

describe('community sources', () => {
  const a = (id: string, sourceId: string): Article => ({
    id, url: `https://x.test/${id}`, sourceId, title: 'Studio confirms sequel', byline: '', publishedAt: Date.now(), fetchedAt: Date.now(),
    text: 'The studio said 40 people worked on the game.', textFromFeed: true, categories: [], opinion: { score: 0, isOpinion: false, reasons: [] },
    summary: [], facts: [], simhash: '0', minhash: []
  })
  const sources = new Map<string, Source>([
    ['news', { id: 'news', name: 'News', feedUrl: '', owner: 'News Co' }],
    ['r1', { id: 'r1', name: 'r/games', feedUrl: '', owner: 'Reddit', community: true }],
    ['yt', { id: 'yt', name: 'Channel', feedUrl: '', owner: 'YouTube: Channel', community: true }]
  ])
  it('never count as independent confirmation', () => {
    const st = buildStory([a('1', 'news'), a('2', 'r1'), a('3', 'yt')], sources)
    expect(st.independentOutlets).toBe(1)
    expect(st.badge).not.toBe('corroborated')
  })
})

describe('hourly forecast', () => {
  it('parses NWS hourly periods with precipitation chance', async () => {
    const { parseHourly } = await import('truehorn')
    const h = parseHourly({ properties: { periods: [{ startTime: '2026-12-13T10:00:00-05:00', temperature: 47, shortForecast: 'Sunny', probabilityOfPrecipitation: { value: 10 }, windSpeed: '5 mph', windDirection: 'S' }] } })
    expect(h[0]).toMatchObject({ temperature: 47, short: 'Sunny', precip: 10, wind: '5 mph S' })
    expect(() => parseHourly({})).toThrow()
  })
})

describe('article photo fallbacks', () => {
  it('uses JSON-LD image, then the first real body photo, when og:image is missing', async () => {
    const { extractArticle } = await import('truehorn')
    const ld = extractArticle('<html><head><script type="application/ld+json">{"@type":"NewsArticle","image":{"url":"https://x.test/ld.jpg"}}</script></head><body><article><p>Hi</p></article></body></html>', 'https://x.test/a')
    expect(ld.imageUrl).toBe('https://x.test/ld.jpg')
    const body = extractArticle('<html><body><article><img src="/logo.png"><img src="/img/photo.jpg" width="800"><p>Text</p></article></body></html>', 'https://x.test/a')
    expect(body.imageUrl).toBe('https://x.test/img/photo.jpg')
  })
})

describe('stale and low-value fixes', () => {
  it('flags promo codes, deals, puzzle hints and lottery numbers but not real news', async () => {
    const { lowValueReason } = await import('truehorn')
    expect(lowValueReason('Fanatics Sportsbook Promo Code FOXNEWS: Bet $50, get $250')).toBeTruthy()
    expect(lowValueReason('Best Black Friday TV deals still available')).toBeTruthy()
    expect(lowValueReason("Today's Wordle hints and answer #1650")).toBeTruthy()
    expect(lowValueReason('Powerball winning numbers for Saturday')).toBeTruthy()
    expect(lowValueReason('How to watch Colts vs Texans: time, TV channel')).toBeTruthy()
    expect(lowValueReason('Serbia begins three days of mourning after factory blast')).toBeNull()
    expect(lowValueReason('Fed lowers key rate for third time this year')).toBeNull()
  })

  it('splits a days-long topic into daily stories instead of one ever-growing story', async () => {
    const { clusterArticles } = await import('truehorn')
    const h = 3600_000
    const t0 = Date.parse('2026-12-10T08:00:00Z')
    const mk = (i: number, title: string, at: number) => ({ id: 'a' + i, title, text: title + '. ' + title, publishedAt: at, duplicateOf: null }) as never
    const arts = [
      mk(1, 'Serbia explosives factory blast kills 13', t0),
      mk(2, 'Serbia explosives factory blast death toll rises', t0 + 5 * h),
      mk(3, 'Serbia explosives factory blast investigation opens', t0 + 20 * h),
      mk(4, 'Serbia explosives factory blast mourning begins', t0 + 40 * h),
      mk(5, 'Serbia explosives factory blast owner arrested', t0 + 60 * h)
    ]
    const clusters = clusterArticles(arts, { windowHours: 48 })
    expect(clusters.length).toBeGreaterThan(1)
    expect(Math.max(...clusters.map((c) => c.length))).toBeLessThan(5)
  })
})
