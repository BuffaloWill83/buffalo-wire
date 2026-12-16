import { useEffect, useState } from 'react'
import { bw, type StoryCard } from '../api'
import type { Go } from '../nav'
import { Empty, Skeleton } from '../components/Bits'
import { Tile } from './Home'

const COPY = {
  us: { title: 'U.S.', sub: 'National news from across the United States.' },
  world: { title: 'World', sub: 'News about places outside the United States, from every outlet you follow.' }
}

/** U.S. or World news page. The split is by place names in each story, so a few may land on the wrong side. */
export function Region({ which, go, version }: { which: 'us' | 'world'; go: Go; version: number }) {
  const [list, setList] = useState<StoryCard[] | null>(null)
  const [order, setOrder] = useState<'top' | 'latest'>('top')
  useEffect(() => void bw().region(which).then(setList, () => setList([])), [which, version])
  const shown = order === 'latest' ? [...(list ?? [])].sort((a, b) => b.lastUpdated - a.lastUpdated) : list ?? []
  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">News</div>
        <div className="masthead-row">
          <h1 className="page-title">{COPY[which].title}</h1>
          <div className="chip-row">
            <button className={'chip' + (order === 'top' ? ' on' : '')} onClick={() => setOrder('top')}>Top</button>
            <button className={'chip' + (order === 'latest' ? ' on' : '')} onClick={() => setOrder('latest')}>Latest</button>
          </div>
        </div>
        <p className="masthead-sub">{COPY[which].sub}{list ? ` ${list.length} stories.` : ''}</p>
      </header>
      {!list ? <Skeleton lines={6} /> : !list.length ? (
        <Empty title="Nothing here yet">Refresh to pull the latest stories.</Empty>
      ) : (
        <div className="grid-3 fill">{shown.map((s) => <Tile key={s.id} s={s} onOpen={(x) => go({ page: which, storyId: x.id })} why />)}</div>
      )}
    </div>
  )
}
