// Opportunity identification: grants, contests, betas, free tools, deals, events, calls for submissions.

export type OpportunityKind = 'funding' | 'contest' | 'beta' | 'free' | 'deal' | 'event' | 'call'

export const OPPORTUNITY_LABEL: Record<OpportunityKind, string> = {
  funding: 'Funding & grants',
  contest: 'Contests & jams',
  beta: 'Betas & early access',
  free: 'Free & open source',
  deal: 'Deals & price drops',
  event: 'Events',
  call: 'Calls for submissions'
}

const RULES: [OpportunityKind, RegExp][] = [
  ['funding', /\b(grants?|grant program|funding (opportunit(y|ies)|program|call)|accepting applications|applications (are )?(now )?open|fellowships?|scholarships?|accelerator program)\b/i],
  ['contest', /(\b(game jam|hackathon|contest|call for entries|design challenge|prize pool|giveaway)\b|\$[\d,.]+[kKmM]? (in )?prizes?\b)/i],
  ['beta', /\b(open beta|public beta|closed beta|beta (sign-?ups?|testers?|program)|early access|waitlist|preview program|developer preview)\b/i],
  ['free', /\b(for free|free to (download|play|use)|free download|free-to-play|now free|open[- ]sourced?|released under (the )?(MIT|GPL|Apache))\b/i],
  ['deal', /(\d{1,2}% off\b|\bprice (cut|drop)s?\b|\bon sale\b|\bdiscount(ed)?\b|\blowest price\b|\bdeals? on\b)/i],
  ['event', /\b(conference|expo|convention|showcase|next fest|meetup|workshop|webinar|registration (is )?(now )?open)\b/i],
  ['call', /\b(call for (papers|proposals|submissions|speakers|artists)|submissions (are )?(now )?open|accepting submissions|request for proposals)\b/i]
]

export function opportunityKinds(text: string): OpportunityKind[] {
  return RULES.filter(([, re]) => re.test(text)).map(([k]) => k)
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DEADLINE = /\b(deadline( is)?|apply by|applications close|submissions close|entries close|register by|ends|closes|until|through|runs through)\s+(on\s+)?((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(st|nd|rd|th)?(,?\s+(\d{4}))?)/i

/** A stated deadline or end date, if the text has one. Dates without a year roll to the next occurrence. */
export function findDeadline(text: string, now = Date.now()): { text: string; at: number } | null {
  const m = DEADLINE.exec(text)
  if (!m) return null
  const month = MONTHS.indexOf(m[5].slice(0, 3).toLowerCase())
  const day = Number(m[6])
  if (month < 0 || day < 1 || day > 31) return null
  const nowY = new Date(now).getFullYear()
  let at = new Date(m[9] ? Number(m[9]) : nowY, month, day, 23, 59).getTime()
  if (!m[9] && at < now - 86400_000) at = new Date(nowY + 1, month, day, 23, 59).getTime()
  return { text: m[4].trim(), at }
}
