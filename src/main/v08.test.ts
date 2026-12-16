import { describe, expect, it } from 'vitest'
import type { Game } from 'truehorn'
import { Db } from './db'
import { scoreChanges, Service, sideOf } from './service'
import { DEMO_ITEMS } from './demo'

const line = (name: string, abbr: string, score: string | null, winner = false) => ({ name, abbr, score, record: null, logo: null, winner })
const game = (state: Game['state'], h: string | null, a: string | null, detail = '2nd Quarter', winner = false): Game => ({
  id: 'g1', league: 'nfl', state, detail, start: Date.now(), home: line('Indianapolis Colts', 'IND', h, winner), away: line('Houston Texans', 'HOU', a), venue: null, broadcast: 'CBS'
})
const prefs = { start: true, scores: true, final: true }

describe('score alerts', () => {
  it('finds a followed team by full name, nickname or abbreviation', () => {
    const g = game('pre', null, null)
    expect(sideOf(g, 'Indianapolis Colts')).toBe('home')
    expect(sideOf(g, 'Colts')).toBe('home')
    expect(sideOf(g, 'HOU')).toBe('away')
    expect(sideOf(g, 'Chicago Bears')).toBeNull()
  })
  it('alerts start, score changes and the final, as chosen', () => {
    const pre = { state: 'pre' as const, home: null, away: null, soon: false }
    expect(scoreChanges(pre, game('pre', null, null), true, prefs)).toEqual(['soon'])
    expect(scoreChanges({ ...pre, soon: true }, game('in', '0', '0'), false, prefs)).toEqual(['start'])
    const live = { state: 'in' as const, home: '7', away: '3', soon: false }
    expect(scoreChanges(live, game('in', '14', '3'), false, prefs)).toEqual(['score'])
    expect(scoreChanges(live, game('in', '14', '3'), false, { ...prefs, scores: false })).toEqual([])
    expect(scoreChanges(live, game('in', '7', '3'), false, prefs)).toEqual([])
    expect(scoreChanges(live, game('post', '21', '17', 'Final', true), false, prefs)).toEqual(['final'])
  })
  it('only alerts late close games when asked', () => {
    const live = { state: 'in' as const, home: '7', away: '3', soon: false }
    expect(scoreChanges(live, game('in', '14', '3', '2nd Quarter'), false, prefs, true)).toEqual([])
    expect(scoreChanges(live, game('in', '14', '10', '4th Quarter'), false, prefs, true)).toEqual(['score'])
  })
})

describe('database upkeep and diagnostics (demo data)', async () => {
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('cleans up without touching saved stories', () => {
    const story = svc.stories({})[0]
    svc.setSaved(story.id, true)
    const r = db.maintain(1, Date.now() + 30 * 86400_000, true)
    expect(r.compacted).toBe(true)
    expect(db.counts().articles).toBe(0)
    expect(db.listSaved().length).toBe(1)
  })
  it('writes a diagnostics report', async () => {
    svc.reportImageFail('https://a.espncdn.com/missing.png')
    const { text } = await svc.diagnostics({ version: '0.8.0', platform: 'test', errorLog: '' })
    expect(text).toContain('Buffalo Wire diagnostics')
    expect(text).toContain('missing.png')
    expect(text).toContain('== Feeds that need attention ==')
  })
  it('shows illustrative My teams cards and Power Slap events in demo mode', async () => {
    const t = await svc.myTeams()
    expect(t.illustrative).toBe(true)
    expect(t.cards[0].live?.state).toBe('in')
    const slap = await svc.powerSlap()
    expect(slap.upcoming.length).toBe(1)
    expect(slap.past.length).toBe(1)
  })
})
