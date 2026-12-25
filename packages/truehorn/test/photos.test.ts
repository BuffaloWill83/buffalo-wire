import { describe, expect, it } from 'vitest'
import { processItem, withoutStandIns } from '../src'

const article = (n: number, imageUrl: string | undefined, url = `https://example.com/story-${n}`, title = `Headline number ${n}`) =>
  processItem({ sourceId: 's', url, title, description: 'The council met on Monday.', publishedAt: 1, categories: [], imageUrl }, null, 2)
const kept = (list: ReturnType<typeof article>[]) => withoutStandIns(list).map((a) => a.imageUrl)

describe('stand-in pictures', () => {
  it('drops whatever picture a Google News page gives, which is its logo', () => {
    expect(kept([article(1, 'https://lh3.googleusercontent.com/logo=s0-w300', 'https://news.google.com/rss/articles/abc')])).toEqual([undefined])
  })
  it('drops an outlet\'s default card by its name', () => {
    const real = 'https://example.com/photos/defaulted-loans.jpg'
    const cbc = 'https://i.cbc.ca/ais/a7147e9e/full/max/0/default.jpg?im=Resize%3D620'
    expect(kept([
      article(1, 'https://media.npr.org/include/images/facebook-default-wide-s1400-c85.jpg'),
      article(2, 'https://s.abcnews.com/images/US/abc_news_default_2000x2000_update_16x9_992.jpg'),
      article(3, real),
      article(4, cbc)
    ])).toEqual([undefined, undefined, real, cbc])
  })
  it('drops a picture used on four different headlines, but not one shared by updates to a story', () => {
    const pic = 'https://example.com/p.jpg'
    expect(kept([1, 2, 3, 4].map((n) => article(n, pic)))).toEqual([undefined, undefined, undefined, undefined])
    expect(kept([1, 2, 3].map((n) => article(n, pic)))).toEqual([pic, pic, pic])
    expect(kept([1, 2, 3, 4].map((n) => article(n, pic, undefined, 'Same headline')))).toEqual([pic, pic, pic, pic])
  })
})
