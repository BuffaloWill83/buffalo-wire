// Default feeds. Everything is editable in the app. Feeds added in later versions are merged into
// existing installs by id (see SOURCES_VERSION). "owner" groups outlets with shared ownership
// so they don't count as independent confirmation of each other.

import type { Source } from './types'

/** Bump when DEFAULT_SOURCES gains entries so existing installs pick them up. */
export const SOURCES_VERSION = 7

/**
 * Feed addresses that stopped working, fixed in place on existing installs. Applied only when the
 * user's address still equals the old one, so a feed they changed by hand is left alone.
 */
export const SOURCE_FIXES: { id: string; from: string; to: string }[] = [
  // AP and USA Today (MMA Junkie) now refuse feed readers (HTTP 401/402): read their headlines through Google News.
  { id: 'ap', from: 'https://apnews.com/index.rss', to: 'https://news.google.com/rss/search?q=when:2d+site:apnews.com&hl=en-US&gl=US&ceid=US:en' },
  { id: 'mmajunkie', from: 'https://mmajunkie.usatoday.com/feed', to: 'https://news.google.com/rss/search?q=when:2d+site:mmajunkie.usatoday.com&hl=en-US&gl=US&ceid=US:en' },
  // Vox Media moved these feeds (found by feed self-repair on a live install).
  { id: 'mmafighting', from: 'https://www.mmafighting.com/rss/current', to: 'https://www.mmafighting.com/rss/index.xml' },
  { id: 'badlefthook', from: 'https://www.badlefthook.com/rss/current', to: 'https://www.badlefthook.com/rss/index.xml' },
  { id: 'cagesideseats', from: 'https://www.cagesideseats.com/rss/current', to: 'https://www.cagesideseats.com/rss/index.xml' }
]

