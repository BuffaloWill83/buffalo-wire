import { describe, expect, it } from 'vitest'
import { emergingTopics, extractArticle, parseFeed, storyKinds, type Story } from '../src/index'

describe('images', () => {
  it('reads media:content, enclosure and og:image', async () => {
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>t</title>
      <item><title>A</title><link>https://x.test/a</link><media:content url="https://img.test/small.jpg" width="240" medium="image"/><media:content url="https://img.test/big.jpg" width="1200" medium="image"/></item>
      <item><title>B</title><link>https://x.test/b</link><enclosure url="https://img.test/b.jpg" type="image/jpeg" length="1"/></item>
      <item><title>C</title><link>https://x.test/c</link><description><![CDATA[<p><img src="/c.png"> hi</p>]]></description></item>
    </channel></rss>`
    const items = await parseFeed(xml, { id: 's', name: 's', feedUrl: '', owner: 's' })
    expect(items.map((i) => i.imageUrl)).toEqual(['https://img.test/big.jpg', 'https://img.test/b.jpg', 'https://x.test/c.png'])
    const ex = extractArticle('<html><head><meta property="og:image" content="/hero.jpg"></head><body><p>x</p></body></html>', 'https://site.test/story')
    expect(ex.imageUrl).toBe('https://site.test/hero.jpg')
  })
})

describe('dashboard sections', () => {
  it('tags releases, reviews and development', () => {
    expect(storyKinds({ title: 'Apple launches new iPad', summary: [] }, [])).toContain('release')
    expect(storyKinds({ title: 'iPad Pro review: fast but pricey', summary: [] }, [])).toContain('review')
    expect(storyKinds({ title: 'x', summary: [] }, [{ title: 'x', url: 'https://v.test/reviews/ipad' }])).toContain('review')
    expect(storyKinds({ title: 'Studio delays sequel to 2027', summary: [] }, [])).toContain('development')
    expect(storyKinds({ title: 'Floods kill 12 in Riverton', summary: [] }, [])).toEqual([])
  })
})

describe('emerging topics', () => {
  it('finds names rising across outlets', () => {
    const now = Date.now()
    const arts = new Map([
      ['a1', { title: 'Riverton floods kill 12', sourceId: 'bbc', publishedAt: now - 3600_000 }],
      ['a2', { title: 'Riverton rescue continues', sourceId: 'npr', publishedAt: now - 7200_000 }],
      ['a3', { title: 'Fed cuts rates', sourceId: 'cnbc', publishedAt: now - 3600_000 }]
    ])
    const stories = [
      { id: 's1', articleIds: ['a1', 'a2'] },
      { id: 's2', articleIds: ['a3'] }
    ] as unknown as Story[]
    const t = emergingTopics(stories, arts, now)
    expect(t[0].term).toBe('Riverton')
    expect(t[0].outlets).toBe(2)
    expect(t.find((x) => x.term === 'Fed')).toBeUndefined()
  })
})

import { parseAnalysis } from '../src/index'
describe('analysis parsing', () => {
  it('splits the four sections', () => {
    const a = parseAnalysis('WHY IT MATTERS: Residents lost power.\nIMPACT: 3,000 homes.\n**BACKGROUND:** Heavy rain.\nPOSSIBLE OUTCOMES:\nMore flooding is possible.')
    expect(a.whyItMatters).toBe('Residents lost power.')
    expect(a.impact).toBe('3,000 homes.')
    expect(a.background).toBe('Heavy rain.')
    expect(a.outcomes).toBe('More flooding is possible.')
  })
})
