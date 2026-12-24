import { describe, expect, it, vi } from 'vitest'
import { isUnsure, processItem, readProduct, StoreBlocked, titleFromUrl, withSecondOpinion, withUserLabel } from 'truehorn'
import { Db } from './db'
import { Service } from './service'
import { gpuIsFree } from './aiSetup'
import { dealRows, feedRows, newlyBroken, traceRow, type CheckRow } from './selfCheck'

const now = Date.parse('2026-12-24T18:00:00Z')
const TEXT = 'The council in Terre Haute approved a new budget on Tuesday. It adds 12 firefighters and cuts the road fund by $2 million, the city said. '.repeat(8)

function setup(mayGoOn: () => Promise<boolean> = async () => true, n = 3) {
  const db = new Db(':memory:')
  const t = Date.now() - 3600_000
  const names = ['Terre Haute council approves budget with firefighters', 'Volcano erupts near Reykjavik in Iceland overnight', 'Senate confirms new trade representative Alvarez', 'Researchers map deep ocean trench near Tonga']
  const ids = names.slice(0, n).map((title, i) => {
    const a = processItem({ sourceId: 'ap', url: `https://example.com/${i}`, title, description: `${title}. ${TEXT.replaceAll('Terre Haute', ['Terre Haute', 'Reykjavik', 'Washington', 'Tonga'][i])}`, publishedAt: t - i * 60_000, categories: [] }, null, Date.now())
    db.saveArticle(a)
    return a.id
  })
  const emit = vi.fn()
  const svc = new Service(db, emit, undefined, async () => true, async () => true, mayGoOn)
  const ai = { detect: async () => ({ available: true, provider: 'x', models: ['m'], activeModel: 'm', message: 'Using m' }), impactNote: vi.fn(async () => 'WHY IT MATTERS: x'), unload: vi.fn(async () => {}), askJson: vi.fn(async () => ({ answer: 'green' })) }
  Object.assign(svc as object, { ai })
  svc.markOpinion(ids[0], null) // builds the stories
  return { db, svc, ai, ids, emit }
}

describe('analysis ahead of time', () => {
  it('writes the top stories once, then gives the memory back', async () => {
    const t = setup()
    expect(await t.svc.analyzeAhead()).toEqual({ written: 3, stopped: 'done' })
    expect(t.ai.unload).toHaveBeenCalledTimes(1)
    expect(await t.svc.analyzeAhead()).toEqual({ written: 0, stopped: 'done' })
    expect(t.ai.impactNote).toHaveBeenCalledTimes(3)
  })
  it('stops when a game starts part way through', async () => {
    let asked = 0
    const t = setup(async () => ++asked < 2)
    expect(await t.svc.analyzeAhead()).toEqual({ written: 1, stopped: 'busy' })
    expect(t.ai.unload).toHaveBeenCalledTimes(1)
  })
  it('looks again by itself once the graphics card is free', async () => {
    let free = false
    const t = setup(async () => free)
    await t.svc.backgroundAi(20)
    expect((await t.svc.selfCheck()).rows.find((r) => r.name === 'Top stories ahead of time')).toMatchObject({ state: 'waiting' })
    expect(t.ai.impactNote).not.toHaveBeenCalled()
    free = true
    await vi.waitFor(() => expect(t.ai.impactNote).toHaveBeenCalledTimes(3), 2000)
  })
  it('does not retry a story that has too little text, and can be switched off', async () => {
    const t = setup()
    t.ai.impactNote.mockRejectedValue(new Error('too little to analyze'))
    await t.svc.analyzeAhead()
    await t.svc.analyzeAhead()
    expect(t.ai.impactNote).toHaveBeenCalledTimes(3)
    const s = t.db.getSettings()
    t.db.saveSettings({ ...s, ai: { ...s.ai, ahead: false } })
    expect((await t.svc.analyzeAhead()).stopped).toBe('off')
  })
  it('tells real work on the graphics card from open desktop programs', async () => {
    const url = 'http://127.0.0.1:1'
    const waits: number[] = []
    const check = (readings: (number | null)[], quick = false) => {
      let i = 0
      return gpuIsFree(url, { load: async () => { const busy = readings[Math.min(i++, readings.length - 1)]; return busy === null ? null : { free: 1100, busy } }, hasRoom: async () => true, wait: async (ms) => void waits.push(ms), quick })
    }
    expect(await check([null])).toBe(true)
    expect(await check([34])).toBe(true) // Bambu Studio, a browser and a live wallpaper left open
    expect(await check([95, 30, 30])).toBe(true) // our own last answer still showing
    expect(await check([97])).toBe(false)
    // Now wary: a short gap between two back-to-back jobs is not enough...
    waits.length = 0
    expect(await check([5, 5, 5, 98])).toBe(false)
    expect(await check([5], true)).toBe(true) // ...unless someone is waiting for an answer
    // ...but a calm minute is.
    waits.length = 0
    expect(await check([5])).toBe(true)
    expect(waits.reduce((a, b) => a + b, 0)).toBe(60_000)
  })
})

