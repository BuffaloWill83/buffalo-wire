import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ago, bw, errMsg, type AiStatus, type HomeData, type Progress, type Settings, type ThemeMode, type WeatherData } from './api'
import { Icon } from './components/Icon'
import { BrandMark, Splash } from './components/BrandMark'
import { WeatherPill } from './components/Weather'
import { CodeRain, useCodeRainActive } from './components/CodeRain'
import { WallpaperLayer } from './wallpapers/WallpaperLayer'
import { Welcome } from './pages/Welcome'
import { IntelPanel } from './components/IntelPanel'
import { isQuestion, keyOf, NAV, routeOf, type NavGroup, type Route } from './nav'
import { FIXED, groupId, isHidden, loadLayout, orderedGroups, saveLayout, setGroupHidden, setNavOrder, shownPages, step, useLayout, type Layout } from './layout'
import { Customize } from './components/Customize'
import { useSort } from './components/useSort'
import { Ask } from './pages/Ask'
import { Home } from './pages/Home'
import { Weather } from './pages/Weather'
import { StoryView } from './pages/StoryView'
import { Search } from './pages/Search'
import { Sources } from './pages/Sources'
import { Interests } from './pages/Interests'
import { SettingsPage } from './pages/Settings'
import { Radar } from './pages/Radar'
import { Discover } from './pages/Discover'
import { Briefing } from './pages/Briefing'
import { Breaking } from './pages/Breaking'
import { LiveMonitor } from './pages/LiveMonitor'
import { Categories } from './pages/Categories'
import { SavedPage } from './pages/Saved'
import { SelfCheckPage } from './pages/SelfCheck'
import { RumorWatch } from './pages/RumorWatch'
import { Opportunities } from './pages/Opportunities'
import { Center } from './pages/Center'
import { Local } from './pages/Local'
import { Following } from './pages/Following'
import { Deals } from './pages/Deals'
import { Region } from './pages/Region'
import { Sports } from './pages/Sports'
import { ErrorBoundary, OfflineBanner } from './components/States'
import { Empty } from './components/Bits'
import { CommandBar } from './components/CommandBar'
import { LivePill, useLiveGames } from './components/LiveGames'
import type { UpdateState } from './api'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Runs a UI change as a View Transition (crossfade, or a shared-element morph where names match). */
export function withTransition(fn: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (!doc.startViewTransition || reducedMotion()) return fn()
  doc.startViewTransition(() => flushSync(fn))
}

function applyGlass(on: boolean) {
  document.documentElement.dataset.glass = on ? 'on' : 'off'
}

function applyTheme(mode: ThemeMode) {
  const light = mode === 'light' || mode === 'paper' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
  const el = document.documentElement
  el.dataset.theme = light ? 'light' : 'dark'
  el.dataset.palette = ['dark', 'light', 'system'].includes(mode) ? 'bronze' : mode
  void bw().setTitleBar(light)
}

/** Theme, accent, glass and density from settings. */
export function applyLook(s: Settings) {
  applyTheme(s.theme)
  applyGlass(s.glassByTheme?.[s.theme] ?? s.glass)
  const el = document.documentElement
  if (s.accent) {
    el.dataset.accent = 'custom'
    el.style.setProperty('--accent-custom', s.accent)
  } else {
    delete el.dataset.accent
    el.style.removeProperty('--accent-custom')
  }
  el.dataset.density = s.density ?? 'roomy'
  el.dataset.rain = s.rain ?? 'normal'
  el.dataset.rainSpeed = s.rainSpeed ?? 'normal'
  el.dataset.rainColor = s.rainColor ?? '#3ddc84'
}

/** Shown where the Sports page was, right after sports are switched off or from an old alert. */
function SportsOff() {
  return (
    <div className="page">
      <Empty icon="sports" title="Sports is off">Its stories, scores and alerts are hidden everywhere. Your teams are kept. <button className="link-btn" onClick={() => void saveLayout({ sportsOn: true })}>Turn it back on</button></Empty>
    </div>
  )
}

