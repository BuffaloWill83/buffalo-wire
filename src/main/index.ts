import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, screen, shell, Tray } from 'electron'
import { join } from 'node:path'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { release } from 'node:os'
import { Db } from './db'
import { Service, type AppAlert } from './service'
import { DEMO_ITEMS, withDemoPhotos } from './demo'
import { applyPendingRestore, backupFolder, backupNow, listBackups, maybeBackup, stageRestore } from './backup'
import { ensureOllama, gpuHasRoom, gpuIsFree, setupLocalAi, stopOllama } from './aiSetup'
import { checkForUpdates, installUpdate, type UpdateState } from './updater'
import { markSeen } from './selfCheck'
import { brandAssets, registerBrandScheme, serveBrand } from './brand'

let win: BrowserWindow | null = null
const ICON = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(__dirname, '../../build/icon.png')
let service: Service
let timer: NodeJS.Timeout | null = null
let ticker: NodeJS.Timeout | null = null
let tray: Tray | null = null
let quitting = false
/** Set before an update installs itself, so the new version comes back to the tray instead of popping up. */
const HIDE_ONCE = 'hideOnce'
let startHidden = process.argv.includes('--hidden')

registerBrandScheme()

// If startup fails, say so on screen and leave a log in the data folder instead of quietly exiting.
let reportedCrash = false
function reportCrash(kind: string, err: unknown): void {
  const text = `${new Date().toISOString()} ${kind}: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`
  try {
    const dir = app.getPath('userData')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, 'error-log.txt'), text)
  } catch { /* nothing more we can do */ }
  if (!win && !reportedCrash && app.isReady()) {
    reportedCrash = true
    dialog.showErrorBox('Buffalo Wire could not start', `${text}\nThis is also saved in error-log.txt in %APPDATA%\\Buffalo Wire. Send it to Claude to fix.`)
  }
}
process.on('uncaughtException', (e) => reportCrash('Startup error', e))
process.on('unhandledRejection', (e) => reportCrash('Unhandled error', e))

// One window only: a second launch focuses the first. If the second launch is a newer version
// (an update was installed while this copy kept running in the tray), this old copy restarts
// itself so the new version opens instead of nothing happening.
app.on('second-instance', (_e, _argv, _cwd, data) => {
  const v = (data as { version?: string } | null)?.version
  if (v && newer(v, app.getVersion())) return restartIntoNewVersion()
  try { showWindow() } catch { restartIntoNewVersion() }
})

const newer = (a: string, b: string): boolean => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0)
  return false
}

function restartIntoNewVersion(): void {
  quitting = true
  app.relaunch()
  app.exit(0)
}

function send(channel: string, payload: unknown): void {
  win?.webContents.send(channel, payload)
}

function showWindow(route?: unknown): void {
  if (!win) createWindow()
  if (win!.isMinimized()) win!.restore()
  win!.show()
  win!.focus()
  if (route) send('navigate', route)
}

/** Inside the quiet hours set in Settings > Alerts. */
function quietNow(now = new Date()): boolean {
  const q = service.db.getSettings().quietHours
  if (!q.on) return false
  const m = (t: string) => {
    const [h, mi] = t.split(':').map(Number)
    return (h || 0) * 60 + (mi || 0)
  }
  const cur = now.getHours() * 60 + now.getMinutes()
  const from = m(q.from), to = m(q.to)
  return from <= to ? cur >= from && cur < to : cur >= from || cur < to
}

// A Windows notification once per new version (quiet hours respected), so an update isn't missed while
// Buffalo Wire sits in the tray. Clicking it opens Settings, where Restart to install is.
let toldVersion: string | null = null
function reportUpdate(u: UpdateState): void {
  send('update', u)
  if (u.state === 'ready') updateReady = true
  if (u.state === 'none' || u.state === 'ready' || u.state === 'error') markSeen(service.db, 'update', u.message, u.state !== 'error')
  if (u.state === 'ready' && service.db.getSettings().autoInstall && !win?.isVisible()) return // installs itself shortly
  if (u.state !== 'ready' || !u.version || u.version === toldVersion || !Notification.isSupported() || quietNow()) return
  toldVersion = u.version
  const n = new Notification({ title: 'Buffalo Wire update ready', body: `Version ${u.version} is downloaded. Restart Buffalo Wire to install it.`, icon: existsSync(ICON) ? ICON : undefined })
  n.on('click', () => showWindow({ page: 'settings' }))
  n.show()
}

