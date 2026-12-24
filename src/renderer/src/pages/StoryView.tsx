import { useEffect, useState } from 'react'
import type { StoryFact } from 'truehorn'
import { ago, bw, clockTime, errMsg, type AiStory, type Note, type OutletKind, type RadarHit, type StoryDetail } from '../api'
import type { Go } from '../nav'
import { Badge, Evidence, RumorStatusPill, StoryBadge } from '../components/Badge'
import { CoverageBar, CoverageLegend, Kicker, SourceAvatar, StoryImage } from '../components/Bits'
import { OpinionLabel } from '../components/OpinionLabel'
import { Icon } from '../components/Icon'

type Art = StoryDetail['articles'][number]

/** Rough reading time of the longest article (about 230 words a minute). */
function readMinutes(articles: Art[]): number {
  const words = Math.max(0, ...articles.map((a) => (a.text ?? '').split(/\s+/).length))
  return Math.max(1, Math.round(words / 230))
}

export function StoryView({ id, go, onBack }: { id: string; go: Go; onBack: () => void }) {
  const [d, setD] = useState<StoryDetail | null | undefined>(undefined)
  const [ai, setAi] = useState<AiStory | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteErr, setNoteErr] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [investigate, setInvestigate] = useState<number | null>(null)
  const [feedback, setFeedback] = useState(0)
  const [saved, setSaved] = useState(false)
  const [following, setFollowing] = useState(false)
  const [readingMode, setReadingMode] = useState(false)
  const [full, setFull] = useState(false)
  useEffect(() => {
    document.documentElement.classList.toggle('reading', readingMode)
    if (!readingMode) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setReadingMode(false)
    window.addEventListener('keydown', onKey)
    return () => (window.removeEventListener('keydown', onKey), document.documentElement.classList.remove('reading'))
  }, [readingMode])
  const [radar, setRadar] = useState<RadarHit[]>([])

  // Written in the background while this story is open.
  useEffect(() => bw().on('noteReady', (sid) => { if (sid === id) void bw().story(id).then((x) => x && (setNote(x.note), setAi(x.ai))) }), [id])
  useEffect(() => setFull(false), [id])
  useEffect(() => {
    void bw().story(id).then((x) => {
      setD(x)
      setNote(x?.note ?? null)
      setAi(x?.ai ?? null)
      setFeedback(x?.feedback ?? 0)
      setSaved(!!x?.saved)
      setFollowing(!!x?.followed)
    })
    // The first look at the model happens in the background; ask again once that is known.
    void bw().aiStatus().then(() => bw().aiState(id)).then(setAi)
    void bw().radar().then((r) => setRadar(r.filter((h) => h.story.id === id)))
  }, [id])

  if (d === undefined) return <div className="page" />
  if (d === null)
    return (
      <div className="page">
        <button className="back" onClick={onBack}><Icon name="back" size={16} /> Back</button>
        <div className="empty"><h3>This story was regrouped</h3><p>A refresh rebuilt the coverage. Go back and open it again.</p></div>
      </div>
    )

  const { story, articles } = d
  const name = (sid: string) => articles.find((a) => a.sourceId === sid)?.sourceName ?? sid
  const news = articles.filter((a) => !a.opinion.isOpinion)
  const byTime = [...articles].sort((a, b) => a.publishedAt - b.publishedAt)
  const leadArt = news[0] ?? articles[0]
  // On an unconfirmed rumor, matching details across outlets are still only reported claims.
  const unconfirmed = !!d.rumor && d.rumor.status !== 'confirmed'
  const verified = unconfirmed ? [] : story.facts.filter((f) => f.status === 'corroborated')
  const disputed = story.facts.filter((f) => f.status === 'conflicting')
  const reported = story.facts.filter((f) => f.status === 'single-source' || (unconfirmed && f.status === 'corroborated'))
  const category = d.category
  const coverage = Object.fromEntries((d.balance ?? []).map((b) => [b.kind, b.outlets.length])) as Partial<Record<OutletKind, number>>
  const covCard = { coverage, sourceIds: [...new Set(articles.map((a) => a.sourceId))] }

  const makeNote = async (regen = false) => {
    setNoteBusy(true)
    setNoteErr(null)
    try {
      setNote(await bw().impactNote(id, regen))
    } catch (e) {
      setNoteErr(errMsg(e))
    } finally {
      setNoteBusy(false)
      void bw().aiState(id).then(setAi)
    }
  }
  const vote = async (v: number) => {
    const next = feedback === v ? 0 : v
    await bw().feedback(id, next)
    setFeedback(next)
  }
  const toggleSave = async () => {
    await bw().setSaved(id, !saved)
    setSaved(!saved)
  }

  const openArticle = (aid: string) => {
    setReading(aid)
    setTimeout(() => document.getElementById('art-' + aid)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  let factIndex = 0
  const factBlock = (title: string, kind: 'verified' | 'disputed' | 'reported', list: StoryFact[], hint: string) =>
    list.length > 0 && (
      <div className="ev-group">
        <div className="ev-head"><Evidence kind={kind} /> <span className="meta-text">{list.length} · {hint}</span></div>
        {list.map((f) => {
          const i = factIndex++
          const open = investigate === i
          return (
            <div key={i} className={`claim claim-${kind}`}>
              <div className={'claim-text' + (f.kind === 'quote' ? ' quote' : '')}>{f.text}</div>
              <div className="claim-meta">
                {f.sourceIds.map((sid) => <span key={sid} className="claim-src"><SourceAvatar name={name(sid)} size={16} /> {name(sid)}</span>)}
                {f.official && <span className="tag tag-official"><Icon name="shield" size={11} /> official</span>}
                <span className="grow" />
                <button className="link-btn" onClick={() => setInvestigate(open ? null : i)}>{open ? 'Close' : 'Investigate'}</button>
              </div>
              {f.conflicts?.map((c, j) => (
                <div key={j} className="conflict"><Icon name="alert" size={13} /> {c.sourceIds.map(name).join(', ')} reported <b>{c.text}</b></div>
              ))}
              {open && <Investigate fact={f} articles={articles} onRead={(aid) => setReading(aid)} />}
            </div>
          )
        })}
      </div>
    )

  const s = note?.sections
  return (
    <div className="page article">
      <div className="article-bar">
        <button className="back" onClick={onBack}><Icon name="back" size={16} /> Back</button>
        <span className="grow" />
        <button className="btn btn-quiet" title="Every outlet's version, the timeline and related stories" onClick={() => setFull(true)}><Icon name="compare" size={15} /> Full coverage</button>
        <button className="btn btn-quiet" title="Hide everything but the article (Esc to leave)" onClick={() => setReadingMode(true)}><Icon name="briefing" size={15} /> Reading mode</button>
        <button className={'btn btn-quiet' + (following ? ' on' : '')} title="Get an alert when new details are confirmed or a rumor's status changes" onClick={async () => (await bw().follow(id, !following), setFollowing(!following))}><Icon name="bell" size={15} /> {following ? 'Following' : 'Follow story'}</button>
        <button className={'btn btn-quiet' + (saved ? ' on' : '')} onClick={toggleSave}><Icon name="saved" size={15} /> {saved ? 'Saved' : 'Save'}</button>
        <button className={'icon-btn' + (feedback > 0 ? ' on' : '')} title="More like this" onClick={() => vote(1)}><Icon name="more" size={16} /></button>
        <button className={'icon-btn' + (feedback < 0 ? ' on' : '')} title="Less like this" onClick={() => vote(-1)}><Icon name="less" size={16} /></button>
      </div>

      <header className={'article-head' + (story.imageUrl ? ' has-hero' : '')}>
        {story.imageUrl && <StoryImage story={{ ...story, category, id: undefined }} ratio="21 / 8" className="article-hero-img" transitionName="story-photo" />}
        <div className="article-head-text">
          <div className="lead-kickers">
            {category && <Kicker>{category}</Kicker>}
            <StoryBadge s={{ badge: story.badge, rumor: d.rumor }} />
          </div>
          <h1 className="article-headline">{story.title}</h1>
        </div>
      </header>
      <div className="byline">
        {leadArt && <SourceAvatar name={leadArt.sourceName} size={26} official={leadArt.official} />}
        <div>
          <div className="byline-main">
            {leadArt?.sourceName}{leadArt?.byline ? <> · <span className="muted">{leadArt.byline}</span></> : null}
            {articles.length > 1 && <span className="muted"> and {new Set(articles.map((a) => a.sourceId)).size - 1} more</span>}
          </div>
          <div className="meta-text">Updated {ago(story.lastUpdated)} · first reported {clockTime(story.firstSeen)} · {readMinutes(articles)} min read</div>
        </div>
        <span className="grow" />
        {leadArt && <button className="btn btn-quiet" onClick={() => bw().openExternal(leadArt.url)}><Icon name="external" size={14} /> Original source</button>}
      </div>

      {unconfirmed && (
        <div className="rumor-banner" onClick={() => go({ page: 'rumors' })}>
          <Icon name="rumor" size={16} />
          <span><b>On Rumor Watch:</b> {d.rumor!.reason}. Claims in this story are unconfirmed, so none are shown as verified facts.</span>
          <RumorStatusPill status={d.rumor!.status} />
        </div>
      )}

      <div className="article-grid">
        <div className="article-main">
          <section className="article-summary">
            <h2 className="section-title">Summary</h2>
            {story.summary.length ? (
              <ul className="summary-list">{story.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
            ) : <p className="muted">Not enough article text to summarize yet.</p>}
            <p className="meta-text">The articles' own sentences, not rewritten.</p>
          </section>

          <section className="analysis">
            <h2 className="section-title"><Evidence kind="analysis" /> Truehorn analysis</h2>
            {note ? (
              <>
                <AnalysisPart title="Why it matters" text={s?.whyItMatters} proofs={note.proofs} onRead={openArticle} />
                <AnalysisPart title="Actual impact" text={s?.impact} proofs={note.proofs} onRead={openArticle} />
                <AnalysisPart title="Background and context" text={s?.background} proofs={note.proofs} onRead={openArticle} />
                <AnalysisPart title="What may come next" speculation text={s?.outcomes} proofs={note.proofs} onRead={openArticle} />
                {[s?.whyItMatters, s?.impact, s?.background, s?.outcomes].every(isBlank) && <p className="muted">Nothing the model wrote held up against the articles.</p>}
                <div className="meta-text">Written by {note.model} on this PC. {note.checked && `${note.checked} went over who did what. `}{Object.keys(note.proofs).length > 0 && 'Tap a line to see the article sentence behind it. '}It can still be wrong. <button className="link-btn" disabled={noteBusy} onClick={() => makeNote(true)}>{noteBusy ? 'Writing…' : 'Write it again'}</button></div>
              </>
            ) : (
              <AiStatusBox ai={ai} busy={noteBusy} onWrite={() => makeNote()} onSetup={() => go({ page: 'settings', query: 'local-ai' })} />
            )}
            {noteErr && <p className="error-text">{noteErr}</p>}
          </section>

          {(story.whyItMatters || story.bigPicture) && (
            <section className="context-lines top">
              {story.whyItMatters && <div className="ctx ctx-why"><div className="ctx-label">Why it matters</div><p>{story.whyItMatters}</p></div>}
              {story.bigPicture && <div className="ctx ctx-big"><div className="ctx-label">The big picture</div><p>{story.bigPicture}</p></div>}
              <p className="meta-text">Quoted from the coverage.</p>
            </section>
          )}

          <section>
            <h2 className="section-title">Important facts</h2>
            {story.facts.length === 0 ? (
              <p className="muted">No numbers or attributed quotes found to check yet.</p>
            ) : (
              <>
                {factBlock('Matched facts', 'verified', verified, 'same number or quote from independent outlets')}
                {factBlock('Disputed', 'disputed', disputed, 'outlets disagree')}
                {factBlock('Reported claims', 'reported', reported, 'one outlet so far')}
              </>
            )}
          </section>

          <section>
            <h2 className="section-title"><Icon name="timeline" size={16} /> Story development timeline</h2>
            <ol className="timeline">
              {byTime.map((a) => (
                <li key={a.id} id={'art-' + a.id} className={a.opinion.isOpinion ? 'is-opinion' : ''}>
                  <span className="tl-dot" />
                  <div className="tl-when">{clockTime(a.publishedAt)}</div>
                  <div className="tl-what">
                    <span className="tl-src"><SourceAvatar name={a.sourceName} size={16} /> {a.sourceName}</span>
                    <span className="tl-head">{a.title}</span>
                    <span className="tl-tags">
                      {a.id === byTime[0]?.id && <span className="tag tag-interest">First report</span>}
                      {a.official && a.id === byTime.find((x) => x.official)?.id && <span className="tag tag-official">Official confirmation</span>}
                      <span className="tag">{a.kind}</span>
                      <OpinionLabel key={`${a.id}${a.opinion.user ?? ''}`} id={a.id} isOpinion={a.opinion.isOpinion} mark={a.opinion.user} learned={!!a.opinion.learned} reasons={a.opinion.reasons} showNews />
                      {a.duplicateOf && <span className="tag" title="Same text as another outlet; not counted as independent">Wire copy</span>}
                      {a.textFromFeed && <span className="tag" title="Full page couldn't be read">Feed text</span>}
                      <button className="link-btn" onClick={() => setReading(reading === a.id ? null : a.id)}>{reading === a.id ? 'Close' : 'Read here'}</button>
                      <button className="link-btn" onClick={() => bw().openExternal(a.url)}>Original <Icon name="external" size={11} /></button>
                    </span>
                    {reading === a.id && <Reader a={a} />}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <details className="fold">
            <summary><Icon name="compare" size={16} /> Compare the outlets side by side</summary>
            <SourceTable articles={articles} facts={story.facts} />
          </details>
        </div>

        <aside className="article-rail">
          <div className="rail-box">
            <div className="rail-title">Coverage</div>
            <Balance balance={d.balance ?? []} />
            <p className="meta-text glance-line">
              {[
                [story.officialSources, 'official source', 'official sources'],
                [verified.length, 'detail confirmed by several outlets', 'details confirmed by several outlets'],
                [disputed.length, 'disputed detail', 'disputed details'],
                [articles.filter((a) => a.opinion.isOpinion).length, 'opinion piece', 'opinion pieces']
              ].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(' · ')}
            </p>
            <button className="link-btn" onClick={() => setFull(true)}>See full coverage <Icon name="chevronRight" size={12} /></button>
          </div>

          {radar.length > 0 && (
            <div className="rail-box">
              <div className="rail-title"><Icon name="radar" size={13} /> Your projects</div>
              {radar.map((h) => (
                <div key={h.project.id} className="rail-item">
                  <b>{h.project.name}</b>
                  <span className="meta-text">mentions {h.matchedKeywords.map((k) => `“${k}”`).join(', ')}</span>
                </div>
              ))}
            </div>
          )}

          {d.related.length > 0 && (
            <div className="rail-box">
              <div className="rail-title">Related stories</div>
              {d.related.map((r) => (
                <button key={r.id} className="rail-related" onClick={() => go({ page: 'home', storyId: r.id })}>
                  <StoryImage story={{ imageUrl: r.imageUrl ?? undefined, title: r.title }} ratio="4 / 3" className="rr-img" />
                  <span className="rr-text"><span className="rr-title">{r.title}</span><span className="meta-text">{ago(r.lastUpdated)}</span></span>
                </button>
              ))}
            </div>
          )}

          <details className="rail-box legend">
            <summary className="rail-title">What the labels mean</summary>
            <div><Evidence kind="verified" /> <span className="meta-text">Same value from 2+ independent owners.</span></div>
            <div><Evidence kind="reported" /> <span className="meta-text">Attributed, one outlet so far.</span></div>
            <div><Evidence kind="disputed" /> <span className="meta-text">Independent outlets disagree.</span></div>
            <div><Evidence kind="analysis" /> <span className="meta-text">Local AI interpretation.</span></div>
            <div><Evidence kind="speculation" /> <span className="meta-text">Hasn't happened. Never a fact.</span></div>
          </details>
        </aside>
      </div>
      {full && <FullCoverage d={d} onClose={() => setFull(false)} onRead={(aid) => (setFull(false), setReading(aid), setTimeout(() => document.querySelector('.reader')?.scrollIntoView({ block: 'center' }), 50))} go={go} />}
    </div>
  )
}

/** Every outlet's version of the story, grouped by kind of outlet, plus the timeline and related stories. */
function FullCoverage({ d, onClose, onRead, go }: { d: StoryDetail; onClose: () => void; onRead: (id: string) => void; go: Go }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const groups = KIND_ORDER.map((k) => ({ kind: k, arts: d.articles.filter((a) => a.kind === k).sort((a, b) => b.publishedAt - a.publishedAt) })).filter((g) => g.arts.length)
  const first = [...d.articles].sort((a, b) => a.publishedAt - b.publishedAt)
  return (
    <div className="drawer-scrim" onClick={onClose}>
      <aside className="drawer full-coverage" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Full coverage">
        <div className="drawer-head">
          <div>
            <div className="eyebrow">Full coverage</div>
            <h2 className="drawer-title">{d.story.title}</h2>
            <div className="meta-text">{d.articles.length} articles from {new Set(d.articles.map((a) => a.sourceId)).size} outlets · first report {clockTime(first[0]?.publishedAt ?? d.story.firstSeen)}</div>
          </div>
          <button className="icon-btn" title="Close (Esc)" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {groups.map((g) => (
          <section key={g.kind} className="fc-group">
            <div className="fc-kind"><i className={'cv-' + g.kind.split(' ')[0].toLowerCase()} /> {g.kind} <span className="meta-text">{g.arts.length}</span></div>
            <ul className="fc-list">
              {g.arts.map((a) => (
                <li key={a.id}>
                  <SourceAvatar name={a.sourceName} size={20} official={a.official} />
                  <div className="fc-main">
                    <div className="fc-title">{a.title}</div>
                    <div className="meta-text">{a.sourceName} · {clockTime(a.publishedAt)}{a.opinion.isOpinion ? ' · opinion' : ''}{a.duplicateOf ? ' · wire copy' : ''}</div>
                  </div>
                  <button className="link-btn" onClick={() => onRead(a.id)}>Read here</button>
                  <button className="link-btn" onClick={() => bw().openExternal(a.url)}><Icon name="external" size={11} /></button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section className="fc-group">
          <div className="fc-kind"><Icon name="timeline" size={13} /> How it unfolded</div>
          <ol className="fc-timeline">
            {first.slice(0, 12).map((a) => <li key={a.id}><span className="meta-text">{clockTime(a.publishedAt)}</span> <b>{a.sourceName}</b> {a.title}</li>)}
          </ol>
        </section>
        {d.related.length > 0 && (
          <section className="fc-group">
            <div className="fc-kind"><Icon name="link" size={13} /> Related stories</div>
            {d.related.map((r) => (
              <button key={r.id} className="rail-link" onClick={() => (onClose(), go({ page: 'home', storyId: r.id }))}>
                <span>{r.title}</span><span className="meta-text">{ago(r.lastUpdated)}</span>
              </button>
            ))}
          </section>
        )}
      </aside>
    </div>
  )
}

const KIND_ORDER: OutletKind[] = ['Official', 'Wire service', 'National', 'International', 'Local', 'Specialist', 'Community']

/** Which kinds of outlets covered the story, so one-sided coverage is easy to spot. */
function Balance({ balance }: { balance: StoryDetail['balance'] }) {
  const total = balance.reduce((n, b) => n + b.outlets.length, 0)
  if (!total) return <p className="meta-text">No outlets yet.</p>
  const sorted = [...balance].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  const confirming = balance.filter((b) => b.kind !== 'Community')
  return (
    <div className="balance">
      <div className="balance-bar">
        {sorted.map((b) => <i key={b.kind} className={'bk-' + KIND_ORDER.indexOf(b.kind)} style={{ flex: b.outlets.length }} title={`${b.kind}: ${b.outlets.join(', ')}`} />)}
      </div>
      <ul className="balance-list">
        {sorted.map((b) => (
          <li key={b.kind}><i className={'bk-' + KIND_ORDER.indexOf(b.kind)} /><span>{b.kind}</span><span className="meta-text" title={b.outlets.join(', ')}>{b.outlets.length}</span></li>
        ))}
      </ul>
      {confirming.length === 1 && total > 1 && <p className="meta-text warn-text">All coverage so far is from {confirming[0].kind.toLowerCase()} outlets.</p>}
    </div>
  )
}

const isBlank = (t?: string) => !t || /^Not enough information/.test(t)

/** One part of the analysis. Each line opens the article sentence it rests on, or says that none was found. */
function AnalysisPart({ title, text, proofs, speculation, onRead }: { title: string; text?: string; proofs: Note['proofs']; speculation?: boolean; onRead: (articleId: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  if (isBlank(text)) return null
  const lines = Object.keys(proofs).filter((k) => text!.includes(k)).sort((a, b) => text!.indexOf(a) - text!.indexOf(b))
  const p = open ? proofs[open] : null
  return (
    <div className={'analysis-part' + (speculation ? ' speculation' : '')}>
      <div className="ap-title">{speculation && <Evidence kind="speculation" />} {title}</div>
      <p>
        {!lines.length ? text : lines.map((l) => (
          <span key={l}><button className={'proof-line' + (open === l ? ' on' : '') + (proofs[l] ? '' : ' unproven')} aria-expanded={open === l} title={proofs[l] ? 'Show where this comes from' : 'No article sentence says this closely'} onClick={() => setOpen(open === l ? null : l)}>{l}</button> </span>
        ))}
      </p>
      {open && (p ? (
        <blockquote className="proof">
          <div className="proof-src"><SourceAvatar name={p.sourceName} size={16} /> <b>{p.sourceName}</b> <span className="meta-text">{p.match === 'close' ? 'says this' : 'says something close, check it yourself'}</span></div>
          “{p.quote}”
          <div><button className="link-btn" onClick={() => onRead(p.articleId)}>Read the article</button> <button className="link-btn" onClick={() => bw().openExternal(p.url)}>Original <Icon name="external" size={11} /></button></div>
        </blockquote>
      ) : (
        <blockquote className="proof none">No sentence in the articles comes close to this line. Treat it as the model's own reading.</blockquote>
      ))}
    </div>
  )
}

const AI_LABEL: Record<AiStory['state'], string> = { ready: 'Ready', working: 'Being written', waiting: 'Waiting for the graphics card', thin: 'Not enough information', unclear: 'No usable result', idle: 'Not written yet', off: 'Local AI is off' }

/** Where this story stands with the local AI, and the one thing you can do about it. */
function AiStatusBox({ ai, busy, onWrite, onSetup }: { ai: AiStory | null; busy: boolean; onWrite: () => void; onSetup: () => void }) {
  if (!ai) return <div className="ai-box" />
  const state = busy ? 'working' : ai.state
  return (
    <div className={'ai-box s-' + state}>
      <span className="ai-dot" />
      <div className="grow">
        <b>{AI_LABEL[state]}</b>
        <div className="meta-text">{busy ? 'About half a minute. The first one can take 2 minutes while the model loads.' : state === 'idle' ? "The local AI can explain why it matters, from this story's articles only." : ai.message}</div>
      </div>
      {state === 'off' && <button className="btn btn-quiet btn-sm" onClick={onSetup}>Set up local AI</button>}
      {['idle', 'waiting', 'unclear'].includes(state) && <button className="btn btn-quiet btn-sm" title={state === 'waiting' ? 'May slow down whatever is using the graphics card' : undefined} onClick={onWrite}>{state === 'waiting' ? 'Write it now anyway' : state === 'unclear' ? 'Try again' : 'Write the analysis'}</button>}
    </div>
  )
}

function Reader({ a }: { a: Art }) {
  return (
    <div className="reader">
      {a.byline && <div className="meta-text">By {a.byline}</div>}
      {a.text.split('\n').map((p, i) => <p key={i}>{p}</p>)}
    </div>
  )
}

/** Show exactly where a claim came from: each outlet's sentence that contains it. */
function Investigate({ fact, articles, onRead }: { fact: StoryFact; articles: Art[]; onRead: (id: string) => void }) {
  const ids = new Set([...fact.sourceIds, ...(fact.conflicts ?? []).flatMap((c) => c.sourceIds)])
  const rows = articles.filter((a) => ids.has(a.sourceId) && !a.opinion.isOpinion)
  const needle = fact.text.replace(/^…|…$/g, '').slice(0, 40)
  return (
    <div className="investigate">
      {rows.map((a) => {
        const sentence = a.text.split(/(?<=[.!?])\s+/).find((x) => x.includes(needle)) ?? a.facts.find((f) => fact.text.includes(f.text) || f.sentence.includes(needle))?.sentence
        const disagrees = fact.conflicts?.some((c) => c.sourceIds.includes(a.sourceId))
        return (
          <div key={a.id} className={'inv-row' + (disagrees ? ' inv-bad' : '')}>
            <div className="inv-src"><SourceAvatar name={a.sourceName} size={16} /> {a.sourceName} {disagrees ? <Evidence kind="disputed" compact /> : <Evidence kind="reported" compact />}</div>
            <div className="inv-text">{sentence ?? a.title}</div>
            <button className="link-btn" onClick={() => onRead(a.id)}>Read article</button>
          </div>
        )
      })}
    </div>
  )
}

function SourceTable({ articles, facts }: { articles: Art[]; facts: StoryFact[] }) {
  const sources = [...new Map(articles.map((a) => [a.sourceId, a])).values()]
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr><th>Outlet</th><th>Published</th><th>Type</th><th>Facts reported</th><th>Agrees</th><th>Disputes</th></tr>
        </thead>
        <tbody>
          {sources.map((a) => {
            const reported = facts.filter((f) => f.sourceIds.includes(a.sourceId)).length
            const agrees = facts.filter((f) => f.status === 'corroborated' && f.sourceIds.includes(a.sourceId)).length
            const disputes = facts.filter((f) => f.conflicts?.some((c) => c.sourceIds.includes(a.sourceId))).length
            return (
              <tr key={a.sourceId}>
                <td><span className="src-cell"><SourceAvatar name={a.sourceName} size={20} official={a.official} /> {a.sourceName}</span></td>
                <td className="meta-text">{clockTime(a.publishedAt)}</td>
                <td>{a.opinion.isOpinion ? <span className="tag tag-opinion">Opinion</span> : a.duplicateOf ? <span className="tag">Wire copy</span> : a.official ? <span className="tag tag-official">Official</span> : <span className="tag">News</span>}</td>
                <td className="num">{reported}</td>
                <td className="num c-ok">{agrees || '–'}</td>
                <td className="num c-bad">{disputes || '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
