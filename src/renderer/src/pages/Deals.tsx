import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type AiStatus, type SearchHit, type DealKind, type DealLinkView, type DealsData, type DealView } from '../api'
import { Empty } from '../components/Bits'
import { Icon } from '../components/Icon'
import { Mascot } from '../components/Mascot'

const VERDICT: Record<DealKind, { label: string; tone: 'ok' | 'warn' | 'bad' | 'info' | 'plain' }> = {
  'real-low': { label: 'Real deal', tone: 'ok' },
  good: { label: 'Good price', tone: 'ok' },
  normal: { label: 'Usual price', tone: 'plain' },
  'fake-sale': { label: 'Store-claimed sale', tone: 'warn' },
  'always-sale': { label: 'Always on sale', tone: 'bad' },
  'raised-first': { label: 'Raised before sale', tone: 'bad' },
  learning: { label: 'Learning prices', tone: 'info' },
  'no-price': { label: 'No price yet', tone: 'plain' }
}

const money = (n: number | null | undefined) => (n == null ? '—' : '$' + (Number.isInteger(n) ? n.toString() : n.toFixed(2)))
const day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })

export function VerdictPill({ kind }: { kind: DealKind }) {
  const v = VERDICT[kind]
  return <span className={'deal-pill tone-' + v.tone}>{kind === 'real-low' && <Icon name="check" size={12} />}{v.label}</span>
}

/**
 * Deal Watch: items you choose, checked on a schedule, judged against their own price history.
 * Kept out of the news pages on purpose.
 */
export function Deals() {
  const [d, setD] = useState<DealsData | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [comparing, setComparing] = useState(false)
  const [ai, setAi] = useState<AiStatus | null>(null)
  useEffect(() => void bw().aiStatus().then(setAi, () => null), [])
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-4)))
  const compareGroup = (g: string) => {
    const ids = (d?.items ?? []).filter((v) => (v.item.group ?? '') === g).map((v) => v.item.id).slice(0, 4)
    setPicked(ids)
    setComparing(true)
    document.querySelector('.page')?.scrollTo?.({ top: 0, behavior: 'smooth' })
  }
  const load = () => bw().deals().then(setD, (e) => setErr(errMsg(e)))
  useEffect(() => void load(), [])
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setErr(null)
    try { await fn(); await load() } catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  const add = () => url.trim() && run(async () => { await bw().addDeal(url.trim()); setUrl('') })
  const checkNow = () => run(async () => setD(await bw().checkDeals()))

  return (
    <div className="page deals-page">
      <header className="masthead">
        <div className="eyebrow">Deal Watch{d?.demo && <span className="tag">illustrative</span>}</div>
        <div className="masthead-row">
          <h1 className="page-title">Is it really a deal?</h1>
          <button className="btn" disabled={busy} onClick={checkNow}><Icon name="refresh" size={14} className={busy ? 'spin' : ''} /> Check prices now</button>
        </div>
        <p className="masthead-sub">
          Items you pick, checked every 6 hours and judged against their own price history, not the store's "sale" tag. Kept out of your news.
        </p>
      </header>

      <div className="deal-add">
        <Icon name="link" size={16} />
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Paste a product link to start watching it (Amazon, Walmart and most smaller stores; some, like Best Buy, need the price typed in)" />
        <button className="btn btn-accent" disabled={busy || !url.trim()} onClick={add}><Icon name="plus" size={14} /> Watch</button>
      </div>
      {err && <p className="deal-err"><Icon name="alert" size={14} /> {err}</p>}

      {d?.event && (
        <section className="deal-event">
          <Icon name="calendar" size={16} />
          <div><b>{d.event} are on.</b> Stores raise "was" prices before big sales. Only items marked <VerdictPill kind="real-low" /> are cheaper than their own history.</div>
        </section>
      )}

      <div className="deal-legend">
        <span><VerdictPill kind="real-low" /> lowest in 90 days</span>
        <span><VerdictPill kind="always-sale" /> "sale" is its normal price</span>
        <span><VerdictPill kind="raised-first" /> price went up, then "sale"</span>
        <span><VerdictPill kind="fake-sale" /> "was" price it never sold at</span>
      </div>

      {picked.length > 0 && (
        <div className="deal-comparebar">
          <Icon name="compare" size={15} /> <b>{picked.length}</b> picked to compare
          <span className="grow" />
          <button className="btn btn-sm btn-accent" disabled={picked.length < 2} onClick={() => setComparing(!comparing)}>{comparing ? 'Hide comparison' : 'Compare side by side'}</button>
          <button className="btn btn-sm btn-quiet" onClick={() => (setPicked([]), setComparing(false))}>Clear</button>
        </div>
      )}
      {comparing && d && picked.length >= 2 && <CompareTable items={picked.map((id) => d.items.find((v) => v.item.id === id)).filter((v): v is DealView => !!v)} />}

      {d && !d.items.length && (
        <Empty icon="tag" title="Nothing watched yet">Paste a product link above. Deal Watch reads the price every 6 hours, learns the usual price over two weeks, then tells you when a drop is real.</Empty>
      )}
      {d?.items.map((v) => <DealCard key={v.item.id} v={v} run={run} picked={picked.includes(v.item.id)} onPick={() => toggle(v.item.id)} onCompareGroup={compareGroup} groupSize={d.items.filter((o) => o.item.group && o.item.group === v.item.group).length} ai={!!ai?.enabled && !!ai.activeModel} />)}
    </div>
  )
}

