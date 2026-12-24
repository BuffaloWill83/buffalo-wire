// Ollama provider (http://127.0.0.1:11434). Auto-detected; if Ollama isn't running, everything stays off.

import type { Story } from '../types'
import type { ModelProvider, ModelStatus } from './plugin'
import { stripQuotes } from '../opinion'
import { splitSentences } from '../text'
import { madeUpTime, mixedUp } from './evidence'

export const DEFAULT_MODELS = ['qwen3:4b', 'phi4-mini']
/** Checks names and actions in finished analyses, in the background, if it happens to be installed. */
export const CHECK_MODEL = 'qwen3:8b'

/** Room for the longest prompt built here (about 3,000 tokens) plus the answer. Twice this spills onto the processor on a 6 GB card and runs several times slower. */
const NUM_CTX = 4096
/** Keep the model loaded between stories; loading it is the slow part. */
const KEEP_ALIVE = '30m'
const LOAD_TIMEOUT_MS = 6 * 60_000
/** Below this there is only a headline and teaser, and a model would have to make things up. */
const MIN_SOURCE_CHARS = 400

/** Whether there is enough article text for an analysis. */
export const enoughToAnalyze = (articleTexts: string[]): boolean => articleTexts.map((t) => t.slice(0, 2500)).join('').trim().length >= MIN_SOURCE_CHARS

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

/**
 * Drop sentences that contain a number or a name the source text doesn't. This can't prove a
 * sentence right, but it removes the most damaging mistakes a small model makes.
 */
