import { describe, expect, it } from 'vitest'
import {
  buildStories,
  classifyOpinion,
  extractArticle,
  extractNumbers,
  extractQuotes,
  markDuplicates,
  processItem,
  splitSentences,
  summarize,
  run,
  type Article,
  type FeedItem,
  type Source,
  type Story,
  type TruehornStore
} from '../src/index'

const SOURCES: Source[] = [
  { id: 'bbc', name: 'BBC', feedUrl: 'x', owner: 'BBC' },
  { id: 'npr', name: 'NPR', feedUrl: 'x', owner: 'NPR' },
  { id: 'cbs', name: 'CBS', feedUrl: 'x', owner: 'Paramount' },
  { id: 'local', name: 'Local Paper', feedUrl: 'x', owner: 'Local Co' },
  { id: 'gov', name: 'State Emergency Office', feedUrl: 'x', owner: 'State', official: true }
]

const T0 = Date.parse('2026-12-08T12:00:00Z')

const FLOOD_BBC = `Flash floods in the town of Riverton killed 12 people on Monday, the state emergency office said.
Rescue crews pulled 40 residents from flooded homes overnight, and 3,000 homes lost power.
"The water rose faster than anyone expected, and we are still searching neighborhoods," said Governor Ana Ruiz.
The National Weather Service had issued a flood warning on Sunday after 8 inches of rain fell in six hours.
Officials said the dam upstream was not damaged.`

const FLOOD_NPR = `At least 12 people died after flash floods swept through Riverton on Monday, according to state officials.
Governor Ana Ruiz said: "The water rose faster than anyone expected, and we are still searching neighborhoods."
About 3,000 homes were without power Monday evening, the utility company said.
Forecasters said 8 inches of rain fell in six hours, overwhelming storm drains.`

const FLOOD_CBS = `Flash flooding in Riverton has killed 20 people, local hospital officials told CBS News on Monday.
Emergency workers rescued 40 residents from homes overnight.
The governor declared a state of emergency for three counties.`

const OPINION = `I have lived in Riverton for twenty years, and frankly the city's response to the flash floods has been a disgrace.
We should have built better levees long ago. It is shameful that leaders ignored the warnings.
You deserve better than this incompetent, reckless planning. I'm tired of excuses.`

const BATTERY = `A battery maker said on Tuesday it will build a $1.4 billion sodium-ion cell factory near Columbus, Ohio, creating 1,200 jobs.
Production is scheduled to begin in 2028, the company said, and rates of hiring will rise next year.`

const ELECTION = `The city council voted 7 to 2 on Tuesday to approve a new transit budget of $45 million.
The plan adds 12 new bus routes starting in March, council members said.`

function item(sourceId: string, title: string, text: string, url: string, h = 0): FeedItem {
  return { sourceId, url, title, description: text, publishedAt: T0 + h * 3600_000, categories: [] }
}

function make(sourceId: string, title: string, text: string, url: string, h = 0): Article {
  return processItem(item(sourceId, title, text, url, h), null, T0)
}

describe('text', () => {
  it('splits sentences around abbreviations and decimals', () => {
    const s = splitSentences('Dr. Smith arrived at 5 p.m. on Monday. Rates rose 2.5 percent. U.S. officials agreed.')
    expect(s).toEqual(['Dr. Smith arrived at 5 p.m. on Monday.', 'Rates rose 2.5 percent.', 'U.S. officials agreed.'])
  })
})

describe('facts', () => {
  it('extracts numbers with context and skips years', () => {
    const n = extractNumbers('Flash floods killed 12 people in 2026, and 3,000 homes lost power.')
    expect(n.map((x) => x.value)).toEqual([12, 3000])
    expect(n[0].unit).toBe('people')
    expect(n[1].unit).toBe('home')
  })
  it('handles money, percent and approximations', () => {
    const n = extractNumbers('The plan costs $4.5 billion and cuts emissions by at least 30 percent.')
    expect(n[0].value).toBe(4.5e9)
    expect(n[1].value).toBe(30)
    expect(n[1].unit).toBe('%')
    expect(n[1].approx).toBe(true)
  })
  it('extracts attributed quotes', () => {
    const q = extractQuotes('"The water rose faster than anyone expected, and we are still searching," said Governor Ana Ruiz.')
    expect(q).toHaveLength(1)
    expect(q[0].speaker).toBe('Governor Ana Ruiz')
  })
})

describe('opinion', () => {
  it('flags opinion by URL and headline', () => {
    expect(classifyOpinion({ url: 'https://x.com/opinion/2026/levees', title: 'Fix the levees', text: '' }).isOpinion).toBe(true)
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'Opinion: Fix the levees', text: '' }).isOpinion).toBe(true)
    expect(classifyOpinion({ url: 'https://x.com/a', title: 'The Guardian view on floods', text: '' }).isOpinion).toBe(true)
  })
  it('flags first-person, evaluative text without labels', () => {
    expect(classifyOpinion({ url: 'https://x.com/news/a', title: 'Riverton deserves better', text: OPINION }).isOpinion).toBe(true)
  })
  it('does not flag straight news that quotes opinions', () => {
    const v = classifyOpinion({ url: 'https://x.com/news/flood', title: 'Floods kill 12 in Riverton', text: FLOOD_BBC })
    expect(v.isOpinion).toBe(false)
  })
})

