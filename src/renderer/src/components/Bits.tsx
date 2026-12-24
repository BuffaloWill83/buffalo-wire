import { Mascot } from './Mascot'
import { useEffect, useState } from 'react'
import { ago, bw, hueFor, type OutletKind, type StoryCard } from '../api'
import type { Story } from 'truehorn'
import { Badge, StoryBadge } from './Badge'
import { Icon } from './Icon'

const GENERIC = new Set(['the', 'news', 'world', 'online', 'times', 'daily', 'us', 'canada', '&', 'and', 'of', 'front', 'page'])

/** "AP News" -> AP, "BBC World" -> BBC, "New York Times" -> NY, "Ars Technica" -> AT */
export function initialsFor(name: string): string {
  const words = name.replace(/\(.*?\)|:.*/g, '').split(/[\s-]+/).filter(Boolean)
  const acronym = words.find((w) => /^[A-Z0-9]{2,4}$/.test(w))
  if (acronym) return acronym.slice(0, 3)
  const core = words.filter((w) => !GENERIC.has(w.toLowerCase()))
  const use = core.length ? core : words
  if (use.length === 1) return use[0].slice(0, 2).toUpperCase()
  return use.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

// Outlet favicons come straight from each outlet's own site (no third-party icon service).
let siteMap: Promise<Map<string, string>> | null = null
const SECOND_LEVEL = /^(co|com|org|net|gov|ac)\.[a-z]{2}$/
export function siteFor(feedUrl: string): string | null {
  try {
    const host = new URL(feedUrl).hostname
    const parts = host.split('.')
    const keep = SECOND_LEVEL.test(parts.slice(-2).join('.')) ? 3 : 2
    return parts.slice(-keep).join('.')
  } catch {
    return null
  }
}
function useFavicon(name: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!siteMap) siteMap = bw().sources().then((rows) => new Map(rows.flatMap((r) => { const s = siteFor(r.feedUrl); return s && !/demo\.test$/.test(s) ? [[r.name, s] as [string, string]] : [] }))).catch(() => new Map())
    let live = true
    void siteMap.then((m) => live && setUrl(m.has(name) ? `https://www.${m.get(name)!.replace(/^www\./, '')}/favicon.ico` : null))
    return () => void (live = false)
  }, [name])
  return url
}

export function SourceAvatar({ name, size = 22, official }: { name: string; size?: number; official?: boolean }) {
  const initials = initialsFor(name)
  const h = hueFor(name)
  const icon = useFavicon(name)
  const [broken, setBroken] = useState(false)
  if (icon && !broken)
    return (
      <span className={'avatar has-icon' + (official ? ' avatar-official' : '')} title={name + (official ? ' (official source)' : '')} style={{ width: size, height: size }}>
        <img src={icon} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      </span>
    )
  return (
    <span
      className={'avatar' + (official ? ' avatar-official' : '')}
      title={name + (official ? ' (official source)' : '')}
      style={{ width: size, height: size, fontSize: size * (initials.length > 2 ? 0.32 : 0.4), ['--h' as string]: h }}
    >
      {initials}
    </span>
  )
}

export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  const uniq = [...new Set(names)]
  return (
    <span className="avatar-stack">
      {uniq.slice(0, max).map((n) => <SourceAvatar key={n} name={n} size={20} />)}
      {uniq.length > max && <span className="avatar avatar-more">+{uniq.length - max}</span>}
    </span>
  )
}

/**
 * Story photograph. Falls back to a typeset plate (category + monogram) when the outlet
 * provided no image or it fails to load, so layouts never show broken images.
 */
export function StoryImage({ story, ratio = '16 / 9', className, transitionName, optional }: { story: Pick<Story, 'imageUrl' | 'title'> & { category?: string; id?: string }; ratio?: string; className?: string; transitionName?: string; /** Render nothing (instead of a placeholder) when there is no photo. */ optional?: boolean }) {
  const [failed, setFailed] = useState(false)
  const show = story.imageUrl && !failed
  if (!show && optional) return null
  return (
    <div className={'story-image ' + (className ?? '')} data-story-img={story.id} style={{ aspectRatio: ratio, ...(transitionName ? { viewTransitionName: transitionName } : {}) }}>
      {show ? (
        <img src={story.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <div className="plate">
          <span className="plate-kicker">{story.category ?? 'News'}</span>
          <span className="plate-mark">{plateWord(story.title, story.category)}</span>
        </div>
      )}
    </div>
  )
}

/** A proper noun from the headline (not its first word), else the category: "Riverton", "Godot". */
function plateWord(title: string, category?: string): string {
  const words = title.split(/\s+/).slice(1).map((w) => w.replace(/[^A-Za-z0-9.+-]/g, ''))
  const skip = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Today|After|Before|With|From|Says|Over)$/
  const proper = words.filter((w) => /^[A-Z][a-zA-Z0-9.+-]{2,}$/.test(w) && !skip.test(w)).sort((a, b) => b.length - a.length)[0]
  return (proper ?? category ?? 'News').slice(0, 14)
}

export function LiveTag({ s }: { s: Pick<StoryCard, 'live' | 'developing' | 'breaking'> }) {
  if (s.breaking) return <span className="live-tag breaking"><i /> Breaking</span>
  if (s.live) return <span className="live-tag"><i /> Live</span>
  if (s.developing) return <span className="live-tag developing"><i /> Developing</span>
  return null
}

export function Kicker({ children }: { children: React.ReactNode }) {
  return <span className="kicker">{children}</span>
}

