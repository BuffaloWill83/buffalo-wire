import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { buildStories, classifyOpinion, cleanBody, extractArticle, extractNumbers, fetchFeed, keepGrounded, OllamaProvider, parseAnalysis, processItem, supported, type Source, type Story } from '../src/index'

const SRC: Source[] = [
  { id: 'a', name: 'A', feedUrl: 'x', owner: 'A' },
  { id: 'b', name: 'B', feedUrl: 'x', owner: 'B' }
]
const T0 = Date.parse('2026-12-20T12:00:00Z')
const art = (sourceId: string, title: string, text: string, h = 0) =>
  processItem({ sourceId, url: `https://${sourceId}.test/${h}`, title, description: text, publishedAt: T0 + h * 3600_000, categories: [] }, null, T0)
const conflicts = (...arts: ReturnType<typeof art>[]) => buildStories(arts, SRC).flatMap((s) => s.facts).filter((f) => f.status === 'conflicting')

describe('disputed facts', () => {
  const toll = (n: number) => `The mine explosion in West Bengal killed ${n} people on Sunday, state officials said.\nRescue crews are still searching the flooded tunnels of the Chinakuri mine.`
  it('flags different death tolls reported at the same time', () => {
    expect(conflicts(art('a', 'Mine explosion in West Bengal kills 40', toll(40)), art('b', 'West Bengal mine explosion kills 62', toll(62), 1))).toHaveLength(1)
  })
  it('treats a later, higher toll as an update', () => {
    expect(conflicts(art('a', 'Mine explosion in West Bengal kills 40', toll(40)), art('b', 'West Bengal mine explosion kills 62', toll(62), 20))).toHaveLength(0)
  })
  it('does not set two dollar amounts in one story against each other', () => {
    const t = (n: string) => `Chinese firms ordered ${n} of restricted Nvidia chips, a report on the chip orders said on Tuesday.\nThe report covers restricted chip orders by Chinese firms from 2023 to 2026.`
    expect(conflicts(art('a', 'Chinese firms ordered restricted Nvidia chips', t('$41.7 million')), art('b', 'Chinese firms ordered restricted Nvidia chips, report says', t('$177.5 million'), 1))).toHaveLength(0)
  })
  it('ignores read times and different plays in one game (real false alarms)', () => {
    const a = art('a', 'Bills beat Bears to win AFC East', "5 min read\nJosh Allen's 22-yard touchdown pass to DJ Moore lifted the Bills over the Bears on Sunday.\nThe Bills beat the Bears 34-28 to win the AFC East title.")
    const b = art('b', 'Bills beat Bears, win AFC East', "3 min read\nJosh Allen's 50-yard touchdown pass to DJ Moore put the Bills ahead of the Bears on Sunday.\nThe Bills beat the Bears 34-28 to win the AFC East title.")
    expect(conflicts(a, b)).toHaveLength(0)
    expect(extractNumbers('5 min read')).toHaveLength(0)
  })
})

describe('opinion filter on real misses', () => {
  const page = (type: string) => `<html><head><script type="application/ld+json">{"@type":"${type}"}</script></head><body><p>x</p></body></html>`
  it('keeps live news coverage', () => {
    expect(extractArticle(page('LiveBlogPosting'), 'https://x.com/a').schemaOpinion).toBe(false)
    expect(extractArticle(page('OpinionNewsArticle'), 'https://x.com/a').schemaOpinion).toBe(true)
  })
  it('does not read a coal mine, A.I. or I-70 as the writer saying "mine" or "I"', () => {
    const text = 'Dozens were trapped in the coal mine after a blast at the mine. Crews entered the mine at noon. The mine is in West Bengal. A.I. mapping helped at the mine. Traffic on I-70 near the mine was stopped. The mine has been shut since Sunday, officials said, and the mine owner has been questioned by police in the state capital.'
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'Dozens trapped in India', text }).isOpinion).toBe(false)
  })
  it('ignores a section named only inside a tag, and still catches columns', () => {
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'Poll', text: '', categories: ['fox-news/opinion/media', 'fox-news/columns/fox-news-poll'] }).isOpinion).toBe(false)
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'Poll', text: '', categories: ['Opinion'] }).isOpinion).toBe(true)
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'Elijah Poe Column: To those unthanked', text: '' }).isOpinion).toBe(true)
  })
})

