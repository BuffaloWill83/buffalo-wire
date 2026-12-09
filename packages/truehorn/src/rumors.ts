// Rumor Watch: find stories built on unconfirmed claims and track their status over time. Rules only.

import type { Story } from './types'

export type RumorStatus = 'unverified' | 'developing' | 'partially-confirmed' | 'confirmed' | 'disputed' | 'debunked' | 'unresolved'

export const RUMOR_STATUS_LABEL: Record<RumorStatus, string> = {
  unverified: 'Unverified',
  developing: 'Developing',
  'partially-confirmed': 'Partially confirmed',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
  debunked: 'Debunked',
  unresolved: 'Unresolved'
}

const RUMOR = /\b(reportedly|rumou?r(s|ed)?|leak(s|ed)?|leaker|unconfirmed|is said to|are said to|tipped to|insiders?|people familiar with|person familiar with|sources (say|said|tell|told|claim)|according to (sources|people|a person|insiders|a report))\b/i
const CONFIRM = /\b(confirm(s|ed)|officially (announced|unveiled|revealed|launched)|made it official|announced (on|today|this week|that)|press release)\b/i
const DENY = /\b(den(y|ies|ied)|refute(s|d)?|reject(s|ed)? (the )?(report|claim|rumou?r)s?|dismiss(es|ed)? (the )?(report|claim|rumou?r)s?|no plans to|not true)\b/i
const DEBUNK = /\b(debunk(s|ed)?|false claim|hoax|fabricated|doctored|fake (image|video|photo|news|quote)|fact[- ]check(ed)?: false|no evidence)\b/i

export interface RumorArticle {
  id: string
  title: string
  /** First lines of the article (summary or lead). */
  lead: string
  sourceId: string
  owner: string
  official: boolean
  publishedAt: number
}

export interface RumorEvidence {
  isRumor: boolean
  rumorCues: string[]
  /** Articles (by id) that confirm, deny or debunk. */
  confirms: RumorArticle[]
  denials: RumorArticle[]
  debunks: RumorArticle[]
  firstRumorAt: number | null
}

const cue = (re: RegExp, s: string): string | null => re.exec(s)?.[0].toLowerCase() ?? null

/** Is this story about an unconfirmed claim, and what has been said about it since? */
export function rumorEvidence(articles: RumorArticle[]): RumorEvidence {
  const sorted = [...articles].sort((a, b) => a.publishedAt - b.publishedAt)
  const rumorCues = new Set<string>()
  let firstRumorAt: number | null = null
  for (const a of sorted) {
    const c = cue(RUMOR, a.title) ?? cue(RUMOR, a.lead.slice(0, 280))
    if (c) {
      rumorCues.add(c)
      firstRumorAt ??= a.publishedAt
    }
  }
  const after = (a: RumorArticle) => firstRumorAt != null && a.publishedAt >= firstRumorAt
  const hay = (a: RumorArticle) => a.title + ' \n ' + a.lead.slice(0, 400)
  return {
    isRumor: rumorCues.size > 0,
    rumorCues: [...rumorCues],
    confirms: sorted.filter((a) => after(a) && CONFIRM.test(hay(a)) && !RUMOR.test(a.title)),
    denials: sorted.filter((a) => after(a) && DENY.test(hay(a))),
    debunks: sorted.filter((a) => after(a) && DEBUNK.test(hay(a))),
    firstRumorAt
  }
}

export interface RumorVerdict {
  status: RumorStatus
  reason: string
}

const owners = (as: RumorArticle[]) => new Set(as.map((a) => a.owner)).size

/**
 * Status from the evidence. `lastChange` is when the status last changed; claims that sit
 * unverified for `staleHours` become Unresolved.
 */
export function rumorStatus(
  ev: RumorEvidence,
  story: Pick<Story, 'badge' | 'independentOutlets' | 'articleIds' | 'lastUpdated' | 'facts'>,
  opts: { now?: number; lastChange?: number; staleHours?: number } = {}
): RumorVerdict {
  const now = opts.now ?? Date.now()
  if (ev.debunks.length) return { status: 'debunked', reason: `${ev.debunks.length} report(s) call it false` }
  const officialConfirm = ev.confirms.some((a) => a.official)
  if (officialConfirm || owners(ev.confirms) >= 2) return { status: 'confirmed', reason: officialConfirm ? 'Confirmed by an official source' : `Confirmed in ${owners(ev.confirms)} independent outlets` }
  if (ev.denials.length || story.badge === 'conflicting') return { status: 'disputed', reason: ev.denials.length ? 'A denial was reported' : 'Outlets report different details' }
  if (ev.confirms.length) return { status: 'partially-confirmed', reason: 'One outlet reports a confirmation' }
  if (story.independentOutlets >= 2 && story.facts.some((f) => f.status === 'corroborated'))
    return { status: 'partially-confirmed', reason: `Some details match across ${story.independentOutlets} independent outlets` }
  const stale = (opts.staleHours ?? 72) * 3600_000
  if (now - (opts.lastChange ?? story.lastUpdated) > stale && now - story.lastUpdated > stale) return { status: 'unresolved', reason: 'No new evidence in 3 days' }
  if (story.articleIds.length >= 2 && now - story.lastUpdated < 6 * 3600_000) return { status: 'developing', reason: 'New coverage is still arriving' }
  return { status: 'unverified', reason: story.independentOutlets >= 2 ? 'Repeated by other outlets, not confirmed' : 'One outlet, not confirmed' }
}
