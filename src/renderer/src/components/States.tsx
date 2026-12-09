// Shared app states: offline, errors. Loading (Skeleton) and empty (Empty) live in Bits.
import { Component, useEffect, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** Shown when Windows reports no network. Stored stories keep working offline. */
export function OfflineBanner({ feedError }: { feedError: string | null }) {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  if (online) return null
  return (
    <div className="state-banner offline" role="status">
      <Icon name="offline" size={15} />
      <span><b>You're offline.</b> Showing stories saved on this PC. Truehorn will check feeds again when the connection is back.</span>
      {feedError && <span className="meta-text">{feedError}</span>}
    </div>
  )
}

/** Keeps one broken screen from taking down the app. */
export class ErrorBoundary extends Component<{ children: ReactNode; onHome: () => void }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page">
        <div className="state-error">
          <div className="empty-icon"><Icon name="alert" size={22} /></div>
          <h3>This screen hit a problem</h3>
          <p className="muted">Your data is safe. The rest of Buffalo Wire still works.</p>
          <pre className="error-detail">{this.state.error.message}</pre>
          <div className="row">
            <button className="btn btn-accent" onClick={() => this.setState({ error: null })}>Try again</button>
            <button className="btn btn-quiet" onClick={() => (this.setState({ error: null }), this.props.onHome())}>Go to Home</button>
          </div>
        </div>
      </div>
    )
  }
}

/** Inline error for a section that failed to load (for example, scores). */
export function InlineError({ title, detail, onRetry }: { title: string; detail?: string | null; onRetry?: () => void }) {
  return (
    <div className="inline-error">
      <Icon name="alert" size={14} />
      <div>
        <div>{title}</div>
        {detail && <div className="meta-text">{detail}</div>}
      </div>
      {onRetry && <button className="btn btn-quiet btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  )
}
