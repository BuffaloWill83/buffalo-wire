import { describe, expect, it } from 'vitest'
import { contextLines } from 'truehorn'
import type { Article } from 'truehorn'

const art = (id: string, text: string, isOpinion = false): Article => ({
  id, url: `https://x.test/${id}`, sourceId: id, title: 't', byline: '', publishedAt: Date.now(), fetchedAt: Date.now(),
  text, textFromFeed: false, categories: [], opinion: { score: 0, isOpinion, reasons: [] }, summary: [], facts: [], simhash: '0', minhash: []
})

describe('Why it matters / The big picture', () => {
  it('lifts sentences from the coverage and skips speculation', () => {
    const text = [
      'The county commission voted 3-0 on Tuesday to approve the new road plan for the east side.',
      'The change could mean higher taxes for residents, some officials said at the meeting tonight.',
      'Drivers on Wabash Avenue will face lane closures starting Monday for about six weeks of work.',
      'The road has been under repair since 2019, the longest project in county history so far.'
    ].join(' ')
    const c = contextLines([art('a', text)], ['The county commission voted 3-0 on Tuesday to approve the new road plan for the east side.'])
    expect(c.whyItMatters).toMatch(/^Drivers on Wabash Avenue will face lane closures/)
    expect(c.whyItMatters).not.toMatch(/could/)
    expect(c.bigPicture).toMatch(/since 2019/)
  })
  it('returns nothing rather than guessing', () => {
    const c = contextLines([art('a', 'Short text. Nothing here.'), art('b', 'This might possibly affect residents and their costs for many years to come, some fear.', false)], [])
    expect(c.whyItMatters).toBeUndefined()
    expect(c.bigPicture).toBeUndefined()
  })
  it('ignores opinion pieces', () => {
    const c = contextLines([art('a', 'Drivers on Wabash Avenue will face lane closures starting Monday for about six weeks of work.', true)], [])
    expect(c.whyItMatters).toBeUndefined()
  })
})
