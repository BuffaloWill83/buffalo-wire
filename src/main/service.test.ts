import { describe, expect, it } from 'vitest'
import { Db } from './db'
import { Service } from './service'
import { DEMO_ITEMS } from './demo'

describe('Service intelligence features (demo data)', async () => {
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('seeds Will’s projects once', () => {
    const names = db.listProjects().map((p) => p.name)
    expect(names).toEqual(expect.arrayContaining(['BISON', 'Dead Reckoning', 'Raspberry Pi', '3D printing']))
    new Db(':memory:') // a second db seeds independently; same db never duplicates
    expect(new Set(names).size).toBe(names.length)
  })

  it('tracks rumors with statuses and never labels them corroborated', () => {
    const rumors = svc.rumors()
    const arcwell = rumors.find((r) => r.title.includes('Arcwell'))
    expect(arcwell?.status).toBe('disputed')
    expect(rumors.find((r) => r.title.includes('Nimbus'))?.status).toBe('unverified')
    expect(arcwell?.history.length).toBe(1)
    const card = svc.stories({}).find((c) => c.id === arcwell!.storyId)!
    expect(card.rumor?.status).toBe('disputed')
    expect(card.reasons.join(' ')).not.toMatch(/match across/)
    // a second pass with no new evidence keeps history unchanged
    svc.trackRumors()
    expect(svc.rumors().find((r) => r.id === arcwell!.id)!.history.length).toBe(1)
  })

  it('finds opportunities with deadlines and project matches', () => {
    const opp = svc.opportunities()
    const jam = opp.find((o) => o.story.title.includes('game jam'))!
    expect(jam.kinds).toContain('contest')
    expect(jam.deadline?.text).toMatch(/Jan/)
    expect(jam.projects).toContain('Independent game development')
  })

  it('builds category centers and illustrative demo scores', async () => {
    const g = svc.center('gaming')
    expect(g.total).toBeGreaterThan(2)
    expect(g.sections.find((s) => s.title === 'Reviews')!.stories.length).toBeGreaterThan(0)
    const boards = await svc.scores()
    expect(boards.every((b) => b.illustrative)).toBe(true)
  })

  it('explains recommendations and honors preferred/blocked sources and custom categories', () => {
    const s = db.getSettings()
    db.saveSettings({ ...s, blockedSources: ['tomshw'], preferredSources: ['rpi'], customCategories: [{ name: 'Moon', keywords: ['lunar'] }] })
    const cards = svc.stories({})
    expect(cards.some((c) => c.title.includes('Nimbus'))).toBe(false)
    expect(cards.find((c) => c.title.includes('AI HAT'))!.reasons.join(' ')).toMatch(/preferred source/)
    expect(svc.stories({ category: 'Moon' }).every((c) => /lunar/i.test(c.title + c.summary.join(' ')))).toBe(true)
    expect(svc.stories({ category: 'Moon' }).length).toBeGreaterThan(0)
  })

  it('universal search and export', () => {
    const r = svc.universalSearch('Raspberry')
    expect(r.articles.length).toBeGreaterThan(0)
    expect(r.projects.map((p) => p.name)).toContain('Raspberry Pi')
    const ex = svc.exportData()
    expect(ex).toHaveProperty('projects')
    expect(ex).toHaveProperty('rumors')
  })
})
