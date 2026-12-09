import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type AiStatus, type StoryDetail } from '../api'
import { Badge } from '../components/Badge'

export function StoryView({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<StoryDetail | null | undefined>(undefined)
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [note, setNote] = useState<{ note: string; model: string } | null>(null)
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteErr, setNoteErr] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)

  useEffect(() => {
    void bw().story(id).then((x) => {
      setD(x)
      setNote(x?.note ?? null)
    })
    void bw().aiStatus().then(setAi)
  }, [id])

  if (d === undefined) return <div className="page muted">Loading…</div>
  if (d === null)
    return (
      <div className="page">
        <button className="link" onClick={onBack}>← Back</button>
        <p>This story was rebuilt during a refresh. Go back and open it again.</p>
      </div>
    )

  const { story, articles } = d
  const name = (sid: string) => articles.find((a) => a.sourceId === sid)?.sourceName ?? sid
  const news = articles.filter((a) => !a.opinion.isOpinion)
  const opinion = articles.filter((a) => a.opinion.isOpinion)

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

  return (
    <div className="page story">
      <button className="link" onClick={onBack}>← Back</button>
      <div className="card-top">
        <Badge kind={story.badge} />
        <span className="muted">
          {story.independentOutlets} independent {story.independentOutlets === 1 ? 'outlet' : 'outlets'} · {story.officialSources} official source
          {story.officialSources === 1 ? '' : 's'} · first seen {ago(story.firstSeen)} · updated {ago(story.lastUpdated)}
        </span>
      </div>
      <h1>{story.title}</h1>

      <section>
        <h3>Summary</h3>
        {story.summary.length ? (
          <ul className="summary">{story.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        ) : (
          <p className="muted">Not enough article text to summarize.</p>
        )}
      </section>

      {ai?.enabled && ai.activeModel && (
        <section className="ai">
          <h3>
            Why it matters <span className="muted small">· local AI ({note?.model ?? ai.activeModel}), may be wrong</span>
          </h3>
          {note ? (
            <>
              <p className="pre">{note.note}</p>
              <button className="link small" disabled={noteBusy} onClick={() => makeNote(true)}>{noteBusy ? 'Thinking…' : 'Regenerate'}</button>
            </>
          ) : (
            <button disabled={noteBusy} onClick={() => makeNote()}>{noteBusy ? 'Thinking… (first run can take a minute)' : 'Write impact note'}</button>
          )}
          {noteErr && <p className="error small">{noteErr}</p>}
        </section>
      )}

      <section>
        <h3>Facts checked across outlets</h3>
        {story.facts.length === 0 ? (
          <p className="muted">No numbers or quotes found to check yet.</p>
        ) : (
          <ul className="facts">
            {story.facts.map((f, i) => (
              <li key={i} className={`fact fact-${f.status}`}>
                <div className="fact-head">
                  <Badge kind={f.status} small />
                  {f.official && <span className="tag tag-official">official</span>}
                  <span className="muted small">{f.sourceIds.map(name).join(', ')}</span>
                </div>
                <div className="fact-text">{f.text}</div>
                {f.conflicts?.map((c, j) => (
                  <div key={j} className="conflict small">
                    ⚠ {c.sourceIds.map(name).join(', ')} reported <b>{c.text}</b>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>Coverage ({news.length} news{opinion.length ? `, ${opinion.length} opinion` : ''})</h3>
        <ul className="coverage">
          {[...news, ...opinion].map((a) => (
            <li key={a.id}>
              <div className="cov-head">
                <b>{a.sourceName}</b>
                {a.official && <span className="tag tag-official">official</span>}
                {a.opinion.isOpinion && (
                  <span className="tag tag-opinion" title={a.opinion.reasons.join('\n')}>
                    opinion {Math.round(a.opinion.score * 100)}%
                  </span>
                )}
                {a.duplicateOf && <span className="tag" title="Same text as another outlet (wire copy). Not counted as independent.">wire copy</span>}
                {a.textFromFeed && <span className="tag" title="Full page couldn't be read; using the feed's description.">feed text</span>}
                <span className="muted small">{ago(a.publishedAt)}</span>
              </div>
              <div className="cov-title">{a.title}</div>
              {a.opinion.isOpinion && a.opinion.reasons.length > 0 && <div className="muted small">Why flagged: {a.opinion.reasons.join('; ')}</div>}
              <div className="cov-actions">
                <button className="link small" onClick={() => setReading(reading === a.id ? null : a.id)}>{reading === a.id ? 'Hide text' : 'Read here'}</button>
                <button className="link small" onClick={() => bw().openExternal(a.url)}>Open original ↗</button>
              </div>
              {reading === a.id && (
                <div className="reader">
                  {a.text.split('\n').map((p, i) => <p key={i}>{p}</p>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
