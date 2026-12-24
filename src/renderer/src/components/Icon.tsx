// Consistent stroke icon set (20px grid, 1.6 stroke). No icon font needed.
const PATHS: Record<string, string> = {
  ask: 'M3.5 4h13v9.5H9l-3.5 3v-3h-2zM7 7.2h6M7 10h4',
  more: 'M7 9v7.5H4V9zM7 9l3-6c1.4 0 2 .9 2 2v2.5h4l-1 9H7',
  less: 'M7 11V3.5H4V11zM7 11l3 6c1.4 0 2-.9 2-2v-2.5h4l-1-9H7',
  home: 'M3.5 9 10 3.5 16.5 9v7.5h-4.5v-5h-4v5H3.5z',
  briefing: 'M5 3h10v14H5zM8 7h4M8 10h4M8 13h2',
  breaking: 'M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z',
  discover: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12.8 7.2l-1.6 4-4 1.6 1.6-4z',
  radar: 'M10 17.5a7.5 7.5 0 1 1 7.5-7.5M10 13.5a3.5 3.5 0 1 1 3.5-3.5M10 10l6-6',
  opportunities: 'M10 2.5a5 5 0 0 0-3 9v2.5h6V11.5a5 5 0 0 0-3-9zM8 17h4',
  rumor: 'M3.5 5.5h13v8h-7l-3.5 3v-3H3.5zM8.5 8.2a1.6 1.6 0 1 1 2.3 1.5c-.5.3-.8.6-.8 1.1M10 12.3v.1',
  live: 'M2.5 10h3l2-5 3 10 2-5h5',
  categories: 'M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z',
  saved: 'M5.5 3h9v14L10 13.5 5.5 17z',
  history: 'M10 17.5a7.5 7.5 0 1 0-7.5-7.5M2.5 6v4h4M10 6v4l3 2',
  truehorn: 'M3 14c3-1 5-4 6-8 .4 3 2.5 6.5 8 7.5-3 1.5-8 2-14 .5zM9 6V3',
  settings: 'M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4',
  search: 'M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5 17 17',
  bell: 'M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 1.5h-13zM8.5 17h3',
  user: 'M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 17.5c.8-3 3.4-5 6.5-5s5.7 2 6.5 5',
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.2h-3.2',
  back: 'M12 15 7 10l5-5',
  chevronRight: 'm8 5 5 5-5 5',
  chevronLeft: 'm12 5-5 5 5 5',
  panel: 'M3 4h14v12H3zM12.5 4v12',
  sidebar: 'M3 4h14v12H3zM7.5 4v12',
  external: 'M8 4H4.5v11.5H16V12M11 4h5v5M16 4l-7 7',
  check: 'm5 10.5 3 3 7-7',
  alert: 'M10 3.5 17.5 16h-15L10 3.5zM10 8.5v3.5M10 14.2v.1',
  dot: 'M10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  claim: 'M4 4h12v9H8l-4 3z',
  up: 'm6 12 4-4 4 4',
  down: 'm6 8 4 4 4-4',
  spark: 'M10 3v3M10 14v3M3 10h3M14 10h3M5.5 5.5l2 2M12.5 12.5l2 2M5.5 14.5l2-2M12.5 7.5l2-2',
  book: 'M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5zM4 16.5A1.5 1.5 0 0 0 5.5 18H16',
  clock: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4l2.5 2',
  pin: 'M10 17.5s-5-4.6-5-8.5a5 5 0 0 1 10 0c0 3.9-5 8.5-5 8.5zM10 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3',
  shield: 'M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z',
  plus: 'M10 4v12M4 10h12',
  x: 'm5 5 10 10M15 5 5 15',
  pencil: 'M13.5 3.5l3 3L7 16H4v-3z',
  trash: 'M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10',
  pause: 'M7 4.5v11M13 4.5v11',
  play: 'M6 4l10 6-10 6z',
  trend: 'M3 14l5-5 3 3 6-6M12 6h5v5',
  flag: 'M5 17.5V3M5 4h10l-2 3.5 2 3.5H5',
  globe: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM2.5 10h15M10 2.5c2 2 3 4.6 3 7.5s-1 5.5-3 7.5c-2-2-3-4.6-3-7.5s1-5.5 3-7.5z',
  tag: 'M3 3.5h6.5l7.5 7.5-6 6-7.5-7.5V3.5zM6.8 7.3h.01',
  cloud: 'M6 14.5h8.5a3 3 0 0 0 .3-6 4.5 4.5 0 0 0-8.6-1A3.5 3.5 0 0 0 6 14.5z',
  rain: 'M6 12.5h8.5a3 3 0 0 0 .3-6 4.5 4.5 0 0 0-8.6-1A3.5 3.5 0 0 0 6 12.5zM7.5 15l-1 2M11 15l-1 2M14.5 15l-1 2',
  snow: 'M6 12.5h8.5a3 3 0 0 0 .3-6 4.5 4.5 0 0 0-8.6-1A3.5 3.5 0 0 0 6 12.5zM7 15.5h.01M10 16.5h.01M13 15.5h.01M8.5 18h.01M11.5 18h.01',
  timeline: 'M6 3v14M6 5h8M6 10h6M6 15h9',
  compare: 'M3 5h6v10H3zM11 5h6v10h-6z',
  link: 'M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.8.8M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.8-.8',
  sun: 'M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1',
  moon: 'M16 12.5A6.5 6.5 0 0 1 7.5 4 6.5 6.5 0 1 0 16 12.5z',
  tech: 'M4 5h12v8H4zM2.5 15.5h15M8 13v2.5M12 13v2.5',
  sports: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM2.8 8c3 1 5.5 3.5 6.2 9.4M17.2 12c-3-1-5.5-3.5-6.2-9.4',
  gaming: 'M6 7h8a3.5 3.5 0 0 1 3.4 4.3l-.6 2.5a1.8 1.8 0 0 1-3 .8L12 13H8l-1.8 1.6a1.8 1.8 0 0 1-3-.8l-.6-2.5A3.5 3.5 0 0 1 6 7zM6.5 9v2.5M5.2 10.2h2.6M13 10h.1M14.5 11.3h.1',
  printer: 'M4 3.5h12v3H4zM6 6.5v4l2.5 2h3L14 10.5v-4M10 12.5v2M5 17h10',
  download: 'M10 3v10M6 9l4 4 4-4M4 16.5h12',
  star: 'M10 3l2.1 4.4 4.8.6-3.5 3.3.9 4.7L10 13.8 5.7 16l.9-4.7L3.1 8l4.8-.6z',
  image: 'M3 4.5h14v11H3zM3 13l4-4 3.5 3.5L13 10l4 4M13.2 7.6h.01',
  block: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM4.7 4.7l10.6 10.6',
  offline: 'M2.5 7.5a11 11 0 0 1 15 0M5 10.5a7 7 0 0 1 10 0M7.5 13.3a3.2 3.2 0 0 1 5 0M10 16.2v.1M3 3l14 14',
  calendar: 'M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3.5M13 3v3.5',
  why: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 9v5M10 6.2v.1'
}

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={'icon-svg ' + (className ?? '')} width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name] ?? PATHS.dot} />
    </svg>
  )
}

/** Buffalo Wire mark: a "W" drawn as a wire linking five relay nodes, in Buffalo bronze. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Buffalo Wire">
      <defs>
        <linearGradient id="bwg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9a53c" />
          <stop offset="0.55" stopColor="#c98b4e" />
          <stop offset="1" stopColor="#a8693a" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="12" fill="url(#bwg)" />
      <polyline points="12,20 22,44 32,26 42,44 52,20" fill="none" stroke="#17110a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="20" r="4.6" fill="#17110a" />
      <circle cx="32" cy="26" r="4.6" fill="#17110a" />
      <circle cx="52" cy="20" r="4.6" fill="#17110a" />
      <circle cx="22" cy="44" r="3.4" fill="#fbf1de" />
      <circle cx="42" cy="44" r="3.4" fill="#fbf1de" />
    </svg>
  )
}
