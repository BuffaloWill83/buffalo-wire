import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Progress } from './api'
import { Icon, Logo } from './components/Icon'
import { Today } from './pages/Today'
import { StoryView } from './pages/StoryView'
import { Search } from './pages/Search'
import { Sources } from './pages/Sources'
import { Interests } from './pages/Interests'
import { SettingsPage } from './pages/Settings'

export type Page = 'today' | 'search' | 'sources' | 'interests' | 'settings'

const NAV: [Page, string, string][] = [
  ['today', 'Today', 'today'],
  ['search', 'Search', 'search'],
  ['interests', 'Interests', 'interests'],
  ['sources', 'Sources', 'sources'],
  ['settings', 'Settings', 'settings']
]

export function App() {
  const [page, setPage] = useState<Page>('today')
  const [storyId, setStoryId] = useState<string | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [lastRefresh, setLastRefresh] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [, tick] = useState(0)

  useEffect(() => {
    void bw().status().then((s) => {
      setLastRefresh(s.lastRefresh)
      if (s.refreshing) setProgress({ phase: 'feeds', done: 0, total: 1 })
    })
    const offs = [
      bw().on('progress', (p) => setProgress(p as Progress)),
      bw().on('refreshed', (r) => {
        const errors = (r as { errors?: number }).errors ?? 0
        setError(errors ? `${errors} feed${errors === 1 ? '' : 's'} couldn't be reached` : null)
        setProgress(null)
        setLastRefresh(Date.now())
        setVersion((v) => v + 1)
      }),
      bw().on('error', (e) => {
        setProgress(null)
        setError(String(e))
      })
    ]
    const t = setInterval(() => tick((x) => x + 1), 30_000)
    return () => {
      offs.forEach((f) => f())
      clearInterval(t)
    }
  }, [])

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

  const pct = progress
    ? progress.phase === 'feeds'
      ? (progress.done / Math.max(1, progress.total)) * 30
      : progress.phase === 'articles'
        ? 30 + (progress.done / Math.max(1, progress.total)) * 60
        : 95
    : 0
  const progressText = progress
    ? progress.phase === 'feeds'
      ? `Checking feeds · ${progress.done}/${progress.total}`
      : progress.phase === 'articles'
        ? `Reading articles · ${progress.done}/${progress.total}`
        : 'Cross-checking stories…'
    : null

  const go = (p: Page) => {
    setStoryId(null)
    setPage(p)
  }

  return (
    <div className="shell">
      <div className="titlebar">
        <div className="titlebar-brand">
          <Logo size={20} />
          <span>Buffalo Wire</span>
        </div>
        {progress && (
          <div className="titlebar-progress">
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <span>{progressText}</span>
          </div>
        )}
      </div>
      <div className="body">
        <aside className="sidebar">
          <nav>
            {NAV.map(([p, label, icon]) => (
              <button key={p} className={'nav' + (page === p && !storyId ? ' active' : '')} onClick={() => go(p)}>
                <Icon name={icon} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <button className="btn btn-primary btn-block" disabled={!!progress} onClick={refresh}>
              <Icon name="refresh" size={16} className={progress ? 'spin' : ''} />
              {progress ? 'Refreshing' : 'Refresh'}
            </button>
            <div className="status-line">
              <span className={'status-dot' + (error ? ' bad' : progress ? ' busy' : '')} />
              {error ? (
                <button className="link-quiet" onClick={() => go('sources')}>{error}</button>
              ) : (
                <span>Updated {ago(lastRefresh)}</span>
              )}
            </div>
          </div>
        </aside>
        <main className="content">
          <div className="content-inner" key={storyId ?? page}>
            {storyId ? (
              <StoryView id={storyId} onBack={() => setStoryId(null)} />
            ) : page === 'today' ? (
              <Today version={version} onOpen={setStoryId} refreshing={!!progress} lastRefresh={lastRefresh} />
            ) : page === 'search' ? (
              <Search onOpen={setStoryId} />
            ) : page === 'sources' ? (
              <Sources />
            ) : page === 'interests' ? (
              <Interests />
            ) : (
              <SettingsPage />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
