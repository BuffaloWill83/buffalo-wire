import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type Project, type RadarHit } from '../api'
import type { Go } from '../nav'
import { Badge, Evidence, StoryBadge } from '../components/Badge'
import { Empty, Kicker, SectionHead, SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'

const BLANK: Project = { id: '', name: '', description: '', keywords: [], paused: false }

export function Radar({ go, version }: { go: Go; version: number }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [hits, setHits] = useState<RadarHit[]>([])
  const [edit, setEdit] = useState<Project | null>(null)
  const [kw, setKw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')

  const load = async () => {
    setProjects(await bw().projects())
    setHits(await bw().radar())
  }
  useEffect(() => void load(), [version])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!edit) return
    const keywords = kw.split(',').map((k) => k.trim()).filter(Boolean)
    if (!edit.name.trim() || !keywords.length) return setErr('Give the project a name and at least one keyword.')
    await bw().saveProject({ ...edit, keywords })
    setEdit(null)
    setErr(null)
    await load()
  }
  const startEdit = (p: Project) => {
    setEdit(p)
    setKw(p.keywords.join(', '))
  }
  const shown = filter === 'all' ? hits : hits.filter((h) => h.project.id === filter)

  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">Truehorn monitoring</div>
        <div className="masthead-row">
          <h1 className="page-title">Project Radar</h1>
          <button className="btn btn-accent" onClick={() => startEdit({ ...BLANK })}><Icon name="plus" size={15} /> New project</button>
        </div>
        <p className="masthead-sub">Every refresh, Truehorn checks all incoming stories against your projects so relevant discoveries aren't missed.</p>
      </header>

      {edit && (
        <form className="panel project-form" onSubmit={save}>
          <div className="panel-title">{edit.id ? 'Edit project' : 'New project'}</div>
          <div className="form-grid">
            <label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Dead Reckoning" autoFocus /></label>
            <label>Description<input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="What it is (optional)" /></label>
            <label className="span-2">Keywords to watch (comma-separated)<input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="e.g. dead reckoning, inertial navigation, IMU sensor fusion" /></label>
          </div>
          {err && <p className="error-text">{err}</p>}
          <div className="row"><button className="btn btn-accent">Save project</button><button type="button" className="btn btn-quiet" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}

      <div className="radar-layout">
        <aside className="project-list">
          <button className={'project-row' + (filter === 'all' ? ' active' : '')} onClick={() => setFilter('all')}>
            <span className="pr-name">All projects</span><span className="nav-count">{hits.length}</span>
          </button>
          {projects.map((p) => {
            const n = hits.filter((h) => h.project.id === p.id).length
            return (
              <div key={p.id} className={'project-row' + (filter === p.id ? ' active' : '') + (p.paused ? ' paused' : '')} onClick={() => setFilter(p.id)}>
                <div className="pr-main">
                  <span className="pr-name">{p.name}</span>
                  <span className="meta-text pr-kw">{p.paused ? 'Paused' : p.keywords.length === 0 ? <a onClick={(e) => (e.stopPropagation(), startEdit(p))}>Add keywords to start matching</a> : p.keywords.slice(0, 3).join(', ') + (p.keywords.length > 3 ? '…' : '')}</span>
                </div>
                {n > 0 && <span className="nav-count">{n}</span>}
                <span className="pr-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="icon-btn sm" title={p.paused ? 'Resume' : 'Pause'} onClick={async () => (await bw().saveProject({ ...p, paused: !p.paused }), load())}><Icon name={p.paused ? 'play' : 'pause'} size={13} /></button>
                  <button className="icon-btn sm" title="Edit" onClick={() => startEdit(p)}><Icon name="pencil" size={13} /></button>
                  <button className="icon-btn sm danger" title="Remove" onClick={async () => { try { await bw().deleteProject(p.id); await load() } catch (x) { setErr(errMsg(x)) } }}><Icon name="trash" size={13} /></button>
                </span>
              </div>
            )
          })}
        </aside>

        <section className="radar-results">
          <SectionHead title="Discoveries" icon="radar" note={`${shown.length} match${shown.length === 1 ? '' : 'es'}`} />
          {shown.length === 0 ? (
            <Empty icon="radar" title="Nothing found yet">New matches appear here after each refresh. Add more specific keywords to widen the net.</Empty>
          ) : (
            shown.map((h) => (
              <article key={h.project.id + h.story.id} className="discovery" onClick={() => go({ page: 'radar', storyId: h.story.id })}>
                <div className="disc-top">
                  <span className="radar-project"><Icon name="radar" size={12} /> {h.project.name}</span>
                  <Kicker>{h.story.category}</Kicker>
                  <span className="grow" />
                  <span className="meta-text">{ago(h.story.lastUpdated)}</span>
                </div>
                <h3 className="disc-title">{h.story.title}</h3>
                <dl className="disc-grid">
                  <dt>What was discovered</dt><dd>{h.story.summary[0] ?? h.story.title}</dd>
                  <dt>Why it's relevant</dt><dd>Mentions {h.matchedKeywords.map((k) => `“${k}”`).join(', ')}, which you're watching for {h.project.name}.</dd>
                  <dt>Evidence</dt><dd><StoryBadge s={h.story} /> {h.story.independentOutlets} independent {h.story.independentOutlets === 1 ? 'outlet' : 'outlets'}{h.story.officialSources ? `, ${h.story.officialSources} official` : ''}</dd>
                  <dt>Original sources</dt><dd className="disc-sources">{[...new Set(h.story.sourceNames)].map((n) => <span key={n}><SourceAvatar name={n} size={16} /> {n}</span>)}</dd>
                  <dt>Applications, limits, next steps</dt><dd><Evidence kind="analysis" compact /> <span className="muted">Needs the optional local model; open the story to generate analysis.</span></dd>
                </dl>
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
