import { useEffect, useState } from 'react'
import { bw, type Interest } from '../api'

export function Interests() {
  const [rows, setRows] = useState<(Interest & { learned: boolean })[]>([])
  const [term, setTerm] = useState('')
  const [weight, setWeight] = useState(1)
  const load = () => void bw().interests().then(setRows)
  useEffect(load, [])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!term.trim()) return
    await bw().setInterest(term, weight)
    setTerm('')
    load()
  }
  const mine = rows.filter((r) => !r.learned)
  const learned = rows.filter((r) => r.learned)

  return (
    <div className="page">
      <header className="masthead">
        <h1 className="page-title">Interests</h1>
      </header>
      <p className="muted lead-text">Stories matching these move up (or down, for “less”). ▲/▼ on stories also teaches it.</p>
      <form className="row" onSubmit={add}>
        <input className="grow" placeholder="Topic, place, team, company… e.g. Indianapolis Colts" value={term} onChange={(e) => setTerm(e.target.value)} />
        <select value={weight} onChange={(e) => setWeight(Number(e.target.value))}>
          <option value={2}>Much more</option>
          <option value={1}>More</option>
          <option value={-0.5}>Less</option>
          <option value={-1}>Hide-ish</option>
        </select>
        <button className="btn btn-accent">Add</button>
      </form>
      <div className="section-label">Yours</div>
      <div className="chips">
        {mine.length === 0 && <span className="muted">None yet.</span>}
        {mine.map((r) => (
          <span key={r.term} className={'chip' + (r.weight < 0 ? ' neg' : '')}>
            {r.term} <span className="muted small">{r.weight > 0 ? '+' : ''}{r.weight}</span>
            <button className="x" onClick={() => bw().removeInterest(r.term).then(load)}>×</button>
          </span>
        ))}
      </div>
      <div className="section-label">Learned from your votes</div>
      <div className="chips">
        {learned.length === 0 && <span className="muted">Nothing learned yet.</span>}
        {learned.map((r) => (
          <span key={r.term} className={'chip' + (r.weight < 0 ? ' neg' : '')}>
            {r.term} <span className="muted small">{r.weight > 0 ? '+' : ''}{r.weight.toFixed(2)}</span>
            <button className="x" onClick={() => bw().removeInterest(r.term).then(load)}>×</button>
          </span>
        ))}
      </div>
    </div>
  )
}
