import { describe, expect, it } from 'vitest'
import { isSportsStory } from 'truehorn'
import { Db } from './db'
import { Service } from './service'
import { DEMO_ITEMS } from './demo'
import { mergeOrder, step } from '../renderer/src/layout'

describe('telling sports news apart', () => {
  it('knows it by category, by the section it was filed under, or by the headline', () => {
    expect(isSportsStory('Anything', 'Fight Sports')).toBe(true)
    expect(isSportsStory('Late rally stuns the visitors', 'United States', ['https://apnews.com/sports/late-rally-123'])).toBe(true)
    expect(isSportsStory('Local seniors sign letters of intent', 'Local', ['https://www.tribstar.com/sports/local_sports/article_1.html'])).toBe(true)
    expect(isSportsStory('Football match in Benin halted after bees invade pitch', 'World')).toBe(true)
    expect(isSportsStory('NFL sets date for the draft', 'World', ['https://www.bbc.com/news/articles/abc'])).toBe(true)
  })
  it('leaves other news alone', () => {
    for (const t of ['Tornado touchdown confirmed near Clinton', 'What to do on Boxing Day', 'F1 visa rules change for students', 'Council wins grant for new football field lights', 'Mayor scores victory in budget fight'])
      expect(isSportsStory(t, 'Local', ['https://www.wthitv.com/news/x']), t).toBe(false)
    expect(isSportsStory('NBA 2K27 review', 'Gaming', ['https://www.ign.com/articles/nba-2k27-review'])).toBe(false)
    expect(isSportsStory('Senate passes bill', 'United States', ['https://a.com/politics/bill', 'https://b.com/politics/bill', 'https://c.com/sports/bill'])).toBe(false)
  })
})

describe('sports switched off', async () => {
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, [
    ...DEMO_ITEMS,
    { sourceId: 'espn', url: 'https://demo.test/espn/owls', title: 'Owls hold off Rapids in overtime', publishedAt: Date.now() - 3600_000, categories: [], description: 'The Owls beat the Rapids 27 to 24 in overtime on Sunday. The kicker made a 44-yard field goal to end it.' },
    { sourceId: 'npr', url: 'https://demo.test/sports/marathon', title: 'Runner sets a course record at the Lakeport marathon', publishedAt: Date.now() - 3600_000, categories: [], description: 'A 26-year-old runner set a course record at the Lakeport marathon on Sunday, organizers said. About 9,000 people took part.' }
  ])
  await svc.refresh()
  const off = (on: boolean) => db.saveSettings({ ...db.getSettings(), sports: { ...db.getSettings().sports, on, follows: [{ sport: 'nfl', name: 'Lakeport Owls' }] } })
  const titles = () => svc.stories({}).map((c) => c.title).join('|')

  it('takes sports out of stories, the live wire, scores and teams, and brings all of it back', async () => {
    expect(titles()).toMatch(/Owls.*marathon|marathon.*Owls/)
    const before = svc.stories({}).length
    expect(svc.liveGames().games).toHaveLength(1)
    off(false)
    expect(titles()).not.toMatch(/Owls|marathon/)
    expect(titles()).toMatch(/warming centers/)
    expect(svc.latest().some((a) => /Owls|marathon/.test(a.title))).toBe(false)
    expect(svc.liveGames().games).toHaveLength(0)
    expect((await svc.myTeams()).cards).toHaveLength(0)
    expect(svc.sportsStories()).toHaveLength(0)
    off(true)
    expect(svc.stories({})).toHaveLength(before)
    expect(db.getSettings().sports.follows).toHaveLength(1)
  })

  it('never reads a score or alerts while off', async () => {
    const real = new Service(db, () => {})
    let reads = 0
    real.sportsFetch = (async () => (reads++, new Response('{}'))) as typeof fetch
    off(false)
    expect(await real.checkLive()).toEqual([])
    expect(reads).toBe(0)
    off(true)
  })

  it('settings saved before this version keep sports on and the menu as it was', () => {
    const old = db.getSettings() as unknown as Record<string, unknown>
    delete old.nav
    delete (old.sports as Record<string, unknown>).on
    db.saveSettings(old as never)
    expect(db.getSettings().sports.on).toBe(true)
    expect(db.getSettings().nav).toEqual({ order: [], hidden: [], hiddenTabs: [] })
  })
})

describe('menu order', () => {
  it('keeps the saved order, drops what is gone and slots new entries in', () => {
    expect(mergeOrder(['c', 'gone', 'a'], ['a', 'b', 'c'])).toEqual(['c', 'b', 'a'])
    expect(mergeOrder([], ['a', 'b'])).toEqual(['a', 'b'])
  })
  it('a step skips entries that are hidden', () => {
    const shown = (x: string) => x !== 'b'
    expect(step(['a', 'b', 'c'], 'c', -1, shown)).toEqual(['c', 'a', 'b'])
    expect(step(['a', 'b', 'c'], 'a', 1, shown)).toEqual(['b', 'c', 'a'])
    expect(step(['a', 'b', 'c'], 'a', -1, shown)).toEqual(['a', 'b', 'c'])
  })
})
