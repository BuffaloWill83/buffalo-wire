// Rough "US or rest of world" split for the Home tabs. Word lists only; no model needed.

const FOREIGN = [
  'afghanistan', 'albania', 'algeria', 'argentina', 'armenia', 'australia', 'austria', 'azerbaijan', 'bangladesh', 'belarus', 'belgium', 'bolivia',
  'bosnia', 'brazil', 'britain', 'british', 'bulgaria', 'cambodia', 'cameroon', 'canada', 'canadian', 'chile', 'china', 'chinese', 'colombia', 'congo',
  'croatia', 'cuba', 'cyprus', 'czech', 'denmark', 'ecuador', 'egypt', 'england', 'eritrea', 'estonia', 'ethiopia', 'eu', 'european union', 'finland',
  'france', 'french', 'gaza', 'georgia\'s capital', 'germany', 'german', 'ghana', 'greece', 'greek', 'guatemala', 'haiti', 'honduras', 'hong kong',
  'hungary', 'iceland', 'india', 'indian', 'indonesia', 'iran', 'iranian', 'iraq', 'ireland', 'israel', 'israeli', 'italy', 'italian', 'japan',
  'japanese', 'jordan', 'kazakhstan', 'kenya', 'korea', 'korean', 'kosovo', 'kremlin', 'kuwait', 'kyiv', 'laos', 'latvia', 'lebanon', 'libya',
  'lithuania', 'london', 'madrid', 'malaysia', 'mali', 'mexico', 'mexican', 'moldova', 'mongolia', 'morocco', 'moscow', 'mozambique', 'myanmar',
  'nato', 'nepal', 'netherlands', 'dutch', 'new zealand', 'nicaragua', 'niger', 'nigeria', 'norway', 'pakistan', 'palestinian', 'panama',
  'paraguay', 'paris', 'peru', 'philippines', 'poland', 'polish', 'portugal', 'qatar', 'romania', 'russia', 'russian', 'rwanda', 'saudi',
  'scotland', 'senegal', 'serbia', 'singapore', 'slovakia', 'slovenia', 'somalia', 'south africa', 'spain', 'spanish', 'sri lanka', 'sudan',
  'sweden', 'swedish', 'switzerland', 'swiss', 'syria', 'taiwan', 'tanzania', 'thailand', 'tokyo', 'beijing', 'tunisia', 'turkey', 'turkish',
  'uganda', 'ukraine', 'ukrainian', 'united kingdom', 'u.k.', 'uruguay', 'uzbekistan', 'venezuela', 'vietnam', 'wales', 'west bank', 'yemen',
  'zambia', 'zimbabwe', 'berlin', 'brussels', 'delhi', 'seoul', 'tehran', 'jerusalem', 'tel aviv', 'cairo', 'istanbul', 'rome', 'sydney', 'toronto'
]
const US = [
  'u.s.', 'united states', 'american', 'americans', 'congress', 'senate', 'house republicans', 'house democrats', 'white house', 'supreme court',
  'federal', 'fbi', 'irs', 'fema', 'pentagon', 'governor', 'gov.', 'state legislature', 'medicare', 'medicaid', 'social security', 'nws',
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'hawaii', 'idaho', 'illinois',
  'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri',
  'montana', 'nebraska', 'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma',
  'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington',
  'west virginia', 'wisconsin', 'wyoming', 'chicago', 'los angeles', 'houston', 'phoenix', 'philadelphia', 'detroit', 'atlanta', 'boston', 'seattle',
  'miami', 'denver', 'indianapolis', 'terre haute'
]

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const words = (list: string[]) => new RegExp(`(?<![a-z])(${list.map(esc).join('|')})(?![a-z])`, 'gi')
const FOREIGN_RE = words(FOREIGN)
const US_RE = words(US)

/**
 * 'us' for national news, 'world' for news about anywhere outside the US, null when the story has no clear place
 * (tech, science...). Feed category ("United States" / "World") is a strong hint; place names decide the rest.
 */
export function newsRegion(text: string, category = ''): 'us' | 'world' | null {
  const foreign = (text.match(FOREIGN_RE) ?? []).length
  const us = (text.match(US_RE) ?? []).length
  if (/^united states$|^local$/i.test(category)) return foreign > us ? 'world' : 'us'
  if (/^world$/i.test(category)) return us > foreign ? 'us' : 'world'
  if (foreign > us) return 'world'
  if (us > 0 && us >= foreign) return 'us'
  return null
}
