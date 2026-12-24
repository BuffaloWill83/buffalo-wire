import { useEffect, useMemo, useRef, useState } from 'react'
import { ago, bw, type SearchHit, type Settings } from '../api'
import { Icon } from './Icon'
import { useLayout } from '../layout'
import { ALL_PAGES, isQuestion, routeOf, type Route } from '../nav'
import { SportMark, useSportLogos } from './SportArt'

interface Item {
  id: string
  group: 'Pages' | 'Teams' | 'Stories' | 'Actions'
  label: string
  hint?: string
  icon?: string
  sport?: string
  keys?: string
  run: () => void
}

const LEAGUE_NAMES: Record<string, string> = { nfl: 'NFL', ncaaf: 'College football', nba: 'NBA', wnba: 'WNBA', nhl: 'NHL', mlb: 'MLB', mls: 'MLS', epl: 'Premier League', ncaam: "Men's college basketball", ncaaw: "Women's college basketball", laliga: 'La Liga', bundesliga: 'Bundesliga', seriea: 'Serie A', ligamx: 'Liga MX', nwsl: 'NWSL', ufl: 'UFL', nascar: 'NASCAR', f1: 'Formula 1', indycar: 'IndyCar', ufc: 'UFC', boxing: 'Boxing', wwe: 'WWE', slap: 'Power Slap' }

/**
 * Ctrl+K: one box that finds pages, followed teams and stories, and runs actions.
 * Type ">" first to see actions only.
 */
