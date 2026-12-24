import { useState } from 'react'
import { bw, errMsg } from '../api'

/** The News/Opinion label on an article, with a way to say it is wrong. `mark` is your own earlier correction. */
export function OpinionLabel({ id, isOpinion, mark, learned, reasons, showNews }: { id: string; /** Decided by your corrections of similar articles. */ learned?: boolean; isOpinion: boolean; mark?: 'news' | 'opinion'; reasons?: string[]; showNews?: boolean }) {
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
      {learned && !own && <span className="meta-text" title={reasons?.[0]}>learned from you</span>}
      {own ? (
        <button className="link-btn" title="Take your correction back" onClick={() => set(null)}>Set by you · undo</button>
      ) : asking ? (
        <>
          <button className="link-btn" onClick={() => set(other)}>It is {other}</button>
          <button className="link-btn" onClick={() => setAsking(false)}>Cancel</button>
        </>
      ) : (
        <button className="link-btn op-wrong" title="Your correction also carries over to similar articles from this outlet" onClick={() => setAsking(true)}>Wrong label?</button>
      )}
      {err && <span className="error-text">{err}</span>}
    </span>
  )
}