export function StoryMeta({ s, compact }: { s: StoryCard; compact?: boolean }) {
  return (
    <div className="story-meta">
      <StoryBadge s={s} />
      <CoverageBar s={s} />
      {!compact && s.officialSources > 0 && <span className="meta-text">{s.officialSources} official</span>}
      <span className="meta-text">{ago(s.lastUpdated)}</span>
      <AiTag s={s} />
      <FeedbackButtons s={s} />
    </div>
  )
}

/** Only shown when it says something: the analysis is ready, or in line for the graphics card. */
export function AiTag({ s }: { s: Pick<StoryCard, 'ai'> }) {
  if (!s.ai) return null
  return s.ai === 'ready' ? (
    <span className="ai-tag" title="The local AI has analyzed this story"><Icon name="spark" size={11} /> Analysis ready</span>
  ) : (
    <span className="ai-tag waiting" title="Will be written once nothing else is using the graphics card"><Icon name="clock" size={11} /> Analysis waiting</span>
  )
}

/** One tap: more or less like this. The card dims (see styles) and stays put, so a slip can be undone. */
export function FeedbackButtons({ s }: { s: Pick<StoryCard, 'id' | 'feedback'> }) {
  const [v, setV] = useState(s.feedback)
  useEffect(() => setV(s.feedback), [s.id, s.feedback])
  const vote = (e: React.MouseEvent, next: number) => {
    e.stopPropagation()
    const was = v
    setV(next)
    bw().feedback(s.id, next).catch(() => setV(was))
  }
  if (v < 0)
    return <span className="fb fb-gone" onClick={(e) => e.stopPropagation()}>You'll see less like this <button className="link-btn" onClick={(e) => vote(e, 0)}>Undo</button></span>
  return (
    <span className="fb">
      <button className={'fb-btn' + (v > 0 ? ' on' : '')} title={v > 0 ? 'You asked for more like this. Tap to undo.' : 'More like this'} aria-label="More like this" aria-pressed={v > 0} onClick={(e) => vote(e, v > 0 ? 0 : 1)}><Icon name="more" size={14} /></button>
      <button className="fb-btn" title="Less like this" aria-label="Less like this" onClick={(e) => vote(e, -1)}><Icon name="less" size={14} /></button>
    </span>
  )
}

const KIND_ORDER: OutletKind[] = ['Local', 'National', 'Wire service', 'Official', 'International', 'Specialist', 'Community']

/** A thin bar showing which kinds of outlets cover a story, with the outlet count. */
export function CoverageBar({ s, wide }: { s: Pick<StoryCard, 'coverage' | 'sourceIds'>; wide?: boolean }) {
  const cov = s.coverage ?? {}
  const total = Object.values(cov).reduce((a, b) => a + (b ?? 0), 0) || s.sourceIds.length
  const parts = KIND_ORDER.filter((k) => cov[k])
  const tip = parts.map((k) => `${cov[k]} ${k.toLowerCase()}`).join(' · ')
  return (
    <span className={'coverage' + (wide ? ' wide' : '')} title={`Coverage: ${tip || total + ' outlets'}`}>
      <span className="coverage-bar">
        {parts.map((k) => <i key={k} className={'cv-' + k.split(' ')[0].toLowerCase()} style={{ flexGrow: cov[k] }} />)}
      </span>
      <span className="coverage-n">{total} {total === 1 ? 'outlet' : 'outlets'}</span>
    </span>
  )
}

export function CoverageLegend({ s }: { s: Pick<StoryCard, 'coverage'> }) {
  const cov = s.coverage ?? {}
  return (
    <span className="coverage-legend">
      {KIND_ORDER.filter((k) => cov[k]).map((k) => <span key={k}><i className={'cv-' + k.split(' ')[0].toLowerCase()} /> {cov[k]} {k}</span>)}
    </span>
  )
}

export function SectionHead({ title, icon, action, note }: { title: string; icon?: string; action?: React.ReactNode; note?: string }) {
  return (
    <div className="section-head">
      <h2 className="section-title">
        {icon && <Icon name={icon} size={16} />} {title}
      </h2>
      {note && <span className="meta-text">{note}</span>}
      <span className="grow" />
      {action}
    </div>
  )
}

export function Empty({ icon = 'dot', title, children }: { icon?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon === 'alert' || icon === 'offline' ? <div className="empty-icon"><Icon name={icon} size={22} /></div> : <Mascot anim="shrug" then={null} size={84} className="empty-mascot" />}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Skeleton({ lines = 3, hero }: { lines?: number; hero?: boolean }) {
  return (
    <div className={'skeleton' + (hero ? ' hero' : '')}>
      {hero && <div className="sk sk-img" />}
      <div>
        <div className="sk sk-chip" />
        <div className={'sk sk-title' + (hero ? ' big' : '')} />
        {Array.from({ length: lines }, (_, i) => <div key={i} className="sk sk-line" style={{ width: `${92 - i * 14}%` }} />)}
      </div>
    </div>
  )
}

/** "Why am I seeing this?" One line of plain reasons, with the full list on hover. */
export function WhyLine({ s, max = 2 }: { s: Pick<StoryCard, 'reasons'>; max?: number }) {
  if (!s.reasons?.length) return null
  return (
    <div className="why-line" title={'Why you see this:\n' + s.reasons.join('\n')}>
      <Icon name="why" size={12} /> {s.reasons.slice(0, max).join(' · ')}
    </div>
  )
}
