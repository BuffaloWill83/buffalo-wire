// Updates without GitHub: electron-updater's "generic" provider reads latest.yml from any web folder.
// Point Settings > Updates at the folder that holds latest.yml and BuffaloWire-Setup-x.y.z.exe,
// or at a GitHub repository's public releases with "github:owner/repo".
import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

export type UpdateState = { state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error' | 'unsupported'; message: string; version?: string; fraction?: number }

// Used when Settings > Updates is left blank.
export const DEFAULT_UPDATE_URL = 'github:BuffaloWill83/buffalo-wire-releases'

let wired = false

export function checkForUpdates(setting: string, report: (s: UpdateState) => void): void {
  const url = setting.trim() || DEFAULT_UPDATE_URL
  if (!app.isPackaged) return report({ state: 'unsupported', message: 'Updates work in the installed app, not when running from source.' })
  const gh = url.trim().match(/^(?:github:|https?:\/\/github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i)
  if (!gh && !/^https?:\/\//i.test(url)) return report({ state: 'unsupported', message: 'Add an update address in Settings to turn on updates.' })
  if (!wired) {
    wired = true
    autoUpdater.autoDownload = true
    autoUpdater.on('checking-for-update', () => report({ state: 'checking', message: 'Checking for updates…' }))
    autoUpdater.on('update-not-available', () => report({ state: 'none', message: `You have the latest version (${app.getVersion()}).` }))
    autoUpdater.on('update-available', (i) => report({ state: 'available', message: `Version ${i.version} found. Downloading…`, version: i.version }))
    autoUpdater.on('download-progress', (p) => report({ state: 'downloading', message: `Downloading update ${Math.round(p.percent)}%`, fraction: p.percent / 100 }))
    autoUpdater.on('update-downloaded', (i) => report({ state: 'ready', message: `Version ${i.version} is ready. Restart to install.`, version: i.version }))
    autoUpdater.on('error', (e) => report({ state: 'error', message: `Update check failed: ${e.message}` }))
  }
  if (gh) autoUpdater.setFeedURL({ provider: 'github', owner: gh[1], repo: gh[2] })
  else autoUpdater.setFeedURL({ provider: 'generic', url })
  void autoUpdater.checkForUpdates().catch((e) => report({ state: 'error', message: `Update check failed: ${(e as Error).message}` }))
}

/** `silent` installs without showing the installer. Either way the app starts again afterwards. */
export function installUpdate(silent = false): void {
  autoUpdater.quitAndInstall(silent, true)
}
