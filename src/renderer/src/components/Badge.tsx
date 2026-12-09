import type { FactStatus, StoryBadge } from 'truehorn'
import { Icon } from './Icon'

const LABEL: Record<StoryBadge | FactStatus, string> = {
  corroborated: 'Corroborated',
  'single-source': 'Single source',
  conflicting: 'Conflicting'
}
const ICON: Record<StoryBadge | FactStatus, string> = {
  corroborated: 'check',
  'single-source': 'dot',
  conflicting: 'alert'
}
const TIP: Record<StoryBadge | FactStatus, string> = {
  corroborated: 'Reported by two or more independent outlets',
  'single-source': 'Only one independent outlet so far',
  conflicting: 'Outlets report different numbers for the same thing'
}

export function Badge({ kind, small }: { kind: StoryBadge | FactStatus; small?: boolean }) {
  return (
    <span className={`badge badge-${kind}${small ? ' badge-small' : ''}`} title={TIP[kind]}>
      <Icon name={ICON[kind]} size={small ? 12 : 14} /> {LABEL[kind]}
    </span>
  )
}
