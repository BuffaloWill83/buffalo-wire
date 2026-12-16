import { useEffect, useState } from 'react'
import { bw } from '../api'

// Real sports artwork only: league logos from ESPN's feeds (Wikipedia for WWE, boxing and
// Power Slap), people's photos from ESPN or Wikipedia, team logos from ESPN, channel logos
// from Wikipedia. Nothing drawn or made up; a person with no photo anywhere shows initials.

type Logos = Record<string, { logo: string | null; dark: string | null }>
let logosP: Promise<Logos> | null = null
const darkTheme = () => !/^(light|paper)$/.test(document.documentElement.dataset.theme ?? '')

export function useSportLogos(): Logos {
  const [l, setL] = useState<Logos>({})
  useEffect(() => {
    logosP ??= bw().sportLogos().catch(() => ((logosP = null), {}))
    void logosP.then(setL)
  }, [])
  return l
}

/** A sport's real league logo, or nothing while it loads or if none exists. */
export function SportMark({ id, logos, size = 16 }: { id: string; logos: Logos; size?: number }) {
  const l = logos[id]
  const src = l ? (darkTheme() ? l.dark ?? l.logo : l.logo ?? l.dark) : null
  return <Img src={src} size={size} className="sport-logo" />
}

function Img({ src, size, className }: { src: string | null | undefined; size: number; className: string }) {
  const [bad, setBad] = useState<string | null>(null)
  if (!src || bad === src) return null
  return <img className={className} src={src} width={size} height={size} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />
}

// Lookups go through the app (which caches them on disk); this keeps one request per name per session.
const asked = new Map<string, Promise<string | null>>()
function lookup(kind: 'person' | 'team' | 'channel', name: string, sport = ''): Promise<string | null> {
  const k = `${kind}|${sport}|${name.toLowerCase()}`
  let p = asked.get(k)
  if (!p) asked.set(k, (p = bw().art(kind, name, sport).catch(() => null)))
  return p
}
function useArt(kind: 'person' | 'team' | 'channel', name: string, sport: string | undefined, skip: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (skip || !name) return
    let live = true
    void lookup(kind, name, sport).then((u) => live && setUrl(u))
    return () => void (live = false)
  }, [kind, name, sport, skip])
  return url
}

/**
 * A player's, driver's, fighter's or wrestler's real photo: the feed's ESPN headshot first,
 * then Wikipedia. Initials only when neither has one.
 */
export function Face({ name, src, sport, size = 34, on }: { name: string; src?: string | null; sport?: string; size?: number; on?: boolean }) {
  const [espnFailed, setEspnFailed] = useState(false)
  const [wikiFailed, setWikiFailed] = useState(false)
  const wiki = useArt('person', name, sport, !!src && !espnFailed)
  const url = src && !espnFailed ? src : !wikiFailed ? wiki : null
  const initials = name.replace(/[^\p{L} .'-]/gu, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
  return (
    <span className={'face' + (on ? ' on' : '')} style={{ width: size, height: size, fontSize: size * 0.36 }} title={name}>
      {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => (url === src ? setEspnFailed(true) : setWikiFailed(true))} /> : initials}
    </span>
  )
}

/** A team's real logo from ESPN, found by name ("Colts", "Indianapolis Colts", "IND"). */
export function TeamMark({ name, sport, size = 20 }: { name: string; sport: string; size?: number }) {
  const url = useArt('team', name, sport, false)
  return <Img src={url} size={size} className="team-logo" />
}

/** TV channels and streamers, each with its real logo when Wikipedia has one. */
export function TvList({ names }: { names: string[] | null | undefined }) {
  const list = (names ?? []).filter(Boolean)
  if (!list.length) return null
  return (
    <span className="tv-list">
      <span className="tv-label">TV</span>
      {list.map((n) => <TvBadge key={n} name={n} />)}
    </span>
  )
}

function TvBadge({ name }: { name: string }) {
  const url = useArt('channel', name, '', false)
  return (
    <span className="tv-badge" title={name}>
      <Img src={url} size={18} className="tv-logo" />
      {name}
    </span>
  )
}
