import { describe, expect, it } from 'vitest'
import { findDeadline, opportunityKinds, parseScoreboard, parseStandings, rumorEvidence, rumorStatus, type RumorArticle } from 'truehorn'

const H = 3600_000
const now = Date.UTC(2026, 11, 9, 12)
const art = (id: string, title: string, owner: string, hoursAgo: number, official = false): RumorArticle => ({ id, title, lead: '', sourceId: owner, owner, official, publishedAt: now - hoursAgo * H })
const story = (over: Partial<Parameters<typeof rumorStatus>[1]> = {}) => ({ badge: 'single-source' as const, independentOutlets: 1, articleIds: ['a'], lastUpdated: now - 2 * H, facts: [], ...over })

describe('rumor watch', () => {
  it('ignores ordinary news', () => {
    expect(rumorEvidence([art('a', 'Council approves new budget', 'X', 1)]).isRumor).toBe(false)
  })
  it('flags a leak as unverified', () => {
    const ev = rumorEvidence([art('a', 'Console successor reportedly delayed to 2028', 'X', 2)])
    expect(ev.isRumor).toBe(true)
    expect(rumorStatus(ev, story(), { now }).status).toBe('unverified')
  })
  it('moves to confirmed when an official source confirms', () => {
    const ev = rumorEvidence([art('a', 'Studio reportedly cancels sequel', 'X', 10), art('b', 'Studio confirms sequel cancelled', 'Studio', 1, true)])
    expect(rumorStatus(ev, story({ articleIds: ['a', 'b'], independentOutlets: 2 }), { now }).status).toBe('confirmed')
  })
  it('a denial makes it disputed, a debunk wins', () => {
    const denied = rumorEvidence([art('a', 'Phone maker is said to drop headphone jack', 'X', 10), art('b', 'Phone maker denies report', 'Y', 1)])
    expect(rumorStatus(denied, story(), { now }).status).toBe('disputed')
    const debunked = rumorEvidence([art('a', 'Leaked photo shows new console', 'X', 10), art('b', 'Fact check: viral console photo is doctored image, fake image', 'Y', 1)])
    expect(rumorStatus(debunked, story(), { now }).status).toBe('debunked')
  })
  it('goes unresolved after 3 quiet days', () => {
    const ev = rumorEvidence([art('a', 'Insiders say merger talks stalled', 'X', 100)])
    expect(rumorStatus(ev, story({ lastUpdated: now - 100 * H }), { now, lastChange: now - 100 * H }).status).toBe('unresolved')
  })
})

describe('opportunities', () => {
  it('finds kinds and skips ordinary uses of words', () => {
    expect(opportunityKinds('Itch.io game jam opens with $5,000 in prizes')).toEqual(expect.arrayContaining(['contest']))
    expect(opportunityKinds('Slicer goes open source under the GPL')).toContain('free')
    expect(opportunityKinds('Senator says free speech is at stake')).toEqual([])
    expect(opportunityKinds('Foundation grant program accepting applications')).toContain('funding')
  })
  it('reads deadlines', () => {
    const d = findDeadline('Applications close Jan. 15, 2027 for the program', now)!
    expect(new Date(d.at).getMonth()).toBe(0)
    expect(new Date(d.at).getFullYear()).toBe(2027)
    const roll = findDeadline('The sale runs through March 3', now)!
    expect(new Date(roll.at).getFullYear()).toBe(2027)
    expect(findDeadline('No dates here', now)).toBeNull()
  })
})

describe('sports parsing', () => {
  it('parses a scoreboard', () => {
    const games = parseScoreboard(
      {
        events: [
          {
            id: '1',
            date: '2026-12-09T01:15Z',
            status: { type: { state: 'post', shortDetail: 'Final' } },
            competitions: [
              {
                venue: { fullName: 'Example Field' },
                broadcasts: [{ names: ['ESPN'] }],
                competitors: [
                  { homeAway: 'home', score: '24', winner: true, team: { displayName: 'Home Team', abbreviation: 'HOM' }, records: [{ summary: '9-4' }] },
                  { homeAway: 'away', score: '17', team: { displayName: 'Away Team', abbreviation: 'AWY' } }
                ]
              }
            ]
          }
        ]
      },
      'nfl'
    )
    expect(games[0]).toMatchObject({ state: 'post', detail: 'Final', venue: 'Example Field', broadcast: 'ESPN' })
    expect(games[0].home).toMatchObject({ name: 'Home Team', score: '24', record: '9-4', winner: true })
    expect(() => parseScoreboard({}, 'nfl')).toThrow()
  })
  it('parses nested standings', () => {
    const g = parseStandings({
      children: [{ name: 'Conference A', standings: { entries: [{ team: { displayName: 'T1', abbreviation: 'T1' }, stats: [{ name: 'wins', value: 10 }, { name: 'losses', value: 3 }, { name: 'ties', value: 0 }, { name: 'winPercent', displayValue: '.769' }] }] } }]
    })
    expect(g[0]).toMatchObject({ name: 'Conference A', rows: [{ team: 'T1', record: '10-3', pct: '.769' }] })
  })
})
