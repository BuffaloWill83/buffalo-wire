export interface Source {
  id: string
  name: string
  feedUrl: string
  /** Ownership group. Outlets with the same owner are not counted as independent. */
  owner: string
  /** Government / intergovernmental / primary-source publisher. */
  official?: boolean
  /** Category label shown in the UI. */
  category?: string
  enabled?: boolean
  /** Forum, Reddit or video channel: useful leads, but never counted as independent confirmation. */
  community?: boolean
}

export interface FeedItem {
  sourceId: string
  url: string
  title: string
  description: string
  publishedAt: number | null
  categories: string[]
  author?: string
  imageUrl?: string
}

export interface OpinionVerdict {
  /** 0 = straight news, 1 = clearly opinion. */
  score: number
  isOpinion: boolean
  reasons: string[]
  /** What the local model said when the rules were unsure. Absent if it wasn't asked. */
  ai?: 'news' | 'opinion'
  /** What you said it is. Settles it. */
  user?: 'news' | 'opinion'
  /** What your corrections of similar articles say it is. Absent when they don't decide it. */
  learned?: 'news' | 'opinion'
}

export type FactKind = 'number' | 'quote' | 'date'

export interface Fact {
  kind: FactKind
  /** The sentence the fact came from. */
  sentence: string
  /** Display text, e.g. "12 people" or a quote. */
  text: string
  /** Normalized value for numbers (e.g. 1200000), or quote text. */
  value?: number
  /** Content words near the fact, used to match the same fact across outlets. */
  context: string[]
  /** Who said it, for quotes and attributed sentences. */
  speaker?: string
}

export interface Article {
  id: string
  url: string
  sourceId: string
  title: string
  byline: string
  publishedAt: number
  fetchedAt: number
  text: string
  /** True if the text came from the RSS description only (page extraction failed). */
  textFromFeed: boolean
  categories: string[]
  section?: string
  opinion: OpinionVerdict
  summary: string[]
  facts: Fact[]
  simhash: string
  minhash: number[]
  /** id of the earlier article this one is a near-copy of (wire syndication). */
  duplicateOf?: string | null
  /** Lead photo from the feed or page (og:image). */
  imageUrl?: string
}

export type FactStatus = 'corroborated' | 'single-source' | 'conflicting'

export interface StoryFact {
  text: string
  kind: FactKind
  status: FactStatus
  /** Independent outlets (owner groups) that reported it. */
  outlets: string[]
  sourceIds: string[]
  official: boolean
  /** Other values reported for the same thing, when conflicting. */
  conflicts?: { text: string; sourceIds: string[] }[]
}

export type StoryBadge = 'corroborated' | 'single-source' | 'conflicting'

export interface Story {
  id: string
  title: string
  articleIds: string[]
  sourceIds: string[]
  independentOutlets: number
  officialSources: number
  firstSeen: number
  lastUpdated: number
  summary: string[]
  facts: StoryFact[]
  badge: StoryBadge
  keywords: string[]
  /** Share of member articles flagged as opinion (0..1). */
  opinionShare: number
  imageUrl?: string
  /** Dashboard sections this story belongs to. */
  kinds: StoryKind[]
  /** A sentence from the coverage on consequences (extractive; speculation excluded). */
  whyItMatters?: string
  /** A sentence from the coverage giving background or context (extractive). */
  bigPicture?: string
}

export type StoryKind = 'release' | 'review' | 'development'
