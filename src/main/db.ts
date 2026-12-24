// SQLite storage using Node's built-in node:sqlite (ships inside Electron, so no native build step).
// Articles are full-text indexed with FTS5; search ranks with BM25.

import { DatabaseSync } from 'node:sqlite'
import { CATEGORIES, DEFAULT_SOURCES, SOURCES_VERSION, SOURCE_FIXES, REDDIT_CLOSED, type RumorStatus, type Article, type Interest, type Source, type Story, type TruehornStore } from 'truehorn'

export interface Project {
  id: string
  name: string
  description: string
  keywords: string[]
  paused: boolean
}

/** The first entries of DEFAULT_PROJECTS are Will's own projects (added in seed v2). */
const PERSONAL_PROJECTS = 7
const ADD_KEYWORDS = 'Add the names, tools and topics this project cares about as keywords.'

/** Starter projects (editable, removable). Will's own projects come first; they need keywords to match anything. */
export const DEFAULT_PROJECTS: Omit<Project, 'id' | 'paused'>[] = [
  { name: 'BISON', description: ADD_KEYWORDS, keywords: [] },
  { name: 'Native AI development', description: 'AI that runs natively on ordinary PCs', keywords: ['on-device AI', 'NPU', 'ONNX', 'small language model', 'DirectML', 'llama.cpp'] },
  { name: 'Dead Reckoning', description: ADD_KEYWORDS, keywords: [] },
  { name: 'WonderHome', description: ADD_KEYWORDS, keywords: [] },
  { name: 'RetroSnap', description: ADD_KEYWORDS, keywords: [] },
  { name: 'Keepsake Studio', description: ADD_KEYWORDS, keywords: [] },
  { name: 'Skateboard Studio', description: ADD_KEYWORDS, keywords: [] },
  { name: 'Local AI models', description: 'Running models on my own hardware', keywords: ['local AI', 'Ollama', 'llama.cpp', 'GGUF', 'Qwen', 'Phi-4', 'on-device AI', 'open-weight model'] },
  { name: 'Raspberry Pi', description: '', keywords: ['Raspberry Pi', 'Pi 5', 'RP2040', 'RP2350'] },
  { name: '3D printing', description: '', keywords: ['3D printing', '3D printer', 'additive manufacturing', 'filament', 'Bambu Lab', 'Prusa'] },
  { name: 'Electronics', description: '', keywords: ['microcontroller', 'Arduino', 'ESP32', 'PCB', 'soldering', 'FPGA'] },
  { name: 'Independent game development', description: '', keywords: ['indie game', 'game engine', 'Godot', 'Unreal Engine', 'Unity', 'Steam Next Fest', 'game developer'] },
  { name: 'Reverse engineering', description: '', keywords: ['reverse engineering', 'decompiler', 'Ghidra', 'firmware', 'jailbreak'] }
]

export interface CustomCategory {
  name: string
  keywords: string[]
}

export interface Rumor {
  id: string
  storyId: string
  title: string
  status: RumorStatus
  reason: string
  firstSeen: number
  changedAt: number
  lastSeen: number
  history: { status: RumorStatus; reason: string; at: number }[]
  articleIds: string[]
  sourceIds: string[]
  cues: string[]
}

export type ThemeMode = 'dark' | 'light' | 'system' | 'black' | 'contrast' | 'dusk' | 'steel' | 'wabash' | 'ember' | 'paper' | 'coderain'

/** A place the user follows: local feeds, weather alerts (US) and a Home section. */
export interface Place {
  id: string
  name: string
  lat: number | null
  lon: number | null
  /** Words that tie a story to this place (city, county, nearby towns). */
  keywords: string[]
  country: string
  /** Source ids that are local to this place. */
  sources: string[]
}

export const HOME_PLACE: Place = {
  id: 'terre-haute', name: 'Terre Haute, IN', lat: 39.4667, lon: -87.4139, country: 'United States',
  keywords: ['Terre Haute', 'Vigo County', 'Wabash Valley', 'West Terre Haute', 'Indiana State University', 'Rose-Hulman', 'Brazil, Indiana', 'Clay County', 'Sullivan County', 'Parke County'],
  sources: ['tribstar', 'wthi', 'mywabashvalley', 'gnews-terre-haute']
}

export interface CategoryPref {
  name: string
  hidden: boolean
  followed: boolean
}

export type HomeSection = 'myteams' | 'today' | 'tabs' | 'developing' | 'briefing' | 'blindspot' | 'topics'
export const HOME_SECTIONS: HomeSection[] = ['myteams', 'today', 'tabs', 'developing', 'briefing', 'blindspot', 'topics']