describe('feeds', () => {
  it('tries once more after a dropped connection, but not after a refusal', async () => {
    const real = globalThis.fetch
    const src = { id: 'x', name: 'X', feedUrl: 'https://x.test/rss', owner: 'X' }
    let calls = 0
    try {
      globalThis.fetch = (async () => {
        if (++calls === 1) throw new TypeError('fetch failed')
        return new Response('<rss version="2.0"><channel><title>T</title><item><title>Hi</title><link>https://x.test/a</link></item></channel></rss>')
      }) as typeof fetch
      expect(await fetchFeed(src)).toHaveLength(1)
      calls = 0
      globalThis.fetch = (async () => (calls++, new Response('', { status: 403 }))) as typeof fetch
      await expect(fetchFeed(src)).rejects.toThrow('HTTP 403')
      expect(calls).toBe(1)
    } finally {
      globalThis.fetch = real
    }
  })
})

describe('page furniture', () => {
  it('drops the repeated headline, credits and bios, and keeps the reporting', () => {
    const out = cleanBody('Bucs lose again\nThe Bucs lost 20-17 on Sunday.\nBucs lose again originally appeared on The Sporting News.\nBen Stockton is a deals writer at Tom’s Hardware.\n5 min read', 'Bucs lose again')
    expect(out).toBe('The Bucs lost 20-17 on Sunday.')
  })
})