/** An update is downloaded and waiting. */
let updateReady = false
let lastUsed = Date.now()
/** Install a waiting update once the window has been out of sight for a while. The app comes back in the tray. */
function installWhenIdle(): void {
  if (win?.isVisible()) lastUsed = Date.now()
  if (!updateReady || !service.db.getSettings().autoInstall || Date.now() - lastUsed < 10 * 60_000 || service.isRefreshing) return
  updateReady = false
  service.db.setMeta(HIDE_ONCE, String(Date.now()))
  quitting = true
  installUpdate(true)
}

function notify(alerts: AppAlert[]): void {
  if (!Notification.isSupported() || !alerts.length || quietNow()) return
  // A few at most; the rest are summarized so a big refresh doesn't flood the desktop.
  const shown = alerts.slice(0, 3)
  for (const a of shown) {
    const n = new Notification({ title: a.title, body: a.body, icon: existsSync(ICON) ? ICON : undefined, silent: a.kind === 'radar' })
    n.on('click', () => showWindow(a.route))
    // Windows says when it has really put the notification up.
    n.on('show', () => markSeen(service.db, 'alert', `Showed "${a.title}"`))
    n.on('failed', (_e, error) => markSeen(service.db, 'alert', `Windows refused a notification: ${error}`, false))
    n.show()
  }
  if (alerts.length > shown.length) {
    const n = new Notification({ title: 'Buffalo Wire', body: `${alerts.length - shown.length} more updates`, icon: existsSync(ICON) ? ICON : undefined, silent: true })
    n.on('click', () => showWindow({ page: 'home' }))
    n.show()
  }
}

async function refreshAndAlert(): Promise<Awaited<ReturnType<Service['refresh']>> | null> {
  try {
    const r = await service.refresh()
    notify(await service.collectAlerts())
    send('weather', await service.weather().catch(() => null))
    return r
  } catch (e) {
    send('error', String(e))
    return null
  }
}

function schedule(): void {
  if (timer) clearInterval(timer)
  const mins = service.db.getSettings().refreshMinutes
  timer = setInterval(() => void refreshAndAlert(), mins * 60_000)
}

/** Every minute: scheduled briefings, weather alerts (every 15 min) and the daily backup. */
function startTicker(): void {
  if (ticker) clearInterval(ticker)
  let n = 0
  ticker = setInterval(async () => {
    n++
    const s = service.db.getSettings()
    const now = new Date()
    const today = now.toDateString()
    for (const slot of ['morning', 'evening'] as const) {
      const at = s.briefings[slot]
      if (!at) continue
      const [hh, mm] = at.split(':').map(Number)
      const due = new Date(now)
      due.setHours(hh, mm, 0, 0)
      const late = now.getTime() - due.getTime()
      if (late >= 0 && late < 60 * 60_000 && service.db.getMeta('briefing:' + slot) !== today) {
        service.db.setMeta('briefing:' + slot, today)
        await refreshAndAlert()
        if (s.notify.briefings && Notification.isSupported()) {
          const d = service.briefingDigest(slot)
          const note = new Notification({ title: d.title, body: d.body, icon: existsSync(ICON) ? ICON : undefined })
          note.on('click', () => showWindow({ page: 'briefing' }))
          note.show()
        }
      }
    }
    if (n % 30 === 0) notify(await service.checkDeals().catch(() => []))
    if (n % 360 === 0) checkForUpdates(s.updateUrl, reportUpdate)
    // Every 6 hours, and again 10 minutes later so one failed request doesn't raise an alarm.
    if ((n % 360 === 20 || n % 360 === 30) && !quietNow()) notify(await service.watchSelf().catch(() => []))
    installWhenIdle()
    if (n % 15 === 0 && s.weather.enabled) {
      const w = await service.weather(true).catch(() => null)
      send('weather', w)
      notify((await service.collectAlerts()).filter((a) => a.kind === 'weather'))
    }
    try {
      maybeBackup(service.db, app.getPath('userData'))
    } catch (e) {
      send('error', 'Backup failed: ' + String(e))
    }
  }, 60_000)
}