export function keepGrounded(answer: string, source: string): string {
  const src = source.toLowerCase().replace(/[’‘]/g, "'").replace(/(\d),(?=\d{3})/g, '$1')
  const srcWords = new Set(src.match(/[\p{L}\d]+/gu) ?? [])
  const srcNumbers = new Set(src.match(/\d+(?:\.\d+)?/g) ?? [])
  const ok = (s: string): boolean => {
    for (const n of s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []) {
      if (!srcNumbers.has(n) && !(Number(n) <= 12 && srcWords.has(NUMBER_WORDS[Number(n)]))) return false
    }
    // Capitalized words after the first word of the sentence are names.
    const names = s.replace(/[’‘]/g, "'").match(/(?<=[\p{L}\d,;:'")]\s+["'(]?)\p{Lu}[\p{L}]+/gu) ?? []
    return names.every((w) => {
      const l = w.toLowerCase()
      return srcWords.has(l) || srcWords.has(l + 's') || (l.endsWith('s') && srcWords.has(l.slice(0, -1)))
    })
  }
  return splitSentences(answer).filter(ok).join(' ').trim()
}

const ARTICLE_KINDS = {
  news_report: 'a reporter tells what happened',
  interview_or_quotes: 'mostly what other people said',
  explainer: 'neutral facts on how something works',
  personal_essay: "the writer's own life or experience",
  column: 'the writer argues or gives their own take, speaking as "I" (not a person they quote)',
  review: 'the writer judges a product, show or game',
  betting_or_fantasy: 'tips on what to bet, or which players to start or sit',
  shopping: 'praises a product on sale and gives its price'
}
const REFERS_BACK = /^(this|these|those|that|they|it|its|he|she|his|her|their|such|some)\b/i
const REPORTING = new Set(['news_report', 'interview_or_quotes', 'explainer'])

const PARTS = ['why_it_matters', 'impact', 'background'] as const

const wordsOf = (s: string): string[] => s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []

/** How much of `s` appears in `source` word for word: the share of its three-word runs found there. */
function copied(s: string, source: string): number {
  const w = wordsOf(s)
  const src = ` ${wordsOf(source).join(' ')} `
  let hits = 0
  for (let i = 0; i + 3 <= w.length; i++) if (src.includes(` ${w.slice(i, i + 3).join(' ')} `)) hits++
  return w.length < 3 ? 0 : hits / (w.length - 2)
}

const GUESS = /\b(may|might|could|potential(ly)?|possibl[ey]|likely|perhaps)\b/i
const AHEAD = /\b(may|might|could|can|would|will|potential(ly)?|possibl[ey]|likely|perhaps|expect(s|ed)?|risks?|threat(en)?s?|warn(s|ed|ing)?|fears?|concerns?|if|plan(s|ned)?|until|next|upcoming|scheduled|set to|due|seeks?)\b/i

/** Whether to keep a sentence, given the words the model found for it in the article and its verdict. */
export function supported(claim: string, quote: string, verdict: string, article: string): boolean {
  // Copied straight from the article: right, whatever the verdict says.
  if (copied(claim, article) === 1) return true
  // "This may attract more…" when the article only reports what happened is the model guessing.
  // Only a quote that really is from the article shows that; the model sometimes quotes the note instead.
  if (GUESS.test(claim) && !AHEAD.test(quote) && copied(quote, article) >= 0.6) return false
  return verdict === 'true'
}

const CONTESTED = /\b(claim(s|ed|ing)?|alleg(e|es|ed|ing|edly)|accus(e|es|ed|ing)|insist(s|ed)?|argu(e|es|ed|ing)|contend(s|ed)?|critici[sz](e|es|ed|ing)|blam(e|es|ed|ing)|denounc(e|es|ed|ing))\b/i
const CREDITS = /\b(sa(y|ys|id|ying)|according to|told|statement|announced|reported(ly)?|stat(es|ed|ing)|warn(s|ed|ing)?|den(y|ies|ied)|call(s|ed)|describ(es|ed)|believ(es|ed)|suspected|testified)\b/i

/**
 * Is this somebody's claim, repeated as if it were established? True when its numbers or wording
 * are only found inside a quotation, or in a sentence where someone claims, alleges or accuses,
 * and it doesn't say whose words they are.
 */
export function claimAsFact(claim: string, article: string): boolean {
  if (CONTESTED.test(claim) || CREDITS.test(claim)) return false
  const own = stripQuotes(article)
  // "2 million children", not just "2", which turns up everywhere.
  const phrases = wordsOf(claim).flatMap((w, i, all) => (/^\d/.test(w) && all[i + 1] ? [`${w} ${all[i + 1]}`] : []))
  const flat = (t: string) => ` ${wordsOf(t).join(' ')} `
  const [all, unquoted] = [flat(article), flat(own)]
  if (phrases.some((p) => all.includes(` ${p} `) && !unquoted.includes(` ${p} `))) return true
  if (copied(claim, article) >= 0.4 && copied(claim, own) < copied(claim, article) / 2) return true
  const said = new Set(wordsOf(claim).filter((w) => w.length > 3))
  let best = { share: 0, contested: false }
  for (const s of splitSentences(article)) {
    const have = new Set(wordsOf(s))
    const share = [...said].filter((w) => have.has(w)).length / Math.max(1, said.size)
    // The same thing reported plainly elsewhere settles it.
    if (share > best.share || (share === best.share && best.contested)) best = { share, contested: CONTESTED.test(s) }
  }
  return best.share >= 0.6 && best.contested
}

const COMING = /\b(will|(is|are) (now |also |still )?(set|expected|scheduled|due|planning|poised|slated) (to|for|on|in|next|this)|(plans|vows|vowed|has until|have until) to)\b/i
const NOT_COMING = /\b(would|could|couldn't|may|might|previously|originally|earlier|had|sign up|subscribe|newsletter|click|watch|read more|updated|you|your|I|we|our|hopes?|hoping|hopeful|convince|likely|tend|looks like|suggests?|intended|prefer|trailer)\b|\bif\b.*\bwill\b|\b(is|are|was|were) (generally|usually|typically)\b|[“”"?…]/i
const COMMON = new Set('after about again against ahead also amid another been before being could days down during ever first from have here into just last like made make more most much near next over said says since some soon still than that their them then there these they this those three time today under until week were what when where which while will with would year years your'.split(' '))
const stem = (w: string) => w.replace(/(ings?|ers?|ed|es|s|e)$/, '')
const gist = (t: string) => wordsOf(t.replace(/['’]s\b/g, '')).filter((w) => w.length > 3 && !COMMON.has(w)).map(stem)

/**
 * "Possible outcomes": the article's own sentences about a next step in this story, at most two.
 * Plain rules, no model: qwen3:4b can't tell what is still ahead from what is over, and its own
 * guesses about the future were where most mistakes were.
 */
export function aheadSentences(title: string, articles: string[], max = 2): string[] {
  const about = new Set(gist(title))
  const found: { s: string; score: number }[] = []
  for (const text of articles) {
    const own = stripQuotes(text)
    for (const s of splitSentences(text)) {
      const n = wordsOf(s).length
      if (n < 9 || n > 40 || !/[.]$/.test(s) || NOT_COMING.test(s) || REFERS_BACK.test(s) || /^(but|and|so|however|still|in the|for now)\b/i.test(s)) continue
      const cue = COMING.exec(s)
      if (!cue || copied(s, own) < 0.95) continue
      // "Jordan will soon execute three men" is old news under "Jordan executes three men".
      if (gist(s.slice(cue.index + cue[0].length)).slice(0, 1).some((w) => about.has(w))) continue
      const score = new Set(gist(s).filter((w) => about.has(w))).size
      if (score < 2 || found.some((o) => copied(s, o.s) > 0.4 || copied(o.s, s) > 0.4)) continue
      found.push({ s, score })
    }
  }
  return found.sort((x, y) => y.score - x.score).slice(0, max).map((f) => f.s)
}

export interface OllamaOptions {
  baseUrl?: string
  /** Preferred models in order; the first one installed is used. */
  models?: string[]
  timeoutMs?: number
}

export class OllamaProvider implements ModelProvider {
  readonly name = 'Ollama'
  private baseUrl: string
  private models: string[]
  private timeoutMs: number
  private active: string | null = null

  constructor(opts: OllamaOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/$/, '')
    this.models = opts.models?.length ? opts.models : DEFAULT_MODELS
    this.timeoutMs = opts.timeoutMs ?? 120000
  }

  async detect(): Promise<ModelStatus> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(2500) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as { models?: { name: string }[] }
      const installed = (data.models ?? []).map((m) => m.name)
      const norm = (n: string) => (n.includes(':') ? n : n + ':latest')
      this.active = this.models.find((m) => installed.some((i) => norm(i) === norm(m) || i === m)) ?? null
      return {
        available: true,
        provider: this.name,
        models: installed,
        activeModel: this.active,
        message: this.active
          ? `Using ${this.active}`
          : `Ollama is running but none of ${this.models.join(', ')} is installed. Run: ollama pull ${this.models[0]}`
      }
    } catch {
      this.active = null
      return { available: false, provider: this.name, models: [], activeModel: null, message: 'Ollama not detected (optional).' }
    }
  }

  /**
   * Load the model into memory. From a hard drive this can take minutes, so it is separate from
   * (and doesn't count against) the time allowed for an answer.
   */
  async warmUp(keepAlive = KEEP_ALIVE, model?: string): Promise<void> {
    if (!model) await this.requireModel()
    const name = model ?? this.active
    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: name, stream: false, keep_alive: keepAlive, options: { num_ctx: NUM_CTX } }),
      signal: AbortSignal.timeout(LOAD_TIMEOUT_MS)
    }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? `${name} took more than ${LOAD_TIMEOUT_MS / 60_000} minutes to load. Close other programs using the graphics card and try again.` : `Lost contact with Ollama while loading ${name}.`)
    })
    if (!res.ok) throw new Error(`Ollama couldn't load ${name}: ${(await res.text()).slice(0, 200)}`)
  }

  /** Give the graphics memory back now instead of after the usual wait. */
  async unload(model = this.active): Promise<void> {
    if (!model) return
    await fetch(`${this.baseUrl}/api/generate`, { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(10_000) }).catch(() => {})
  }

  private async requireModel(): Promise<void> {
    if (this.active) return
    const st = await this.detect()
    if (!st.activeModel) throw new Error(st.message)
  }

  /**
   * Ask for an answer in a fixed JSON shape. Small "thinking" models (qwen3:4b among them) ignore
   * think:false and write their reasoning into the answer; a schema leaves them no room to.
   */
  async askJson<T>(prompt: string, schema: object, maxTokens = 700, opts: { keepAlive?: string; temperature?: number; model?: string } = {}): Promise<T> {
    await this.warmUp(opts.keepAlive, opts.model)
    const model = opts.model ?? this.active
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        think: false,
        format: schema,
        keep_alive: opts.keepAlive ?? KEEP_ALIVE,
        options: { temperature: opts.temperature ?? 0.2, num_ctx: NUM_CTX, num_predict: maxTokens }
      }),
      signal: AbortSignal.timeout(this.timeoutMs)
    }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? `${model} took too long to answer. Try again.` : 'Lost contact with Ollama. Try again.')
    })
    if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const text = ((await res.json()) as { message?: { content?: string } }).message?.content ?? ''
    try {
      return JSON.parse(text) as T
    } catch {
      throw new Error(`${model} gave an incomplete answer. Try again.`)
    }
  }

  /** Is this piece reporting, or mainly the writer's own views? For articles the opinion rules are unsure about. */
  async judgeOpinion(title: string, text: string, url: string): Promise<'news' | 'opinion'> {
    // The order matters: with the opinion kinds listed first, qwen3:4b calls nearly everything a column.
    const prompt = `What kind of article is this? Pick one.

${Object.entries(ARTICLE_KINDS).map(([k, v]) => `${k}: ${v}`).join('\n')}

Web address: ${url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 120)}
Headline: ${title}
Article:
${text.replace(/\n{2,}/g, '\n').slice(0, 1000)}`
    const { kind } = await this.askJson<{ kind: string }>(
      prompt,
      { type: 'object', properties: { kind: { type: 'string', enum: Object.keys(ARTICLE_KINDS) } }, required: ['kind'] },
      80,
      { keepAlive: '5m', temperature: 0 }
    )
    return REPORTING.has(kind) ? 'news' : 'opinion'
  }

  async impactNote(story: Story, articleTexts: string[]): Promise<string> {
    const facts = story.facts
      .slice(0, 8)
      .map((f) => `- ${f.text}`)
      .join('\n')
    // The same agency story under two outlets' names would only crowd out a different one.
    const excerpt = [...new Set(articleTexts.map((t) => t.slice(0, 2500)))].join('\n---\n').slice(0, 9000)
    const source = [story.title, story.summary.join(' '), facts, excerpt].join('\n')
    if (excerpt.trim().length < MIN_SOURCE_CHARS) throw new Error('Only a headline or short teaser is available for this story, which is too little to analyze.')
    // The instructions are prose on purpose: given a form ("impact: what has changed?"), qwen3:4b copies the form back.
    const instructions = `You explain news to a reader. Use ONLY the information below. Never add facts, numbers, names or quotes that are not in it, and do not guess what may happen.
Write plain, neutral sentences in your own words about the events. Do not repeat the headline, give opinions, or mention "the text" or "the article".`
    const task = `Now write the explanation for the reader, with one or two full sentences in each part. Begin with why it matters, naming the people or groups affected. Then give the impact so far, meaning what has already changed. Then the background that led to it.  Leave a part empty when nothing above covers it.`
    const prompt = `${instructions}

Headline: ${story.title}
Facts:
${facts || '(none)'}
Article text:
${excerpt}

${task}`
    const field = { type: 'string' }
    const a = await this.askJson<Record<(typeof PARTS)[number], string>>(prompt, {
      type: 'object',
      properties: Object.fromEntries(PARTS.map((k) => [k, field])),
      required: [...PARTS]
    })
    const parts = PARTS.map((k) =>
      splitSentences(keepGrounded(typeof a[k] === 'string' ? a[k] : '', source)).filter(
        (s) =>
          wordsOf(s).length >= 5 &&
          !/…|\.\.\./.test(s) && // scraps cut and pasted from the page
          !claimAsFact(s, excerpt) &&
          !mixedUp(s, excerpt) && // somebody else did it
          !madeUpTime(s, excerpt) &&
          copied(s, instructions + task) < 0.5 &&
          copied(s, story.title) < 0.8 &&
          !/\b(the|this) (text|article|story|excerpt)\b.{0,40}\b(states?|says?|mentions?|indicates?|does|not)\b|^This (indicates|suggests) that\b|\b(this|the) field\b|\b(does|do|did) not specify\b/i.test(s)
      )
    )
    const claims = parts.flat()
    const good = claims.length ? await this.checkClaims(claims, `${story.title}\n${excerpt}`) : []
    if (!good.some(Boolean)) throw new Error("The model's answer didn't match the story, so it was thrown away. Try again.")
    let i = 0
    const [why, impact, background] = parts.map((p) => {
      let prev = true
      // "They also…" makes no sense, or means someone else, once the sentence before it is gone.
      const kept = p.filter((s) => (prev = good[i++] && (prev || !REFERS_BACK.test(s))))
      return kept.join(' ') || 'Not enough information.'
    })
    const outcomes = aheadSentences(story.title, articleTexts).join(' ') || 'Not enough information.'
    return `WHY IT MATTERS: ${why}\nIMPACT: ${impact}\nBACKGROUND: ${background}\nPOSSIBLE OUTCOMES: ${outcomes}`
  }

  /** Answer a question from numbered passages only. Returns the raw lines; `checkAnswer` decides which are kept. */
  async answerQuestion(question: string, passages: { sourceName: string; publishedAt: number; text: string }[]): Promise<string[]> {
    const day = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    const prompt = `Passages from news articles:

${passages.map((p, i) => `[${i + 1}] ${p.sourceName}, ${day(p.publishedAt)}: ${p.text}`).join('\n')}

Question: ${question}

Answer the question in one to four short, plain sentences, using ONLY the passages. Keep who did what exactly as the passages have it. Put the newest information first. Never add anything from memory and never guess. If the passages don't answer the question, set answered to "no" and leave the sentences empty.`
    const a = await this.askJson<{ answered: string; sentences: string[] }>(
      prompt,
      {
        type: 'object',
        properties: { answered: { type: 'string', enum: ['yes', 'no'] }, sentences: { type: 'array', maxItems: 4, items: { type: 'string' } } },
        required: ['answered', 'sentences']
      },
      400,
      { temperature: 0 }
    )
    return a.answered === 'no' || !Array.isArray(a.sentences) ? [] : a.sentences.filter((s) => typeof s === 'string')
  }

  /**
   * Does the line keep the same people in the same roles as the article sentence behind it? For the larger model:
   * on 44 lines, qwen3:8b caught 10 of 14 mix-ups and wrongly rejected none, where qwen3:4b rejected 10 of 30 good ones.
   */
  async sameRoles(line: string, quote: string, model: string): Promise<boolean> {
    const a = await this.askJson<{ same_roles: string }>(
      `Passage: ${quote}

Note: ${line}

Who does what in the passage, and who does what in the note? Give each in under ten words, with the names. Then say whether the note keeps the same people or groups in the same roles as the passage.`,
      {
        type: 'object',
        properties: { passage_who_does_what: { type: 'string', maxLength: 120 }, note_who_does_what: { type: 'string', maxLength: 120 }, same_roles: { type: 'string', enum: ['yes', 'no'] } },
        required: ['passage_who_does_what', 'note_who_does_what', 'same_roles']
      },
      160,
      { temperature: 0, model, keepAlive: '5m' }
    )
    return a.same_roles !== 'no'
  }

  /**
   * Second pass over the model's own sentences: for each, it has to copy the closest words from the
   * article before it may call the sentence true. Returns which ones to keep.
   */
  async checkClaims(claims: string[], article: string): Promise<boolean[]> {
    const prompt = `Article:
${article}

A careless writer made notes about this article. Some notes are wrong. Check each one.

${claims.map((c, i) => `Note ${i + 1}: ${c}`).join('\n')}

For each note, first copy the words from the article that come closest to it (quote). Then give a verdict:
true: the quote says the same thing.
false: the article says something different, such as the opposite direction (cut instead of increase), another person, or something past given as future.
not_stated: the article doesn't say it.`
    const properties: Record<string, object> = {}
    claims.forEach((_, i) => {
      properties[`quote_${i + 1}`] = { type: 'string', maxLength: 220 }
      properties[`verdict_${i + 1}`] = { type: 'string', enum: ['true', 'false', 'not_stated'] }
    })
    const a = await this.askJson<Record<string, string>>(prompt, { type: 'object', properties, required: Object.keys(properties) }, 200 + claims.length * 90, { temperature: 0 })
    return claims.map((c, i) => supported(c, a[`quote_${i + 1}`] ?? '', a[`verdict_${i + 1}`] ?? '', article))
  }
}

