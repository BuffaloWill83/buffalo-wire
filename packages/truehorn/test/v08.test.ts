import { describe, expect, it } from 'vitest'
import { feedCandidates, findWorkingFeed, looksLikeFeed } from '../src/repair'
import { parsePowerSlapEvents, parseWweResults, parseWweSupercards, plain, wikiTables } from '../src/wiki'

const RSS = '<?xml version="1.0"?><rss version="2.0"><channel><title>x</title><item><title>a</title><link>https://x.test/a</link></item></channel></rss>'

describe('feed repair', () => {
  it('prefers feeds the homepage advertises and skips comment feeds', () => {
    const html = '<link rel="alternate" type="application/rss+xml" title="Comments Feed" href="/comments/feed/"><link rel="alternate" type="application/rss+xml" href="https://news.test/feed/">'
    const c = feedCandidates('https://news.test/old/rss', html)
    expect(c[0]).toBe('https://news.test/feed/')
    expect(c).not.toContain('https://news.test/comments/feed/')
    expect(c).toContain('https://news.test/rss.xml')
  })
  it('recognizes real feeds only', () => {
    expect(looksLikeFeed(RSS)).toBe(true)
    expect(looksLikeFeed('<html><body>nope</body></html>')).toBe(false)
    expect(looksLikeFeed('<rss><channel></channel></rss>')).toBe(false)
  })
  it('finds the first working address', async () => {
    const pages: Record<string, string> = { 'https://news.test/': '<html></html>', 'https://news.test/rss.xml': RSS }
    const r = await findWorkingFeed('https://news.test/broken', async (u) => {
      if (pages[u]) return pages[u]
      throw new Error('HTTP 404')
    })
    expect(r.found).toBe('https://news.test/rss.xml')
  })
})

describe('wikitext', () => {
  it('turns links and templates into text', () => {
    expect(plain("[[Cody Rhodes]] (c) defeated [[Drew McIntyre|Drew]]<ref>x</ref> {{small|by pinfall}}")).toBe('Cody Rhodes (c) defeated Drew by pinfall')
  })
  it('reads Power Slap events', () => {
    const wt = `{| class="wikitable sortable"
|-
! # !! Event !! Date !! Venue !! Location
|-
| 26 || Power Slap 26: Sample vs. Example || {{dts|January 15, 2027}} || [[UFC Apex]] || {{flagicon|USA}} [[Las Vegas]], Nevada, United States
|-
| 25 || [[Power Slap 25|Power Slap 25: Da Hawaiian Hitman vs. Dumpling 2]] || October 23, 2026 || Space42 Arena || Abu Dhabi, United Arab Emirates
|}`
    expect(wikiTables(wt)[0]).toHaveLength(2)
    const ev = parsePowerSlapEvents(wt)
    expect(ev.map((e) => e.number)).toEqual([25, 26])
    expect(ev[1].name).toBe('Power Slap 26: Sample vs. Example')
    expect(ev[1].city).toBe('Las Vegas, Nevada, United States')
    expect(ev[0].url).toContain('Power_Slap_25')
  })
  it('reads recent WWE events and a results table', () => {
    const list = `{| class="wikitable"
|-
! Date !! Event !! Venue !! Location !! Attendance !! Final match
|-
| November 29, 2026 || [[Survivor Series: WarGames (2026)|Survivor Series: WarGames]] || Sample Arena || San Diego, California || 15,000 || Spoiler
|-
| March 1, 2020 || [[Old Event]] || A || B || 1 || C
|}`
    const past = parseWweSupercards(list, Date.parse('2026-12-16'))
    expect(past).toHaveLength(1)
    expect(past[0].page).toBe('Survivor Series: WarGames (2026)')
    const ev = `==Results==
{{Pro Wrestling results table
|pre1 = yes
|match1 = [[A One]] defeated [[B Two]]
|stip1 = Singles match
|time1 = 8:12
|match2 = [[C Three]] (c) defeated [[D Four]] by pinfall
|stip2 = Singles match for the [[Sample Championship]]
|time2 = 21:40
}}
==References==`
    const r = parseWweResults(ev)
    expect(r).toHaveLength(2)
    expect(r[0]).toEqual({ result: 'A One defeated B Two', stipulation: 'Singles match', time: '8:12', preshow: true })
    expect(r[1].preshow).toBe(false)
    expect(r[1].stipulation).toBe('Singles match for the Sample Championship')
  })
})

