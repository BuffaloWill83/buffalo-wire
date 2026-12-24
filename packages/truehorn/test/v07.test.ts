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

import { parseObservation, parseScoreboard, sunTimes } from 'truehorn'

describe('weather details', () => {
  it('converts a station observation to US units', () => {
    const c = parseObservation({ properties: { timestamp: '2026-12-15T15:00:00Z', textDescription: 'Light Snow', temperature: { value: -4 }, windChill: { value: -10 }, dewpoint: { value: -6 }, relativeHumidity: { value: 85.4 }, windSpeed: { value: 24 }, windGust: { value: null }, windDirection: { value: 250 }, barometricPressure: { value: 101660 }, visibility: { value: 4023 } } }, 'Terre Haute (KHUF)')
    expect(c).toMatchObject({ station: 'Terre Haute (KHUF)', tempF: 25, feelsF: 14, dewpointF: 21, humidity: 85, windMph: 15, gustMph: null, windDir: 'WSW', pressureInHg: 30.02, visibilityMi: 2.5 })
  })
  it('computes sunrise and sunset for Terre Haute in December', () => {
    const { sunrise, sunset } = sunTimes(39.4667, -87.4139, new Date('2026-12-15T12:00:00Z'))
    // About 8:03 AM and 5:27 PM Eastern (13:03 and 22:27 UTC).
    expect(Math.abs(sunrise! - Date.parse('2026-12-15T13:03:00Z'))).toBeLessThan(10 * 60_000)
    expect(Math.abs(sunset! - Date.parse('2026-12-15T22:27:00Z'))).toBeLessThan(10 * 60_000)
  })
})

describe('scoreboard extras', () => {
  it('reads team colors, line scores, leaders and the down and distance', () => {
    const games = parseScoreboard({ events: [{ id: '1', date: '2026-12-14T18:00Z', status: { type: { state: 'in', shortDetail: '3rd 8:42' } }, competitions: [{
      situation: { downDistanceText: '2nd & 7 at IND 34', possession: '11', lastPlay: { text: 'Pass for 6 yards' } },
      leaders: [{ shortDisplayName: 'PASS', leaders: [{ displayValue: '18/26, 214 YDS', athlete: { shortName: 'A. Passer' }, team: { id: '11' } }] }],
      competitors: [
        { homeAway: 'home', score: '20', team: { id: '11', displayName: 'Home Team', abbreviation: 'HOM', color: '002c5f', alternateColor: 'a2aaad', logo: 'https://a.example/hom.png' }, linescores: [{ value: 7 }, { value: 6 }, { value: 7 }] },
        { homeAway: 'away', score: '17', team: { id: '22', displayName: 'Away Team', abbreviation: 'AWY', color: 'zzz' }, linescores: [{ value: 3 }, { value: 14 }, { value: 0 }] }
      ] }] }] }, 'nfl')
    const g = games[0]
    expect(g.home.color).toBe('#002c5f')
    expect(g.away.color).toBeNull()
    expect(g.home.periods).toEqual(['7', '6', '7'])
    expect(g.situation).toMatchObject({ text: '2nd & 7 at IND 34', possession: 'HOM', lastPlay: 'Pass for 6 yards' })
    expect(g.leaders?.[0]).toEqual({ photo: null, category: 'PASS', name: 'A. Passer', value: '18/26, 214 YDS', teamAbbr: 'HOM' })
  })
})

import { channelsOf, oddsOf, parseLeagueLogo, matchTeam, parseTeams } from '../src/art'
describe('sports art helpers', () => {
  it('reads channels, odds, league logos and matches teams', () => {
    expect(channelsOf({ broadcasts: [{ names: ['ESPN', 'ABC'] }], geoBroadcasts: [{ market: { type: 'National' }, media: { shortName: 'ESPN+' } }] })).toEqual(['ESPN', 'ABC', 'ESPN+'])
    expect(oddsOf({ odds: [{ details: 'KC -3.5', overUnder: 47.5 }] })).toBe('KC -3.5 · O/U 47.5')
    expect(oddsOf({})).toBeNull()
    expect(parseLeagueLogo({ leagues: [{ logos: [{ href: 'a.png', rel: ['full', 'default'] }, { href: 'b.png', rel: ['full', 'dark'] }] }] })).toEqual({ logo: 'a.png', dark: 'b.png' })
    const teams = parseTeams({ sports: [{ leagues: [{ teams: [{ team: { displayName: 'Indianapolis Colts', shortDisplayName: 'Colts', name: 'Colts', abbreviation: 'IND', logos: [{ href: 'colts.png' }] } }] }] }] })
    expect(matchTeam(teams, 'colts')?.logo).toBe('colts.png')
    expect(matchTeam(teams, 'IND')?.logo).toBe('colts.png')
  })
})

