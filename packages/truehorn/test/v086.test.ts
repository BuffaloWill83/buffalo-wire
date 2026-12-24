import { describe, expect, it } from 'vitest'
import { fetchScoreboard, LEAGUES, parseStandings } from '../src/sports'
import { parseWweEvents } from '../src/wwe'
import { aheadSentences, claimAsFact } from '../src/ai/ollama'

const now = Date.parse('2026-12-24T17:00:00Z')
const nba = LEAGUES.find((l) => l.id === 'nba')!
const board = (ids: string[], state: string, calendar?: string[]) => ({
  leagues: calendar ? [{ calendarType: 'day', calendarIsWhitelist: true, calendar }] : [],
  events: ids.map((id) => ({ id, date: '2026-12-23T00:00Z', status: { type: { state } }, competitions: [{ competitors: [{ homeAway: 'home', team: { displayName: 'A' } }, { homeAway: 'away', team: { displayName: 'B' } }] }] }))
})

describe('schedules and results', () => {
  it('asks for one day at a time, and only days the league plays', async () => {
    const asked: string[] = []
    const f = (async (u: string) => {
      const d = /dates=([^&]+)/.exec(u)?.[1]
      asked.push(d ?? 'plain')
      return Response.json(d ? board(['g' + d], 'post') : board(['today'], 'pre', ['2026-12-20T08:00Z', '2026-12-22T08:00Z', '2027-01-02T08:00Z']))
    }) as unknown as typeof fetch
    const games = await fetchScoreboard(nba, f, 'results', now)
    expect(asked.sort()).toEqual(['20261220', '20261222', 'plain'])
    expect(games.map((g) => g.id).sort()).toEqual(['g20261220', 'g20261222', 'today'])
  })
  it('reports a failure instead of showing an empty list', async () => {
    const f = (async (u: string) => (/dates=/.test(u) ? new Response('{}', { status: 400 }) : Response.json(board(['today'], 'pre')))) as unknown as typeof fetch
    await expect(fetchScoreboard({ ...nba, id: 'x' }, f, 'results', now)).rejects.toThrow('HTTP 400')
  })
  it('puts standings in order and uses the full record', () => {
    const row = (team: string, gb: string, overall: string) => ({ team: { displayName: team }, stats: [{ name: 'wins', value: 9 }, { name: 'gamesBehind', displayValue: gb }, { name: 'overall', displayValue: overall }] })
    const g = parseStandings({ name: 'North', standings: { entries: [row('Third', '4.5', '4-9-1'), row('First', '-', '9-5'), row('Second', '0.5', '8-5-1, 57 PTS')] } })
    expect(g[0].rows.map((r) => `${r.team} ${r.record}`)).toEqual(['First 9-5', 'Second 8-5-1', 'Third 4-9-1'])
  })
  it('reads the current wwe.com event rows', () => {
    const row = (slug: string, name: string, day: string, date: string, city: string, venue: string) => `<tr><td><h2><a href="/event/${slug}">${name}</a></h2><p><span><time datetime="x">${day}</time></span> <span><time>${date}</time></span></p><p>${city}</p><p><time>7:30 PM</time> | ${venue}</p><a href="/event/${slug}">Event Details</a> <a href="https://t.example">Tickets</a></td></tr>`
    const ev = parseWweEvents(`<table>${row('monday-night-raw-96', 'Monday Night RAW', 'Monday', 'Feb 22', 'Indianapolis, IN', 'Gainbridge Fieldhouse')}${row('friday-night-smackdown-9', '', 'Friday', 'Jan 15', 'Brussels, Belgium,', 'Forest National')}</table>`, now)
    expect(ev[0]).toMatchObject({ name: 'Friday Night Smackdown', city: 'Brussels, Belgium', venue: 'Forest National', date: 'Fri Jan 15' })
    expect(ev[1]).toMatchObject({ name: 'Monday Night RAW', city: 'Indianapolis, IN', time: '7:30 PM', tv: ['Netflix'] })
  })
})

describe('AI analysis', () => {
  const article = 'The bill delays changes to food payments. "The party ripped food assistance away from 2 million children," a senator said. The minister claimed the previous government cancelled the strike. The vote is scheduled for Tuesday in the lower house of parliament.'
  it("drops somebody's claim repeated as fact", () => {
    expect(claimAsFact('The bill affects food payments for 2 million children.', article)).toBe(true)
    expect(claimAsFact('The previous government cancelled the strike.', article)).toBe(true)
    expect(claimAsFact('The minister claimed the previous government cancelled the strike.', article)).toBe(false)
    expect(claimAsFact('The bill delays changes to food payments.', article)).toBe(false)
  })
  it("offers only the article's own sentences about what is ahead", () => {
    expect(aheadSentences('Parliament vote on food payments bill', [article + ' "It will be a very long and difficult winter for all of us here," she said.'])).toEqual(['The vote is scheduled for Tuesday in the lower house of parliament.'])
    // Old news under a headline that says it has happened since.
    expect(aheadSentences('Jordan executes three men over church attack', ['Jordan will soon execute three men sentenced to death over a church attack.'])).toEqual([])
  })
})

describe('grouping', () => {
  it('keeps look-alike events in different places apart', async () => {
    const { clusterArticles } = await import('truehorn')
    const mk = (id: string, title: string, text: string) => ({ id, title, text, publishedAt: now, duplicateOf: null }) as never
    const cop = 'A driver suspected of DUI struck and killed an officer. The victim, named as Karson Wheeler, was hit near Pittsburg in California, said commissioner Sean Duryee.'
    const airmen = 'A driver suspected of DUI struck and killed two airmen. The victims were stationed at Davis-Monthan near Tucson in Arizona, and the driver of the Seltos was held in Pima, said Patterson.'
    const more = 'A driver suspected of DUI struck and killed an officer. Tributes were paid to Karson Wheeler in Pittsburg on Monday, with Sean Duryee and Gavin Newsom in California.'
    const got = clusterArticles([mk('a', 'Officer killed by suspected DUI driver', cop), mk('b', 'Airmen killed in suspected DUI crash', airmen), mk('c', 'Officer killed by suspected DUI driver mourned', more)])
    expect(got.map((c) => c.map((a) => a.id).join('')).sort()).toEqual(['ac', 'b'])
  })
})