let liveTimer: NodeJS.Timeout | null = null
let liveBusy = false
/**
 * Followed teams' games: read, sent to the window, alerts shown. Runs again after 15 seconds
 * while a game is live, otherwise after up to a minute (which reads nothing unless a list is due).
 */
async function liveLoop(): Promise<void> {
  if (liveBusy) return
  liveBusy = true
  if (liveTimer) clearTimeout(liveTimer)
  try {
    // A check that never comes back must not stop the ones after it.
    await Promise.race([service.checkLive().then(notify), new Promise((r) => setTimeout(r, 90_000))])
  } catch (e) {
    console.error('live scores', e)
  } finally {
    liveBusy = false
    const visible = !!win?.isVisible() && !win.isMinimized()
    send('live', service.liveGames())
    liveTimer = setTimeout(() => void liveLoop(), service.liveWait(visible))
  }
}

function createTray(): void {
  if (tray || !existsSync(ICON)) return
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32, quality: "best" }))
  tray.setToolTip('Buffalo Wire')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Buffalo Wire', click: () => showWindow() },
      { label: 'My Briefing', click: () => showWindow({ page: 'briefing' }) },
      { label: 'Refresh now', click: () => void refreshAndAlert() },
      { type: 'separator' },
      { label: 'Quit', click: () => ((quitting = true), app.quit()) }
    ])
  )
  tray.on('click', () => showWindow())
}

