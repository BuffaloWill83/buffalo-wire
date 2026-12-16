// Ollama provider (http://127.0.0.1:11434). Auto-detected; if Ollama isn't running, everything stays off.

import type { Story } from '../types'
import type { ModelProvider, ModelStatus } from './plugin'

export const DEFAULT_MODELS = ['qwen3:4b', 'phi4-mini']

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

  /** Free-form question for optional extras (e.g. Deal Watch ideas). */
  ask(prompt: string): Promise<string> {
    return this.generate(prompt)
  }

  private async generate(prompt: string): Promise<string> {
    if (!this.active) {
      const st = await this.detect()
      if (!st.activeModel) throw new Error(st.message)
    }
    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.active, prompt, stream: false, think: false, options: { temperature: 0.2, num_ctx: 8192 } }),
      signal: AbortSignal.timeout(this.timeoutMs)
    })
    if (!res.ok) throw new Error(`Ollama error ${res.status}: ${await res.text()}`)
    const data = (await res.json()) as { response?: string }
    return (data.response ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  }

  async impactNote(story: Story, articleTexts: string[]): Promise<string> {
    const facts = story.facts
      .slice(0, 8)
      .map((f) => `- [${f.status}] ${f.text}`)
      .join('\n')
    const excerpt = articleTexts.map((t) => t.slice(0, 2500)).join('\n---\n').slice(0, 9000)
    const prompt = `You are the analysis module of a news reader. Use ONLY the information below.
Do not invent facts, numbers, names or quotes. If the text does not support a section, write "Not enough information."
Keep each section to 1-3 plain sentences. Neutral tone, no opinions.

Headline: ${story.title}
Summary:
${story.summary.join(' ')}
Facts checked across outlets:
${facts || '(none)'}
Article excerpts:
${excerpt}

Answer with exactly these four headings, each on its own line, followed by its text:
WHY IT MATTERS:
IMPACT:
BACKGROUND:
POSSIBLE OUTCOMES:`
    return this.generate(prompt)
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!this.active) await this.detect()
    const res = await fetch(`${this.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.active, input: texts }),
      signal: AbortSignal.timeout(this.timeoutMs)
    })
    if (!res.ok) throw new Error(`Ollama embed error ${res.status}`)
    return ((await res.json()) as { embeddings: number[][] }).embeddings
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
