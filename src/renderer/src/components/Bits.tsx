import { hueFor } from '../api'

const GENERIC = new Set(['the', 'news', 'world', 'online', 'times', 'daily', 'us', 'canada', '&', 'and', 'of'])

/** "AP News" -> AP, "BBC World" -> BBC, "New York Times" -> NY, "Ars Technica" -> AT */
export function initialsFor(name: string): string {
  const words = name.replace(/\(.*?\)/g, '').split(/[\s-]+/).filter(Boolean)
  const acronym = words.find((w) => /^[A-Z0-9]{2,4}$/.test(w))
  if (acronym) return acronym.slice(0, 3)
  const core = words.filter((w) => !GENERIC.has(w.toLowerCase()))
  const use = core.length ? core : words
  if (use.length === 1) return use[0].slice(0, 2).toUpperCase()
  return use.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

/** Colored initials for an outlet. */
export function SourceAvatar({ name, size = 22, official }: { name: string; size?: number; official?: boolean }) {
  const initials = initialsFor(name)
  const h = hueFor(name)
  return (
    <span
      className={'avatar' + (official ? ' avatar-official' : '')}
      title={name + (official ? ' (official source)' : '')}
      style={{ width: size, height: size, fontSize: size * (initials.length > 2 ? 0.32 : 0.4), background: `hsl(${h} 45% 22%)`, color: `hsl(${h} 70% 78%)` }}
    >
      {initials}
    </span>
  )
}

export function AvatarStack({ names, max = 5, official = [] }: { names: string[]; max?: number; official?: string[] }) {
  const uniq = [...new Set(names)]
  return (
    <span className="avatar-stack">
      {uniq.slice(0, max).map((n) => (
        <SourceAvatar key={n} name={n} official={official.includes(n)} />
      ))}
      {uniq.length > max && <span className="avatar avatar-more">+{uniq.length - max}</span>}
    </span>
  )
}

/** Five-segment meter showing how many independent outlets agree. */
export function Meter({ value, max = 5, tone }: { value: number; max?: number; tone: 'ok' | 'warn' | 'bad' }) {
  return (
    <span className={`meter meter-${tone}`} title={`${value} independent outlet${value === 1 ? '' : 's'}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  )
}

export function Skeleton({ lines = 3, hero }: { lines?: number; hero?: boolean }) {
  return (
    <div className={'card skeleton' + (hero ? ' hero' : '')}>
      <div className="sk sk-chip" />
      <div className={'sk sk-title' + (hero ? ' big' : '')} />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="sk sk-line" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  )
}