export interface DealLink {
  id: string
  url: string
  store: string
  image: string | null
  /** Last successful read, and the last error if the latest check failed. */
  lastRead: number | null
  /** The store refuses automated checks, so its price is typed in by hand. */
  blocked?: boolean
  lastError: string | null
  /** Set when the price was typed in by hand because the store blocks automated checks. */
  manual?: boolean
}

export interface DealItem {
  id: string
  title: string
  createdAt: number
  target: number | null
  links: DealLink[]
  illustrative?: boolean
  /** Product type for comparing like items (e.g. TVs); guessed from the title, editable. */
  group?: string
  brand?: string | null
  rating?: number | null
  reviews?: number | null
  specs?: Record<string, string>
}

export interface Settings {
  theme: ThemeMode
  /** Frosted "liquid glass" surfaces; on Windows 11 the window also uses the system acrylic backdrop. */
  glass: boolean
  /** Order = display order. */
  categories: CategoryPref[]
  refreshMinutes: number
  /** Hide promo codes, deals, puzzle hints, lottery numbers, how-to-watch guides and sponsored posts. */
  hideLowValue: boolean
  /** Used in the Home greeting ("Good evening, Will"). */
  yourName: string
  /** Home section order and which ones are hidden. */
  home: { order: HomeSection[]; hidden: HomeSection[] }
  /** Menu order, and the entries and page tabs taken out of it. Entries go by the key of their first page. */
  nav: { order: string[]; hidden: string[]; hiddenTabs: string[] }
  hideOpinion: boolean
  extractPages: boolean
  keepDays: number
  /** ahead: analyze the top stories in the background while the graphics card is free. */
  ai: { enabled: boolean; baseUrl: string; models: string[]; ahead: boolean }
  /** Source ids ranked higher and named as a reason. */
  preferredSources: string[]
  /** Source ids that are never fetched or shown. */
  blockedSources: string[]
  customCategories: CustomCategory[]
  sports: { /** Off = no sports anywhere: menu, Home, stories, scores and alerts. Teams are kept. */ on: boolean; leagues: string[]; teams: string[]; /** Hide fight and PPV results everywhere except the Results tab. */ spoilerFree: boolean; /** Teams, drivers, players and fighters you follow, by sport. */ follows: { sport: string; name: string }[]; /** Score alert choices per followed team, keyed "league:name". */ alerts: Record<string, TeamAlertPrefs>; /** Only alert scoring plays late in close games. */ closeOnly: boolean; /** Show followed teams' live games on Home and in the top bar. */ liveCard: boolean }
  /** No sound or pop-ups between these "HH:MM" times (alerts still collect in the app). */
  quietHours: { on: boolean; from: string; to: string }
  /** Desktop notifications, by kind. */
  notify: { breaking: boolean; radar: boolean; followed: boolean; weather: boolean; feeds: boolean; briefings: boolean; watches: boolean; deals: boolean; scores: boolean }
  closeToTray: boolean
  startWithWindows: boolean
  /** "HH:MM" local time, or null for off. */
  briefings: { morning: string | null; evening: string | null }
  weather: { enabled: boolean; place: string; lat: number; lon: number }
  backup: { enabled: boolean; keep: number; folder: string | null }
  /** Generic update feed (folder URL holding latest.yml). Empty = updates off. */
  updateUrl: string
  /** Install a downloaded update by itself while the app is out of sight. */
  autoInstall: boolean
  /** Tell you when something on the Self-check page stops working. */
  notifyBroken: boolean
  /** First-run setup finished. */
  setupDone: boolean
  /** Custom accent color (#rrggbb) or null for the theme's own. */
  accent: string | null
  /** Glass on/off remembered per theme. */
  glassByTheme: Partial<Record<ThemeMode, boolean>>
  density: 'roomy' | 'compact'
  /** Code Rain theme only: how visible the falling characters are. */
  rain: 'subtle' | 'normal' | 'bold'
  rainSpeed: 'slow' | 'normal' | 'fast'
  /** Hex color of the falling characters; default green. */
  rainColor: string
  /** Animated wallpaper behind the app; null until one is picked. */
  wallpaper: { scene: string; see: number; fps: 30 | 60; pauseAway: boolean; options: Record<string, Record<string, number | boolean | string>> } | null
  places: Place[]
  /** Stories mentioning any of these are hidden everywhere. */
  muteWords: string[]
  /** Saved searches that alert when a new story matches. */
  watches: string[]
}

export interface StoredNote {
  note: string
  model: string
  /** The larger model that checked who did what, if one has. */
  checked: string | null
}

export interface OpinionMark {
  at: number
  url: string
  source: string
  title: string
  text: string
  /** What you said it is, and what the rules and the model had said. */
  label: 'news' | 'opinion'
  score: number
  ai: 'news' | 'opinion' | null
  /** Absent on marks made before 0.10. */
  byline?: string
}

export interface TeamAlertPrefs {
  start: boolean
  scores: boolean
  final: boolean
}