function DealCard({ v, run, picked, onPick, onCompareGroup, groupSize, ai }: { v: DealView; run: (fn: () => Promise<unknown>) => Promise<void>; picked: boolean; onPick: () => void; onCompareGroup: (g: string) => void; groupSize: number; ai: boolean }) {
  const best = v.best
  const verdict = best?.verdict ?? v.links[0]?.verdict
  const [target, setTarget] = useState(v.item.target?.toString() ?? '')
  const [more, setMore] = useState(false)
  const [extra, setExtra] = useState('')
  const search = (site: string) => bw().openExternal(site + encodeURIComponent(v.item.title.replace(/\(illustrative\)/, '').trim()))
  const image = v.links.find((l) => l.link.image)?.link.image
  return (
    <section id={'deal-' + v.item.id} className={'deal-card' + (verdict ? ' kind-' + verdict.kind : '') + (picked ? ' picked' : '')}>
      <div className="deal-main">
        <div className="deal-head">
          {image ? <img className="deal-img" src={image} alt="" /> : <div className="deal-img ph"><Icon name="tag" size={22} /></div>}
          <div>
            <h2 className="deal-title">{v.item.title}</h2>
            <div className="deal-sub">
              {v.item.rating != null && <span className="deal-rating"><Icon name="star" size={12} /> {v.item.rating}{v.item.reviews ? ` (${v.item.reviews.toLocaleString()})` : ''} · </span>}
              {v.item.brand ? `${v.item.brand} · ` : ''}{v.links.length} {v.links.length === 1 ? 'store' : 'stores'} · since {day(v.item.createdAt)}
            </div>
            <GroupChip v={v} run={run} />
          </div>
        </div>
        <div className="deal-price-row">
          <div className="deal-price">{money(best?.current)}</div>
          {best?.listPrice != null && best.current != null && best.listPrice > best.current && <div className="deal-was">was {money(best.listPrice)} <span>(store's claim)</span></div>}
          {verdict && <VerdictPill kind={verdict.kind} />}
          {verdict?.kind === 'real-low' && <Mascot anim="celebrate" then={null} size={64} className="deal-mascot" />}
        </div>
        {best && <div className="meta-text">Best price at <b>{best.link.store}</b>{best.link.lastRead ? ` · checked ${ago(best.link.lastRead)}` : ''}</div>}
        {verdict && <p className="deal-reason">{verdict.reason}</p>}
        {verdict?.targetHit && <p className="deal-target-hit"><Icon name="bell" size={14} /> At or under your target of {money(v.item.target)}.</p>}
        <div className="deal-stats">
          <Stat label="Usual price" value={money(verdict?.typical)} />
          <Stat label="Prior 90-day low" value={money(verdict?.low90)} note={verdict?.low90At ? day(verdict.low90At) : undefined} />
          <Stat label="Lowest ever" value={money(v.lowestEver?.price)} note={v.lowestEver ? `${day(v.lowestEver.at)} · ${v.lowestEver.store}` : undefined} />
          <Stat label="90-day high" value={money(verdict?.high90)} />
        </div>
      </div>
      <div className="deal-chart-wrap">
        <div className="deal-chart-head"><span className="wx-h">Price history</span><span className="meta-text">{verdict?.historyDays ?? 0} days</span></div>
        <PriceChart v={v} />
        <div className="deal-chart-key">
          {v.links.map((l, i) => <span key={l.link.id}><i style={{ background: lineColor(i, l === best) }} />{l.link.store}</span>)}
          <span><i className="dash" />usual</span>
          <span><i className="was" />store's "was" price</span>
        </div>
      </div>

      {v.better.length > 0 && (
        <div className="deal-better">
          <div className="deal-better-head"><Icon name="spark" size={14} /> Maybe a better buy, from your other watched {v.item.group || 'items'}</div>
          {v.better.map((b) => (
            <button key={b.id} className="deal-better-row" onClick={() => document.getElementById('deal-' + b.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <b>{b.title}</b> <span className="deal-better-price">{money(b.price)}</span> <span className="meta-text">{b.reasons.join(' · ')}</span>
            </button>
          ))}
        </div>
      )}
      <Research v={v} ai={ai} />

      <div className="deal-stores">
        {v.links.map((l) => <StoreRow key={l.link.id} l={l} best={l === best} itemId={v.item.id} run={run} demo={!!v.item.illustrative} />)}
      </div>

      <div className="deal-actions">
        <label className="deal-target">Alert me at <span>$</span><input value={target} inputMode="decimal" onChange={(e) => setTarget(e.target.value)} onBlur={() => run(() => bw().updateDeal(v.item.id, { target: Number(target) || null }))} placeholder="any real low" /></label>
        <button className="btn btn-quiet btn-sm" onClick={() => setMore(!more)}><Icon name="plus" size={13} /> Add store</button>
        <button className="btn btn-quiet btn-sm" onClick={() => search('https://www.google.com/search?tbm=shop&q=')}><Icon name="search" size={13} /> Other stores</button>
        <button className={'btn btn-quiet btn-sm' + (picked ? ' on' : '')} onClick={onPick}><Icon name="compare" size={13} /> {picked ? 'Picked' : 'Compare'}</button>
        {v.item.group && groupSize > 1 && <button className="btn btn-quiet btn-sm" onClick={() => onCompareGroup(v.item.group!)}>Compare all {groupSize} {v.item.group}</button>}
        <span className="grow" />
        <button className="btn btn-quiet btn-sm" onClick={() => run(() => bw().deleteDeal(v.item.id))}><Icon name="trash" size={13} /> Stop</button>
      </div>
      {more && (
        <div className="deal-add small">
          <input autoFocus value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Link to the same item at another store" />
          <button className="btn btn-sm" disabled={!extra.trim()} onClick={() => run(async () => { await bw().addDealLink(v.item.id, extra.trim()); setExtra(''); setMore(false) })}>Add</button>
        </div>
      )}
    </section>
  )
}

function StoreRow({ l, best, itemId, run, demo }: { l: DealLinkView; best: boolean; itemId: string; run: (fn: () => Promise<unknown>) => Promise<void>; demo: boolean }) {
  // A store that refuses price checks opens straight on the box to type its price.
  const stuck = !!l.link.lastError
  const [typing, setTyping] = useState(stuck)
  const [p, setP] = useState('')
  useEffect(() => setTyping(stuck), [stuck])
  return (
    <div className={'deal-store' + (best ? ' best' : '')}>
      <span className="deal-store-name">{best && <span className="tag">best</span>} {l.link.store}</span>
      <span className="deal-store-price">{money(l.current)}</span>
      <span className="deal-store-was">{l.listPrice != null && l.current != null && l.listPrice > l.current ? <s>{money(l.listPrice)}</s> : ''}</span>
      <span><VerdictPill kind={l.verdict.kind} /></span>
      <span className="meta-text deal-store-note">{l.link.lastError ? <span className="deal-err-inline">{l.link.lastError}</span> : l.link.lastRead ? `${l.link.blocked ? 'typed in by you' : 'checked'} ${ago(l.link.lastRead)}` : ''}</span>
      <span className="deal-store-btns">
        {typing ? (
          <>
            <input className="deal-type" autoFocus={!stuck} value={p} onChange={(e) => setP(e.target.value)} placeholder="price" inputMode="decimal" />
            <button className="btn btn-sm" onClick={() => run(async () => { await bw().addManualPrice(itemId, l.link.id, Number(p), null); setTyping(false); setP('') })}>Save</button>
          </>
        ) : (
          <button className="icon-btn" title="Type today's price (for stores that block automated checks)" onClick={() => setTyping(true)}><Icon name="pencil" size={14} /></button>
        )}
        {!demo && <button className="icon-btn" title="Open the store page" onClick={() => bw().openExternal(l.link.url)}><Icon name="external" size={14} /></button>}
        <button className="icon-btn" title="Remove this store" onClick={() => run(() => bw().removeDealLink(itemId, l.link.id))}><Icon name="x" size={14} /></button>
      </span>
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="deal-stat"><div className="deal-stat-label">{label}</div><div className="deal-stat-value">{value}</div>{note && <div className="deal-stat-note">{note}</div>}</div>
}

const lineColor = (i: number, best: boolean) => (best ? 'var(--accent)' : ['var(--info)', 'var(--analysis)', 'var(--text-3)'][i % 3])

/** Step chart of every store's price, with the usual price and the store's "was" prices. */
function PriceChart({ v }: { v: DealView }) {
  const W = 560
  const H = 190
  const pad = { l: 44, r: 10, t: 10, b: 22 }
  const all = v.links.flatMap((l) => l.points)
  if (all.length < 2) return <div className="deal-chart-empty meta-text">The chart fills in as prices are checked.</div>
  const verdict = v.best?.verdict
  const t0 = Math.min(...all.map((p) => p.at))
  const t1 = Math.max(...all.map((p) => p.at))
  const vals = all.flatMap((p) => (p.listPrice ? [p.price, p.listPrice] : [p.price]))
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const span = hi - lo || hi * 0.1 || 1
  lo = Math.max(0, lo - span * 0.12)
  hi = hi + span * 0.08
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r)
  const y = (p: number) => pad.t + (1 - (p - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const step = (pts: { at: number; price: number }[]) => pts.map((p, i) => (i ? `H${x(p.at).toFixed(1)}V${y(p.price).toFixed(1)}` : `M${x(p.at).toFixed(1)},${y(p.price).toFixed(1)}`)).join('') + `H${x(t1).toFixed(1)}`
  const ticks = [lo + (hi - lo) * 0.15, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.85]
  const ordered = [...v.links].sort((a, b) => Number(a === v.best) - Number(b === v.best))
  return (
    <svg className="deal-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end">${Math.round(t)}</text>
        </g>
      ))}
      <text x={pad.l} y={H - 4}>{day(t0)}</text>
      <text x={W - pad.r} y={H - 4} textAnchor="end">today</text>
      {verdict?.typical != null && <line x1={pad.l} x2={W - pad.r} y1={y(verdict.typical)} y2={y(verdict.typical)} className="typical" />}
      {ordered.map((l) => (
        <g key={l.link.id}>
          {l.points.filter((p) => p.listPrice).map((p, i) => <line key={i} x1={x(p.at) - 2} x2={x(p.at) + 2} y1={y(p.listPrice!)} y2={y(p.listPrice!)} className="was" />)}
          <path d={step(l.points)} fill="none" stroke={lineColor(v.links.indexOf(l), l === v.best)} strokeWidth={l === v.best ? 2.2 : 1.4} opacity={l === v.best ? 1 : 0.75} />
        </g>
      ))}
      {v.best?.current != null && <circle cx={x(t1)} cy={y(v.best.current)} r={4} className="now" />}
    </svg>
  )
}

function GroupChip({ v, run }: { v: DealView; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [edit, setEdit] = useState(false)
  const [g, setG] = useState(v.item.group ?? '')
  if (edit)
    return <input className="deal-group-input" autoFocus value={g} placeholder="Type, e.g. TVs" onChange={(e) => setG(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} onBlur={() => (setEdit(false), run(() => bw().updateDeal(v.item.id, { group: g })))} />
  return <button className="deal-group" title="Items with the same type are compared with each other" onClick={() => setEdit(true)}>{v.item.group || 'Set type to compare'} <Icon name="pencil" size={11} /></button>
}

/** Reviews already in your news, and optional local-AI ideas for alternatives. */
function Research({ v, ai }: { v: DealView; ai: boolean }) {
  const [reviews, setReviews] = useState<(SearchHit & { sourceName: string })[] | null>(null)
  const [ideas, setIdeas] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const name = v.item.title.replace(/\(illustrative\)/, '').trim()
  const askAi = async () => {
    setBusy(true)
    setErr(null)
    try { setIdeas(await bw().dealIdeas(v.item.id)) } catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  return (
    <div className="deal-research">
      <div className="deal-research-btns">
        <span className="wx-h">Look for better</span>
        <button className="btn btn-quiet btn-sm" onClick={() => bw().dealReviews(v.item.id).then(setReviews)}><Icon name="book" size={13} /> Reviews in your news</button>
        <button className="btn btn-quiet btn-sm" onClick={() => bw().openExternal('https://www.google.com/search?q=' + encodeURIComponent(`best ${v.item.group || name} ${new Date().getFullYear()} review`))}><Icon name="search" size={13} /> Best-of lists</button>
        <button className="btn btn-quiet btn-sm" onClick={() => bw().openExternal('https://www.google.com/search?q=' + encodeURIComponent(`${name} vs`))}><Icon name="compare" size={13} /> "{name.length > 28 ? name.slice(0, 28) + '…' : name} vs"</button>
        {ai && <button className="btn btn-quiet btn-sm" disabled={busy} onClick={askAi}><Icon name="spark" size={13} className={busy ? 'spin' : ''} /> Ask local AI</button>}
      </div>
      {err && <p className="deal-err"><Icon name="alert" size={13} /> {err}</p>}
      {reviews && (reviews.length ? (
        <ul className="deal-reviews">{reviews.map((r) => <li key={r.id}><button className="link-btn" onClick={() => bw().openExternal(r.url)}>{r.title}</button> <span className="meta-text">{r.sourceName} · {ago(r.publishedAt)}</span></li>)}</ul>
      ) : <p className="meta-text">No reviews of this kind of item in your news yet. Try "Best-of lists".</p>)}
      {ideas && (
        <div className="deal-ideas">
          <div className="meta-text"><span className="tag">AI idea · unverified</span> From your local model. Check each one before buying; add any you like by pasting its link above.</div>
          <ul>{ideas.map((x) => <li key={x}><button className="link-btn" onClick={() => bw().openExternal('https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(x.split(' - ')[0]))}>{x}</button></li>)}</ul>
        </div>
      )}
    </div>
  )
}

/** Side-by-side table for 2-4 watched items. The best value in each row is marked. */
function CompareTable({ items }: { items: DealView[] }) {
  const specKeys: string[] = []
  for (const v of items) for (const k of Object.keys(v.item.specs ?? {})) if (!specKeys.some((x) => x.toLowerCase() === k.toLowerCase())) specKeys.push(k)
  const spec = (v: DealView, k: string) => Object.entries(v.item.specs ?? {}).find(([x]) => x.toLowerCase() === k.toLowerCase())?.[1] ?? '—'
  const prices = items.map((v) => v.best?.current ?? Infinity)
  const ratings = items.map((v) => ((v.item.reviews ?? 0) >= 20 ? v.item.rating ?? -1 : -1))
  const minP = Math.min(...prices)
  const maxR = Math.max(...ratings)
  const below = items.map((v) => v.best?.verdict.belowTypical ?? -Infinity)
  const maxBelow = Math.max(...below)
  return (
    <section className="deal-compare">
      <table>
        <thead><tr><th />{items.map((v) => <th key={v.item.id}>{v.item.title}</th>)}</tr></thead>
        <tbody>
          <tr><td>Best price now</td>{items.map((v, i) => <td key={v.item.id} className={prices[i] === minP && minP < Infinity ? 'win' : ''}><b>{money(v.best?.current)}</b> <span className="meta-text">{v.best?.link.store}</span></td>)}</tr>
          <tr><td>Verdict</td>{items.map((v) => <td key={v.item.id}>{v.best ? <VerdictPill kind={v.best.verdict.kind} /> : '—'}</td>)}</tr>
          <tr><td>Below its usual</td>{items.map((v, i) => <td key={v.item.id} className={below[i] === maxBelow && maxBelow > 0 ? 'win' : ''}>{v.best?.verdict.belowTypical != null ? `${v.best.verdict.belowTypical}%` : '—'}</td>)}</tr>
          <tr><td>Usual price</td>{items.map((v) => <td key={v.item.id}>{money(v.best?.verdict.typical)}</td>)}</tr>
          <tr><td>Lowest ever</td>{items.map((v) => <td key={v.item.id}>{money(v.lowestEver?.price)}</td>)}</tr>
          <tr><td>Rating</td>{items.map((v, i) => <td key={v.item.id} className={ratings[i] === maxR && maxR > 0 ? 'win' : ''}>{v.item.rating != null ? <>{v.item.rating} <span className="meta-text">({(v.item.reviews ?? 0).toLocaleString()} reviews)</span></> : '—'}</td>)}</tr>
          <tr><td>Brand</td>{items.map((v) => <td key={v.item.id}>{v.item.brand ?? '—'}</td>)}</tr>
          {specKeys.map((k) => {
            const vals = items.map((v) => spec(v, k))
            const differs = new Set(vals).size > 1
            return <tr key={k} className={differs ? 'differs' : ''}><td>{k}</td>{vals.map((x, i) => <td key={i}>{x}</td>)}</tr>
          })}
        </tbody>
      </table>
      <p className="meta-text">Green marks the best in each row. Rows where the items differ are highlighted. Ratings with fewer than 20 reviews are not counted.</p>
    </section>
  )
}