import { wikiPerson } from '../src/art'
import { athletePhoto } from '../src/fights'
describe('people photos', () => {
  it('finds a Wikipedia photo by surname, ignoring accents, and skips strangers', async () => {
    const pages = { query: { pages: { 1: { index: 1, title: 'Some Other Person', thumbnail: { source: 'x.jpg' } }, 2: { index: 2, title: 'Yair Rodríguez', thumbnail: { source: 'yair.jpg' } } } } }
    const fake = (async () => new Response(JSON.stringify(pages))) as unknown as typeof fetch
    expect(await wikiPerson('Yair Rodriguez', 'ufc', fake)).toBe('yair.jpg')
    expect(await wikiPerson('Nobody Here', 'ufc', fake)).toBeNull()
  })
  it('builds ESPN headshots from the competitor id when the athlete has none', () => {
    expect(athletePhoto({ id: '4350812', athlete: { displayName: 'A B' } }, 'mma')).toBe('https://a.espncdn.com/i/headshots/mma/players/full/4350812.png')
  })
})

import { parseWweEvents, wweTv } from '../src/wwe'
describe('wwe.com events', () => {
  const now = new Date(2026, 11, 15, 22, 0).getTime()
  const html = `
  <div class="trending"><a href="/event/worlds-collide-doomsday"><span>Worlds Collide: Doomsday</span><span>Tue Dec 15</span><span>Orlando, FL</span></a></div>
  <table><tr><th>Event</th><th>Date</th></tr>
  <tr><td><a href="/event/friday-night-smackdown-93">Friday Night SmackDown</a></td><td>Fri Dec 18</td><td>Hartford, CT</td><td>7:30 PM</td><td>PeoplesBank Arena</td><td><a href="https://ticketmaster.com/x">Tickets</a></td></tr>
  <tr><td><a href="/event/guerra-de-titanes"></a></td><td>Sat Dec 19</td><td>Guadalajara, JAL</td><td>7:00 PM</td><td>Arena Guadalajara</td></tr>
  <tr><td><a href="/event/holiday-live-tour-9">Holiday Live Tour</a></td><td>Thu Dec 17</td><td>Trenton, NJ</td><td>7:30 PM</td><td>CURE Insurance Arena</td></tr>
  <tr><td><a href="/event/royal-rumble-2027">Royal Rumble</a></td><td>Sat Jan 30</td><td>Atlanta, GA</td><td>6:00 PM</td><td>State Farm Arena</td></tr>
  </table>`
  it('reads name, date, time, city, venue and TV, sorted by date', () => {
    const ev = parseWweEvents(html, now)
    expect(ev.map((e) => e.id)).toEqual(['worlds-collide-doomsday', 'holiday-live-tour-9', 'friday-night-smackdown-93', 'guerra-de-titanes', 'royal-rumble-2027'])
    const sd = ev.find((e) => e.id === 'friday-night-smackdown-93')!
    expect(sd).toMatchObject({ name: 'Friday Night SmackDown', date: 'Fri Dec 18', time: '7:30 PM', city: 'Hartford, CT', venue: 'PeoplesBank Arena', tv: ['USA Network'], url: 'https://www.wwe.com/event/friday-night-smackdown-93' })
    expect(ev.find((e) => e.id === 'guerra-de-titanes')!.name).toBe('Guerra De Titanes')
    expect(ev.find((e) => e.id === 'royal-rumble-2027')!.day).toBe(new Date(2027, 0, 30).getTime())
    expect(ev[0]).toMatchObject({ name: 'Worlds Collide: Doomsday', city: 'Orlando, FL', tv: ['The CW'] })
  })
  it('knows WWE TV homes', () => {
    expect(wweTv('Monday Night RAW')).toEqual(['Netflix'])
    expect(wweTv('Holiday Live Tour')).toEqual([])
  })
})

import { parseBoxingSchedule } from '../src/boxing'
describe('ESPN boxing schedule', () => {
  it('reads headings and bouts, merging the key-dates repeat', () => {
    const now = new Date(2026, 11, 15).getTime()
    const html = `<h2>Key dates</h2><h3>Dec. 19: San Francisco (DAZN)</h3><ul><li><b>Title fight:</b> Devin Haney vs. Liam Paro, 12 rounds, for the IBF welterweight title</li></ul>
      <h2>Full schedule</h2><h3>Dec. 19: San Francisco (DAZN)</h3><ul><li><b>Title fight:</b> Devin Haney vs. Liam Paro, 12 rounds, for the IBF welterweight title</li><li>Brian Norman Jr. vs. Abel Ramos, 10 rounds, welterweights</li></ul>
      <h3>Dec. 24: Dubai, United Arab Emirates (Prime Video and DAZN)</h3><ul><li>Jake Paul vs. Cedric Doumbe, 8 rounds, cruiserweights</li></ul>
      <h3>Jan. 9: San Juan, Puerto Rico</h3><ul><li>A Boxer vs. B Boxer, 10 rounds, lightweights</li></ul>`
    const ev = parseBoxingSchedule(html, now)
    expect(ev.length).toBe(3)
    expect(ev[0]).toMatchObject({ name: 'Devin Haney vs. Liam Paro', venue: 'San Francisco', tv: ['DAZN'], dateOnly: true })
    expect(ev[0].bouts.length).toBe(2)
    expect(ev[0].bouts[0].note).toBe('Title fight · 12 rounds, for the IBF welterweight title')
    expect(ev[1].tv).toEqual(['Prime Video', 'DAZN'])
    expect(new Date(ev[2].start).getFullYear()).toBe(2027)
    expect(ev[2].tv).toEqual([])
  })
})