export interface AnalysisSections {
  whyItMatters?: string
  impact?: string
  background?: string
  outcomes?: string
  raw: string
}

/** Split the model's note into the four labeled sections (tolerant of formatting). */
export function parseAnalysis(note: string): AnalysisSections {
  const out: AnalysisSections = { raw: note }
  const keys: Record<string, keyof Omit<AnalysisSections, 'raw'>> = {
    'WHY IT MATTERS': 'whyItMatters',
    IMPACT: 'impact',
    BACKGROUND: 'background',
    'POSSIBLE OUTCOMES': 'outcomes'
  }
  let cur: keyof Omit<AnalysisSections, 'raw'> | null = null
  const buf: Partial<Record<string, string[]>> = {}
  for (const line of note.split('\n')) {
    const m = line.match(/^[\s*#_-]*(WHY IT MATTERS|IMPACT|BACKGROUND|POSSIBLE OUTCOMES)[\s*_]*:[\s*_]*(.*)$/i)
    if (m) {
      cur = keys[m[1].toUpperCase()]
      buf[cur] = m[2] ? [m[2]] : []
    } else if (cur) buf[cur]!.push(line)
  }
  for (const [k, lines] of Object.entries(buf)) {
    const text = (lines ?? []).join('\n').replace(/\*\*/g, '').trim()
    if (text) out[k as keyof Omit<AnalysisSections, 'raw'>] = text
  }
  return out
}