describe('opinion corrections', () => {
  it('settles the label, survives a second look, keeps the example, and can be undone', () => {
    const t = setup()
    t.svc.markOpinion(t.ids[0], 'opinion')
    const a = t.db.getArticles([t.ids[0]])[0]
    expect(a.opinion).toMatchObject({ isOpinion: true, user: 'opinion' })
    expect(isUnsure({ ...a.opinion, score: 0.5 }, 5000)).toBe(false)
    expect(withSecondOpinion(a.opinion, 'news').isOpinion).toBe(true)
    expect(t.db.listStories().find((s) => s.articleIds.includes(a.id))!.opinionShare).toBe(1)
    expect(t.db.listOpinionMarks()).toMatchObject([{ label: 'opinion', title: a.title }])
    t.svc.markOpinion(t.ids[0], null)
    expect(t.db.getArticles([t.ids[0]])[0].opinion.isOpinion).toBe(false)
    expect(t.db.listOpinionMarks()).toEqual([])
  })
  it("goes back to the model's answer when undone", () => {
    expect(withUserLabel({ score: 0.4, isOpinion: false, reasons: [], ai: 'opinion', user: 'news' }, null).isOpinion).toBe(true)
  })
})

describe('stores that refuse', () => {
  const page = (status: number, body = '') => (async () => new Response(body, { status })) as unknown as typeof fetch
  it('says so instead of showing an error code', async () => {
    await expect(readProduct('https://www.newegg.com/p/1', 'x', page(403))).rejects.toBeInstanceOf(StoreBlocked)
    await expect(readProduct('https://www.kohls.com/p/1', 'x', page(200, '<html><head><title>Access Denied</title></head><body></body></html>'))).rejects.toThrow(/turns away automated price checks/)
    await expect(readProduct('https://www.bestbuy.com/p/1', 'x', (async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError') }) as unknown as typeof fetch)).rejects.toBeInstanceOf(StoreBlocked)
    await expect(readProduct('https://www.canakit.com/p/1', 'x', page(404))).rejects.toThrow(/no longer exists/)
  })
  it('names an item from its link when the page is closed to us', () => {
    expect(titleFromUrl('https://www.bestbuy.com/site/sony-wh-1000xm5-wireless-headphones/6505727.p?skuId=6505727')).toBe('Sony wh 1000xm5 wireless headphones')
    expect(titleFromUrl('https://example.com/p/123')).toBeNull()
  })
  it('keeps the typed price and stops asking a store that refused twice', async () => {
    const t = setup()
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 403 }))
    try {
      const item = await t.svc.addDeal('https://www.newegg.com/some-nice-drive/p/1')
      expect(item.links[0].blocked).toBe(true)
      expect(item.title).toBe('Some nice drive')
      t.svc.addManualPrice(item.id, item.links[0].id, 49.99, null)
      const calls = fetchMock.mock.calls.length
      await t.svc.checkDeals(true)
      expect(fetchMock.mock.calls.length).toBe(calls)
      expect(t.svc.deals().items[0].best?.current).toBe(49.99)
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe('self-check', () => {
  const row = (name: string, state: CheckRow['state'], group = 'Sports'): CheckRow => ({ group, name, state, detail: '' })
  it('reports feeds, stores and traces plainly', () => {
    const h = [{ id: 'a', health: 'ok', note: '', newest: now }, { id: 'b', health: 'failing', note: 'failed 4 times', newest: null }, { id: 'c', health: 'off', note: '', newest: null }] as const
    const rows = feedRows([...h], new Map([['b', 'Bad Feed']]), now - 60_000, 15, now)
    expect(rows[0]).toMatchObject({ state: 'ok', detail: '1 of 2 answered. Last refresh 1 min ago.' })
    expect(rows[1]).toMatchObject({ name: 'Bad Feed', state: 'problem' })
    expect(feedRows([...h], new Map(), now - 5 * 3600_000, 15, now)[0].state).toBe('problem')
    expect(dealRows([], now)[0].state).toBe('off')
    expect(dealRows([{ title: 'TV', links: [{ store: 'Best Buy', lastRead: now, lastError: 'x', blocked: true }] }], now)[0].state).toBe('manual')
    expect(traceRow('App', 'Updates', true, { at: now - 7200_000, text: 'Up to date', ok: true }, 'never', now).detail).toBe('Up to date (2 h ago)')
  })
  it('alerts once, and only for the second failure in a row', () => {
    const bad = [row('ESPN', 'problem')]
    expect(newlyBroken(bad, [row('ESPN', 'ok')], []).broken).toEqual([])
    const first = newlyBroken(bad, bad, [])
    expect(first.broken).toHaveLength(1)
    expect(newlyBroken(bad, bad, first.told).broken).toEqual([])
    expect(newlyBroken([row('ESPN', 'ok')], bad, first.told).told).toEqual([])
  })
  it('asks the model a real question when you press Check now', async () => {
    const t = setup()
    Object.assign(t.svc as object, { liveCheck: async () => [] })
    const r = await t.svc.selfCheck(true)
    expect(r.rows.find((x) => x.name === 'Model')).toMatchObject({ state: 'ok', detail: expect.stringMatching(/answered a test question/) })
    t.ai.askJson.mockResolvedValue({ answer: 'table' })
    expect((await t.svc.selfCheck(true)).rows.find((x) => x.name === 'Model')!.state).toBe('problem')
    expect(t.svc.lastSelfCheck()!.rows.length).toBeGreaterThan(5)
  })
})

describe('feed self-repair', () => {
  const rss = (daysOld: number) => `<rss><channel><item><title>A</title><pubDate>${new Date(now - daysOld * 86_400_000).toUTCString()}</pubDate></item></channel></rss>`
  const start = (fails: number, others = 0) => {
    const db = new Db(':memory:')
    for (const s of db.listSources()) db.upsertSource({ ...s, enabled: false })
    for (let i = 0; i < 12; i++) db.upsertSource({ id: 's' + i, name: 'S' + i, feedUrl: `https://s${i}.test/old`, owner: 'S', category: 'World', enabled: true })
    for (let i = 0; i <= others; i++) for (let n = 0; n < fails; n++) db.markSourceFetched('s' + i, 'HTTP 404')
    return { db, svc: new Service(db), url: () => db.listSources().find((s) => s.id === 's0')!.feedUrl }
  }
  const pages = (m: Record<string, string>) => async (u: string) => m[u] ?? Promise.reject(new Error('HTTP 404'))

  it('skips a dead side feed and takes one that is still updated', async () => {
    const { svc, url } = start(3)
    const old = `<rss><channel><item><title>A</title><pubDate>Tue, 01 Jan 2019 00:00:00 GMT</pubDate></item></channel></rss>`
    const fresh = `<rss><channel><item><title>A</title><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`
    await svc.repairFeeds(pages({ 'https://s0.test/feed/': old, 'https://s0.test/rss.xml': fresh }))
    expect(url()).toBe('https://s0.test/rss.xml')
  })
  it('moves nothing when many feeds fail together', async () => {
    const { svc, url } = start(3, 5)
    await svc.repairFeeds(pages({ 'https://s0.test/feed/': rss(0) }), now)
    expect(url()).toBe('https://s0.test/old')
  })
  it('goes back to the original address once it works again', async () => {
    const { db, svc, url } = start(3)
    db.upsertSource({ ...db.listSources().find((s) => s.id === 's0')!, feedUrl: 'https://s0.test/side' })
    db.markSourceFetched('s0', null)
    db.setMeta('feedRepairs', JSON.stringify([{ id: 's0', name: 'S0', from: 'https://s0.test/old', to: 'https://s0.test/side', at: 1 }]))
    await svc.repairFeeds(pages({}), now)
    expect(url()).toBe('https://s0.test/side')
    await svc.repairFeeds(pages({ 'https://s0.test/old': rss(1) }), now + 90_000_000)
    expect(url()).toBe('https://s0.test/old')
    expect(svc.feedRepairs()).toEqual([])
  })
})
