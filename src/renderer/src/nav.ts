export type Page =
  | 'home' | 'briefing' | 'breaking' | 'discover' | 'radar' | 'opportunities' | 'rumors' | 'live'
  | 'categories' | 'center' | 'saved' | 'history' | 'truehorn' | 'settings' | 'search' | 'sources' | 'interests' | 'weather' | 'local' | 'following' | 'deals' | 'us' | 'world'

export interface Route {
  page: Page
  storyId?: string | null
  query?: string
  category?: string
  center?: 'tech' | 'gaming' | 'printing' | 'sports'
}

export type Go = (r: Route) => void

type NavKey = Page | `center:${NonNullable<Route['center']>}`

/** The everyday pages, always visible. */
export const MAIN_NAV: [NavKey, string, string][] = [
  ['home', 'Home', 'home'],
  ['briefing', 'My Briefing', 'briefing'],
  ['breaking', 'Breaking News', 'breaking'],
  ['local', 'Local', 'pin'],
  ['us', 'U.S.', 'flag'],
  ['world', 'World', 'globe'],
  ['center:sports', 'Sports', 'sports'],
  ['following', 'Following', 'bell'],
  ['discover', 'Discover', 'discover'],
  ['radar', 'Project Radar', 'radar'],
  ['saved', 'Saved', 'saved']
]

/** Everything else, under "More". Entries named center:<id> are the topic centers. */
export const MORE_NAV: [NavKey, string, string][] = [
  ['categories', 'Categories', 'categories'],
  ['center:tech', 'Technology', 'tech'],
  ['center:gaming', 'Gaming', 'gaming'],
  ['center:printing', '3D Printing', 'printer'],
  ['weather', 'Weather', 'sun'],
  ['deals', 'Deal Watch', 'tag'],
  ['rumors', 'Rumor Watch', 'rumor'],
  ['opportunities', 'Opportunities', 'opportunities'],
  ['live', 'Live Monitor', 'live'],
  ['history', 'Reading History', 'history'],
  ['truehorn', 'Truehorn Intelligence', 'truehorn']
]
