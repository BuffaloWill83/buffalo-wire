import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type AiStatus, type StoryDetail } from '../api'
import { Badge } from '../components/Badge'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'

export function StoryView({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<StoryDetail | null | undefined>(undefined)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [note, setNote] = useState<{ note: string; model: string } | null>(null)
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteErr, setNoteErr] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [feedback, setFeedback] = useState(0)

  useEffect(() => {
    void bw().story(id).then((x) => {
      setD(x)
      setNote(x?.note ?? null)
      setFeedback(x?.feedback ?? 0)
    })
    void bw().aiStatus().then(setAi)
  }, [id])

  if (d === undefined) return <div className="page" />
  if (d === null)
    return (
      <div className="page">
        <button className="back" onClick={onBack}><Icon name="back" size={16} /> Today</button>
        <div className="empty"><h3>This story was rebuilt</h3><p>A refresh regrouped the coverage. Go back and open it again.</p></div>
      </div>
    )

  const { story, articles } = d
  const name = (sid: string) => articles.find((a) => a.sourceId === sid)?.sourceName ?? sid
  const news = articles.filter((a) => !a.opinion.isOpinion)
  const opinion = articles.filter((a) => a.opinion.isOpinion)
  const nCorr = story.facts.filter((f) => f.status === 'corroborated').length
  const nConf = story.facts.filter((f) => f.status === 'conflicting').length
  const nSingle = story.facts.length - nCorr - nConf

  const makeNote = async (regen = false) => {
    setNoteBusy(true)
    setNoteErr(null)
    try {
      setNote(await bw().impactNote(id, regen))
    } catch (e) {
      setNoteErr(errMsg(e))
    } finally {
      setNoteBusy(false)
    }
  }
  const vote = async (v: number) => {
    const next = feedback === v ? 0 : v
    await bw().feedback(id, next)
    setFeedback(next)
  }

  return (
    <div className="page story">
      <div className="story-top">
        <button className="back" onClick={onBack}><Icon name="back" size={16} /> Today</button>
        <div className="vote">
          <button className={'icon-btn' + (feedback > 0 ? ' on' : '')} title="More like this" onClick={() => vote(1)}><Icon name="up" size={16} /></button>
          <button className={'icon-btn' + (feedback < 0 ? ' on' : '')} title="Less like this" onClick={() => vote(-1)}><Icon name="down" size={16} /></button>
        </div>
      </div>

      <div className="card-meta">
        <Badge kind={story.badge} />
        <span className="meta-text">First reported {ago(story.firstSeen)} · updated {ago(story.lastUpdated)}</span>
      </div>
      <h1 className="story-headline">{story.title}</h1>

      <div className="stats">
        <Stat label="Independent outlets" value={story.independentOutlets} tone={story.independentOutlets >= 2 ? 'ok' : 'warn'} />
        <Stat label="Official sources" value={story.officialSources} tone={story.officialSources ? 'info' : undefined} />
        <Stat label="Facts confirmed" value={nCorr} tone={nCorr ? 'ok' : undefined} />
        <Stat label="Facts disputed" value={nConf} tone={nConf ? 'bad' : undefined} />
      </div>

      <section className="brief">
        <div className="section-label">The brief</div>
        {story.summary.length ? (
          <ul>{story.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        ) : (
          <p className="muted">Not enough article text to summarize yet.</p>
        )}
      </section>

      {ai?.enabled && ai.activeModel && (
        <section className="ai-card">
          <div className="ai-head">
            <span className="ai-title"><Icon name="spark" size={16} /> Why it matters</span>
            <span className="meta-text">Local AI · {note?.model ?? ai.activeModel} · can be wrong</span>
          </div>
          {note ? (
            <>
              <p className="pre">{note.note}</p>
              <button className="btn btn-ghost btn-sm" disabled={noteBusy} onClick={() => makeNote(true)}>{noteBusy ? 'Thinking…' : 'Regenerate'}</button>
            </>
          ) : (
            <button className="btn btn-sm" disabled={noteBusy} onClick={() => makeNote()}>
              {noteBusy ? 'Thinking… (the first run can take a minute)' : 'Write an impact note'}
            </button>
          )}
          {noteErr && <p className="error-text">{noteErr}</p>}
        </section>
      )}

      <section>
        <div className="section-head">
          <div className="section-label">Facts checked across outlets</div>
          {story.facts.length > 0 && (
            <span className="meta-text">{nCorr} confirmed · {nConf} disputed · {nSingle} single-source</span>
          )}
        </div>
        {story.facts.length === 0 ? (
          <p className="muted">No numbers or quotes found to check yet.</p>
        ) : (
          <div className="facts">
            {story.facts.map((f, i) => (
              <div key={i} className={`fact fact-${f.status}`}>
                <div className="fact-rail"><Icon name={f.status === 'corroborated' ? 'check' : f.status === 'conflicting' ? 'alert' : 'dot'} size={14} /></div>
                <div className="fact-body">
                  <div className={'fact-text' + (f.kind === 'quote' ? ' quote' : '')}>{f.text}</div>
                  <div className="fact-sources">
                    {f.sourceIds.map((sid) => (
                      <span key={sid} className="fact-source"><SourceAvatar name={name(sid)} size={16} /> {name(sid)}</span>
                    ))}
                    {f.official && <span className="tag tag-official"><Icon name="shield" size={11} /> official</span>}
                  </div>
                  {f.conflicts?.map((c, j) => (
                    <div key={j} className="conflict">
                      <Icon name="alert" size={13} /> {c.sourceIds.map(name).join(', ')} reported <b>{c.text}</b>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-head">
          <div className="section-label">Coverage</div>
          <span className="meta-text">{news.length} news{opinion.length ? ` · ${opinion.length} opinion` : ''}</span>
        </div>
        <div className="coverage">
          {[...news, ...opinion].map((a) => (
            <div key={a.id} className={'cov' + (a.opinion.isOpinion ? ' cov-opinion' : '')}>
              <SourceAvatar name={a.sourceName} size={32} official={a.official} />
              <div className="cov-main">
                <div className="cov-head">
                  <b>{a.sourceName}</b>
                  <span className="meta-text">{ago(a.publishedAt)}</span>
                  {a.official && <span className="tag tag-official"><Icon name="shield" size={11} /> official</span>}
                  {a.opinion.isOpinion && <span className="tag tag-opinion" title={a.opinion.reasons.join('\n')}>Opinion · {Math.round(a.opinion.score * 100)}%</span>}
                  {a.duplicateOf && <span className="tag" title="Same text as another outlet (wire copy). Not counted as independent.">Wire copy</span>}
                  {a.textFromFeed && <span className="tag" title="The full page couldn't be read, so this uses the feed's description.">Feed text</span>}
                </div>
                <div className="cov-title">{a.title}</div>
                {a.opinion.isOpinion && a.opinion.reasons.length > 0 && <div className="meta-text">Flagged because: {a.opinion.reasons.join('; ')}</div>}
                <div className="cov-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setReading(reading === a.id ? null : a.id)}>
                    <Icon name="book" size={14} /> {reading === a.id ? 'Close' : 'Read here'}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => bw().openExternal(a.url)}>
                    <Icon name="external" size={14} /> Original
                  </button>
                </div>
                {reading === a.id && (
                  <div className="reader">
                    {a.text.split('\n').map((p, i) => <p key={i}>{p}</p>)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'ok' | 'bad' | 'warn' | 'info' }) {
  return (
    <div className={'stat' + (tone ? ` stat-${tone}` : '')}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}
