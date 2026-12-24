# Truehorn SDK

Truehorn is the Buffalo Studios news-intelligence engine. Buffalo Wire is its first app, but Truehorn has **no dependency on Buffalo Wire, Electron, BISON or any AI service**. Another app can import it as a library and run it with its own storage.

- Plain TypeScript, Node 22+ (uses `fetch`). No native modules and no models.
- Deterministic. The same input gives the same output.
- The optional local-model plugin (`OllamaProvider`) is the only part that talks to a model, and only to Ollama on the same PC.

> **Status:** library API (this file). A local HTTP service for apps written in other languages, and the Buffalo Wire panel for BISON Office, are planned. They will wrap this same API.

## Use it from another app

Copy or link `packages/truehorn` into your project (it ships as TypeScript source, so use a bundler such as Vite/esbuild, or `tsx`). Then:

```ts
import { run, DEFAULT_SOURCES, type TruehornStore, type Article, type Story } from '@buffalo-studios/truehorn'

// 1. Give Truehorn somewhere to keep articles and stories (SQLite, files, memory…)
const articles = new Map<string, Article>()
let stories: Story[] = []
const store: TruehornStore = {
  knownUrls: (urls) => new Set(urls.filter((u) => [...articles.values()].some((a) => a.url === u))),
  saveArticle: (a) => void articles.set(a.id, a),
  recentArticles: (since) => [...articles.values()].filter((a) => a.publishedAt >= since),
  replaceStories: (s) => void (stories = s)
}

// 2. Run the pipeline: feeds -> extraction -> opinion check -> summaries & facts -> dedupe -> stories
const result = await run({ sources: DEFAULT_SOURCES.filter((s) => s.enabled !== false), store, onProgress: console.log })
console.log(result.newArticles, 'new articles,', stories.length, 'stories')
console.log(stories[0].title, stories[0].badge, stories[0].summary)
```

`run()` never throws for a single bad feed. Failures are returned in `result.feedErrors`.

## API overview

| Area | Functions and types | What it does |
| --- | --- | --- |
| Pipeline | `run(opts)`, `processItem`, `buildStories`, `TruehornStore`, `RunOptions`, `Progress` | Fetches feeds and pages and builds stories. Storage is supplied by you. |
| Sources | `DEFAULT_SOURCES`, `CATEGORIES`, `Source` | Default feeds with ownership groups. Outlets with the same owner are never counted as independent confirmation. |
| Feeds & extraction | `fetchFeed`, `parseFeed`, `extractArticle`, `feedImage` | RSS/Atom parsing and Readability extraction, with lead images. |
| Opinion filtering | `classifyOpinion(input)` → `{ score, isOpinion, reasons }` | Uses URL, section, headline, byline, schema and language cues. `isUnsure(verdict, textLength)` picks the ones worth asking a model about; `withSecondOpinion` applies its answer. |
| Summaries | `summarize(docs, k)` | Extractive LexRank summaries. Sentences are taken from the coverage, not rewritten. |
| Claims | `extractFacts`, `extractNumbers`, `extractQuotes` | Pulls out numbers with their context and attributed quotes. |
| Dedupe & clustering | `simhash`, `minhash`, `jaccardEstimate`, `clusterArticles` | Detects wire copy and groups coverage of the same event. |
| Verification | `buildStory` → `Story.facts[].status` (`corroborated` / `single-source` / `conflicting`) | Checks agreement across independent owners and flags contradicting numbers. |
| Ranking | `rankStory`, `interestMatch` | Weighs coverage, independence, recency and interests. |
| Topics | `emergingTopics`, `storyKinds` | Finds rising names and terms, and labels releases, reviews and development news. |
| Rumor tracking | `rumorEvidence`, `rumorStatus`, `RumorStatus` | Status is one of Unverified, Developing, Partially confirmed, Confirmed, Disputed, Debunked or Unresolved. |
| Opportunities | `opportunityKinds`, `findDeadline` | Finds grants, contests, betas, free and open-source releases, deals, events, calls for submissions and their deadlines. |
| Sports data | `LEAGUES`, `fetchScoreboard`, `fetchStandings`, `parseScoreboard`, `parseStandings` | Reads ESPN's public JSON, which is unofficial. Throws on format changes instead of guessing. |
| Optional AI | `OllamaProvider` (`detect`, `warmUp`, `impactNote`, `checkClaims`, `judgeOpinion`, `askJson`), `parseAnalysis` | Writes "why it matters" notes with a local model. Hosts must label the output as Analysis. |

## Rules every host app must keep

1. **Never present speculation as fact.** Only `corroborated` facts may be called verified. Anything from `rumorStatus` other than `confirmed` must be shown as a rumor. Model output is Analysis.
2. **Ownership matters.** When adding sources, set `owner` so syndicated or sister outlets don't count as independent confirmation.
3. **Sample data must be labeled.** Buffalo Wire's demo mode (`BW_DEMO=1`) uses invented stories and teams, and its UI says so.

## Tests

`npm test` at the repository root runs the Truehorn tests (`packages/truehorn/test`) alongside the app tests.
