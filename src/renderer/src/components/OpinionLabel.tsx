import { useState } from 'react'
import { bw, errMsg } from '../api'

/** The News/Opinion label on an article, with a way to say it is wrong. `mark` is your own earlier correction. */
export function OpinionLabel({ id, isOpinion, mark, reasons, showNews }: { id: string; isOpinion: boolean; mark?: 'news' | 'opinion'; reasons?: string[]; showNews?: boolean }) {
  const [own, setOwn] = useState<'news' | 'opinion' | null | undefined>(mark)
  const [asking, setAsking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const op = own ? own === 'opinion' : isOpinion
  const other = op ? 'news' : 'opinion'
  const set = async (label: 'news' | 'opinion' | null) => {
    try {
      await bw().markOpinion(id, label)
      setOwn(label)
      setErr(null)
    } catch (e) {
      setErr(errMsg(e))
    }
    setAsking(false)
  }
  return (
    <span className="op-label" onClick={(e) => e.stopPropagation()}>
      {(op || showNews) && <span className={'tag' + (op ? ' tag-opinion' : '')} title={own ? 'You set this label' : reasons?.join('\n') || undefined}>{op ? 'Opinion' : 'News'}</span>}
      {own ? (
        <button className="link-btn" title="Take your correction back" onClick={() => set(null)}>Set by you · undo</button>
      ) : asking ? (
        <>
          <button className="link-btn" onClick={() => set(other)}>It is {other}</button>
          <button className="link-btn" onClick={() => setAsking(false)}>Cancel</button>
        </>
      ) : (
        <button className="link-btn op-wrong" title="Saved as an example to tune the opinion filter with" onClick={() => setAsking(true)}>Wrong label?</button>
      )}
      {err && <span className="error-text">{err}</span>}
    </span>
  )
}
