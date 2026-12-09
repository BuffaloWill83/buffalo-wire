import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Progress } from './api'
import { Today } from './pages/Today'
import { StoryView } from './pages/StoryView'
import { Search } from './pages/Search'
import { Sources } from './pages/Sources'
import { Interests } from './pages/Interests'
import { SettingsPage } from './pages/Settings'

export type Page = 'today' | 'search' | 'sources' | 'interests' | 'settings'

const NAV: [Page, string][] = [
  ['today', 'Today'],
  ['search', 'Search'],
  ['interests', 'Interests'],
  ['sources', 'Sources'],
  ['settings', 'Settings']
]

export function App() {
  const [page, setPage] = useState<Page>('today')
  const [storyId, setStoryId] = useState<string | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [lastRefresh, setLastRefresh] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void bw().status().then((s) => setLastRefresh(s.lastRefresh))
    const offs = [
      bw().on('progress', (p) => setProgress(p as Progress)),
      bw().on('refreshed', (r) => {
        const errors = (r as { errors?: number }).errors ?? 0
        setError(errors ? `${errors} feed${errors === 1 ? '' : 's'} couldn't be reached (see Sources).` : null)
        setProgress(null)
        setLastRefresh(Date.now())
        setVersion((v) => v + 1)
      }),
      bw().on('error', (e) => {
        setProgress(null)
        setError(String(e))
      })
    ]
    const tick = setInterval(() => setLastRefresh((t) => t), 60_000)
    return () => {
      offs.forEach((f) => f())
      clearInterval(tick)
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

  const progressText = progress
    ? progress.phase === 'feeds'
      ? `Checking feeds ${progress.done}/${progress.total}`
      : progress.phase === 'articles'
        ? `Reading articles ${progress.done}/${progress.total}`
        : 'Cross-checking stories…'
    : null

  const open = (id: string) => setStoryId(id)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">◆</span> Buffalo Wire
        </div>
        <nav>
          {NAV.map(([p, label]) => (
            <button
              key={p}
              className={'nav' + (page === p && !storyId ? ' active' : '')}
              onClick={() => {
                setStoryId(null)
                setPage(p)
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button className="primary wide" disabled={!!progress} onClick={refresh}>
            {progress ? 'Refreshing…' : 'Refresh now'}
          </button>
          <div className="muted small">{progressText ?? `Updated ${ago(lastRefresh)}`}</div>
          {error && <div className="error small">{error}</div>}
        </div>
      </aside>
      <main className="content">
        {storyId ? (
          <StoryView id={storyId} onBack={() => setStoryId(null)} />
        ) : page === 'today' ? (
          <Today version={version} onOpen={open} refreshing={!!progress} />
        ) : page === 'search' ? (
          <Search onOpen={open} />
        ) : page === 'sources' ? (
          <Sources />
        ) : page === 'interests' ? (
          <Interests />
        ) : (
          <SettingsPage />
        )}
      </main>
    </div>
  )
}
