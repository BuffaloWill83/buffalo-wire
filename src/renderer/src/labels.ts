// Display labels mirrored from Truehorn (the renderer can't import engine code).
import type { OpportunityKind, RumorStatus } from './api'

export const RUMOR_STATUS: Record<RumorStatus, { label: string; tone: string; tip: string }> = {
  unverified: { label: 'Unverified', tone: 'rumor', tip: 'Reported without confirmation' },
  developing: { label: 'Developing', tone: 'warn', tip: 'New coverage is still arriving' },
  'partially-confirmed': { label: 'Partially confirmed', tone: 'info', tip: 'Some details match across independent outlets, or one outlet reports a confirmation' },
  confirmed: { label: 'Confirmed', tone: 'ok', tip: 'Confirmed by an official source or by two independent outlets' },
  disputed: { label: 'Disputed', tone: 'bad', tip: 'A denial was reported, or outlets disagree' },
  debunked: { label: 'Debunked', tone: 'bad-strong', tip: 'Reported as false' },
  unresolved: { label: 'Unresolved', tone: 'muted', tip: 'No new evidence in 3 days' }
}

export const RUMOR_ORDER: RumorStatus[] = ['unverified', 'developing', 'partially-confirmed', 'disputed', 'confirmed', 'debunked', 'unresolved']

export const OPPORTUNITY: Record<OpportunityKind, { label: string; icon: string }> = {
  funding: { label: 'Funding & grants', icon: 'opportunities' },
  contest: { label: 'Contests & jams', icon: 'star' },
  beta: { label: 'Betas & early access', icon: 'play' },
  free: { label: 'Free & open source', icon: 'download' },
  deal: { label: 'Deals & price drops', icon: 'down' },
  event: { label: 'Events', icon: 'calendar' },
  call: { label: 'Calls for submissions', icon: 'claim' }
}
