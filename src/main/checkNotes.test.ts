import { expect, it, vi } from 'vitest'
import { CHECK_MODEL, processItem } from 'truehorn'
import { Db } from './db'
import { Service } from './service'

const GOOD = 'The council approved a budget that adds 12 firefighters.'
const SWAP = 'The union sued the mayor over overtime pay.'
const TEXT = 'The council approved a budget on Tuesday that adds 12 firefighters. The mayor sued the union over overtime pay. '.repeat(6)

function setup(note: string, models = ['qwen3:4b', CHECK_MODEL], free = async () => true) {
  const db = new Db(':memory:')
  const a = processItem({ sourceId: 'ap', url: 'https://example.com/1', title: 'Council approves budget with firefighters', description: TEXT, publishedAt: Date.now() - 3600_000, categories: [] }, null, Date.now())
  db.saveArticle(a)
  const svc = new Service(db, vi.fn(), undefined, async () => true, async () => true, free)
  const ai = { detect: async () => ({ available: true, provider: 'x', models, activeModel: 'qwen3:4b', message: '' }), sameRoles: vi.fn(async (line: string) => line !== SWAP), unload: vi.fn(async () => {}) }
  Object.assign(svc as object, { ai })
  svc.markOpinion(a.id, null) // builds the stories
  const id = db.listStories()[0].id
  db.saveNote(id, 'qwen3:4b', note)
  return { db, svc, ai, id }
}

it('takes out the swapped line, keeps the rest, and checks each analysis once', async () => {
  const t = setup(`WHY IT MATTERS: ${GOOD} ${SWAP}`)
  // The quick rule may already hide it; the larger model is asked about whatever is left.
  expect(await t.svc.checkNotes()).toMatchObject({ checked: 1, stopped: 'done' })
  const v = await t.svc.impactNote(t.id)
  expect(v.sections.whyItMatters).toBe(GOOD)
  expect(v.checked).toBe(CHECK_MODEL)
  expect(t.ai.unload).toHaveBeenCalledWith(CHECK_MODEL)
  const calls = t.ai.sameRoles.mock.calls.length
  await t.svc.checkNotes()
  expect(t.ai.sameRoles).toHaveBeenCalledTimes(calls)
})

it('removes only what the model rejects, and throws an analysis away when nothing is left', async () => {
  const t = setup(`WHY IT MATTERS: ${GOOD}`)
  t.ai.sameRoles.mockResolvedValue(false)
  expect(await t.svc.checkNotes()).toEqual({ checked: 1, removed: 1, stopped: 'done' })
  expect(t.db.getNote(t.id)).toBeNull()
  // The Self-check page shows what was taken out, so it can be judged.
  expect((await t.svc.selfCheck()).rows.find((r) => r.name === 'Who-did-what check')?.detail).toContain(GOOD)
  expect(t.svc.aiState(t.id).state).toBe('unclear')
})

it('does nothing without the larger model, and waits while the graphics card is busy', async () => {
  const none = setup(`WHY IT MATTERS: ${GOOD}`, ['qwen3:4b'])
  expect((await none.svc.checkNotes()).stopped).toBe('off')
  const busy = setup(`WHY IT MATTERS: ${GOOD}`, undefined, async () => false)
  expect((await busy.svc.checkNotes()).stopped).toBe('busy')
  expect(busy.db.getNote(busy.id)?.checked).toBeNull()
  expect(none.ai.sameRoles).not.toHaveBeenCalled()
})
