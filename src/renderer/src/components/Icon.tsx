// Small inline icon set (stroke icons, 20px grid) so the app needs no icon font.
const PATHS: Record<string, string> = {
  today: 'M4 5h12M4 10h12M4 15h8',
  search: 'M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5 17 17',
  interests: 'M10 16.5s-6-3.6-6-8A3.5 3.5 0 0 1 10 6a3.5 3.5 0 0 1 6 2.5c0 4.4-6 8-6 8z',
  sources: 'M4 16a2 2 0 1 0 0-.01M4 10a6 6 0 0 1 6 6M4 4a12 12 0 0 1 12 12',
  settings: 'M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4',
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.2h-3.2',
  back: 'M12 15 7 10l5-5',
  external: 'M8 4H4.5v11.5H16V12M11 4h5v5M16 4l-7 7',
  check: 'm5 10.5 3 3 7-7',
  alert: 'M10 3.5 17.5 16h-15L10 3.5zM10 8.5v3.5M10 14.2v.1',
  dot: 'M10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  up: 'm6 12 4-4 4 4',
  down: 'm6 8 4 4 4-4',
  spark: 'M10 3v3M10 14v3M3 10h3M14 10h3M5.5 5.5l2 2M12.5 12.5l2 2M5.5 14.5l2-2M12.5 7.5l2-2',
  book: 'M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5zM4 16.5A1.5 1.5 0 0 0 5.5 18H16',
  shield: 'M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z',
  plus: 'M10 4v12M4 10h12',
  x: 'm5 5 10 10M15 5 5 15',
  pencil: 'M13.5 3.5l3 3L7 16H4v-3z',
  trash: 'M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10'
}

export function Icon({ name, size = 18, className }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg className={'icon-svg ' + (className ?? '')} width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name] ?? PATHS.dot} />
    </svg>
  )
}

/** Buffalo Wire mark: a "W" drawn as a wire linking five relay nodes (outlets cross-checking). */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Buffalo Wire">
      <defs>
        <linearGradient id="bwg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6c35b" />
          <stop offset="0.5" stopColor="#f0a93b" />
          <stop offset="1" stopColor="#e0722f" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#bwg)" />
      <polyline points="12,20 22,44 32,26 42,44 52,20" fill="none" stroke="#1b1206" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="20" r="4.6" fill="#1b1206" />
      <circle cx="32" cy="26" r="4.6" fill="#1b1206" />
      <circle cx="52" cy="20" r="4.6" fill="#1b1206" />
      <circle cx="22" cy="44" r="3.4" fill="#fff4dc" />
      <circle cx="42" cy="44" r="3.4" fill="#fff4dc" />
    </svg>
  )
}
