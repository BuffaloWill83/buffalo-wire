import { describe, expect, it, vi } from 'vitest'
import { askTerms, checkAnswer, findPassages, findProof, learnFrom, madeUpTime, mixedUp, processItem, withLearned, type AskArticle, type OpinionVerdict } from 'truehorn'
import { ALL_PAGES, isQuestion, keyOf, NAV, routeOf } from '../renderer/src/nav'
import { Db } from './db'
import { Service } from './service'

const LEBANON = 'Hezbollah says the explosives were intended for the fight against Israel, which it has battled in two recent wars and whose forces occupy swathes of southern Lebanon. Thousands of supporters gathered in Beirut on Sunday.'

describe('who did what', () => {
  it('catches the swap seen on a real analysis', () => {
    expect(mixedUp('Hezbollah, an Iran-backed group that has fought Israel in recent wars and occupies parts of southern Lebanon, claims the explosives were meant for fighting Israel.', LEBANON)).toMatchObject({ claimed: 'Hezbollah', actual: 'Israel' })
  })
  it('catches a plain reversal, active or passive', () => {
    const vance = "Some of McEntee's supporters disrupted Vice President JD Vance's speech on Saturday."
    expect(mixedUp("Vice President JD Vance's supporters disrupted a speech by McEntee.", vance)).not.toBeNull()
    expect(mixedUp('Melania Trump was accused by a Republican of making baseless lies.', 'First lady Melania Trump on Monday accused a Republican congressman of spreading "baseless lies".')).not.toBeNull()
  })
  it('leaves right sentences alone, however they are put', () => {
    const vance = "Some of McEntee's supporters disrupted Vice President JD Vance's speech on Saturday."
    expect(mixedUp("McEntee's supporters disrupted Vance's speech.", vance)).toBeNull()
    expect(mixedUp("Vance's speech was disrupted by McEntee supporters.", vance)).toBeNull()
    expect(mixedUp('Israeli forces occupy parts of southern Lebanon.', LEBANON)).toBeNull()
    expect(mixedUp('Russian drones hit two towns in Ukraine.', 'Ukraine said Russia hit two towns overnight.')).toBeNull()
  })
})

it('catches a time the article never gives', () => {
  const game = 'Green Bay blew out Chicago in Week 5 by a score of 31-7.'
  expect(madeUpTime('The Packers beat the Bears 31-7 in Week 5 last season.', game)).toBe(true)
  expect(madeUpTime('The Packers beat the Bears 31-7 in Week 5.', game)).toBe(false)
  expect(madeUpTime('A vote is due next week.', 'The council votes next week.')).toBe(false)
})

describe('proof for each line', () => {
  const src = [{ id: 'a1', sourceName: 'AP', url: 'https://ap.example/1', text: `${LEBANON} The army arrested 14 people near the airport road.` }]
  it('finds the sentence behind a line', () => {
    expect(findProof('The army arrested 14 people near the airport.', src)).toMatchObject({ articleId: 'a1', match: 'close', quote: 'The army arrested 14 people near the airport road.' })
  })
  it('says so when nothing comes close', () => {
    expect(findProof('Analysts expect higher oil prices across European markets.', src)).toBeNull()
  })
})

const verdict = (score: number, more: Partial<OpinionVerdict> = {}): OpinionVerdict => ({ score, isOpinion: score >= 0.6, reasons: [], ...more })
describe('learning from corrected labels', () => {
  const mark = { url: 'https://x.example/sports/hot-takes/a', source: 'x', title: 'Why the Bears blew it', label: 'opinion' as const, byline: 'Jo Fields' }
  const like = { url: 'https://x.example/2026/12/24/other', sourceId: 'x', title: 'Another one', byline: 'By Jo Fields' }
  it('matches the writer, a series or a named section at the same outlet only', () => {
    expect(learnFrom(like, [mark])).toMatchObject({ label: 'opinion', count: 1 })
    expect(learnFrom({ ...like, byline: '', url: 'https://x.example/sports/hot-takes/b' }, [mark])?.why).toContain('hot-takes')
    expect(learnFrom({ ...like, sourceId: 'y' }, [mark])).toBeNull()
    // "/sports/" and "/news/" hold everything, so they prove nothing.
    expect(learnFrom({ ...like, byline: 'Staff', url: 'https://x.example/sports/c' }, [{ ...mark, url: 'https://x.example/sports/d', byline: 'Staff' }])).toBeNull()
  })
  it('does not take a byline that only names the outlet for a writer', () => {
    for (const [sourceId, byline] of [['fox', 'Fox News'], ['france24', 'FRANCE 24'], ['aljazeera', 'Al Jazeera'], ['cbc', 'The Canadian Press'], ['pbs', 'By —'], ['guardian', 'Guardian staff reporter']])
      expect(learnFrom({ ...like, sourceId, byline }, [{ ...mark, source: sourceId, byline }]), byline).toBeNull()
  })
  it('one correction settles only borderline articles, two settle the rest, and disagreement settles nothing', () => {
    const one = learnFrom(like, [mark])
    const two = learnFrom(like, [mark, { ...mark, url: 'https://x.example/z' }])
    expect(withLearned(verdict(0.3), one)).toMatchObject({ isOpinion: true, learned: 'opinion' })
    expect(withLearned(verdict(0), one).isOpinion).toBe(false)
    expect(withLearned(verdict(0), two).isOpinion).toBe(true)
    expect(learnFrom(like, [mark, { ...mark, url: 'https://x.example/z', label: 'news' }])).toBeNull()
    expect(withLearned(verdict(0, { user: 'news', isOpinion: false }), two)).toMatchObject({ user: 'news', isOpinion: false })
  })
  it('is taken back completely', () => {
    const v = withLearned(verdict(0.3, { reasons: ['Subjective language (40%)'] }), learnFrom(like, [mark]))
    expect(withLearned(v, null)).toEqual(verdict(0.3, { reasons: ['Subjective language (40%)'] }))
  })
})

