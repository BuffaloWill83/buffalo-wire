import { app, BrowserWindow, dialog, ipcMain, screen, shell } from 'electron'
import { join } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
import { release } from 'node:os'
import { Db } from './db'
import { Service } from './service'
import { DEMO_ITEMS } from './demo'

let win: BrowserWindow | null = null
const ICON = join(__dirname, '../../build/icon.png')
let service: Service
let timer: NodeJS.Timeout | null = null

function send(channel: string, payload: unknown): void {
  win?.webContents.send(channel, payload)
}

function schedule(): void {
  if (timer) clearInterval(timer)
  const mins = service.db.getSettings().refreshMinutes
  timer = setInterval(() => void service.refresh().catch((e) => send('error', String(e))), mins * 60_000)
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
  win.on('closed', () => (win = null))
}

function handle<T extends unknown[], R>(channel: string, fn: (...args: T) => R | Promise<R>): void {
  ipcMain.handle(channel, (_e, ...args) => fn(...(args as T)))
}

// Optional overrides: BW_DATA_DIR = where the database lives (portable installs, testing).
if (process.env.BW_DATA_DIR) app.setPath('userData', process.env.BW_DATA_DIR)

app.whenReady().then(() => {
  const db = new Db(join(app.getPath('userData'), 'buffalo-wire.db'))
  service = new Service(db, send, process.env.BW_DEMO ? DEMO_ITEMS : undefined)

  handle('stories', (q) => service.stories(q as never))
  handle('story', (id: string) => service.story(id))
  handle('refresh', () => service.refresh())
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
    const out = service.saveSettings(s as never)
    schedule()
    return out
  })
  handle('aiStatus', (force?: boolean) => service.aiStatus(!!force))
  handle('impactNote', (id: string, regen?: boolean) => service.impactNote(id, !!regen))
  handle('home', () => service.home())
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
  handle('scores', (force?: boolean) => service.scores(!!force))
  handle('standings', (league: string) => service.standings(league))
  handle('universalSearch', (q: string) => service.universalSearch(q))
  handle('exportData', async () => {
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog(win!, { title: 'Export your Buffalo Wire data', defaultPath: `buffalo-wire-export-${stamp}.json`, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, JSON.stringify(service.exportData(), null, 2))
    return res.filePath
  })
  handle('appInfo', () => ({ demo: service.isDemo, version: app.getVersion(), nativeGlass: NATIVE_GLASS }))
  handle('openExternal', (url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
  })

  createWindow()
  schedule()
  // Dev aid: BW_SCREENSHOT=file.png captures the window after startup and quits.
  if (process.env.BW_SCREENSHOT) {
    setTimeout(async () => {
      if (process.env.BW_SCREENSHOT_CLICK) {
        await win!.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(process.env.BW_SCREENSHOT_CLICK)})?.click()`)
        await new Promise((r) => setTimeout(r, 1500))
      }
      if (process.env.BW_SCREENSHOT_SCROLL) {
        await win!.webContents.executeJavaScript(`document.querySelector('.content').scrollTop = ${Number(process.env.BW_SCREENSHOT_SCROLL)}`)
        await new Promise((r) => setTimeout(r, 600))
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
  // First refresh shortly after start so the window shows immediately.
  setTimeout(() => void service.refresh().catch((e) => send('error', String(e))), 1500)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
