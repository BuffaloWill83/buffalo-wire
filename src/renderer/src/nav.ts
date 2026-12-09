export type Page =
  | 'home' | 'briefing' | 'breaking' | 'discover' | 'radar' | 'opportunities' | 'rumors' | 'live'
  | 'categories' | 'saved' | 'history' | 'truehorn' | 'settings' | 'search' | 'sources' | 'interests'

export interface Route {
  page: Page
  storyId?: string | null
  query?: string
  category?: string
}

export type Go = (r: Route) => void

export const NAV: [Page, string, string][] = [
  ['home', 'Home', 'home'],
  ['briefing', 'My Briefing', 'briefing'],
  ['breaking', 'Breaking News', 'breaking'],
  ['discover', 'Discover', 'discover'],
  ['radar', 'Project Radar', 'radar'],
  ['opportunities', 'Opportunities', 'opportunities'],
  ['rumors', 'Rumor Watch', 'rumor'],
  ['live', 'Live Monitor', 'live'],
  ['categories', 'Categories', 'categories'],
  ['saved', 'Saved Articles', 'saved'],
  ['history', 'Reading History', 'history'],
  ['truehorn', 'Truehorn Intelligence', 'truehorn'],
  ['settings', 'Settings', 'settings']
]
