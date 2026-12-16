// Specialized category centers. Each is a filter over current stories plus labeled sections.
// Sections use story kinds (release/review/development) and plain keyword rules; nothing is invented.

import type { Story } from 'truehorn'

export type CenterId = 'tech' | 'gaming' | 'printing' | 'sports'

export interface SectionRule {
  title: string
  hint: string
  test: (s: Pick<Story, 'title' | 'summary' | 'kinds'> & { category: string }) => boolean
  /** Lists facts (launches, releases): unconfirmed rumors are kept out. */
  factual?: boolean
}

export interface CenterDef {
  id: CenterId
  title: string
  blurb: string
  categories: string[]
  /** Extra match on headline/summary for stories from general sources. */
  match?: RegExp
  sections: SectionRule[]
}

const text = (s: Pick<Story, 'title' | 'summary'>) => s.title + ' ' + s.summary.slice(0, 2).join(' ')
const re = (r: RegExp) => (s: Pick<Story, 'title' | 'summary'>) => r.test(text(s))

export const CENTERS: Record<CenterId, CenterDef> = {
  tech: {
    id: 'tech',
    title: 'Technology Center',
    blurb: 'Product announcements, research, and the tools people build with.',
    categories: ['Technology', 'Artificial Intelligence', 'Software Development', 'Computer Hardware', 'Electronics', 'Robotics', 'Engineering'],
    sections: [
      { title: 'Product announcements', hint: 'Launches, releases and availability', factual: true, test: (s) => s.kinds.includes('release') },
      { title: 'Research', hint: 'Studies, papers and lab results', test: re(/\b(researchers?|study|paper|scientists?|universit(y|ies)|laboratory|lab\b|peer-reviewed|arxiv)/i) },
      { title: 'Tools & software', hint: 'Open source, SDKs, updates and developer tools', test: (s) => s.category === 'Software Development' || re(/\b(open[- ]source|SDK|framework|library|toolkit|developer tools?|update|version \d|firmware|API)\b/i)(s) },
      { title: 'Reviews & hands-on', hint: 'Tested by reviewers', test: (s) => s.kinds.includes('review') },
      { title: 'Artificial intelligence', hint: 'Models, chips and AI policy', test: (s) => s.category === 'Artificial Intelligence' || re(/\b(AI|artificial intelligence|machine learning|language model|LLM|neural)\b/)(s) }
    ]
  },
  gaming: {
    id: 'gaming',
    title: 'Gaming Center',
    blurb: 'Releases, reviews and what studios are working on.',
    categories: ['Gaming', 'Game Development'],
    match: /\b(video games?|game studio|Steam|PlayStation|Xbox|Nintendo|Switch 2|Godot|Unreal Engine|Unity engine|indie game)\b/i,
    sections: [
      { title: 'Releases', hint: 'Out now or dated', factual: true, test: (s) => s.kinds.includes('release') },
      { title: 'Reviews', hint: 'Critic verdicts and hands-on impressions', test: (s) => s.kinds.includes('review') },
      { title: 'Development news', hint: 'Engines, studios and works in progress', test: (s) => s.category === 'Game Development' || s.kinds.includes('development') },
      { title: 'Delays & changes', hint: 'Dates that moved', test: re(/\b(delay(s|ed)?|postpone(s|d)?|pushed back|cancel(s|led|ed)?)\b/i) },
      { title: 'Betas, demos & deals', hint: 'Ways to play early or for less', test: re(/\b(open beta|public beta|early access|demo|playtest|free-to-play|free to play|on sale|\d{1,2}% off|Next Fest)\b/i) }
    ]
  },
  printing: {
    id: 'printing',
    title: '3D Printing Center',
    blurb: 'Printers, firmware, materials and the industry around them.',
    categories: ['3D Printing'],
    match: /\b(3D print(ing|er|ers|ed)?|additive manufacturing|filament|resin printer|Bambu Lab|Prusa|Creality|Elegoo|Klipper|slicer)\b/i,
    sections: [
      { title: 'Printers & hardware', hint: 'New machines and upgrades', factual: true, test: (s) => s.kinds.includes('release') || re(/\b(printer|printers|hotend|extruder|nozzle|toolhead)\b/i)(s) },
      { title: 'Firmware & software', hint: 'Slicers, firmware and print tools', test: re(/\b(firmware|slicer|software|Klipper|Marlin|OrcaSlicer|PrusaSlicer|Cura|update)\b/i) },
      { title: 'Materials', hint: 'Filaments, resins and metal', test: re(/\b(filament|resin|PLA|PETG|ABS|ASA|TPU|nylon|carbon fiber|material|materials|metal powder)\b/i) },
      { title: 'Industry & business', hint: 'Companies, funding and manufacturing', test: re(/\b(funding|acquir(es|ed|ing)|company|market|factory|manufactur(er|ing)|investment|revenue|layoffs?)\b/i) },
      { title: 'Reviews', hint: 'Tested printers and materials', test: (s) => s.kinds.includes('review') }
    ]
  },
  sports: {
    id: 'sports',
    title: 'Sports Center',
    blurb: 'Scores, schedules, standings and the stories behind them.',
    categories: ['Sports', 'Fight Sports'],
    match: /\b(UFC|WWE|NFL|NBA|NHL|MLB|MLS|WNBA|playoffs?|quarterback|touchdown|Stanley Cup|World Series|Super Bowl)\b/,
    sections: [
      { title: 'Results & recaps', hint: 'Games already played', test: re(/\b(beat|beats|defeat(s|ed)?|win(s)? over|rout(s|ed)?|edge(s|d)?|clinch(es|ed)?|final score|victory)\b/i) },
      { title: 'Injuries & roster moves', hint: 'Who is in, out or moving', test: re(/\b(injur(y|ies|ed)|out for|trade[sd]?|sign(s|ed)|release[sd]|waive[sd]|IR\b|activated|suspend(ed|s)?)\b/i) },
      { title: 'Previews', hint: 'What to watch next', test: re(/\b(preview|what to watch|odds|prediction|matchup|vs\.?|ahead of)\b/i) }
    ]
  }
}