export const DEFAULT_TEAM_ALERTS: TeamAlertPrefs = { start: true, scores: false, final: true }

export interface Followed {
  storyId: string
  title: string
  articleIds: string[]
  /** Verified facts already seen, so only new ones alert. */
  knownFacts: string[]
  rumorStatus: RumorStatus | null
  followedAt: number
  lastNews: number | null
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  glass: true,
  categories: CATEGORIES.map((name) => ({ name, hidden: false, followed: false })),
  refreshMinutes: 15,
  hideLowValue: true,
  yourName: '',
  home: { order: HOME_SECTIONS, hidden: [] },
  nav: { order: [], hidden: [], hiddenTabs: [] },
  hideOpinion: true,
  extractPages: true,
  keepDays: 14,
  ai: { enabled: true, baseUrl: 'http://127.0.0.1:11434', models: ['qwen3:4b', 'phi4-mini'], ahead: true },
  preferredSources: [],
  blockedSources: [],
  customCategories: [],
  sports: { on: true, leagues: ['nfl', 'nhl', 'nba', 'mlb'], teams: [], spoilerFree: true, follows: [], alerts: {}, closeOnly: false, liveCard: true },
  quietHours: { on: false, from: '23:00', to: '07:00' },
  notify: { breaking: true, radar: true, followed: true, weather: true, feeds: true, briefings: true, watches: true, deals: true, scores: true },
  closeToTray: true,
  startWithWindows: false,
  briefings: { morning: '07:00', evening: '18:00' },
  weather: { enabled: true, place: 'Terre Haute, IN', lat: 39.4667, lon: -87.4139 },
  backup: { enabled: true, keep: 7, folder: null },
  updateUrl: '',
  autoInstall: true,
  notifyBroken: true,
  setupDone: false,
  accent: null,
  glassByTheme: {},
  density: 'roomy',
  rain: 'normal',
  rainSpeed: 'normal',
  rainColor: '#3ddc84',
  wallpaper: null,
  places: [HOME_PLACE],
  muteWords: [],
  watches: []
}

export interface SearchHit {
  id: string
  title: string
  url: string
  sourceId: string
  publishedAt: number
  isOpinion: boolean
  snippet: string
  score: number
  storyId: string | null
}

export class Db implements TruehornStore {
  readonly db: DatabaseSync