const BODY = 'The council in Terre Haute approved a new budget on Tuesday by a vote of 7 to 2. It adds 12 firefighters and cuts the road fund by $2 million, the city said. Mayor Brandon Sakbun will sign it on Friday. '.repeat(3)
function setup(mayGoOn: () => Promise<boolean> = async () => true) {
  const db = new Db(':memory:')
  const t = Date.now() - 3600_000
  const add = (i: number, title: string, description: string, author = '') => {
    const a = processItem({ sourceId: 'ap', url: `https://example.com/${i}`, title, description, publishedAt: t - i * 60_000, categories: [], author }, null, Date.now())
    db.saveArticle(a)
    return a.id
  }
  const ids = [
    add(0, 'Terre Haute council approves budget with firefighters', BODY, 'Ann Writer'),
    add(1, 'Volcano erupts near Reykjavik in Iceland overnight', 'Lava reached a road near Reykjavik in Iceland, the weather office said.', 'Sam Columnist'),
    add(2, 'I think my neighbors should shovel their walks', 'I was sad. I think you should all shovel. My street is a terrible, awful, shameful mess and I am embarrassed. '.repeat(5), 'Sam Columnist')
  ]
  const emit = vi.fn()
  const svc = new Service(db, emit, undefined, async () => true, async () => true, mayGoOn)
  const ai = { detect: async () => ({ available: true, provider: 'x', models: ['m'], activeModel: 'm', message: 'Using m' }), impactNote: vi.fn(async () => 'WHY IT MATTERS: The budget adds 12 firefighters.\nIMPACT: Not enough information.'), unload: vi.fn(async () => {}), judgeOpinion: vi.fn(async () => 'news'), answerQuestion: vi.fn(async () => ['The council approved the budget by a vote of 7 to 2.', 'It will cost taxpayers $900 million.']) }
  Object.assign(svc as object, { ai })
  svc.markOpinion(ids[0], null) // builds the stories
  const storyOf = (id: string) => db.listStories().find((s) => s.articleIds.includes(id))!.id
  return { db, svc, ai, ids, emit, storyOf }
}

