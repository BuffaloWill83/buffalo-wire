// Default feeds. Everything is editable in the app. "owner" groups outlets with shared ownership
// so they don't count as independent confirmation of each other.

import type { Source } from './types'

export const DEFAULT_SOURCES: Source[] = [
  { id: 'ap', name: 'AP News', feedUrl: 'https://apnews.com/index.rss', owner: 'Associated Press', category: 'Wire' },
  { id: 'bbc-world', name: 'BBC World', feedUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml', owner: 'BBC', category: 'World' },
  { id: 'bbc-us', name: 'BBC US & Canada', feedUrl: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml', owner: 'BBC', category: 'US' },
  { id: 'npr', name: 'NPR News', feedUrl: 'https://feeds.npr.org/1001/rss.xml', owner: 'NPR', category: 'US' },
  { id: 'pbs', name: 'PBS NewsHour', feedUrl: 'https://www.pbs.org/newshour/feeds/rss/headlines', owner: 'PBS', category: 'US' },
  { id: 'cbs', name: 'CBS News', feedUrl: 'https://www.cbsnews.com/latest/rss/main', owner: 'Paramount', category: 'US' },
  { id: 'abc', name: 'ABC News', feedUrl: 'https://abcnews.go.com/abcnews/topstories', owner: 'Disney', category: 'US' },
  { id: 'fox', name: 'Fox News', feedUrl: 'https://moxie.foxnews.com/google-publisher/latest.xml', owner: 'Fox Corporation', category: 'US' },
  { id: 'nyt', name: 'New York Times', feedUrl: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml', owner: 'New York Times Co.', category: 'US' },
  { id: 'guardian', name: 'The Guardian (World)', feedUrl: 'https://www.theguardian.com/world/rss', owner: 'Guardian Media Group', category: 'World' },
  { id: 'aljazeera', name: 'Al Jazeera', feedUrl: 'https://www.aljazeera.com/xml/rss/all.xml', owner: 'Al Jazeera Media Network', category: 'World' },
  { id: 'dw', name: 'Deutsche Welle', feedUrl: 'https://rss.dw.com/rdf/rss-en-all', owner: 'Deutsche Welle', category: 'World' },
  { id: 'france24', name: 'France 24', feedUrl: 'https://www.france24.com/en/rss', owner: 'France Médias Monde', category: 'World' },
  { id: 'cbc', name: 'CBC News', feedUrl: 'https://www.cbc.ca/webfeed/rss/rss-topstories', owner: 'CBC/Radio-Canada', category: 'World' },
  { id: 'cnbc', name: 'CNBC', feedUrl: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', owner: 'Comcast', category: 'Business' },
  { id: 'ars', name: 'Ars Technica', feedUrl: 'https://feeds.arstechnica.com/arstechnica/index', owner: 'Condé Nast', category: 'Tech' },
  { id: 'wgrz', name: 'WGRZ Buffalo', feedUrl: 'https://www.wgrz.com/feeds/syndication/rss/news', owner: 'Tegna', category: 'Local', enabled: false },
  // Primary / official sources
  { id: 'un', name: 'UN News', feedUrl: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', owner: 'United Nations', category: 'Official', official: true },
  { id: 'who', name: 'World Health Organization', feedUrl: 'https://www.who.int/rss-feeds/news-english.xml', owner: 'WHO', category: 'Official', official: true },
  { id: 'fed', name: 'Federal Reserve', feedUrl: 'https://www.federalreserve.gov/feeds/press_all.xml', owner: 'US Government (Fed)', category: 'Official', official: true },
  { id: 'nasa', name: 'NASA', feedUrl: 'https://www.nasa.gov/news-release/feed/', owner: 'US Government (NASA)', category: 'Official', official: true }
]
