// Default feeds. Everything is editable in the app. "owner" groups outlets with shared ownership
// so they don't count as independent confirmation of each other.

import type { Source } from './types'

export const DEFAULT_SOURCES: Source[] = [
  { id: 'ap', name: 'AP News', feedUrl: 'https://apnews.com/index.rss', owner: 'Associated Press', category: 'World' },
  { id: 'bbc-world', name: 'BBC World', feedUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml', owner: 'BBC', category: 'World' },
  { id: 'bbc-us', name: 'BBC US & Canada', feedUrl: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml', owner: 'BBC', category: 'United States' },
  { id: 'npr', name: 'NPR News', feedUrl: 'https://feeds.npr.org/1001/rss.xml', owner: 'NPR', category: 'United States' },
  { id: 'pbs', name: 'PBS NewsHour', feedUrl: 'https://www.pbs.org/newshour/feeds/rss/headlines', owner: 'PBS', category: 'United States' },
  { id: 'cbs', name: 'CBS News', feedUrl: 'https://www.cbsnews.com/latest/rss/main', owner: 'Paramount', category: 'United States' },
  { id: 'abc', name: 'ABC News', feedUrl: 'https://abcnews.go.com/abcnews/topstories', owner: 'Disney', category: 'United States' },
  { id: 'fox', name: 'Fox News', feedUrl: 'https://moxie.foxnews.com/google-publisher/latest.xml', owner: 'Fox Corporation', category: 'United States' },
  { id: 'nyt', name: 'New York Times', feedUrl: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml', owner: 'New York Times Co.', category: 'United States' },
  { id: 'guardian', name: 'The Guardian (World)', feedUrl: 'https://www.theguardian.com/world/rss', owner: 'Guardian Media Group', category: 'World' },
  { id: 'aljazeera', name: 'Al Jazeera', feedUrl: 'https://www.aljazeera.com/xml/rss/all.xml', owner: 'Al Jazeera Media Network', category: 'World' },
  { id: 'dw', name: 'Deutsche Welle', feedUrl: 'https://rss.dw.com/rdf/rss-en-all', owner: 'Deutsche Welle', category: 'World' },
  { id: 'france24', name: 'France 24', feedUrl: 'https://www.france24.com/en/rss', owner: 'France Médias Monde', category: 'World' },
  { id: 'cbc', name: 'CBC News', feedUrl: 'https://www.cbc.ca/webfeed/rss/rss-topstories', owner: 'CBC/Radio-Canada', category: 'World' },
  { id: 'cnbc', name: 'CNBC', feedUrl: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', owner: 'Comcast', category: 'Business' },
  { id: 'ars', name: 'Ars Technica', feedUrl: 'https://feeds.arstechnica.com/arstechnica/index', owner: 'Condé Nast', category: 'Technology' },
  { id: 'verge', name: 'The Verge', feedUrl: 'https://www.theverge.com/rss/index.xml', owner: 'Vox Media', category: 'Technology' },
  { id: 'engadget', name: 'Engadget', feedUrl: 'https://www.engadget.com/rss.xml', owner: 'Yahoo', category: 'Electronics' },
  { id: 'techcrunch', name: 'TechCrunch', feedUrl: 'https://techcrunch.com/feed/', owner: 'Yahoo', category: 'Technology' },
  { id: 'tomshw', name: "Tom's Hardware", feedUrl: 'https://www.tomshardware.com/feeds/all', owner: 'Future plc', category: 'Computer Hardware' },
  { id: 'hackaday', name: 'Hackaday', feedUrl: 'https://hackaday.com/blog/feed/', owner: 'Supplyframe', category: 'Electronics' },
  { id: 'rpi', name: 'Raspberry Pi News', feedUrl: 'https://www.raspberrypi.com/news/feed/', owner: 'Raspberry Pi Ltd', category: 'Electronics' },
  { id: '3dpi', name: '3D Printing Industry', feedUrl: 'https://3dprintingindustry.com/feed/', owner: '3D Printing Industry', category: '3D Printing' },
  { id: 'hn', name: 'Hacker News (front page)', feedUrl: 'https://hnrss.org/frontpage', owner: 'Hacker News community', category: 'Software Development' },
  { id: 'gamedev', name: 'Game Developer', feedUrl: 'https://www.gamedeveloper.com/rss.xml', owner: 'Informa', category: 'Game Development' },
  { id: 'polygon', name: 'Polygon', feedUrl: 'https://www.polygon.com/rss/index.xml', owner: 'Valnet', category: 'Gaming' },
  { id: 'sciencedaily', name: 'ScienceDaily', feedUrl: 'https://www.sciencedaily.com/rss/all.xml', owner: 'ScienceDaily', category: 'Science' },
  { id: 'spacecom', name: 'Space.com', feedUrl: 'https://www.space.com/feeds/all', owner: 'Future plc', category: 'Space' },
  { id: 'espn', name: 'ESPN', feedUrl: 'https://www.espn.com/espn/rss/news', owner: 'Disney', category: 'Sports' },
  { id: 'arxiv-ai', name: 'arXiv: AI papers', feedUrl: 'https://rss.arxiv.org/rss/cs.AI', owner: 'arXiv', category: 'Artificial Intelligence', enabled: false },
  { id: 'wgrz', name: 'WGRZ Buffalo', feedUrl: 'https://www.wgrz.com/feeds/syndication/rss/news', owner: 'Tegna', category: 'Local', enabled: false },
  // Primary / official sources
  { id: 'un', name: 'UN News', feedUrl: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', owner: 'United Nations', category: 'World', official: true },
  { id: 'who', name: 'World Health Organization', feedUrl: 'https://www.who.int/rss-feeds/news-english.xml', owner: 'WHO', category: 'Health', official: true },
  { id: 'fed', name: 'Federal Reserve', feedUrl: 'https://www.federalreserve.gov/feeds/press_all.xml', owner: 'US Government (Fed)', category: 'Finance', official: true },
  { id: 'nasa', name: 'NASA', feedUrl: 'https://www.nasa.gov/news-release/feed/', owner: 'US Government (NASA)', category: 'Space', official: true }
]

/** Category list from the Buffalo Studios spec. Users can reorder, hide and follow them. */
export const CATEGORIES = [
  'World', 'United States', 'Local', 'Politics', 'Business', 'Finance', 'Science', 'Technology', 'Artificial Intelligence',
  'Software Development', 'Computer Hardware', 'Electronics', 'Robotics', 'Engineering', 'Manufacturing', 'Aerospace',
  '3D Printing', 'Gaming', 'Game Development', 'Movies', 'Television', 'Music', 'Entertainment', 'Sports', 'Automotive',
  'Health', 'Weather', 'Space', 'Education', 'Lifestyle', 'History'
]

/** Categories too broad to describe a story when a more specific one is available. */
export const GENERAL_CATEGORIES = new Set(['World', 'United States'])
