import { contextBridge, ipcRenderer } from 'electron'

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const api = {
  stories: (q: unknown) => invoke('stories', q),
  story: (id: string) => invoke('story', id),
  refresh: () => invoke('refresh'),
  status: () => invoke('status'),
  search: (q: string) => invoke('search', q),
  sources: () => invoke('sources'),
  saveSource: (s: unknown) => invoke('saveSource', s),
  deleteSource: (id: string) => invoke('deleteSource', id),
  interests: () => invoke('interests'),
  setInterest: (term: string, weight: number) => invoke('setInterest', term, weight),
  removeInterest: (term: string) => invoke('removeInterest', term),
  feedback: (id: string, v: number) => invoke('feedback', id, v),
  settings: () => invoke('settings'),
  saveSettings: (s: unknown) => invoke('saveSettings', s),
  aiStatus: (force?: boolean) => invoke('aiStatus', force),
  impactNote: (id: string, regen?: boolean) => invoke('impactNote', id, regen),
  openExternal: (url: string) => invoke('openExternal', url),
  home: () => invoke('home'),
  tabs: () => invoke('tabs'),
  today: () => invoke('today'),
  local: () => invoke('local'),
  latest: () => invoke('latest'),
  radar: () => invoke('radar'),
  projects: () => invoke('projects'),
  saveProject: (p: unknown) => invoke('saveProject', p),
  deleteProject: (id: string) => invoke('deleteProject', id),
  setSaved: (id: string, on: boolean) => invoke('setSaved', id, on),
  saved: () => invoke('saved'),
  history: () => invoke('history'),
  clearHistory: () => invoke('clearHistory'),
  openStory: (id: string) => invoke('openStory', id),
  appInfo: () => invoke('appInfo'),
  rumors: () => invoke('rumors'),
  deleteRumor: (id: string) => invoke('deleteRumor', id),
  opportunities: () => invoke('opportunities'),
  center: (id: string) => invoke('center', id),
  scores: (force?: boolean) => invoke('scores', force),
  standings: (league: string) => invoke('standings', league),
  universalSearch: (q: string) => invoke('universalSearch', q),
  exportData: () => invoke('exportData'),
  setTitleBar: (light: boolean) => invoke('setTitleBar', light),
  sourceHealth: () => invoke('sourceHealth'),
  addFeed: (input: string, category?: string) => invoke('addFeed', input, category),
  follow: (id: string, on: boolean) => invoke('follow', id, on),
  followed: () => invoke('followed'),
  weather: (force?: boolean) => invoke('weather', force),
  geocode: (q: string, anyCountry?: boolean) => invoke('geocode', q, anyCountry),
  catchUp: () => invoke('catchUp'),
  dismissCatchUp: () => invoke('dismissCatchUp'),
  addPlace: (p: unknown) => invoke('addPlace', p),
  removePlace: (id: string) => invoke('removePlace', id),
  aiSetup: () => invoke('aiSetup'),
  backups: () => invoke('backups'),
  backupNow: () => invoke('backupNow'),
  openBackups: () => invoke('openBackups'),
  restoreBackup: () => invoke('restoreBackup'),
  checkUpdates: () => invoke('checkUpdates'),
  installUpdate: () => invoke('installUpdate'),
  brand: () => invoke('brand'),
  openBrandFolder: () => invoke('openBrandFolder'),
  on: (channel: 'progress' | 'refreshed' | 'error' | 'navigate' | 'weather' | 'aiSetup' | 'update' | 'away', cb: (payload: unknown) => void) => {
    const fn = (_e: unknown, p: unknown) => cb(p)
    ipcRenderer.on(channel, fn)
    return () => ipcRenderer.removeListener(channel, fn)
  }
}

contextBridge.exposeInMainWorld('bw', api)
export type BwApi = typeof api
