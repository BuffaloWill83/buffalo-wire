// Optional model socket. The core pipeline never requires a model; when a provider is available
// the app can ask it for extra notes. Any local or remote provider can implement this interface.

import type { Story } from '../types'

export interface ModelStatus {
  available: boolean
  provider: string
  models: string[]
  /** Model that will be used (first of preferred that is installed). */
  activeModel: string | null
  message: string
}

export interface ModelProvider {
  readonly name: string
  detect(): Promise<ModelStatus>
  /** Short "why this matters" note grounded only in the story's extracted text. */
  impactNote(story: Story, articleTexts: string[]): Promise<string>
  /** Optional sentence embeddings for semantic matching. */
  embed?(texts: string[]): Promise<number[][]>
}
