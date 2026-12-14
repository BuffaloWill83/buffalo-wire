// Low-value item filter: promo codes, shopping deals, puzzle hints, lottery numbers, "how to watch"
// guides and sponsored posts. These are real articles but not news, and they crowd out stories.

const RULES: [RegExp, string][] = [
  [/\b(promo|bonus|coupon|discount|referral)\s+codes?\b|\bsportsbook promo\b|\bbet \$?\d+,? get\b|\bodds boost\b/i, 'Promo code or betting offer'],
  [/\b(best|top)\b.{0,40}\bdeals?\b|\bdeals? (of the day|alert)\b|\b\d{2}% off\b|\bon sale (now|for)\b|\b(black friday|cyber monday|prime day|boxing day)\b.{0,30}\b(deals?|sale)\b|\bgift guide\b|\bbuying guide\b/i, 'Shopping deal'],
  [/\b(wordle|quordle|connections|strands|spelling bee|crossword|sudoku)\b.{0,40}\b(hints?|answers?|clues?|today|#?\d{3,4})\b|\bnyt (mini|connections|strands)\b/i, 'Puzzle hints'],
  [/\b(powerball|mega millions|lotto|lottery|pick[- ]?[2-5]|cash ?5)\b.{0,30}\b(numbers?|results?|drawing)\b|\bwinning numbers\b/i, 'Lottery numbers'],
  [/\bhoroscopes?\b|\btarot\b|\bzodiac\b.{0,20}\btoday\b/i, 'Horoscope'],
  [/\b(how|where) to watch\b|\blive ?stream(ing)?\b.{0,30}\b(free|online|channel|time)\b|\bwhat channel is\b|\btv channel\b.{0,20}\b(time|today)\b/i, 'How-to-watch guide'],
  [/\b(sponsored|paid post|partner content|advertorial|brandvoice)\b/i, 'Sponsored'],
  [/\bquiz\b:|\btake (our|the) quiz\b/i, 'Quiz']
]

/** Why an item is low value, or null when it looks like news. */
export function lowValueReason(title: string, url = ''): string | null {
  for (const [re, why] of RULES) if (re.test(title)) return why
  if (/\/(deals?|coupons?|shopping|sponsored|partner-content|promo-codes?)\//i.test(url)) return 'Shopping or sponsored section'
  return null
}