describe('in the app', () => {
  it('shows proof with an analysis, and says where each story stands', async () => {
    const t = setup()
    const [budget, volcano] = [t.storyOf(t.ids[0]), t.storyOf(t.ids[1])]
    expect(t.svc.story(volcano)!.ai.state).toBe('thin')
    expect(t.svc.story(budget)!.ai.state).toBe('idle')
    const n = await t.svc.impactNote(budget)
    expect(n.proofs['The budget adds 12 firefighters.']).toMatchObject({ articleId: t.ids[0] })
    expect(t.svc.story(budget)!.ai.state).toBe('ready')
    expect(t.svc.stories().find((c) => c.id === budget)!.ai).toBe('ready')
  })
  it('marks top stories as waiting while the graphics card is busy', async () => {
    const t = setup(async () => false)
    await t.svc.analyzeAhead()
    const budget = t.storyOf(t.ids[0])
    expect(t.svc.story(budget)!.ai.state).toBe('waiting')
    expect(t.svc.stories().find((c) => c.id === budget)!.ai).toBe('waiting')
  })
  it('drops a line of an old analysis that gives an action to the wrong side', () => {
    const t = setup()
    const a = processItem({ sourceId: 'bbc', url: 'https://example.com/9', title: 'Hezbollah rally in Beirut', description: LEBANON.repeat(3), publishedAt: Date.now() - 1000, categories: [] }, null, Date.now())
    t.db.saveArticle(a)
    t.svc.markOpinion(t.ids[0], null)
    t.db.saveNote(t.storyOf(a.id), 'm', 'WHY IT MATTERS: Thousands of supporters gathered in Beirut. Hezbollah has fought Israel and occupies parts of southern Lebanon.')
    expect(t.svc.story(t.storyOf(a.id))!.note!.sections.whyItMatters).toBe('Thousands of supporters gathered in Beirut.')
  })
  it('carries a corrected label over to the same writer, and takes it back', () => {
    const t = setup()
    const label = () => t.db.getArticles([t.ids[2]])[0].opinion
    const before = label()
    t.svc.markOpinion(t.ids[1], 'news')
    expect(label().learned).toBe(before.score < 0.85 ? 'news' : undefined)
    t.svc.markOpinion(t.ids[1], null)
    expect(label()).toEqual(before)
  })
  it('answers from the articles only, and drops what they do not say', async () => {
    const t = setup()
    const r = await t.svc.ask('What did the Terre Haute council approve?')
    expect(r.answer.map((l) => l.text)).toEqual(['The council approved the budget by a vote of 7 to 2.'])
    expect(r.passages[r.answer[0].passage]).toMatchObject({ articleId: t.ids[0], storyId: t.storyOf(t.ids[0]) })
    expect((await t.svc.ask('Who won the chess championship in Norway?')).passages).toEqual([])
  })
  it('leaves the graphics card alone when it is busy, unless told otherwise', async () => {
    const t = setup(async () => false)
    const r = await t.svc.ask('Terre Haute budget')
    expect(r).toMatchObject({ answer: [], canForce: true })
    expect(r.passages.length).toBeGreaterThan(0)
    expect(t.ai.answerQuestion).not.toHaveBeenCalled()
    expect((await t.svc.ask('Terre Haute budget', true)).answer).toHaveLength(1)
  })
  it('undoing "more like this" also undoes what it taught', () => {
    const t = setup()
    const id = t.storyOf(t.ids[0])
    t.db.feedback(id, 1)
    expect(t.db.listInterests().some((i) => i.learned)).toBe(true)
    t.db.feedback(id, 1)
    t.db.feedback(id, 0)
    expect(t.db.listInterests().filter((i) => i.learned)).toEqual([])
    t.db.feedback(id, 1)
    t.db.feedback(id, -1)
    expect(t.db.listInterests().filter((i) => i.learned).every((i) => i.weight === -0.25)).toBe(true)
  })
})

describe('asking', () => {
  const art = (id: string, title: string, text: string, daysAgo = 0): AskArticle => ({ id, title, text, sourceName: 'AP', url: 'https://e.example/' + id, publishedAt: Date.now() - daysAgo * 86400_000 })
  it('drops the filler from a question', () => expect(askTerms("What's the latest on the Ecuador flooding?")).toEqual(['ecuador', 'flooding']))
  it('prefers the newer of two equal passages', () => {
    const t = 'Flooding in Ecuador has killed several people in San Vicente.'
    expect(findPassages('Ecuador flooding', [art('old', 'Ecuador flooding', t + ' Old count.', 6), art('new', 'Ecuador flooding', t + ' New count.')])[0].articleId).toBe('new')
  })
  it('looks past the asking words', () => {
    expect(askTerms('What did Bambu Lab announce?')).toEqual(['bambu', 'lab'])
  })
  it('ties a line to the passage that says it', () => {
    const p = findPassages('Ecuador flooding', [art('a', 'Ecuador flooding', 'Flooding in Ecuador has killed 19 people.'), art('b', 'Ecuador flooding aid', 'The European Union pledged $1.3 million after the flooding in Ecuador.')])
    const [l] = checkAnswer(['The European Union pledged $1.3 million. [2]'], p)
    expect(p[l.passage].articleId).toBe('b')
  })
})

describe('finding your way around', () => {
  it('has every page in exactly one place in the menu', () => {
    const keys = ALL_PAGES.map(([k]) => k)
    expect(new Set(keys).size).toBe(keys.length)
    expect(NAV.length).toBeLessThanOrEqual(11)
    for (const k of keys) expect(keyOf(routeOf(k))).toBe(k)
  })
  it('tells a question from words to search for', () => {
    for (const q of ['What did the council decide?', 'who won the Colts game', 'Colts playoff chances?']) expect(isQuestion(q)).toBe(true)
    for (const q of ['Colts', 'Raspberry Pi 5', 'who', 'is this']) expect(isQuestion(q)).toBe(false)
  })
})
