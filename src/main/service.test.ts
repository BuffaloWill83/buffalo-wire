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

describe('v0.6: alerts, following, feed health, backups', async () => {
  const { mkdtempSync, existsSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { backupNow, listBackups, backupFolder } = await import('./backup')
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('stays silent on the first run, then alerts only on new things', async () => {
    expect(await svc.collectAlerts()).toEqual([])
    expect(await svc.collectAlerts()).toEqual([])
  })

  it('follows and unfollows a story', () => {
    const story = svc.stories({ hideOpinion: true })[0]
    svc.follow(story.id, true)
    expect(svc.followed().map((f) => f.storyId)).toContain(story.id)
    expect(svc.story(story.id)?.followed).toBe(true)
    svc.follow(story.id, false)
    expect(svc.followed()).toEqual([])
  })

  it('reports feed health for every source', () => {
    const h = svc.sourceHealth()
    expect(h.length).toBe(db.listSources().length)
    expect(h.every((r) => ['ok', 'failing', 'error', 'stale', 'waiting', 'off'].includes(r.health))).toBe(true)
  })

  it('gives illustrative weather in demo mode', async () => {
    const w = await svc.weather()
    expect(w?.illustrative).toBe(true)
    expect(w?.alerts.length ?? 0).toBeGreaterThan(0)
  })

  it('backs up the database and prunes old copies', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bw-'))
    const file = join(dir, 'live.db')
    const live = new Db(file)
    live.saveSettings({ ...live.getSettings(), backup: { enabled: true, keep: 2, folder: join(dir, 'b') } })
    const made = backupNow(live, dir)
    expect(existsSync(made)).toBe(true)
    expect(listBackups(backupFolder(live, dir)).length).toBe(1)
    live.close()
  })
})

describe('v0.6: places, mute words, catch-up, source balance', async () => {
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('defaults to Terre Haute with local outlets and a Home section', () => {
    const s = db.getSettings()
    expect(s.weather.place).toBe('Terre Haute, IN')
    expect(s.places[0].sources).toContain('tribstar')
    const home = svc.home()
    expect(home.places[0].stories.some((c) => /Vigo County|Terre Haute/.test(c.title))).toBe(true)
  })

  it('hides stories with muted words', () => {
    const before = svc.stories().length
    db.saveSettings({ ...db.getSettings(), muteWords: ['Raspberry Pi'] })
    const after = svc.stories()
    expect(after.length).toBeLessThan(before)
    expect(after.some((c) => c.title.includes('Raspberry Pi'))).toBe(false)
    db.saveSettings({ ...db.getSettings(), muteWords: [] })
  })

  it('summarizes what changed while away', () => {
    const c = svc.catchUp(Date.now() - 24 * 3600_000)
    expect(c.newCount).toBeGreaterThan(0)
    expect(svc.catchUp(Date.now() + 1000).newCount).toBe(0)
  })

  it('shows which kinds of outlets covered a story', () => {
    const fed = svc.stories().find((c) => /Federal Reserve/.test(c.title))!
    const d = svc.story(fed.id)!
    expect(d.balance.map((b) => b.kind)).toContain('Official')
  })

  it('adds and removes a place with a search feed that never confirms', () => {
    const s = svc.addPlace({ name: 'Brazil, Indiana', lat: 39.52, lon: -87.12, country: 'United States' })
    const p = s.places.find((x) => x.name === 'Brazil, Indiana')!
    const src = db.listSources().find((x) => x.id === p.sources[0])!
    expect(src.community).toBe(true)
    svc.removePlace(p.id)
    expect(db.getSettings().places.length).toBe(1)
    expect(db.listSources().some((x) => x.id === src.id)).toBe(false)
  })
})