export function CommandBar({ open, onClose, go, refresh, toggleSidebar, customize }: { open: boolean; onClose: () => void; go: (r: Route) => void; refresh: () => void; toggleSidebar: () => void; customize: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [hits, setHits] = useState<SearchHit[]>([])
  const [s, setS] = useState<Settings | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const logos = useSportLogos()
  const { sportsOn } = useLayout()

  useEffect(() => {
    if (!open) return
    setQ('')
    setSel(0)
    setHits([])
    void bw().settings().then(setS)
    setTimeout(() => input.current?.focus(), 0)
  }, [open])

  const term = q.trim().replace(/^>\s*/, '')
  const actionsOnly = q.trim().startsWith('>')
  useEffect(() => {
    if (!open || actionsOnly || term.length < 2) {
      setHits([])
      return
    }
    const t = setTimeout(() => void bw().search(term).then((h) => setHits(h.filter((x) => x.storyId).slice(0, 6))).catch(() => setHits([])), 140)
    return () => clearTimeout(t)
  }, [term, open, actionsOnly])

  const items = useMemo<Item[]>(() => {
    const close = (fn: () => void) => () => (onClose(), fn())
    const match = (...xs: (string | undefined)[]) => !term || xs.some((x) => x?.toLowerCase().includes(term.toLowerCase()))
    const out: Item[] = []
    const theme = s?.theme
    const actions: Item[] = [
      { id: 'a:refresh', group: 'Actions', label: 'Refresh now', icon: 'refresh', run: close(refresh) },
      { id: 'a:theme', group: 'Actions', label: theme === 'light' || theme === 'paper' ? 'Switch to dark mode' : 'Switch to light mode', icon: 'sun', run: close(async () => {
        const st = await bw().saveSettings({ ...s!, theme: theme === 'light' || theme === 'paper' ? 'dark' : 'light' })
        window.dispatchEvent(new CustomEvent('bw-look'))
        setS(st)
      }) },
      { id: 'a:sidebar', group: 'Actions', label: 'Collapse or expand the sidebar', icon: 'panel', run: close(toggleSidebar) },
      { id: 'a:diag', group: 'Actions', label: 'Send diagnostics', hint: 'Settings › Diagnostics', icon: 'alert', run: close(() => go({ page: 'settings', query: 'diagnostics' })) },
      { id: 'a:customize', group: 'Actions', label: 'Customize the menu and Home', hint: 'Rearrange, hide', icon: 'pencil', run: close(customize) },
      ...(sportsOn ? [{ id: 'a:alerts', group: 'Actions', label: 'Score alerts', hint: 'Settings › Alerts', icon: 'bell', run: close(() => go({ page: 'settings', query: 'alerts' })) } as Item] : [])
    ]
    if (term && !actionsOnly)
      actions.unshift({ id: 'a:follow', group: 'Actions', label: `Follow "${term}" as a topic`, icon: 'plus', run: close(() => void bw().setInterest(term, 1)) },
        { id: 'a:ask', group: 'Actions', label: `Ask your news: "${term}"`, icon: 'ask', run: close(() => go({ page: 'ask', query: term })) },
        { id: 'a:search', group: 'Actions', label: `Search all stories for "${term}"`, icon: 'search', run: close(() => go({ page: 'search', query: term })) })
    if (!actionsOnly) {
      for (const f of sportsOn ? s?.sports.follows ?? [] : [])
        if (match(f.name, LEAGUE_NAMES[f.sport]))
          out.push({ id: `t:${f.sport}:${f.name}`, group: 'Teams', label: f.name, hint: LEAGUE_NAMES[f.sport] ?? f.sport.toUpperCase(), sport: f.sport, run: close(() => {
            localStorage.setItem('bw.sport', f.sport)
            localStorage.setItem('bw.sportTab', 'following')
            go({ page: 'center', center: 'sports' })
          }) })
      for (const h of hits) out.push({ id: 's:' + h.id, group: 'Stories', label: h.title, hint: ago(h.publishedAt), icon: 'book', run: close(() => go({ page: 'search', query: term, storyId: h.storyId })) })
      for (const [key, label, icon] of [...ALL_PAGES, ['search', 'Search', 'search'] as (typeof ALL_PAGES)[number]])
        if ((sportsOn || key !== 'center:sports') && match(label, key)) out.push({ id: 'p:' + key, group: 'Pages', label, icon, run: close(() => go(routeOf(key))) })
    }
    out.push(...actions.filter((a) => a.id === 'a:follow' || a.id === 'a:ask' || a.id === 'a:search' || match(a.label, a.hint)))
    // A question goes to "Ask your news" first.
    const asking = isQuestion(term)
    const order = { Teams: 0, Stories: 1, Pages: 2, Actions: 3 }
    const place = (i: Item) => (asking && i.id === 'a:ask' ? -1 : order[i.group])
    return out.sort((a, b) => place(a) - place(b)).slice(0, 18)
  }, [term, actionsOnly, hits, s, go, onClose, refresh, toggleSidebar, customize, sportsOn])

  useEffect(() => {
    setSel(0)
  }, [term, actionsOnly])
  useEffect(() => {
    list.current?.querySelector('.cmd-item.on')?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  if (!open) return null
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') (e.preventDefault(), setSel((i) => Math.min(items.length - 1, i + 1)))
    else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((i) => Math.max(0, i - 1)))
    else if (e.key === 'Enter') (e.preventDefault(), items[sel]?.run())
  }
  let lastGroup = ''
  return (
    <div className="cmd-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cmd" role="dialog" aria-label="Command bar" onKeyDown={onKey}>
        <label className="cmd-input">
          <Icon name="search" size={18} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages, teams and stories, ask a question, or type > for actions" aria-label="Search or run a command" />
          <kbd>Esc</kbd>
        </label>
        <div className="cmd-list" ref={list} role="listbox">
          {items.length === 0 && <div className="cmd-empty">Nothing matches. Press Enter on "Search all stories" to look deeper.</div>}
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? ((lastGroup = it.group), <div key={'h' + it.group} className="cmd-group">{it.group}</div>) : null
            return (
              <div key={it.id}>
                {head}
                <button className={'cmd-item' + (i === sel ? ' on' : '')} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={it.run}>
                  <span className="cmd-icon">{it.sport ? <SportMark id={it.sport} logos={logos} size={20} /> : <Icon name={it.icon ?? 'chevronRight'} size={16} />}</span>
                  <span className="cmd-label">{it.label}</span>
                  {it.hint && <span className="cmd-hint">{it.hint}</span>}
                  {i === sel && <kbd>Enter</kbd>}
                </button>
              </div>
            )
          })}
        </div>
        <div className="cmd-foot"><span>↑ ↓ move</span><span>Enter open</span><span>&gt; actions only</span><span>Ctrl K close</span></div>
      </div>
    </div>
  )
}