function applyLoginItem(on: boolean): void {
  if (process.platform === 'win32' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
}

/** Windows 11 22H2+ can show the desktop through a blurred acrylic backdrop. Elsewhere the glass look is CSS-only. */
const NATIVE_GLASS = process.platform === 'win32' && Number(release().split('.')[2] ?? 0) >= 22621
const SOLID = '#101010'

function titleBar(light: boolean, glass: boolean): Electron.TitleBarOverlayOptions {
  const color = glass && NATIVE_GLASS ? '#00000000' : light ? '#f4f1ec' : SOLID
  return { color, symbolColor: light ? '#3a3631' : '#b8b2a8', height: 48 }
}

function applyGlass(on: boolean, light: boolean): void {
  if (!win) return
  try {
    if (NATIVE_GLASS) {
      win.setBackgroundMaterial(on ? 'acrylic' : 'none')
      win.setBackgroundColor(on ? '#00000000' : SOLID)
    }
    win.setTitleBarOverlay?.(titleBar(light, on))
  } catch {
    /* older Windows or other platforms: CSS-only glass */
  }
}

function createWindow(): void {
  const area = screen.getPrimaryDisplay().workAreaSize
  const glass = NATIVE_GLASS && service.db.getSettings().glass
  win = new BrowserWindow({
    width: Math.min(1560, area.width),
    height: Math.min(980, area.height),
    minWidth: 900,
    minHeight: 600,
    title: 'Buffalo Wire',
    backgroundColor: glass ? '#00000000' : SOLID,
    ...(glass ? { backgroundMaterial: 'acrylic' as const } : {}),
    autoHideMenuBar: true,
    // Frameless look with native Windows min/max/close buttons drawn over the app's own title bar.
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBar(false, glass),
    show: !startHidden,
    ...(existsSync(ICON) ? { icon: ICON } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  // Links never open inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://localhost') && !url.startsWith('file://')) {
      e.preventDefault()
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    }
  })
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
  win.on('close', (e) => {
    // Close to tray so alerts and scheduled briefings keep working.
    if (!quitting && tray && service.db.getSettings().closeToTray && !process.env.BW_SCREENSHOT) {
      e.preventDefault()
      win?.hide()
    }
  })
  // "While you were away": remember when the window was last in use.
  const away = () => service.db.setMeta('lastSeen', String(Date.now()))
  win.on('blur', away)
  win.on('hide', away)
  win.on('focus', () => {
    const last = Number(service.db.getMeta('lastSeen') ?? 0)
    if (last && Date.now() - last > AWAY_MS) {
      awayFrom = last
      send('away', null)
    }
  })
  win.on('closed', () => (win = null))
}

const AWAY_MS = 2 * 3600_000
/** Start of the current "while you were away" window, or null. */
let awayFrom: number | null = null
/** When this visit's "what changed" starts: the last time the app was used, at most a day back. */
let visitFrom = Date.now() - 12 * 3600_000

app.on('before-quit', () => (quitting = true))
app.on('will-quit', () => stopOllama())

function handle<T extends unknown[], R>(channel: string, fn: (...args: T) => R | Promise<R>): void {
  ipcMain.handle(channel, (_e, ...args) => fn(...(args as T)))
}

// One data folder for both `npm start` and the installed app (%APPDATA%\Buffalo Wire). Earlier
// `npm start` runs used %APPDATA%\buffalo-wire; carry that database over the first time.
// Optional override: BW_DATA_DIR = where the database lives (portable installs, testing).
if (process.env.BW_DATA_DIR) app.setPath('userData', process.env.BW_DATA_DIR)
else {
  const dir = join(app.getPath('appData'), 'Buffalo Wire')
  const old = join(app.getPath('appData'), 'buffalo-wire')
  app.setPath('userData', dir)
  try {
    if (!existsSync(join(dir, 'buffalo-wire.db')) && existsSync(join(old, 'buffalo-wire.db'))) {
      mkdirSync(dir, { recursive: true })
      for (const f of ['buffalo-wire.db', 'buffalo-wire.db-wal', 'buffalo-wire.db-shm']) if (existsSync(join(old, f))) copyFileSync(join(old, f), join(dir, f))
    }
  } catch {
    /* start fresh if the copy fails */
  }
}

// After userData is settled, so the installed app and `npm start` share one lock.
if (!process.env.BW_SCREENSHOT && !app.requestSingleInstanceLock({ version: app.getVersion() })) app.quit()

app.whenReady().then(() => {
  try { startApp() } catch (e) { reportCrash('Startup error', e) }
})

function startApp(): void {
  const userData = app.getPath('userData')
  mkdirSync(userData, { recursive: true })
  const dbFile = join(userData, 'buffalo-wire.db')
  const restored = applyPendingRestore(dbFile, userData)
  const db = new Db(dbFile)
  service = new Service(db, send, process.env.BW_DEMO ? withDemoPhotos(DEMO_ITEMS, join(app.getAppPath(), 'resources/demo-photos')) : undefined, process.env.BW_DEMO ? undefined : ensureOllama, gpuHasRoom, (url, quick) => gpuIsFree(url, { quick }))
  // Node opens a new connection for nearly every score and gives up after 10 seconds. Chromium keeps one open,
  // so scores still arrive when another program (a big download, say) crowds the network.
  service.sportsFetch = (u, o) => net.fetch(String(u), { ...o, cache: 'no-store', credentials: 'omit' })
  if (process.env.BW_DEMO && !db.getSettings().setupDone) db.saveSettings({ ...db.getSettings(), setupDone: !process.env.BW_WELCOME })
  serveBrand()
  if (Date.now() - Number(db.getMeta(HIDE_ONCE) ?? 0) < 10 * 60_000) startHidden = true
  db.setMeta(HIDE_ONCE, '0')
  {
    const last = Number(db.getMeta('lastSeen') ?? 0)
    if (last) visitFrom = Math.max(last, Date.now() - 24 * 3600_000)
    if (last && Date.now() - last > AWAY_MS) awayFrom = last
    if (process.env.BW_DEMO && !process.env.BW_NO_AWAY) awayFrom = Date.now() - 9 * 3600_000
  }

  handle('stories', (q) => service.stories(q as never))
  handle('story', (id: string) => service.story(id))
  handle('refresh', () => refreshAndAlert())
  handle('status', () => ({ refreshing: service.isRefreshing, lastRefresh: service.lastRefresh() }))
  handle('search', (q: string) => service.search(q))
  handle('sources', () => db.listSources())
  handle('saveSource', (s) => service.saveSource(s as never))
  handle('deleteSource', (id: string) => db.deleteSource(id))
  handle('interests', () => db.listInterests())
  handle('setInterest', (term: string, weight: number) => db.setInterest(term, weight, false))
  handle('removeInterest', (term: string) => db.removeInterest(term))
  handle('feedback', (id: string, v: 1 | -1 | 0) => db.feedback(id, v))
  handle('settings', () => db.getSettings())
  handle('setTitleBar', (light: boolean) => applyGlass(service.db.getSettings().glass, light))
  handle('saveSettings', (s) => {
    const before = service.db.getSettings()
    const out = service.saveSettings(s as never)
    schedule()
    void liveLoop() // a team just followed shows its game right away
    if (before.startWithWindows !== out.startWithWindows) applyLoginItem(out.startWithWindows)
    if (!before.setupDone && out.setupDone) void refreshAndAlert()
    return out
  })
  handle('aiStatus', (force?: boolean) => service.aiStatus(!!force))
  handle('impactNote', (id: string, regen?: boolean) => service.impactNote(id, !!regen))
  handle('home', () => service.home())
  handle('deals', () => service.deals())
  handle('addDeal', (url: string) => service.addDeal(url))
  handle('addDealLink', (id: string, url: string) => service.addDealLink(id, url))
  handle('removeDealLink', (id: string, linkId: string) => service.removeDealLink(id, linkId))
  handle('updateDeal', (id: string, patch) => service.updateDeal(id, patch as never))
  handle('dealReviews', (id: string) => service.dealReviews(id))
  handle('dealIdeas', (id: string) => service.dealIdeas(id))
  handle('deleteDeal', (id: string) => service.deleteDeal(id))
  handle('addManualPrice', (id: string, linkId: string, price: number, listPrice: number | null) => service.addManualPrice(id, linkId, price, listPrice))
  handle('checkDeals', async () => { notify(await service.checkDeals(true)); return service.deals() })
  handle('tabs', () => service.tabs())
  handle('local', () => service.local())
  handle('fights', (force?: boolean) => service.fights(!!force))
  handle('region', (w: 'us' | 'world') => service.region(w))
  handle('latest', () => service.latest())
  handle('radar', () => service.radar())
  handle('projects', () => db.listProjects())
  handle('saveProject', (p) => db.saveProject(p as never))
  handle('deleteProject', (id: string) => db.deleteProject(id))
  handle('setSaved', (id: string, on: boolean) => service.setSaved(id, on))
  handle('saved', () => db.listSaved())
  handle('history', () => db.listHistory())
  handle('clearHistory', () => db.clearHistory())
  handle('openStory', (id: string) => service.openStory(id))
  handle('rumors', () => service.rumors())
  handle('deleteRumor', (id: string) => db.deleteRumor(id))
  handle('opportunities', () => service.opportunities())
  handle('center', (id: string) => service.center(id as never))
  handle('scores', (force?: boolean, only?: string[], window?: 'upcoming' | 'results') => service.scores(!!force, only, window))
  handle('races', (id: string, force?: boolean) => service.races(id, !!force))
  handle('liveGames', () => service.liveGames())
  handle('sportLogos', () => service.sportLogos())
  handle('teamInfo', (league: string, name: string, force?: boolean) => service.teamInfo(String(league), String(name), !!force))
  handle('boxing', (force?: boolean) => service.boxing(!!force))
  handle('wweEvents', (force?: boolean) => service.wweEvents(!!force))
  handle('art', (kind: 'person' | 'team' | 'channel', name: string, sport?: string) => service.art(kind, String(name), String(sport ?? '')))
  handle('sportsStories', (spoilers?: boolean) => service.sportsStories(!!spoilers))
  handle('standings', (league: string) => service.standings(league))
  handle('teamDirectory', (league: string) => service.teamDirectory(String(league)))
  handle('myTeams', (force?: boolean) => service.myTeams(!!force))
  handle('powerSlap', (force?: boolean) => service.powerSlap(!!force))
  handle('wweResults', (force?: boolean) => service.wweResults(!!force))
  handle('wweMatches', (page: string) => service.wweMatches(String(page)))
  handle('reportImageFail', (url: string) => service.reportImageFail(String(url)))
  handle('storage', () => service.storage())
  handle('cleanUp', () => service.cleanUp())
  handle('feedRepairs', () => service.feedRepairs())
  handle('repairFeeds', () => service.repairFeeds())
  handle('ask', (q: string, force?: boolean) => service.ask(String(q), !!force))
  handle('aiState', (id: string) => service.aiState(String(id)))
  handle('markOpinion', (id: string, label: 'news' | 'opinion' | null) => service.markOpinion(String(id), label))
  handle('selfCheck', (run?: boolean) => (run ? service.selfCheck(true) : service.lastSelfCheck()))
  handle('testAlert', () => notify([{ key: 'test', kind: 'check', title: 'Buffalo Wire test alert', body: 'Alerts can reach you on this PC.', route: { page: 'check' } }]))
  handle('liveCheck', () => service.liveCheck())
  handle('diagnostics', async (save?: boolean) => {
    let errorLog = ''
    try {
      errorLog = readFileSync(join(userData, 'error-log.txt'), 'utf8').slice(-6000)
    } catch {
      /* no errors logged */
    }
    const { text, checks } = await service.diagnostics({ version: app.getVersion(), platform: `${process.platform} ${process.getSystemVersion?.() ?? ''}`.trim(), errorLog })
    const file = join(userData, 'diagnostics.txt')
    writeFileSync(file, text)
    let saved: string | null = null
    if (save) {
      const stamp = new Date().toISOString().slice(0, 10)
      const res = await dialog.showSaveDialog(win!, { title: 'Save diagnostics for Claude', defaultPath: join(app.getPath('documents'), `BuffaloWire-diagnostics-${stamp}.txt`), filters: [{ name: 'Text', extensions: ['txt'] }] })
      if (!res.canceled && res.filePath) {
        writeFileSync(res.filePath, text)
        saved = res.filePath
        shell.showItemInFolder(res.filePath)
      }
    }
    return { checks, saved, file }
  })
  handle('universalSearch', (q: string) => service.universalSearch(q))
  handle('exportData', async () => {
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog(win!, { title: 'Export your Buffalo Wire data', defaultPath: `buffalo-wire-export-${stamp}.json`, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, JSON.stringify(service.exportData(), null, 2))
    return res.filePath
  })
  handle('appInfo', () => ({ demo: service.isDemo, version: app.getVersion(), nativeGlass: NATIVE_GLASS, packaged: app.isPackaged, restored }))
  handle('sourceHealth', () => service.sourceHealth())
  handle('catchUp', () => (awayFrom ? service.catchUp(awayFrom) : null))
  handle('today', () => service.catchUp(Math.max(awayFrom ?? visitFrom, Date.now() - 24 * 3600_000)))
  handle('dismissCatchUp', () => void (awayFrom = null))
  handle('addPlace', (p: { name: string; lat: number | null; lon: number | null; country: string }) => service.addPlace(p))
  handle('removePlace', (id: string) => service.removePlace(id))
  handle('addFeed', (input: string, category?: string) => service.addFeed(input, category))
  handle('follow', (id: string, on: boolean) => service.follow(id, on))
  handle('followed', () => service.followed())
  handle('weather', (force?: boolean) => service.weather(!!force))
  handle('geocode', async (q: string, anyCountry?: boolean) => {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5${anyCountry ? '' : '&countrycodes=us'}&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'BuffaloWire/0.6 (personal news reader)' },
      signal: AbortSignal.timeout(10000)
    })
    if (!r.ok) throw new Error(`Place search failed (HTTP ${r.status})`)
    return ((await r.json()) as { display_name: string; lat: string; lon: string; address?: { country?: string } }[]).map((x) => ({ place: x.display_name.split(',').slice(0, 2).join(',').trim(), lat: Number(x.lat), lon: Number(x.lon), country: x.address?.country ?? '' }))
  })
  handle('aiSetup', () => {
    const s = db.getSettings()
    return setupLocalAi(s.ai.baseUrl, s.ai.models[0] || 'qwen3:4b', (p) => send('aiSetup', p), (f) => shell.openPath(f))
  })
  handle('backups', () => ({ folder: backupFolder(db, userData), list: listBackups(backupFolder(db, userData)), last: Number(db.getMeta('lastBackup') ?? 0) || null }))
  handle('backupNow', () => backupNow(db, userData))
  handle('openBackups', () => {
    const f = backupFolder(db, userData)
    mkdirSync(f, { recursive: true })
    return shell.openPath(f)
  })
  handle('restoreBackup', async () => {
    const res = await dialog.showOpenDialog(win!, { title: 'Restore a Buffalo Wire backup', defaultPath: backupFolder(db, userData), filters: [{ name: 'Buffalo Wire backup', extensions: ['db'] }], properties: ['openFile'] })
    if (res.canceled || !res.filePaths[0]) return false
    const ok = await dialog.showMessageBox(win!, { type: 'warning', buttons: ['Restore and restart', 'Cancel'], defaultId: 1, cancelId: 1, message: 'Replace your current data with this backup?', detail: 'Buffalo Wire will restart. Your current data is kept as buffalo-wire.before-restore.db.' })
    if (ok.response !== 0) return false
    stageRestore(res.filePaths[0], userData)
    quitting = true
    app.relaunch()
    app.quit()
    return true
  })
  handle('checkUpdates', () => checkForUpdates(db.getSettings().updateUrl, reportUpdate))
  handle('installUpdate', () => ((quitting = true), installUpdate()))
  handle('brand', () => brandAssets())
  handle('openBrandFolder', () => {
    const f = brandAssets().folder
    mkdirSync(f, { recursive: true })
    return shell.openPath(f)
  })
  handle('openExternal', (url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
  })

  createWindow()
  createTray()
  schedule()
  startTicker()
  void liveLoop()
  applyLoginItem(db.getSettings().startWithWindows)
  setTimeout(() => checkForUpdates(db.getSettings().updateUrl, reportUpdate), 20_000)
  // Dev aid: BW_SCREENSHOT=file.png captures the window after startup and quits.
  if (process.env.BW_SCREENSHOT) {
    setTimeout(async () => {
      if (process.env.BW_SCREENSHOT_CLICK) {
        // Several selectors can be chained with " >> " to click through pages.
        for (const sel of process.env.BW_SCREENSHOT_CLICK.split(' >> ')) {
          await win!.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(sel)})?.click()`)
          await new Promise((r) => setTimeout(r, 1500))
        }
      }
      if (process.env.BW_SCREENSHOT_SCROLL) {
        await win!.webContents.executeJavaScript(`document.querySelector('.content').scrollTop = ${Number(process.env.BW_SCREENSHOT_SCROLL)}`)
        await new Promise((r) => setTimeout(r, 600))
      }
      if (process.env.BW_SCREENSHOT_EVAL) {
        await win!.webContents.executeJavaScript(process.env.BW_SCREENSHOT_EVAL)
        await new Promise((r) => setTimeout(r, 800))
      }
      if (process.env.BW_SCREENSHOT_THEME) {
        await win!.webContents.executeJavaScript(`document.documentElement.dataset.theme = ${JSON.stringify(process.env.BW_SCREENSHOT_THEME)}`)
        await new Promise((r) => setTimeout(r, 400))
      }
      const img = await win!.webContents.capturePage()
      const { writeFileSync } = await import('node:fs')
      writeFileSync(process.env.BW_SCREENSHOT!, img.toPNG())
      app.quit()
    }, Number(process.env.BW_SCREENSHOT_DELAY ?? 6000))
  }
  // First refresh shortly after start so the window shows immediately (after first-run setup).
  if (db.getSettings().setupDone) setTimeout(() => void refreshAndAlert(), 1500)
  // After the PC wakes from sleep, catch up right away instead of waiting for the next timer tick.
  powerMonitor.on('resume', () => {
    setTimeout(() => void liveLoop(), 5000)
    const last = service.lastRefresh() ?? 0
    if (db.getSettings().setupDone && Date.now() - last > 10 * 60_000) setTimeout(() => void refreshAndAlert(), 5000)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) app.quit()
})