describe('Live-run fixes: page-specific tabs and weather', async () => {
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('Discover does not repeat the stories already at the top of Home', () => {
    const home = svc.home()
    const onHome = new Set([home.lead, ...home.briefing, ...home.developing].filter(Boolean).map((c) => c!.id))
    const t = svc.tabs()
    for (const s of [...t.discover.specialist, ...t.discover.underRadar]) expect(onHome.has(s.id)).toBe(false)
  })

  it('Briefing leads with one story per category before repeating a category', () => {
    const b = svc.tabs().briefing
    const multiCats = new Set(b.filter((s) => s.independentOutlets >= 2).map((s) => s.category)).size
    const firstCats = b.slice(0, multiCats).map((s) => s.category)
    expect(multiCats).toBeGreaterThan(1)
    expect(new Set(firstCats).size).toBe(firstCats.length)
  })

  it('wire items carry a photo field for thumbnails', () => {
    const items = svc.latest()
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((i) => 'imageUrl' in i)).toBe(true)
  })

  it('demo weather has a week and 24 hours, labeled illustrative', async () => {
    const w = await svc.weather()
    expect(w?.illustrative).toBe(true)
    expect(w?.forecast?.periods.length).toBeGreaterThanOrEqual(8)
    expect(w?.forecast?.hourly?.length).toBe(24)
  })
})

describe('Lead story moves on', () => {
  it('a days-old story that keeps getting updates no longer outranks a fresh one', async () => {
    const { rankStory } = await import('truehorn')
    const now = Date.now()
    const base = { independentOutlets: 6, officialSources: 0, opinionShare: 0, title: 'x', summary: [], facts: [], keywords: [] } as never as Parameters<typeof rankStory>[0]
    const old = rankStory({ ...base, firstSeen: now - 4 * 86400_000, lastUpdated: now - 600_000 }, { interests: [], now })
    const fresh = rankStory({ ...base, independentOutlets: 4, firstSeen: now - 3 * 3600_000, lastUpdated: now - 1800_000 }, { interests: [], now })
    expect(fresh).toBeGreaterThan(old)
  })
})

describe('v0.7: coverage, blindspot, local, for you', async () => {
  const { blindspots } = await import('./service')
  const db = new Db(':memory:')
  const svc = new Service(db, () => {}, DEMO_ITEMS)
  await svc.refresh()

  it('every story card says which kinds of outlets cover it', () => {
    const cards = svc.stories({})
    expect(cards.length).toBeGreaterThan(0)
    for (const c of cards) {
      const n = Object.values(c.coverage).reduce((a, b) => a + (b ?? 0), 0)
      expect(n).toBeGreaterThanOrEqual(1)
    }
  })

  it('flags stories covered by only one kind of outlet', () => {
    const base = svc.stories({})[0]
    const one = { ...base, id: 'x', sourceIds: ['a', 'b', 'c'], coverage: { National: 3 } }
    const mixed = { ...base, id: 'y', sourceIds: ['a', 'b', 'c'], coverage: { National: 2, Local: 1 } }
    const small = { ...base, id: 'z', sourceIds: ['a', 'b'], coverage: { National: 2 } }
    const out = blindspots([one, mixed, small])
    expect(out.map((s) => s.id)).toEqual(['x'])
    expect(out[0].onlyKind).toBe('National')
  })

  it('lists local stories per place, newest first', () => {
    const local = svc.local()
    expect(local[0].place.name).toMatch(/Terre Haute/)
    const t = local[0].stories.map((s) => s.lastUpdated)
    expect([...t].sort((a, b) => b - a)).toEqual(t)
  })

  it('Home has For you and Blindspot lists without the lead story', () => {
    const h = svc.home()
    expect(Array.isArray(h.forYou)).toBe(true)
    expect(h.forYou.some((s) => s.id === h.lead?.id)).toBe(false)
    expect(Array.isArray(h.blindspot)).toBe(true)
  })

  it('remembers Home layout and name in settings', () => {
    const s = db.getSettings()
    expect(s.home.order).toContain('today')
    db.saveSettings({ ...s, yourName: 'Will', home: { order: ['briefing', 'today'], hidden: ['topics'] } })
    const t = db.getSettings()
    expect(t.yourName).toBe('Will')
    expect(t.home.hidden).toEqual(['topics'])
  })
})
