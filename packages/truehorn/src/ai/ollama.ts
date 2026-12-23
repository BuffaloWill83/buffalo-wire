// Ollama provider (http://127.0.0.1:11434). Auto-detected; if Ollama isn't running, everything stays off.

import type { Story } from '../types'
import type { ModelProvider, ModelStatus } from './plugin'
import { splitSentences } from '../text'

export const DEFAULT_MODELS = ['qwen3:4b', 'phi4-mini']

/** Room for the longest prompt built here (about 3,000 tokens) plus the answer. Twice this spills onto the processor on a 6 GB card and runs several times slower. */
const NUM_CTX = 4096
/** Keep the model loaded between stories; loading it is the slow part. */
const KEEP_ALIVE = '30m'
const LOAD_TIMEOUT_MS = 6 * 60_000
/** Below this there is only a headline and teaser, and a model would have to make things up. */
const MIN_SOURCE_CHARS = 400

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
  async warmUp(): Promise<void> {
    await this.requireModel()
    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.active, stream: false, keep_alive: KEEP_ALIVE, options: { num_ctx: NUM_CTX } }),
      signal: AbortSignal.timeout(LOAD_TIMEOUT_MS)
    }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? `${this.active} took more than ${LOAD_TIMEOUT_MS / 60_000} minutes to load. Close other programs using the graphics card and try again.` : `Lost contact with Ollama while loading ${this.active}.`)
    })
    if (!res.ok) throw new Error(`Ollama couldn't load ${this.active}: ${(await res.text()).slice(0, 200)}`)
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
  async askJson<T>(prompt: string, schema: object, maxTokens = 700): Promise<T> {
    await this.warmUp()
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.active,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        think: false,
        format: schema,
        keep_alive: KEEP_ALIVE,
        options: { temperature: 0.2, num_ctx: NUM_CTX, num_predict: maxTokens }
      }),
      signal: AbortSignal.timeout(this.timeoutMs)
    }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? `${this.active} took too long to answer. Try again.` : 'Lost contact with Ollama. Try again.')
    })
    if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const text = ((await res.json()) as { message?: { content?: string } }).message?.content ?? ''
    try {
      return JSON.parse(text) as T
    } catch {
      throw new Error(`${this.active} gave an incomplete answer. Try again.`)
    }
  }

  async impactNote(story: Story, articleTexts: string[]): Promise<string> {
    const facts = story.facts
      .slice(0, 8)
      .map((f) => `- ${f.text}`)
      .join('\n')
    const excerpt = articleTexts.map((t) => t.slice(0, 2500)).join('\n---\n').slice(0, 9000)
    const source = [story.title, story.summary.join(' '), facts, excerpt].join('\n')
    if (excerpt.trim().length < MIN_SOURCE_CHARS) throw new Error('Only a headline or short teaser is available for this story, which is too little to analyze.')
    const prompt = `You explain news to a reader. Use ONLY the information below. Never add facts, numbers, names or quotes that are not in it.
Do not repeat the headline. Plain, neutral sentences in your own words, no opinions. Write about the events; never mention "the text" or "the article". If the text does not say something, use an empty string.

Headline: ${story.title}
Facts:
${facts || '(none)'}
Article text:
${excerpt}

Fill in:
why_it_matters: 1-2 sentences on who is affected and how.
impact: 1-2 sentences on what has already changed or happened as a result.
background: 1-2 sentences on what led to this, only if the text says so.
possible_outcomes: 1-2 sentences on what is still ahead: dates, decisions or risks that are named. Nothing that has already happened.`
    const field = { type: 'string' }
    const a = await this.askJson<Record<'why_it_matters' | 'impact' | 'background' | 'possible_outcomes', string>>(prompt, {
      type: 'object',
      properties: { why_it_matters: field, impact: field, background: field, possible_outcomes: field },
      required: ['why_it_matters', 'impact', 'background', 'possible_outcomes']
    })
    const part = (v: unknown) => {
      const t = splitSentences(keepGrounded(typeof v === 'string' ? v : '', source))
        .filter((s) => !/\b(the|this) (text|article|story|excerpt)\b.{0,40}\b(states?|says?|mentions?|indicates?|does|not)\b|^This (indicates|suggests) that\b|\b(this|the) field\b|\b(does|do|did) not specify\b/i.test(s))
        .join(' ')
      return t || 'Not enough information.'
    }
    const parts = [part(a.why_it_matters), part(a.impact), part(a.background), part(a.possible_outcomes)]
    if (parts.every((p) => p === 'Not enough information.')) throw new Error("The model's answer didn't match the story, so it was thrown away. Try again.")
    return `WHY IT MATTERS: ${parts[0]}\nIMPACT: ${parts[1]}\nBACKGROUND: ${parts[2]}\nPOSSIBLE OUTCOMES: ${parts[3]}`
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