  constructor(readonly file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
    this.migrate()
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, feed_url TEXT NOT NULL, owner TEXT NOT NULL,
        official INTEGER NOT NULL DEFAULT 0, category TEXT, enabled INTEGER NOT NULL DEFAULT 1,
        last_fetched INTEGER, last_error TEXT, sort INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS articles (
        id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, source_id TEXT NOT NULL, title TEXT NOT NULL,
        published_at INTEGER NOT NULL, fetched_at INTEGER NOT NULL, is_opinion INTEGER NOT NULL,
        text TEXT NOT NULL, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_articles_pub ON articles(published_at);
      CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(title, text, content='articles', content_rowid='rowid', tokenize='porter unicode61');
      CREATE TRIGGER IF NOT EXISTS articles_ai AFTER INSERT ON articles BEGIN
        INSERT INTO articles_fts(rowid, title, text) VALUES (new.rowid, new.title, new.text);
      END;
      CREATE TRIGGER IF NOT EXISTS articles_ad AFTER DELETE ON articles BEGIN
        INSERT INTO articles_fts(articles_fts, rowid, title, text) VALUES ('delete', old.rowid, old.title, old.text);
      END;
      CREATE TABLE IF NOT EXISTS stories (
        id TEXT PRIMARY KEY, last_updated INTEGER NOT NULL, data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS story_notes (
        story_id TEXT PRIMARY KEY, model TEXT, note TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS feedback (
        story_id TEXT PRIMARY KEY, value INTEGER NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS interests (
        term TEXT PRIMARY KEY, weight REAL NOT NULL, learned INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', keywords TEXT NOT NULL,
        paused INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS saved (story_id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL, saved_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS history (story_id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL, opened_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rumors (id TEXT PRIMARY KEY, changed_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS followed (story_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS deal_items (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS deal_prices (link_id TEXT NOT NULL, at INTEGER NOT NULL, price REAL NOT NULL, list_price REAL);
      CREATE TABLE IF NOT EXISTS opinion_marks (article_id TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS deal_prices_link ON deal_prices (link_id, at);
    `)
    const cols = (this.db.prepare('PRAGMA table_info(sources)').all() as { name: string }[]).map((c) => c.name)
    if (!cols.includes('community')) this.db.exec('ALTER TABLE sources ADD COLUMN community INTEGER NOT NULL DEFAULT 0')
    if (!cols.includes('fail_count')) this.db.exec('ALTER TABLE sources ADD COLUMN fail_count INTEGER NOT NULL DEFAULT 0')
    if (!cols.includes('last_ok')) this.db.exec('ALTER TABLE sources ADD COLUMN last_ok INTEGER')
    const noteCols = (this.db.prepare('PRAGMA table_info(story_notes)').all() as { name: string }[]).map((c) => c.name)
    if (!noteCols.includes('checked')) this.db.exec('ALTER TABLE story_notes ADD COLUMN checked TEXT')
    const count = (this.db.prepare('SELECT COUNT(*) AS n FROM sources').get() as { n: number }).n
    if (count === 0) DEFAULT_SOURCES.forEach((s, i) => this.upsertSource(s, i))
    else if (Number(this.getMeta('sourcesVersion') ?? 1) < SOURCES_VERSION) {
      // Add feeds introduced in an update. Existing ones are left exactly as the user set them.
      const have = new Set(this.listSources().map((s) => s.id))
      DEFAULT_SOURCES.forEach((s, i) => !have.has(s.id) && this.upsertSource(s, i))
    }
    this.setMeta('sourcesVersion', String(SOURCES_VERSION))
    const fix = this.db.prepare('UPDATE sources SET feed_url = ?, fail_count = 0, last_error = NULL WHERE id = ? AND feed_url = ?')
    for (const f of SOURCE_FIXES) fix.run(f.to, f.id, f.from)
    // Reddit shut off its feeds for everyone in 2026, so stop asking. The rows stay, switched off, with the reason.
    this.db.prepare("UPDATE sources SET enabled = 0, fail_count = 0, last_error = ? WHERE enabled = 1 AND feed_url LIKE '%reddit.com/%'").run(REDDIT_CLOSED)
    // v2 seeds add Will's projects; existing ones (or ones the user removed earlier) are not re-added.
    const seeded = this.getMeta('projectsSeeded')
    if (seeded !== '2') {
      const have = new Set(this.listProjects().map((p) => p.name.toLowerCase()))
      const firstRun = seeded == null
      DEFAULT_PROJECTS.filter((p, i) => !have.has(p.name.toLowerCase()) && (firstRun || i < PERSONAL_PROJECTS)).forEach((p, i) =>
        this.saveProject({ ...p, id: '', paused: false }, i)
      )
      this.setMeta('projectsSeeded', '2')
    }
  }

  // ---- Project Radar ----
  listProjects(): Project[] {
    return (this.db.prepare('SELECT * FROM projects ORDER BY created_at').all() as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      description: r.description as string,
      keywords: JSON.parse(r.keywords as string) as string[],
      paused: !!r.paused
    }))
  }

  saveProject(p: Project, order = 0): Project {
    const id = p.id || 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    const keywords = p.keywords.map((k) => k.trim()).filter(Boolean)
    this.db
      .prepare(
        `INSERT INTO projects (id, name, description, keywords, paused, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, keywords=excluded.keywords, paused=excluded.paused`
      )
      .run(id, p.name.trim(), p.description ?? '', JSON.stringify(keywords), p.paused ? 1 : 0, Date.now() + order)
    return { ...p, id, keywords }
  }

  deleteProject(id: string): void {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id)
  }

  // ---- Deal Watch ----
  listDealItems(): DealItem[] {
    return (this.db.prepare('SELECT data FROM deal_items ORDER BY created_at').all() as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  saveDealItem(item: DealItem): void {
    this.db.prepare('INSERT INTO deal_items (id, created_at, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(item.id, item.createdAt, JSON.stringify(item))
  }

  deleteDealItem(id: string): void {
    const item = this.listDealItems().find((i) => i.id === id)
    for (const l of item?.links ?? []) this.db.prepare('DELETE FROM deal_prices WHERE link_id = ?').run(l.id)
    this.db.prepare('DELETE FROM deal_items WHERE id = ?').run(id)
  }

  dealPrices(linkId: string): { at: number; price: number; listPrice: number | null }[] {
    return (this.db.prepare('SELECT at, price, list_price FROM deal_prices WHERE link_id = ? ORDER BY at').all(linkId) as { at: number; price: number; list_price: number | null }[]).map((r) => ({ at: r.at, price: r.price, listPrice: r.list_price }))
  }

  addDealPrice(linkId: string, at: number, price: number, listPrice: number | null): void {
    this.db.prepare('INSERT INTO deal_prices (link_id, at, price, list_price) VALUES (?, ?, ?, ?)').run(linkId, at, price, listPrice)
  }

  deleteDealPrices(linkId: string): void {
    this.db.prepare('DELETE FROM deal_prices WHERE link_id = ?').run(linkId)
  }

  // ---- Followed stories ----
  listFollowed(): Followed[] {
    return (this.db.prepare('SELECT data FROM followed').all() as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  saveFollowed(f: Followed): void {
    this.db.prepare('INSERT OR REPLACE INTO followed (story_id, data) VALUES (?, ?)').run(f.storyId, JSON.stringify(f))
  }

  unfollow(storyId: string): void {
    this.db.prepare('DELETE FROM followed WHERE story_id = ?').run(storyId)
  }

  /** Copy the whole database to a file (consistent snapshot, works while open). */
  backupTo(file: string): void {
    this.db.prepare('VACUUM INTO ?').run(file)
  }

  close(): void {
    this.db.close()
  }

  // ---- Rumor Watch (kept after the articles are pruned) ----
  listRumors(): Rumor[] {
    return (this.db.prepare('SELECT data FROM rumors ORDER BY changed_at DESC').all() as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  saveRumor(r: Rumor): void {
    this.db.prepare('INSERT OR REPLACE INTO rumors (id, changed_at, data) VALUES (?, ?, ?)').run(r.id, r.changedAt, JSON.stringify(r))
  }

  deleteRumor(id: string): void {
    this.db.prepare('DELETE FROM rumors WHERE id = ?').run(id)
  }

  /** Everything the user owns, for Settings > Export. Articles are left out (they can be refetched). */
  exportAll(): Record<string, unknown> {
    const rows = (sql: string) => this.db.prepare(sql).all()
    return {
      app: 'Buffalo Wire',
      format: 1,
      exportedAt: new Date().toISOString(),
      settings: this.getSettings(),
      interests: this.listInterests(),
      projects: this.listProjects(),
      sources: this.listSources().map(({ lastFetched: _f, lastError: _e, failCount: _c, lastOk: _o, ...s }) => s),
      saved: this.listSaved(),
      history: this.listHistory(),
      feedback: rows('SELECT story_id, value, created_at FROM feedback'),
      rumors: this.listRumors(),
      followed: this.listFollowed(),
      opinionCorrections: this.listOpinionMarks()
    }
  }

  // ---- opinion corrections (kept after the article itself is pruned: they are the examples to tune on) ----
  saveOpinionMark(m: OpinionMark | null, articleId: string): void {
    if (m) this.db.prepare('INSERT OR REPLACE INTO opinion_marks (article_id, at, data) VALUES (?, ?, ?)').run(articleId, m.at, JSON.stringify(m))
    else this.db.prepare('DELETE FROM opinion_marks WHERE article_id = ?').run(articleId)
  }

  listOpinionMarks(): OpinionMark[] {
    return (this.db.prepare('SELECT data FROM opinion_marks ORDER BY at DESC').all() as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  // ---- saved & history (snapshots survive article pruning) ----
  saveStory(story: Story, on: boolean): void {
    if (on) this.db.prepare('INSERT OR REPLACE INTO saved (story_id, title, data, saved_at) VALUES (?, ?, ?, ?)').run(story.id, story.title, JSON.stringify(story), Date.now())
    else this.db.prepare('DELETE FROM saved WHERE story_id = ?').run(story.id)
  }

  savedIds(): Set<string> {
    return new Set((this.db.prepare('SELECT story_id FROM saved').all() as { story_id: string }[]).map((r) => r.story_id))
  }

  listSaved(): (Story & { at: number })[] {
    return (this.db.prepare('SELECT data, saved_at FROM saved ORDER BY saved_at DESC').all() as { data: string; saved_at: number }[]).map((r) => ({ ...JSON.parse(r.data), at: r.saved_at }))
  }

  recordOpen(story: Story): void {
    this.db.prepare('INSERT OR REPLACE INTO history (story_id, title, data, opened_at) VALUES (?, ?, ?, ?)').run(story.id, story.title, JSON.stringify(story), Date.now())
    this.db.prepare('DELETE FROM history WHERE story_id NOT IN (SELECT story_id FROM history ORDER BY opened_at DESC LIMIT 300)').run()
  }

  listHistory(): (Story & { at: number })[] {
    return (this.db.prepare('SELECT data, opened_at FROM history ORDER BY opened_at DESC LIMIT 200').all() as { data: string; opened_at: number }[]).map((r) => ({ ...JSON.parse(r.data), at: r.opened_at }))
  }

  clearHistory(): void {
    this.db.exec('DELETE FROM history')
  }

  // ---- sources ----
  listSources(): (Source & { lastFetched: number | null; lastError: string | null; failCount: number; lastOk: number | null })[] {
    return (this.db.prepare('SELECT * FROM sources ORDER BY sort, name').all() as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      feedUrl: r.feed_url as string,
      owner: r.owner as string,
      official: !!r.official,
      category: (r.category as string) ?? undefined,
      enabled: !!r.enabled,
      community: !!r.community,
      lastFetched: (r.last_fetched as number) ?? null,
      lastError: (r.last_error as string) ?? null,
      failCount: (r.fail_count as number) ?? 0,
      lastOk: (r.last_ok as number) ?? null
    }))
  }

  upsertSource(s: Source, sort?: number): void {
    this.db
      .prepare(
        `INSERT INTO sources (id, name, feed_url, owner, official, category, enabled, sort, community) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, feed_url=excluded.feed_url, owner=excluded.owner,
           official=excluded.official, category=excluded.category, enabled=excluded.enabled, community=excluded.community`
      )
      .run(s.id, s.name, s.feedUrl, s.owner || s.name, s.official ? 1 : 0, s.category ?? null, s.enabled === false ? 0 : 1, sort ?? 1000, s.community ? 1 : 0)
  }

  deleteSource(id: string): void {
    this.db.prepare('DELETE FROM sources WHERE id = ?').run(id)
  }

  markSourceFetched(id: string, error: string | null): void {
    const now = Date.now()
    if (error) this.db.prepare('UPDATE sources SET last_fetched = ?, last_error = ?, fail_count = fail_count + 1 WHERE id = ?').run(now, error, id)
    else this.db.prepare('UPDATE sources SET last_fetched = ?, last_error = NULL, fail_count = 0, last_ok = ? WHERE id = ?').run(now, now, id)
  }

  /** Newest article date per source, for staleness checks. */
  newestBySource(): Map<string, number> {
    return new Map((this.db.prepare('SELECT source_id, MAX(published_at) AS t FROM articles GROUP BY source_id').all() as { source_id: string; t: number }[]).map((r) => [r.source_id, r.t]))
  }

  // ---- TruehornStore ----
  knownUrls(urls: string[]): Set<string> {
    const stmt = this.db.prepare('SELECT 1 FROM articles WHERE url = ?')
    return new Set(urls.filter((u) => stmt.get(u)))
  }

  /** Adds an article, or updates a stored one's details (photo, opinion verdict). Its text never changes. */
  saveArticle(a: Article): void {
    const data = JSON.stringify({ ...a, text: undefined })
    const added = this.db
      .prepare(
        `INSERT OR IGNORE INTO articles (id, url, source_id, title, published_at, fetched_at, is_opinion, text, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(a.id, a.url, a.sourceId, a.title, a.publishedAt, a.fetchedAt, a.opinion.isOpinion ? 1 : 0, a.text, data)
    if (!added.changes) this.db.prepare('UPDATE articles SET is_opinion = ?, data = ? WHERE id = ?').run(a.opinion.isOpinion ? 1 : 0, data, a.id)
  }

  private rowToArticle(r: Record<string, unknown>): Article {
    return { ...(JSON.parse(r.data as string) as Article), text: r.text as string }
  }

  recentArticles(sinceMs: number): Article[] {
    return (this.db.prepare('SELECT text, data FROM articles WHERE published_at >= ? ORDER BY published_at').all(sinceMs) as Record<string, unknown>[]).map(
      (r) => this.rowToArticle(r)
    )
  }

  /** Addresses of the articles since a time, without reading their text. */
  articleUrls(sinceMs: number): Map<string, string> {
    return new Map((this.db.prepare('SELECT id, url FROM articles WHERE published_at >= ?').all(sinceMs) as { id: string; url: string }[]).map((r) => [r.id, r.url]))
  }

  getArticles(ids: string[]): Article[] {
    const stmt = this.db.prepare('SELECT text, data FROM articles WHERE id = ?')
    return ids.map((id) => stmt.get(id) as Record<string, unknown> | undefined).filter(Boolean).map((r) => this.rowToArticle(r!))
  }

  replaceStories(stories: Story[]): void {
    this.db.exec('BEGIN')
    try {
      this.db.exec('DELETE FROM stories')
      const ins = this.db.prepare('INSERT OR REPLACE INTO stories (id, last_updated, data) VALUES (?, ?, ?)')
      for (const s of stories) ins.run(s.id, s.lastUpdated, JSON.stringify(s))
      this.db.exec('COMMIT')
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  listStories(): Story[] {
    return (this.db.prepare('SELECT data FROM stories ORDER BY last_updated DESC').all() as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  getStory(id: string): Story | null {
    const r = this.db.prepare('SELECT data FROM stories WHERE id = ?').get(id) as { data: string } | undefined
    return r ? JSON.parse(r.data) : null
  }

  storyIdForArticle(articleId: string): string | null {
    for (const s of this.listStories()) if (s.articleIds.includes(articleId)) return s.id
    return null
  }

  prune(keepDays: number, now = Date.now()): void {
    const cutoff = now - keepDays * 86400_000
    this.db.prepare('DELETE FROM articles WHERE published_at < ?').run(cutoff)
  }

  /**
   * Keep the database small after months of use: old stories, notes for stories that are gone,
   * reading history past 500 entries, old feedback, price history past a year. Then compact
   * the file about once a week. Saved stories, Rumor Watch and settings are never touched.
   */
  maintain(keepDays: number, now = Date.now(), force = false): { removed: number; compacted: boolean } {
    const cutoff = now - keepDays * 86400_000
    let removed = 0
    const run = (sql: string, ...args: (string | number)[]) => {
      removed += Number(this.db.prepare(sql).run(...args).changes ?? 0)
    }
    this.prune(keepDays, now)
    run('DELETE FROM stories WHERE last_updated < ?', cutoff)
    run('DELETE FROM story_notes WHERE story_id NOT IN (SELECT id FROM stories) AND story_id NOT IN (SELECT story_id FROM saved)')
    run('DELETE FROM history WHERE story_id NOT IN (SELECT story_id FROM history ORDER BY opened_at DESC LIMIT 500)')
    run('DELETE FROM feedback WHERE created_at < ?', now - 365 * 86400_000)
    run('DELETE FROM deal_prices WHERE at < ?', now - 400 * 86400_000)
    const last = Number(this.getMeta('lastCompact') ?? 0)
    let compacted = false
    if (force || now - last > 7 * 86400_000) {
      this.db.exec("INSERT INTO articles_fts(articles_fts) VALUES ('optimize')")
      this.db.exec('VACUUM')
      this.db.exec('PRAGMA optimize')
      this.setMeta('lastCompact', String(now))
      compacted = true
    }
    return { removed, compacted }
  }

  /** Article and story counts for Settings and diagnostics. */
  counts(): { articles: number; stories: number; saved: number; history: number } {
    const n = (t: string) => (this.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n
    return { articles: n('articles'), stories: n('stories'), saved: n('saved'), history: n('history') }
  }

  // ---- search (BM25) ----
  search(q: string, limit = 50): SearchHit[] {
    const terms = q.match(/[\p{L}\p{N}]+/gu) ?? []
    if (!terms.length) return []
    const match = terms.map((t) => `"${t}"`).join(' ')
    const rows = this.db
      .prepare(
        `SELECT a.id, a.title, a.url, a.source_id, a.published_at, a.is_opinion,
                snippet(articles_fts, 1, '[', ']', ' … ', 18) AS snip, bm25(articles_fts, 4.0, 1.0) AS score
         FROM articles_fts JOIN articles a ON a.rowid = articles_fts.rowid
         WHERE articles_fts MATCH ? ORDER BY score LIMIT ?`
      )
      .all(match, limit) as Record<string, unknown>[]
    const stories = this.listStories()
    return rows.map((r) => ({
      id: r.id as string,
      title: r.title as string,
      url: r.url as string,
      sourceId: r.source_id as string,
      publishedAt: r.published_at as number,
      isOpinion: !!r.is_opinion,
      snippet: r.snip as string,
      score: -(r.score as number),
      storyId: stories.find((s) => s.articleIds.includes(r.id as string))?.id ?? null
    }))
  }

  /** Recent articles containing any of the words, best matches first, for answering a question. */
  findAny(terms: string[], since: number, limit = 40): Article[] {
    const clean = terms.map((t) => t.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)
    if (!clean.length) return []
    const match = clean.map((t) => `"${t}"`).join(' OR ') // the index does its own stemming
    const ids = this.db
      .prepare(
        `SELECT a.id FROM articles_fts JOIN articles a ON a.rowid = articles_fts.rowid
         WHERE articles_fts MATCH ? AND a.published_at > ? ORDER BY bm25(articles_fts, 4.0, 1.0) LIMIT ?`
      )
      .all(match, since, limit) as { id: string }[]
    return this.getArticles(ids.map((r) => r.id))
  }

  // ---- interests & feedback ----
  listInterests(): (Interest & { learned: boolean })[] {
    return (this.db.prepare('SELECT term, weight, learned FROM interests ORDER BY learned, weight DESC').all() as Record<string, unknown>[]).map((r) => ({
      term: r.term as string,
      weight: r.weight as number,
      learned: !!r.learned
    }))
  }

  setInterest(term: string, weight: number, learned = false): void {
    const t = term.trim().toLowerCase()
    if (!t) return
    this.db
      .prepare('INSERT INTO interests (term, weight, learned) VALUES (?, ?, ?) ON CONFLICT(term) DO UPDATE SET weight = excluded.weight, learned = excluded.learned')
      .run(t, weight, learned ? 1 : 0)
  }

  removeInterest(term: string): void {
    this.db.prepare('DELETE FROM interests WHERE term = ?').run(term)
  }

  /** Thumbs up/down nudges learned interests toward the story's keywords. Taking it back, or changing your mind, undoes the nudge. */
  feedback(storyId: string, value: 1 | -1 | 0): void {
    const was = this.feedbackMap().get(storyId) ?? 0
    if (was === value) return
    if (value === 0) this.db.prepare('DELETE FROM feedback WHERE story_id = ?').run(storyId)
    else
      this.db
        .prepare('INSERT INTO feedback (story_id, value, created_at) VALUES (?, ?, ?) ON CONFLICT(story_id) DO UPDATE SET value = excluded.value')
        .run(storyId, value, Date.now())
    const story = this.getStory(storyId)
    if (!story) return
    const existing = new Map(this.listInterests().map((i) => [i.term, i]))
    for (const k of story.keywords.slice(0, 3)) {
      const cur = existing.get(k)
      if (cur && !cur.learned) continue // never override what you typed yourself
      const w = Math.max(-1, Math.min(1, (cur?.weight ?? 0) + (value - was) * 0.25))
      if (Math.abs(w) < 0.01) this.removeInterest(k)
      else this.setInterest(k, w, true)
    }
  }

  feedbackMap(): Map<string, number> {
    return new Map((this.db.prepare('SELECT story_id, value FROM feedback').all() as { story_id: string; value: number }[]).map((r) => [r.story_id, r.value]))
  }

  // ---- AI notes ----
  getNote(storyId: string): StoredNote | null {
    return (this.db.prepare('SELECT note, model, checked FROM story_notes WHERE story_id = ?').get(storyId) as StoredNote | undefined) ?? null
  }

  /** Analyses the larger model hasn't gone over yet, newest first. */
  uncheckedNotes(limit: number): string[] {
    return (this.db.prepare('SELECT story_id FROM story_notes WHERE checked IS NULL AND story_id IN (SELECT id FROM stories) ORDER BY created_at DESC LIMIT ?').all(limit) as { story_id: string }[]).map((r) => r.story_id)
  }

  deleteNote(storyId: string): void {
    this.db.prepare('DELETE FROM story_notes WHERE story_id = ?').run(storyId)
  }

  /** The note after the larger model went over it, possibly with lines taken out. */
  saveCheckedNote(storyId: string, note: string, checked: string): void {
    this.db.prepare('UPDATE story_notes SET note = ?, checked = ? WHERE story_id = ?').run(note, checked, storyId)
  }

  /** How many articles are stored and when the oldest of them came out. */
  articleSpan(): { total: number; oldest: number | null } {
    const r = this.db.prepare('SELECT COUNT(*) AS n, MIN(fetched_at) AS o FROM articles').get() as { n: number; o: number | null }
    return { total: r.n, oldest: r.o }
  }

  noteIds(): Set<string> {
    return new Set((this.db.prepare('SELECT story_id FROM story_notes').all() as { story_id: string }[]).map((r) => r.story_id))
  }

  saveNote(storyId: string, model: string, note: string): void {
    this.db
      .prepare('INSERT OR REPLACE INTO story_notes (story_id, model, note, created_at) VALUES (?, ?, ?, ?)')
      .run(storyId, model, note, Date.now())
  }

  // ---- settings ----
  getSettings(): Settings {
    const r = this.db.prepare("SELECT value FROM settings WHERE key = 'app'").get() as { value: string } | undefined
    const saved = r ? (JSON.parse(r.value) as Partial<Settings>) : {}
    const merged = {
      ...DEFAULT_SETTINGS,
      ...saved,
      ai: { ...DEFAULT_SETTINGS.ai, ...(saved.ai ?? {}) },
      sports: { ...DEFAULT_SETTINGS.sports, ...(saved.sports ?? {}) },
      notify: { ...DEFAULT_SETTINGS.notify, ...(saved.notify ?? {}) },
      home: { ...DEFAULT_SETTINGS.home, ...(saved.home ?? {}) },
      nav: { ...DEFAULT_SETTINGS.nav, ...(saved.nav ?? {}) },
      briefings: { ...DEFAULT_SETTINGS.briefings, ...(saved.briefings ?? {}) },
      weather: { ...DEFAULT_SETTINGS.weather, ...(saved.weather ?? {}) },
      backup: { ...DEFAULT_SETTINGS.backup, ...(saved.backup ?? {}) },
      quietHours: { ...DEFAULT_SETTINGS.quietHours, ...(saved.quietHours ?? {}) }
    }
    // keep categories the user hasn't seen yet (added in an update) at the end
    const known = new Set(merged.categories.map((c) => c.name))
    merged.categories = [...merged.categories, ...CATEGORIES.filter((c) => !known.has(c)).map((name) => ({ name, hidden: false, followed: false }))]
    return merged
  }

  saveSettings(s: Settings): void {
    this.db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('app', ?)").run(JSON.stringify(s))
  }

  getMeta(key: string): string | null {
    return (this.db.prepare('SELECT value FROM settings WHERE key = ?').get('meta:' + key) as { value: string } | undefined)?.value ?? null
  }

  setMeta(key: string, value: string): void {
    this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('meta:' + key, value)
  }
}
