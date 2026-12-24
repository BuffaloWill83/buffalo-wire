import { useEffect, useRef, useState } from 'react'
import { ago, bw, errMsg, type AskResult } from '../api'
import { SourceAvatar } from '../components/Bits'
import { Icon } from '../components/Icon'
import type { Go } from '../nav'

const EXAMPLES = ['What happened in Terre Haute this week?', 'What is the latest on the Colts?', 'Which 3D printers were announced?']

/** A question answered only from the collected articles, each line tied to the article that says it. */
export function Ask({ go, initial }: { go: Go; initial: string }) {
  const [q, setQ] = useState(initial)
  const [res, setRes] = useState<AskResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lit, setLit] = useState<number | null>(null)
  const latest = useRef(0)
  const run = async (text: string, force = false) => {
    if (!text.trim()) return
    const n = ++latest.current
    setBusy(true)
    setErr(null)
    setLit(null)
    if (!force) setRes(null)
    try {
      const r = await bw().ask(text, force)
      if (n === latest.current) setRes(r)
    } catch (e) {
      if (n === latest.current) setErr(errMsg(e))
    } finally {
      if (n === latest.current) setBusy(false)
    }
  }
  useEffect(() => void run(initial), [initial]) // eslint-disable-line react-hooks/exhaustive-deps
  const show = (i: number) => {
    setLit(i)
    document.getElementById('passage-' + i)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const cited = new Set(res?.answer.map((l) => l.passage))
  // Cited passages first, numbered in the order the answer uses them.
  const order = res ? [...cited, ...res.passages.map((_, i) => i).filter((i) => !cited.has(i))] : []
  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Ask your news</h1>
        <p className="masthead-sub">Answered only from the articles on this PC, with a link behind every line. Nothing comes from the web or from the model's memory.</p>
      </header>
      <form className="searchbar" onSubmit={(e) => (e.preventDefault(), void run(q))}>
        <Icon name="ask" />
        <input autoFocus maxLength={300} placeholder="Ask about something in the news…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary btn-sm" disabled={busy || !q.trim()}>{busy ? 'Reading…' : 'Ask'}</button>
      </form>
      {!res && !busy && !err && (
        <div className="chips ask-examples">{EXAMPLES.map((x) => <button key={x} className="chip" onClick={() => (setQ(x), void run(x))}>{x}</button>)}</div>
      )}
      {busy && <p className="muted ask-wait"><span className="pulse" /> Reading your articles. A written answer takes about half a minute, longer the first time.</p>}
      {err && <p className="error-text">{err}</p>}
      {res && res.answer.length > 0 && (
        <section className="ask-answer">
          {res.answer.map((l, i) => (
            <p key={i}>{l.text} <button className="cite" title={`${res.passages[l.passage].sourceName}: “${l.quote}”`} onClick={() => show(l.passage)}>{order.indexOf(l.passage) + 1}</button></p>
          ))}
          <div className="meta-text">Written by {res.model} from the numbered articles below. Lines the articles don't back were removed. It can still be wrong, so check what matters.</div>
        </section>
      )}
      {res?.message && (
        <div className="ask-note">
          <span>{res.message}</span>
          {res.canForce && !busy && <button className="btn btn-quiet btn-sm" title="May slow down whatever is using the graphics card" onClick={() => run(res.question, true)}>Write an answer anyway</button>}
        </div>
      )}
      {res && res.passages.length > 0 && (
        <section>
          <div className="section-label">{cited.size ? 'From these articles' : 'Closest passages'}</div>
          <ol className="passages">
            {order.map((i, n) => {
              const p = res.passages[i]
              return (
                <li key={i} id={'passage-' + i} className={(lit === i ? 'lit ' : '') + (cited.size && !cited.has(i) ? 'unused' : '')}>
                  <span className="passage-n">{n + 1}</span>
                  <div>
                    <div className="cov-head"><SourceAvatar name={p.sourceName} size={18} /> <b>{p.sourceName}</b> <span className="meta-text">{ago(p.publishedAt)}</span></div>
                    <div className="hit-title">{p.title}</div>
                    <p className="passage-text">{p.text}</p>
                    {p.storyId && <button className="link-btn" onClick={() => go({ page: 'ask', query: res.question, storyId: p.storyId })}>Open story</button>}
                    <button className="link-btn" onClick={() => bw().openExternal(p.url)}>Original <Icon name="external" size={11} /></button>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      )}
      {res && <p className="meta-text">Looked through {res.searched.toLocaleString()} stored articles{res.since ? `, collected since ${new Date(res.since).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}` : ''}. Opinion pieces are left out.</p>}
    </div>
  )
}