export const DEFAULT_SOURCES: Source[] = [
  { id: 'ap', name: 'AP News', feedUrl: 'https://news.google.com/rss/search?q=when:2d+site:apnews.com&hl=en-US&gl=US&ceid=US:en', owner: 'Associated Press', category: 'World' },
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
  { id: 'cbssports', name: 'CBS Sports', feedUrl: 'https://www.cbssports.com/rss/headlines/', owner: 'Paramount', category: 'Sports' },
  { id: 'yahoosports', name: 'Yahoo Sports', feedUrl: 'https://sports.yahoo.com/rss/', owner: 'Yahoo', category: 'Sports' },
  { id: 'motorsport', name: 'Motorsport.com', feedUrl: 'https://www.motorsport.com/rss/all/news/', owner: 'Motorsport Network', category: 'Sports' },
  { id: 'racer', name: 'RACER', feedUrl: 'https://racer.com/feed/', owner: 'RACER Media', category: 'Sports' },
  // Fight sports: UFC/MMA, boxing and pro wrestling. Results are hidden by the spoiler filter until you open Results.
  { id: 'mmafighting', name: 'MMA Fighting', feedUrl: 'https://www.mmafighting.com/rss/index.xml', owner: 'Vox Media', category: 'Fight Sports' },
  { id: 'mmajunkie', name: 'MMA Junkie', feedUrl: 'https://news.google.com/rss/search?q=when:2d+site:mmajunkie.usatoday.com&hl=en-US&gl=US&ceid=US:en', owner: 'Gannett', category: 'Fight Sports' },
  { id: 'badlefthook', name: 'Bad Left Hook (boxing)', feedUrl: 'https://www.badlefthook.com/rss/index.xml', owner: 'Vox Media', category: 'Fight Sports' },
  { id: 'cagesideseats', name: 'Cageside Seats (WWE/AEW)', feedUrl: 'https://www.cagesideseats.com/rss/index.xml', owner: 'Vox Media', category: 'Fight Sports' },
  { id: 'wrestlinginc', name: 'Wrestling Inc', feedUrl: 'https://www.wrestlinginc.com/feed/', owner: 'Static Media', category: 'Fight Sports' },
  { id: 'arxiv-ai', name: 'arXiv: AI papers', feedUrl: 'https://rss.arxiv.org/rss/cs.AI', owner: 'arXiv', category: 'Artificial Intelligence', enabled: false },
  // Terre Haute / Wabash Valley local news. Feed addresses follow each site's platform pattern but were not
  // checked against the live sites from the build machine; Sources > Health flags any that fail.
  { id: 'tribstar', name: 'Tribune-Star', feedUrl: 'https://www.tribstar.com/search/?f=rss&t=article&l=50&s=start_time&sd=desc', owner: 'CNHI', category: 'Local' },
  { id: 'wthi', name: 'WTHI News 10', feedUrl: 'https://www.wthitv.com/search/?f=rss&t=article&l=50&s=start_time&sd=desc', owner: 'Allen Media', category: 'Local' },
  { id: 'mywabashvalley', name: 'MyWabashValley (WTWO/WAWV)', feedUrl: 'https://www.mywabashvalley.com/feed/', owner: 'Nexstar', category: 'Local' },
  { id: 'gnews-terre-haute', name: 'Terre Haute (Google News)', feedUrl: 'https://news.google.com/rss/search?q=%22Terre%20Haute%22&hl=en-US&gl=US&ceid=US:en', owner: 'Google News', category: 'Local', community: true },
  // Release feeds straight from the projects (GitHub)
  { id: 'gh-ollama', name: 'Ollama releases', feedUrl: 'https://github.com/ollama/ollama/releases.atom', owner: 'Ollama', category: 'Artificial Intelligence' },
  { id: 'gh-llamacpp', name: 'llama.cpp releases', feedUrl: 'https://github.com/ggml-org/llama.cpp/releases.atom', owner: 'ggml', category: 'Artificial Intelligence', enabled: false },
  { id: 'gh-godot', name: 'Godot releases', feedUrl: 'https://github.com/godotengine/godot/releases.atom', owner: 'Godot Foundation', category: 'Game Development' },
  { id: 'gh-klipper', name: 'Klipper releases', feedUrl: 'https://github.com/Klipper3d/klipper/releases.atom', owner: 'Klipper', category: '3D Printing' },
  { id: 'gh-orcaslicer', name: 'OrcaSlicer releases', feedUrl: 'https://github.com/SoftFever/OrcaSlicer/releases.atom', owner: 'OrcaSlicer', category: '3D Printing' },
  { id: 'gh-ghidra', name: 'Ghidra releases', feedUrl: 'https://github.com/NationalSecurityAgency/ghidra/releases.atom', owner: 'Ghidra', category: 'Software Development' },
  // Community (leads only; never counted as confirmation)
  { id: 'r-localllama', name: 'r/LocalLLaMA', feedUrl: 'https://www.reddit.com/r/LocalLLaMA/top/.rss?t=day', owner: 'Reddit', category: 'Artificial Intelligence', community: true },
  { id: 'r-3dprinting', name: 'r/3Dprinting', feedUrl: 'https://www.reddit.com/r/3Dprinting/top/.rss?t=day', owner: 'Reddit', category: '3D Printing', community: true },
  { id: 'r-raspberrypi', name: 'r/raspberry_pi', feedUrl: 'https://www.reddit.com/r/raspberry_pi/top/.rss?t=day', owner: 'Reddit', category: 'Electronics', community: true },
  { id: 'r-gamedev', name: 'r/gamedev', feedUrl: 'https://www.reddit.com/r/gamedev/top/.rss?t=day', owner: 'Reddit', category: 'Game Development', community: true },
  { id: 'r-reverse', name: 'r/ReverseEngineering', feedUrl: 'https://www.reddit.com/r/ReverseEngineering/top/.rss?t=week', owner: 'Reddit', category: 'Software Development', community: true },
  { id: 'r-terrehaute', name: 'r/TerreHaute', feedUrl: 'https://www.reddit.com/r/TerreHaute/top/.rss?t=day', owner: 'Reddit', category: 'Local', community: true },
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
  '3D Printing', 'Gaming', 'Game Development', 'Movies', 'Television', 'Music', 'Entertainment', 'Sports', 'Fight Sports', 'Automotive',
  'Health', 'Weather', 'Space', 'Education', 'Lifestyle', 'History'
]

/** Categories too broad to describe a story when a more specific one is available. */
export const GENERAL_CATEGORIES = new Set(['World', 'United States'])
