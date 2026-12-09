import { describe, expect, it } from 'vitest'
import { run, type FeedItem } from 'truehorn'
import { Db } from './db'
import { Service } from './service'

const T = Date.now() - 3600_000
const items: Record<string, FeedItem[]> = {
  bbc: [{ sourceId: 'bbc-world', url: 'https://bbc.test/1', title: 'Flash floods kill 12 in Riverton', description: 'Flash floods in the town of Riverton killed 12 people on Monday, the state emergency office said. About 3,000 homes lost power overnight after the storm hit the region.', publishedAt: T, categories: [] }],
  npr: [{ sourceId: 'npr', url: 'https://npr.test/1', title: 'Riverton floods leave 12 dead', description: 'At least 12 people died after flash floods swept through Riverton on Monday, according to state officials. About 3,000 homes were without power, the utility said.', publishedAt: T + 60_000, categories: [] }],
  guardian: [{ sourceId: 'guardian', url: 'https://g.test/commentisfree/1', title: 'The Guardian view on Riverton floods: a failure of planning', description: 'We should have seen this coming. The flash floods in Riverton were a shameful failure of planning and I am tired of excuses.', publishedAt: T, categories: [] }]
}

describe('Db + Service', () => {
  it('stores, clusters, ranks and searches', async () => {
    const db = new Db(':memory:')
    expect(db.listSources().length).toBeGreaterThan(10)
    const sources = db.listSources().filter((s) => ['bbc-world', 'npr', 'guardian'].includes(s.id))
    const res = await run({
      sources,
      store: db,
      extractPages: false,
      fetchFeedItems: async (s) => items[s.id === 'bbc-world' ? 'bbc' : s.id] ?? []
    })
    expect(res.newArticles).toBe(3)
    const svc = new Service(db)
    const stories = svc.stories({ hideOpinion: true })
    expect(stories[0].badge).toBe('corroborated')
    expect(stories[0].independentOutlets).toBe(2)
    const detail = svc.story(stories[0].id)!
    expect(detail.articles.some((a) => a.opinion.isOpinion)).toBe(true)
    const hits = svc.search('riverton power')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0].sourceName).toBeTruthy()
    db.setInterest('Riverton', 1)
    expect(svc.stories({})[0].matched).toContain('riverton')
    db.feedback(stories[0].id, -1)
    expect(svc.stories({}).find((s) => s.id === stories[0].id)).toBeUndefined()
    const st = await svc.aiStatus(true)
    expect(st.available).toBe(false)
  })
})
