import type { Go } from '../nav'
import { Icon } from '../components/Icon'

/** Honest placeholder for screens in the spec that aren't built yet. Shows no sample data. */
export function Planned({ title, icon, what, now, go }: { title: string; icon: string; what: string; now: string; go: Go }) {
  return (
    <div className="page">
      <header className="masthead">
        <div className="eyebrow">Planned</div>
        <h1 className="page-title">{title}</h1>
      </header>
      <div className="planned">
        <div className="empty-icon"><Icon name={icon} size={22} /></div>
        <p><b>Not built yet.</b> {what}</p>
        <p className="muted">{now}</p>
        <div className="row">
          <button className="btn btn-quiet" onClick={() => go({ page: 'discover' })}>Open Discover</button>
          <button className="btn btn-quiet" onClick={() => go({ page: 'radar' })}>Open Project Radar</button>
        </div>
      </div>
    </div>
  )
}