describe('0.8.2 feed and WWE fixes', () => {
  it('parses a feed with bare ampersands', async () => {
    const { parseFeed } = await import('../src/feeds')
    const xml = '<?xml version="1.0"?><rss version="2.0"><channel><title>T</title><link>https://x.com/search/?f=rss&t=article&l=50</link><item><title>Hi &amp; bye</title><link>https://x.com/a?b=1&c=2</link></item></channel></rss>'
    const items = await parseFeed(xml, { id: 'x', name: 'X', feedUrl: 'https://x.com/', owner: 'X' })
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('Hi & bye')
  })
  it('strips the outlet from Google News site: headlines', async () => {
    const { parseFeed } = await import('../src/feeds')
    const xml = '<rss version="2.0"><channel><title>T</title><item><title>Big storm hits coast - AP News</title><link>https://news.google.com/rss/articles/abc</link></item></channel></rss>'
    const items = await parseFeed(xml, { id: 'ap', name: 'AP', feedUrl: 'https://news.google.com/rss/search?q=when:2d+site:apnews.com', owner: 'AP' })
    expect(items[0].title).toBe('Big storm hits coast')
  })
  it('reads WWE events from infoboxes', async () => {
    const { parseWweInfoboxes } = await import('../src/wiki')
    const ev = parseWweInfoboxes([
      { title: 'Survivor Series: WarGames (2026)', text: "{{Infobox wrestling event\n| name = Survivor Series: WarGames\n| promotion = [[WWE]]\n| brand = [[WWE Raw|Raw]]\n| date = {{start date|2026|11|28}}\n| venue = [[Sample Arena]]\n| city = [[San Diego]], California\n}}" },
      { title: 'AEW Full Gear (2026)', text: "{{Infobox wrestling event\n| name = Full Gear\n| promotion = [[All Elite Wrestling]]\n| date = November 22, 2026\n}}" },
      { title: 'Saturday Night\'s Main Event XLII', text: "{{Infobox wrestling event\n| promotion = WWE\n| date = December 13, 2026\n| venue = Sample Center\n| city = Sample City\n}}" }
    ])
    expect(ev.map((e) => e.name)).toEqual(['Survivor Series: WarGames', "Saturday Night's Main Event XLII"])
    expect(new Date(ev[0].day).getMonth()).toBe(10)
    expect(ev[0].venue).toBe('Sample Arena')
  })
})

describe('WWE supercards list', () => {
  it('takes the year from the section heading and shares a date between two events', () => {
    const row = (d: string, e: string) => `|-\n${d}|[[${e} (2026)|${e}]]\n|[[Daikin Park]]\n|[[Houston, Texas]]\n|40,279\n|Someone wins\n`
    const text = `==Past events==\n====2025====\n{| class="wikitable"\n!Date\n${row('|November 29\n', 'Old Show')}|}\n====2026====\n{| class="wikitable"\n!Date\n${row('|November 28\n', 'Survivor Series')}${row('|rowspan="2"|December 12\n', 'First Night')}${row('', 'Second Night')}|}\n==Upcoming event schedule==\n===2027===\n{| class="wikitable"\n!Date\n${row('|April 11\n', 'Later')}|}\n`
    const ev = parseWweSupercards(text, Date.parse('2026-12-24T12:00:00Z'))
    expect(ev.map((e) => [e.name, new Date(e.day).getMonth() + 1, new Date(e.day).getDate()])).toEqual([['First Night', 12, 12], ['Second Night', 12, 12], ['Survivor Series', 11, 28]])
    expect(ev[2]).toMatchObject({ venue: 'Daikin Park', city: 'Houston, Texas', page: 'Survivor Series (2026)' })
  })
})