describe('local AI', () => {
  let server: Server | null = null
  afterEach(() => void server?.close())
  /** A stand-in Ollama that records requests. */
  async function fake(content: string | string[], models = ['qwen3:4b']): Promise<{ url: string; calls: { path: string; body: Record<string, unknown> }[] }> {
    const calls: { path: string; body: Record<string, unknown> }[] = []
    const answers = [content].flat()
    server = createServer((req, res) => {
      let raw = ''
      req.on('data', (c) => (raw += c))
      req.on('end', () => {
        calls.push({ path: req.url!, body: raw ? JSON.parse(raw) : {} })
        res.end(JSON.stringify(req.url === '/api/tags' ? { models: models.map((name) => ({ name })) } : req.url === '/api/chat' ? { message: { content: answers.length > 1 ? answers.shift() : answers[0] } } : { done: true }))
      })
    })
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r))
    return { url: `http://127.0.0.1:${(server!.address() as AddressInfo).port}`, calls }
  }
  const TEXT = 'Rochester and Monroe County sued the Trump administration on Monday over renaming Lake Ontario. The county says new signs would cost $148,000 and that Canadian visitors are staying away. A judge will hear the case in January, the filing says. '.repeat(3)
  const story = { title: 'New York governments sue over Lake Ontario name', summary: [], facts: [] } as unknown as Story

  it('loads the model first, asks for fixed fields, and drops invented numbers and names', async () => {
    const f = await fake([JSON.stringify({
      why_it_matters: 'The county expects to pay $148,000 for signs. It could lose $9 million.',
      impact: 'Canadian visitors are staying away. Governor Kathy Hochul is furious.',
      background: '',
      possible_outcomes: 'A judge will hear the case in January. The name change is good for tourism.'
    }), JSON.stringify({ verdict_1: 'true', verdict_2: 'true', verdict_3: 'true', verdict_4: 'false' })])
    const s = parseAnalysis(await new OllamaProvider({ baseUrl: f.url }).impactNote(story, [TEXT]))
    expect(s.whyItMatters).toBe('The county expects to pay $148,000 for signs.')
    expect(s.impact).toBe('Canadian visitors are staying away.')
    expect(s.background).toBe('Not enough information.')
    expect(s.outcomes).toBe('A judge will hear the case in January.')
    expect(f.calls.map((c) => c.path)).toEqual(['/api/tags', '/api/generate', '/api/chat', '/api/generate', '/api/chat'])
    expect(f.calls[2].body.format).toMatchObject({ type: 'object' })
  })
  it('throws the answer away when no sentence survives the check against the article', async () => {
    const answer = { why_it_matters: 'Visitors are flocking to the lake.', impact: 'Then give the impact so far, meaning what has already changed.', background: '', possible_outcomes: '' }
    const f = await fake([JSON.stringify(answer), JSON.stringify({ quote_1: 'Canadian visitors are staying away', verdict_1: 'false' })])
    await expect(new OllamaProvider({ baseUrl: f.url }).impactNote(story, [TEXT])).rejects.toThrow(/didn't match/)
    // The instruction handed back as an answer never reaches the check.
    expect(JSON.stringify(f.calls.at(-1)!.body)).not.toContain('Note 2')
  })
  it('fills "possible outcomes" only with the article\'s own sentences, not quotes or paraphrase', async () => {
    const text = TEXT + ' “The county will never accept this name change,” the mayor said. '
    const ask = async (outcomes: string) => {
      const f = await fake([JSON.stringify({ why_it_matters: 'Canadian visitors are staying away.', impact: '', background: '', possible_outcomes: outcomes }), JSON.stringify({ verdict_1: 'true', verdict_2: 'true' })])
      const out = parseAnalysis(await new OllamaProvider({ baseUrl: f.url }).impactNote(story, [text])).outcomes
      server?.close()
      return out
    }
    expect(await ask('A judge will hear the case in January, the filing says.')).toMatch(/judge will hear/)
    expect(await ask('The county will probably win its case in January.')).toBe('Not enough information.')
    expect(await ask('The county will never accept this name change.')).toBe('Not enough information.')
  })
  it('drops a sentence that leans on one that was removed', async () => {
    const answer = { why_it_matters: 'The mayor of the city has resigned over it. She was popular with voters there.', impact: 'Canadian visitors are staying away.', background: '', possible_outcomes: '' }
    const f = await fake([JSON.stringify(answer), JSON.stringify({ verdict_1: 'not_stated', verdict_2: 'true', verdict_3: 'true' })])
    const s = parseAnalysis(await new OllamaProvider({ baseUrl: f.url }).impactNote(story, [TEXT]))
    expect(s.whyItMatters).toBe('Not enough information.')
    expect(s.impact).toBe('Canadian visitors are staying away.')
  })
  it('drops guesses, and keeps sentences copied from the article', () => {
    const article = 'The race raised its purse to $3 million on Friday. The company warned that prices could rise next year.'
    expect(supported('The bigger purse may attract more horses.', 'raised its purse to $3 million', 'true', article)).toBe(false)
    expect(supported('Prices could rise next year.', 'warned that prices could rise next year', 'true', article)).toBe(true)
    expect(supported('The race raised its purse to $3 million on Friday.', '', 'false', article)).toBe(true)
    expect(supported('The race cut its purse.', 'raised its purse to $3 million', 'false', article)).toBe(false)
  })
  it('refuses to show rambling as an answer', async () => {
    const f = await fake('Hmm, the user wants me to explain why this story matters')
    await expect(new OllamaProvider({ baseUrl: f.url }).impactNote(story, [TEXT])).rejects.toThrow(/incomplete/)
  })
  it('says so when there is only a teaser to work from', async () => {
    const f = await fake('{}')
    await expect(new OllamaProvider({ baseUrl: f.url }).impactNote(story, ['Short teaser.'])).rejects.toThrow(/too little/)
  })
  it('keeps sentences whose numbers and names are in the source', () => {
    expect(keepGrounded('Two towns sued. The cost is $148,000.', 'two towns sued; cost of $148,000')).toBe('Two towns sued. The cost is $148,000.')
  })
})
