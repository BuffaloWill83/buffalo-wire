import { useSyncExternalStore } from 'react'
import { bw, HOME_SECTIONS, type HomeSection, type Settings } from './api'
import { NAV, type NavGroup, type NavKey } from './nav'

/** What the menu and Home look like, shared by every page so a change shows everywhere at once. */
export type Layout = Pick<Settings, 'nav' | 'home' | 'categories'> & { sportsOn: boolean }

const SPORTS = 'center:sports'
/** Always in the menu: the start page, and the way back to everything hidden. */
export const FIXED = ['home', 'settings']
export const DEFAULT_NAV: Settings['nav'] = { order: [], hidden: [], hiddenTabs: [] }

let current: Layout = { nav: DEFAULT_NAV, home: { order: HOME_SECTIONS, hidden: [] }, categories: [], sportsOn: true }
const listeners = new Set<() => void>()
const put = (l: Layout) => {
  current = l
  listeners.forEach((f) => f())
}
const from = (s: Settings): Layout => ({ nav: s.nav, home: s.home, categories: s.categories, sportsOn: s.sports.on })

export const useLayout = (): Layout => useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), () => current)
export const loadLayout = (): Promise<void> => bw().settings().then((s) => put(from(s)))

let saving: Promise<unknown> = Promise.resolve()
/**
 * Shows a change right away and saves it on top of the newest settings, one save after another, so
 * quick clicks can't undo each other. Pages that hold their own copy of the settings hear "bw-layout".
 */
export function saveLayout(patch: Partial<Layout>): Promise<void> {
  put({ ...current, ...patch })
  const { sportsOn, ...rest } = patch
  const job = saving.then(async () => {
    const s = await bw().settings()
    await bw().saveSettings({ ...s, ...rest, sports: { ...s.sports, on: sportsOn ?? s.sports.on } })
    window.dispatchEvent(new CustomEvent<Partial<Layout>>('bw-layout', { detail: patch }))
  })
  saving = job.catch(() => loadLayout())
  return job
}

/** A saved order, without things that no longer exist, and with new things at their default spot. */
export function mergeOrder<T extends string>(saved: T[], all: T[]): T[] {
  const out = [...new Set(saved)].filter((x) => all.includes(x))
  all.forEach((x, i) => !out.includes(x) && out.splice(Math.min(i, out.length), 0, x))
  return out
}

export const sectionOrder = (home: Settings['home'] | undefined): HomeSection[] => mergeOrder(home?.order ?? [], HOME_SECTIONS)

export const groupId = (g: NavGroup): NavKey => g.pages[0][0]
/** Every menu entry in the person's order, hidden ones included. */
export const orderedGroups = (l: Layout): NavGroup[] => mergeOrder(l.nav.order, NAV.map(groupId) as string[]).map((id) => NAV.find((g) => groupId(g) === id)!)
export const isHidden = (l: Layout, id: string): boolean => (id === SPORTS ? !l.sportsOn : !FIXED.includes(id) && l.nav.hidden.includes(id))
/** The tabs of an entry that are switched on; never none. */
export function shownPages(l: Layout, g: NavGroup): NavGroup['pages'] {
  const on = g.pages.filter(([k]) => !l.nav.hiddenTabs.includes(k))
  return on.length ? on : g.pages.slice(0, 1)
}

export function setGroupHidden(id: string, hide: boolean): Promise<void> {
  if (id === SPORTS) return saveLayout({ sportsOn: !hide })
  const rest = current.nav.hidden.filter((x) => x !== id)
  return saveLayout({ nav: { ...current.nav, hidden: hide ? [...rest, id] : rest } })
}

export function toggleTab(key: string): Promise<void> {
  const off = current.nav.hiddenTabs
  return saveLayout({ nav: { ...current.nav, hiddenTabs: off.includes(key) ? off.filter((x) => x !== key) : [...off, key] } })
}

export const setNavOrder = (order: string[]): Promise<void> => saveLayout({ nav: { ...current.nav, order } })

/** The order after one entry moves a step among the ones that are showing. */
export function step(ids: string[], id: string, d: 1 | -1, shown: (id: string) => boolean): string[] {
  const at = ids.indexOf(id)
  let to = at + d
  while (ids[to] !== undefined && !shown(ids[to])) to += d
  if (at < 0 || ids[to] === undefined) return ids
  const out = ids.filter((x) => x !== id)
  out.splice(to, 0, id)
  return out
}
