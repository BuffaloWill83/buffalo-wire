export type Page =
  | 'home' | 'briefing' | 'breaking' | 'discover' | 'radar' | 'opportunities' | 'rumors' | 'live'
  | 'categories' | 'center' | 'saved' | 'history' | 'truehorn' | 'settings' | 'search' | 'sources' | 'interests' | 'weather'

export interface Route {
  page: Page
  storyId?: string | null
  query?: string
  category?: string
  center?: 'tech' | 'gaming' | 'printing' | 'sports'
}

export type Go = (r: Route) => void

/** Entries named center:<id> are the specialized category centers, shown indented under Categories. */
export const NAV: [Page | `center:${NonNullable<Route['center']>}`, string, string][] = [
  ['home', 'Home', 'home'],
  ['briefing', 'My Briefing', 'briefing'],
  ['breaking', 'Breaking News', 'breaking'],
  ['discover', 'Discover', 'discover'],
  ['radar', 'Project Radar', 'radar'],
  ['opportunities', 'Opportunities', 'opportunities'],
  ['rumors', 'Rumor Watch', 'rumor'],
  ['live', 'Live Monitor', 'live'],
  ['categories', 'Categories', 'categories'],
  ['center:tech', 'Technology', 'tech'],
  ['center:sports', 'Sports', 'sports'],
  ['center:gaming', 'Gaming', 'gaming'],
  ['center:printing', '3D Printing', 'printer'],
  ['saved', 'Saved Articles', 'saved'],
  ['history', 'Reading History', 'history'],
  ['truehorn', 'Truehorn Intelligence', 'truehorn'],
  ['settings', 'Settings', 'settings']
]