export function App() {
  const [route, setRoute] = useState<Route>({ page: 'home' })
  const routeRef = useRef(route)
  routeRef.current = route
  const atTopOfHome = () => routeRef.current.page === 'home' && !routeRef.current.storyId && (document.querySelector('.content')?.scrollTop ?? 0) < 400
  const [progress, setProgress] = useState<Progress | null>(null)
  const [lastRefresh, setLastRefresh] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [home, setHome] = useState<HomeData | null>(null)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [collapsed, setCollapsed] = useState(localStorage.getItem('bw.sidebar') === 'collapsed')
  const [panelOpen, setPanelOpen] = useState(localStorage.getItem('bw.panel') !== 'closed')
  const [q, setQ] = useState('')
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [splash, setSplash] = useState(true)
  const [followNew, setFollowNew] = useState(0)
  const live = useLiveGames()
  const rainOn = useCodeRainActive()
  const [revealing, setRevealing] = useState(false)
  const [setupDone, setSetupDone] = useState<boolean | null>(null)
  const [, tick] = useState(0)
  const [cmdOpen, setCmdOpen] = useState(false)
  const layout = useLayout()
  const [customizing, setCustomizing] = useState(false)
  const closeCustomize = useCallback(() => setCustomizing(false), [])
  /** Right-click menu of a sidebar entry. */
  const [navMenu, setNavMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [undo, setUndo] = useState<{ text: string; before: Layout } | null>(null)
  const [layoutRev, setLayoutRev] = useState(0)
  const [update, setUpdate] = useState<UpdateState | null>(null)

  const go = useCallback((r: Route) => {
    // Opening a story: the clicked photo grows into the article header.
    document.querySelectorAll<HTMLElement>('[data-vt-active]').forEach((el) => (el.style.viewTransitionName = '', el.removeAttribute('data-vt-active')))
    const card = r.storyId ? document.querySelector<HTMLElement>(`.content [data-story-img="${CSS.escape(r.storyId)}"]`) : null
    if (card) {
      card.style.viewTransitionName = 'story-photo'
      card.setAttribute('data-vt-active', '')
    }
    withTransition(() => {
      setRoute(r)
      document.querySelector('.content')?.scrollTo({ top: 0 })
    })
    if (r.storyId) void bw().openStory(r.storyId)
  }, [])

  useEffect(() => {
    void loadLayout()
    const onLayout = (e: Event) => {
      const p = (e as CustomEvent<Partial<Layout>>).detail
      setLayoutRev((n) => n + 1)
      // Which stories exist depends on these two, so everything is asked for again.
      if ('sportsOn' in p || 'categories' in p) {
        knownIds.current = null
        setVersion((v) => v + 1)
      }
    }
    window.addEventListener('bw-layout', onLayout)
    return () => window.removeEventListener('bw-layout', onLayout)
  }, [])
  useEffect(() => {
    if (!navMenu) return
    const close = () => setNavMenu(null)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('click', close)
    window.addEventListener('blur', close)
    window.addEventListener('keydown', key)
    return () => (window.removeEventListener('click', close), window.removeEventListener('blur', close), window.removeEventListener('keydown', key))
  }, [navMenu])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 9000)
    return () => clearTimeout(t)
  }, [undo])

  useEffect(() => {
    void bw().settings().then((s) => {
      applyLook(s)
      setSetupDone(s.setupDone)
      if (s.weather.enabled) void bw().weather().then(setWeather).catch(() => null)
    })
    void bw().appInfo().then((i) => (document.documentElement.dataset.nativeGlass = i.nativeGlass ? 'on' : 'off'))
    const onGlass = (e: Event) => {
      withTransition(() => applyGlass((e as CustomEvent<boolean>).detail))
      void bw().settings().then((s) => applyTheme(s.theme))
    }
    const onLook = () => void bw().settings().then((x) => withTransition(() => applyLook(x)))
    window.addEventListener('bw-look', onLook)
    window.addEventListener('bw-glass', onGlass)
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onMq = () => void bw().settings().then((s) => s.theme === 'system' && applyTheme('system'))
    mq.addEventListener('change', onMq)
    const onTheme = (e: Event) => withTransition(() => applyTheme((e as CustomEvent<ThemeMode>).detail))
    window.addEventListener('bw-theme', onTheme)
    void bw().status().then((s) => {
      setLastRefresh(s.lastRefresh)
      if (s.refreshing) setProgress({ phase: 'feeds', done: 0, total: 1 })
    })
    void bw().aiStatus().then(setAi)
    const offs = [
      bw().on('progress', (p) => setProgress(p as Progress)),
      bw().on('refreshed', (r) => {
        const errors = (r as { errors?: number }).errors ?? 0
        setError(errors ? `${errors} feed${errors === 1 ? '' : 's'} unreachable` : null)
        setProgress(null)
        setLastRefresh(Date.now())
        setVersion((v) => v + 1)
      }),
      bw().on('navigate', (r) => go(r as Route)),
      bw().on('update', (u) => setUpdate(u as UpdateState)),
      bw().on('weather', (w) => setWeather(w as WeatherData | null)),
      bw().on('error', (e) => {
        setProgress(null)
        setError(String(e))
      })
    ]
    const t = setInterval(() => tick((x) => x + 1), 30_000)
    // Ctrl+K opens the command bar from anywhere.
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    // Images that fail to load are remembered for the diagnostics file.
    const onImgErr = (e: Event) => {
      const t = e.target as HTMLElement | null
      if (t?.tagName === 'IMG') void bw().reportImageFail((t as HTMLImageElement).currentSrc || (t as HTMLImageElement).src)
    }
    window.addEventListener('error', onImgErr, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('error', onImgErr, true)
      offs.forEach((f) => f())
      clearInterval(t)
      mq.removeEventListener('change', onMq)
      window.removeEventListener('bw-theme', onTheme)
      window.removeEventListener('bw-glass', onGlass)
      window.removeEventListener('bw-look', onLook)
    }
  }, [go])

  // After a refresh, count stories that weren't on screen before.
  const knownIds = useRef<Set<string> | null>(null)
  const [newCount, setNewCount] = useState(0)
  useEffect(() => {
    void bw().home().then((h) => {
      const ids = new Set([h.lead, ...h.briefing, ...h.developing, ...h.categories.flatMap((c) => c.stories)].filter(Boolean).map((x) => x!.id))
      if (knownIds.current && knownIds.current.size > 0) {
        const fresh = [...ids].filter((id) => !knownIds.current!.has(id)).length
        // Home updates in place. The pill only appears when you're scrolled down or on another
        // page, so new stories never shift what you're reading without telling you.
        if (fresh && !atTopOfHome()) setNewCount((n) => n + fresh)
      }
      knownIds.current = ids
      setHome(h)
    })
  }, [version])
  // Following badge: followed stories with news since the Following page was last opened.
  useEffect(() => {
    const seen = Number(localStorage.getItem('bw.followingSeen') ?? 0)
    void bw().followed().then((rows) => setFollowNew(rows.filter((r) => r.lastNews && r.lastNews > seen).length))
  }, [version, route.page])

  const showNew = () => {
    setNewCount(0)
    document.querySelector('.content')?.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
    if (route.page !== 'home' || route.storyId) go({ page: 'home' })
  }

  const refresh = async () => {
    setProgress({ phase: 'feeds', done: 0, total: 1 })
    try {
      await bw().refresh()
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setProgress(null)
    }
  }

  const toggleSidebar = () => {
    localStorage.setItem('bw.sidebar', collapsed ? 'open' : 'collapsed')
    setCollapsed(!collapsed)
  }
  const [panelClosing, setPanelClosing] = useState(false)
  const togglePanel = () => {
    localStorage.setItem('bw.panel', panelOpen ? 'closed' : 'open')
    if (panelOpen && !reducedMotion()) {
      setPanelClosing(true)
      setTimeout(() => (setPanelClosing(false), setPanelOpen(false)), 220)
    } else setPanelOpen(!panelOpen)
  }

  const pct = progress
    ? progress.phase === 'feeds'
      ? (progress.done / Math.max(1, progress.total)) * 30
      : progress.phase === 'articles'
        ? 30 + (progress.done / Math.max(1, progress.total)) * 60
        : 95
    : 0
  const phaseText = progress
    ? progress.phase === 'feeds'
      ? `Checking feeds ${progress.done}/${progress.total}`
      : progress.phase === 'articles'
        ? `Reading articles ${progress.done}/${progress.total}`
        : 'Cross-checking stories'
    : null

  const breaking = home?.breaking ?? []
  const alerts = home?.radar.length ?? 0
  const showPanel = panelOpen && !route.storyId && ['home', 'briefing'].includes(route.page)

  const hideGroup = (g: NavGroup) => {
    const id = groupId(g)
    setUndo({ text: id === 'center:sports' ? 'Sports is off everywhere.' : `${g.label} is out of the menu.`, before: layout })
    void setGroupHidden(id, true)
    if (!route.storyId && g.pages.some(([k]) => k === keyOf(route))) go({ page: 'home' })
  }

  const page = (() => {
    if (route.storyId) return <StoryView id={route.storyId} go={go} onBack={() => setRoute({ ...route, storyId: null })} />
    switch (route.page) {
      case 'home': return <Home data={home} go={go} refreshing={!!progress} lastRefresh={lastRefresh} weather={weather} live={live} onCustomize={() => setCustomizing(true)} onSportsOff={() => hideGroup(NAV.find((g) => groupId(g) === 'center:sports')!)} />
      case 'briefing': return <Briefing data={home} go={go} version={version} />
      case 'breaking': return <Breaking go={go} version={version} />
      case 'discover': return <Discover data={home} go={go} version={version} />
      case 'radar': return <Radar go={go} version={version} />
      case 'live': return <LiveMonitor go={go} version={version} />
      case 'categories': return <Categories go={go} category={route.category} version={version} />
      case 'saved': return <SavedPage kind="saved" go={go} />
      case 'history': return <SavedPage kind="history" go={go} />
      case 'check': return <SelfCheckPage go={go} />
      case 'settings': return <SettingsPage go={go} onAi={setAi} section={route.query} onCustomize={() => setCustomizing(true)} />
      case 'weather': return <Weather initial={weather} />
      case 'deals': return <Deals />
      case 'ask': return <Ask go={go} initial={route.query ?? ''} />
      case 'search': return <Search go={go} initial={route.query ?? ''} />
      case 'sources': return <Sources />
      case 'interests': return <Interests />
      case 'opportunities': return <Opportunities go={go} version={version} />
      case 'rumors': return <RumorWatch go={go} version={version} />
      case 'us': return <Region which="us" go={go} version={version} />
      case 'world': return <Region which="world" go={go} version={version} />
      case 'local': return <Local go={go} version={version} weather={weather} />
      case 'following': return <Following go={go} data={home} version={version} />
      case 'center': return route.center === 'sports' ? (layout.sportsOn ? <Sports go={go} version={version} /> : <SportsOff />) : <Center id={route.center ?? 'tech'} go={go} version={version} />
    }
  })()

  const here = keyOf(route)
  const group = NAV.find((g) => g.pages.some(([k]) => k === here))
  const counts: Partial<Record<string, { n: number; live?: boolean }>> = {
    breaking: { n: breaking.length, live: true },
    following: { n: followNew },
    radar: { n: alerts }
  }
  const count = (c?: { n: number; live?: boolean }) => (c?.n ? <span className={'nav-count' + (c.live ? ' live' : '')}>{c.n}</span> : null)
  const groups = orderedGroups(layout)
  const navShown = (id: string) => !isHidden(layout, id)
  const sort = useSort(groups.map((g) => groupId(g) as string), (o) => void setNavOrder(o))
  // A page that was opened another way still shows its own tab.
  const tabs = group ? group.pages.filter((p) => p[0] === here || shownPages(layout, group).includes(p)) : []
  const navButton = (g: NavGroup) => {
    const id = groupId(g)
    const pages = shownPages(layout, g)
    const badges = pages.map(([k]) => counts[k]).filter((c) => c?.n)
    return (
      <button key={id} className={'nav' + (!route.storyId && g === group ? ' active' : '') + (sort.dragging === id ? ' dragging' : '')} onClick={() => go(routeOf(pages[0][0]))} title={collapsed ? g.label : undefined} data-nav={id} data-sort={id} onPointerDown={(e) => sort.start(e, id)} onContextMenu={(e) => (e.preventDefault(), setNavMenu({ id, x: e.clientX, y: Math.min(e.clientY, window.innerHeight - 170) }))}>
        <Icon name={g.icon} />
        <span className="nav-label">{g.label}</span>
        {count(badges.length ? { n: badges.reduce((n, c) => n + c!.n, 0), live: badges.some((c) => c!.live) } : undefined)}
      </button>
    )
  }

  const overlay = splash ? <Splash onDone={() => setSplash(false)} onLeave={() => setRevealing(true)} /> : null
  if (setupDone === false)
    return (
      <>
        {overlay}
        <Welcome onDone={() => (void loadLayout(), setSetupDone(true), setProgress({ phase: 'feeds', done: 0, total: 1 }))} />
      </>
    )

  return (
    <>
    {overlay}
    <CommandBar open={cmdOpen} onClose={() => setCmdOpen(false)} go={go} refresh={refresh} toggleSidebar={toggleSidebar} customize={() => setCustomizing(true)} />
    {customizing && <Customize onClose={closeCustomize} />}
    {navMenu && (() => {
      const g = groups.find((x) => groupId(x) === navMenu.id)!
      const ids = groups.map((x) => groupId(x) as string)
      const shown = ids.filter(navShown)
      return (
        <div className="ctx-menu" role="menu" style={{ left: navMenu.x, top: navMenu.y }}>
          <button role="menuitem" disabled={shown[0] === navMenu.id} onClick={() => void setNavOrder(step(ids, navMenu.id, -1, navShown))}><Icon name="up" size={14} /> Move up</button>
          <button role="menuitem" disabled={shown.at(-1) === navMenu.id} onClick={() => void setNavOrder(step(ids, navMenu.id, 1, navShown))}><Icon name="down" size={14} /> Move down</button>
          {!FIXED.includes(navMenu.id) && <button role="menuitem" onClick={() => hideGroup(g)}><Icon name="block" size={14} /> {navMenu.id === 'center:sports' ? 'Turn off sports everywhere' : `Hide ${g.label}`}</button>}
          <button role="menuitem" onClick={() => setCustomizing(true)}><Icon name="pencil" size={14} /> Customize…</button>
        </div>
      )
    })()}
    {undo && (
      <div className="undo-toast" role="status">{undo.text} <button className="link-btn" onClick={() => (void saveLayout({ nav: undo.before.nav, sportsOn: undo.before.sportsOn }), setUndo(null))}>Undo</button></div>
    )}
    <div className={'shell' + (rainOn ? ' rain-on' : '') + (collapsed ? ' collapsed' : '') + (splash && !revealing ? ' behind-splash' : revealing && splash ? ' revealing' : '')}>
      <WallpaperLayer reading={!!route.storyId} />
      {rainOn && <div className={'rain-full' + (route.storyId ? ' rain-reading' : '')}><CodeRain /></div>}
      <header className="topbar">
        <div className="topbar-brand">
          <BrandMark size={34} />
          <div className="wordmark">
            <span className="wm-name">Buffalo Wire</span>
            <span className="wm-by">Buffalo Studios</span>
          </div>
        </div>
        <form className="omnisearch" onSubmit={(e) => (e.preventDefault(), q.trim() && go({ page: isQuestion(q) ? 'ask' : 'search', query: q.trim() }))}>
          <Icon name="search" size={16} />
          <input placeholder="Search, or ask a question about the news…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="kbd-btn" title="Command bar: pages, teams, stories and actions" onClick={() => setCmdOpen(true)}><kbd>Ctrl K</kbd></button>
        </form>
        <div className="topbar-actions">
          {layout.sportsOn && <LivePill games={live.games} onOpen={() => go({ page: 'home' })} />}
          <WeatherPill w={weather} onClick={() => go({ page: 'weather' })} />
          {breaking.length > 0 && (
            <button className="breaking-pill" onClick={() => go({ page: 'breaking' })} title="Stories spreading fast across independent outlets">
              <i /> {breaking.length} breaking
            </button>
          )}
          <div className="th-status" title={ai?.activeModel ? `Local AI: ${ai.activeModel}` : 'Local AI not connected (optional)'} onClick={() => go({ page: 'check' })}>
            <span className={'status-dot' + (error ? ' bad' : progress ? ' busy' : '')} />
            <span className="th-label">Truehorn</span>
            <span className="meta-text">{progress ? phaseText : error ?? `updated ${ago(lastRefresh)}`}</span>
          </div>
        </div>
        {progress && <div className="topbar-progress" style={{ width: `${pct}%` }} />}
      </header>

      <div className="body">
        <aside className="sidebar">
          <nav ref={(el) => { sort.ref.current = el }}>
            {sort.list.filter(navShown).map((id) => navButton(groups.find((g) => groupId(g) === id)!))}
          </nav>
          <div className="sidebar-foot">
            <button className="btn btn-accent btn-block" disabled={!!progress} onClick={refresh} title="Refresh now">
              <Icon name="refresh" size={15} className={progress ? 'spin' : ''} />
              <span className="nav-label">{progress ? 'Refreshing' : 'Refresh now'}</span>
            </button>
            <button className="collapse-btn" onClick={() => setCustomizing(true)} title="Rearrange the menu and Home, or turn sections off" data-customize>
              <Icon name="pencil" size={15} />
              <span className="nav-label">Customize</span>
            </button>
            <button className="collapse-btn" onClick={toggleSidebar} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
              <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={16} />
              <span className="nav-label">Collapse</span>
            </button>
          </div>
        </aside>

        <main className={'content' + (rainOn ? ' has-rain' + (route.storyId ? ' rain-reading' : '') : '')} onScroll={() => newCount > 0 && atTopOfHome() && (document.querySelector('.content')?.scrollTop ?? 0) < 80 && setNewCount(0)}>
          {newCount > 0 && (
            <button className="new-pill" onClick={showNew}><Icon name="refresh" size={13} /> {newCount} new {newCount === 1 ? 'story' : 'stories'}</button>
          )}
          <OfflineBanner feedError={error} />
          {update?.state === 'ready' && (
            <div className="update-banner"><Icon name="download" size={15} /> {update.message} <button className="btn btn-accent btn-sm" onClick={() => bw().installUpdate()}>Restart and update</button></div>
          )}
          <div className="content-inner" key={(route.storyId ?? '') + route.page + (route.center ?? '') + (route.category ?? '') + (route.query ?? '') + (route.storyId || ['home', 'settings'].includes(route.page) ? '' : layoutRev)}>
            {!route.storyId && group && tabs.length > 1 && (
              <div className="subnav" role="tablist" aria-label={group.label}>
                {tabs.map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={k === here} data-nav={k} className={k === here ? 'on' : ''} onClick={() => go(routeOf(k))}>{label}{count(counts[k])}</button>
                ))}
              </div>
            )}
            <ErrorBoundary onHome={() => go({ page: 'home' })}>{page}</ErrorBoundary>
          </div>
        </main>

        {!route.storyId && ['home', 'briefing'].includes(route.page) && (
          showPanel ? (
            <IntelPanel data={home} go={go} onClose={togglePanel} weather={weather} closing={panelClosing} />
          ) : (
            <button className="panel-reopen" onClick={togglePanel} title="Show weather, live updates and Project Radar">
              <Icon name="panel" size={16} />
            </button>
          )
        )}
      </div>
    </div>
    </>
  )
}