describe('summarize', () => {
  it('prefers factual lead sentences and skips boilerplate', () => {
    const s = summarize([FLOOD_BBC + '\nSign up for our newsletter to get updates every morning in your inbox.'], 2)
    expect(s).toHaveLength(2)
    expect(s[0]).toContain('killed 12 people')
    expect(s.join(' ')).not.toContain('newsletter')
  })
})

describe('extraction', () => {
  it('extracts article text and opinion schema from HTML', () => {
    const paras = FLOOD_BBC.split('\n').map((p) => `<p>${p}</p>`).join('')
    const html = `<html><head><title>Floods</title>
      <meta property="article:section" content="Opinion">
      <script type="application/ld+json">{"@type":"OpinionNewsArticle","author":{"name":"Jane Doe"},"datePublished":"2026-12-08T10:00:00Z"}</script>
      </head><body><nav>Home | World</nav><article><h1>Floods kill 12</h1>${paras}${paras}</article><footer>© 2026</footer></body></html>`
    const ex = extractArticle(html, 'https://example.com/a')
    expect(ex.text).toContain('killed 12 people')
    expect(ex.byline).toBe('Jane Doe')
    expect(ex.schemaOpinion).toBe(true)
    expect(ex.section).toBe('Opinion')
  })
})

describe('stories and corroboration', () => {
  const arts = [
    make('bbc', 'Flash floods kill 12 in Riverton', FLOOD_BBC, 'https://bbc.test/news/flood', 0),
    make('npr', 'Riverton floods: at least 12 dead as rescuers search homes', FLOOD_NPR, 'https://npr.test/2026/flood', 1),
    make('cbs', 'Riverton flash flooding kills 20, hospital officials say', FLOOD_CBS, 'https://cbs.test/news/riverton-flood', 2),
    make('local', 'Riverton flash floods: our leaders failed us', OPINION, 'https://local.test/opinion/riverton', 3),
    make('bbc', 'Council approves $45 million transit budget', ELECTION, 'https://bbc.test/news/transit', 1),
    make('npr', 'New sodium battery plant to open in Ohio with 1,200 jobs', BATTERY, 'https://npr.test/battery', 2)
  ]
  const stories = buildStories(arts, SOURCES)
  const flood = stories.find((s) => s.articleIds.length >= 3)!

  it('clusters the flood coverage and keeps the transit story apart', () => {
    expect(stories.length).toBe(3)
    expect(flood).toBeTruthy()
    expect(flood.articleIds).toHaveLength(4)
  })
  it('counts independent outlets and the opinion share', () => {
    expect(flood.independentOutlets).toBe(3)
    expect(flood.opinionShare).toBeCloseTo(0.25)
  })
  it('marks shared facts corroborated and the death toll conflicting', () => {
    const power = flood.facts.find((f) => /3,000/.test(f.text))!
    expect(power.status).toBe('corroborated')
    const toll = flood.facts.find((f) => f.status === 'conflicting')!
    expect(toll).toBeTruthy()
    expect(toll.conflicts?.[0].sourceIds).toBeTruthy()
    expect(flood.badge).toBe('conflicting')
    const quote = flood.facts.find((f) => f.kind === 'quote')!
    expect(quote.status).toBe('corroborated')
  })
  it('counts official attributions', () => {
    expect(flood.officialSources).toBeGreaterThan(0)
  })
  it('builds a multi-outlet summary without the opinion piece', () => {
    expect(flood.summary.length).toBeGreaterThan(0)
    expect(flood.summary.join(' ')).not.toMatch(/disgrace|shameful/)
  })
})

describe('syndication', () => {
  it('treats wire copy as one outlet', () => {
    const a = make('bbc', 'Flash floods kill 12 in Riverton', FLOOD_BBC, 'https://bbc.test/a', 0)
    const b = make('cbs', 'Flash floods kill 12 in Riverton', FLOOD_BBC, 'https://cbs.test/a', 1)
    markDuplicates([b], [a, b])
    expect(b.duplicateOf).toBe(a.id)
    const [story] = buildStories([a, b], SOURCES) as Story[]
    expect(story.independentOutlets).toBe(1)
    expect(story.badge).toBe('single-source')
  })
})

describe('run()', () => {
  it('runs end to end with an in-memory store', async () => {
    const articles = new Map<string, Article>()
    let stories: Story[] = []
    const store: TruehornStore = {
      knownUrls: (urls) => new Set(urls.filter((u) => [...articles.values()].some((a) => a.url === u))),
      saveArticle: (a) => void articles.set(a.id, a),
      recentArticles: () => [...articles.values()],
      replaceStories: (s) => void (stories = s)
    }
    const feed: Record<string, FeedItem[]> = {
      bbc: [item('bbc', 'Flash floods kill 12 in Riverton', FLOOD_BBC, 'https://bbc.test/f', -1)],
      npr: [item('npr', 'At least 12 dead in Riverton floods', FLOOD_NPR, 'https://npr.test/f', -1)]
    }
    const res = await run({
      sources: SOURCES.slice(0, 2),
      store,
      extractPages: false,
      fetchFeedItems: async (s) => feed[s.id] ?? []
    })
    expect(res.newArticles).toBe(2)
    expect(stories).toHaveLength(1)
    expect(stories[0].badge).toBe('corroborated')
    const again = await run({ sources: SOURCES.slice(0, 2), store, extractPages: false, fetchFeedItems: async (s) => feed[s.id] ?? [] })
    expect(again.newArticles).toBe(0)
  })
})
