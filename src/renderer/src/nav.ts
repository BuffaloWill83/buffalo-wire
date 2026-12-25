export type Page =
  | 'home' | 'briefing' | 'breaking' | 'discover' | 'radar' | 'opportunities' | 'rumors' | 'live' | 'ask'
  | 'categories' | 'center' | 'saved' | 'history' | 'check' | 'settings' | 'search' | 'sources' | 'interests' | 'weather' | 'local' | 'following' | 'deals' | 'us' | 'world'

export interface Route {
  page: Page
  storyId?: string | null
  query?: string
  category?: string
  center?: 'tech' | 'gaming' | 'printing' | 'sports'
}

export type Go = (r: Route) => void

export type NavKey = Page | `center:${NonNullable<Route['center']>}`
/** Page, its name, its icon. Entries named center:<id> are the topic centers. */
export type NavPage = [NavKey, string, string]

export interface NavGroup { label: string; icon: string; pages: NavPage[] }

/**
 * The sidebar. Pages that belong together share one entry and show as tabs at the top of the page,
 * so everything is at most two clicks away. The first page is the one the entry opens.
 */
export const NAV: NavGroup[] = [
  { label: 'Home', icon: 'home', pages: [['home', 'Home', 'home'], ['briefing', 'Briefing', 'briefing'], ['breaking', 'Breaking', 'breaking'], ['live', 'Live wire', 'live']] },
  { label: 'Ask your news', icon: 'ask', pages: [['ask', 'Ask your news', 'ask']] },
  { label: 'Local', icon: 'pin', pages: [['local', 'Local', 'pin']] },
  { label: 'U.S.', icon: 'flag', pages: [['us', 'U.S.', 'flag']] },
  { label: 'World', icon: 'globe', pages: [['world', 'World', 'globe']] },
  { label: 'Sports', icon: 'sports', pages: [['center:sports', 'Sports', 'sports']] },
  { label: 'Topics', icon: 'categories', pages: [['discover', 'Discover', 'discover'], ['center:tech', 'Technology', 'tech'], ['center:gaming', 'Gaming', 'gaming'], ['center:printing', '3D Printing', 'printer'], ['categories', 'All topics', 'categories']] },
  { label: 'Following', icon: 'bell', pages: [['following', 'Following', 'bell'], ['radar', 'Project Radar', 'radar'], ['saved', 'Saved', 'saved'], ['history', 'History', 'history']] },
  { label: 'Watch lists', icon: 'tag', pages: [['deals', 'Deal Watch', 'tag'], ['rumors', 'Rumor Watch', 'rumor'], ['opportunities', 'Opportunities', 'opportunities']] },
  { label: 'Weather', icon: 'sun', pages: [['weather', 'Weather', 'sun']] },
  { label: 'Settings', icon: 'settings', pages: [['settings', 'Settings', 'settings'], ['sources', 'Sources', 'link'], ['interests', 'Interests', 'star'], ['check', 'Self-check', 'shield']] }
]

export const ALL_PAGES: NavPage[] = NAV.flatMap((g) => g.pages)

export const keyOf = (r: Route): NavKey => (r.page === 'center' ? `center:${r.center ?? 'tech'}` : r.page)
export const routeOf = (key: NavKey): Route => (key.startsWith('center:') ? { page: 'center', center: key.slice(7) as Route['center'] } : { page: key as Page })

/** "What did the council decide?", "who won", "latest on…": a question for the news rather than words to search for. */
export const isQuestion = (q: string): boolean => /\?\s*$/.test(q) || /^\s*(who|what|when|where|why|how|which|did|does|do|is|are|was|were|has|have|will|can|should)\b.*\s\S+\s+\S+/i.test(q)
