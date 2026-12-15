import { useEffect, useState } from 'react'
import { ago, bw, type SavedStory } from '../api'
import type { Go } from '../nav'
import { Badge } from '../components/Badge'
import { Empty } from '../components/Bits'

export function SavedPage({ kind, go }: { kind: 'saved' | 'history'; go: Go }) {
  const [items, setItems] = useState<SavedStory[] | null>(null)
  const load = () => {
    void (kind === 'saved' ? bw().saved() : bw().history()).then(setItems)
  }
  useEffect(load, [kind])
  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead-row">
          <h1 className="page-title">{kind === 'saved' ? 'Saved Articles' : 'Reading History'}</h1>
          {kind === 'history' && items && items.length > 0 && <button className="btn btn-quiet" onClick={async () => (await bw().clearHistory(), load())}>Clear history</button>}
        </div>
        <p className="masthead-sub">{kind === 'saved' ? 'Kept even after old articles are cleaned up.' : 'Stories you opened, most recent first. Stored only on this PC.'}</p>
      </header>
      {items && items.length === 0 ? (
        <Empty icon={kind} title={kind === 'saved' ? 'Nothing saved yet' : 'No history yet'}>{kind === 'saved' ? 'Use Save on any story.' : 'Open a story and it shows up here.'}</Empty>
      ) : (
        <ul className="list-rows">
          {items?.map((s) => (
            <li key={s.id} onClick={() => go({ page: kind, storyId: s.id })}>
              <div className="lr-main">
                <div className="lr-title">{s.title}</div>
                <div className="story-meta"><Badge kind={s.badge} small /><span className="meta-text">{s.independentOutlets} outlets · {kind === 'saved' ? 'saved' : 'read'} {ago(s.at)}</span></div>
              </div>
              {kind === 'saved' && <button className="btn btn-quiet btn-sm" onClick={async (e) => (e.stopPropagation(), await bw().setSaved(s.id, false), load())}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
