import { describe, expect, it, vi } from 'vitest'
import { processItem } from 'truehorn'
import { Db } from './db'
import { Service } from './service'
import { gpuHasRoom } from './aiSetup'

const BODY = 'I should say I loved this phone, and you should too. The screen is wonderful. The battery lasted two days when I tried it at home. My old one never did. The company said it sold 4 million of them in March. It ships in three colors. The price has not changed since last year, according to the company. '.repeat(2)

function setup(answer: 'news' | 'opinion', room = true) {
  const db = new Db(':memory:')
  const now = Date.now()
  const add = (url: string, title: string, description: string) => {
    const a = processItem({ sourceId: 'verge', url, title, description, publishedAt: now - 3600_000, categories: [] }, null, now)
    a.opinion = { score: 0.4, isOpinion: false, reasons: ['Subjective language (50%)'] }
    db.saveArticle(a)
    return a.id
  }
  const id = add('https://example.com/phone', 'Two weeks with the new phone', BODY)
  const emit = vi.fn()
  const svc = new Service(db, emit, undefined, async () => true, async () => room)
  const judge = vi.fn(async () => answer)
  Object.assign(svc as object, { ai: { detect: async () => ({ available: true, provider: 'x', models: ['m'], activeModel: 'm', message: '' }), judgeOpinion: judge } })
  return { db, id, svc, judge, emit, add }
}

describe('AI second opinion on borderline articles', () => {
  it('saves the answer, rebuilds stories, and never asks twice', async () => {
    const t = setup('opinion')
    expect(await t.svc.reviewOpinions()).toEqual({ asked: 1, changed: 1 })
    const o = t.db.getArticles([t.id])[0].opinion
    expect(o).toMatchObject({ isOpinion: true, ai: 'opinion', score: 0.4 })
    expect(o.reasons[0]).toMatch(/Local AI/)
    expect(t.db.listStories()[0].opinionShare).toBe(1)
    expect(t.emit).toHaveBeenCalledWith('refreshed', expect.anything())
    expect(await t.svc.reviewOpinions()).toEqual({ asked: 0, changed: 0 })
    expect(t.judge).toHaveBeenCalledTimes(1)
  })
  it('leaves clear-cut and very short articles to the rules', async () => {
    const t = setup('news')
    t.db.saveArticle({ ...t.db.getArticles([t.id])[0], opinion: { score: 0.95, isOpinion: true, reasons: [] } })
    t.add('https://example.com/short', 'Short', 'Just a teaser.')
    expect(await t.svc.reviewOpinions()).toEqual({ asked: 0, changed: 0 })
  })
  it('waits while something else is using the graphics card', async () => {
    const t = setup('opinion', false)
    expect(await t.svc.reviewOpinions()).toEqual({ asked: 0, changed: 0 })
    expect(t.judge).not.toHaveBeenCalled()
  })
  it('does nothing when AI is switched off', async () => {
    const t = setup('opinion')
    const s = t.db.getSettings()
    t.db.saveSettings({ ...s, ai: { ...s.ai, enabled: false } })
    expect((await t.svc.reviewOpinions()).asked).toBe(0)
  })
})

it('checks free graphics memory before loading a model', async () => {
  const off = 'http://127.0.0.1:1'
  expect(await gpuHasRoom(off, async () => 1300)).toBe(false)
  expect(await gpuHasRoom(off, async () => 5000)).toBe(true)
  expect(await gpuHasRoom(off, async () => null)).toBe(true)
})

it('saving a stored article again updates its photo', () => {
  const t = setup('news')
  const a = t.db.getArticles([t.id])[0]
  t.db.saveArticle({ ...a, imageUrl: 'https://example.com/p.jpg' })
  expect(t.db.getArticles([t.id])[0].imageUrl).toBe('https://example.com/p.jpg')
})
