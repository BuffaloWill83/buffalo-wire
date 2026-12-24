import { useEffect, useRef, useState } from 'react'

// Original glyph set: digits, hex, and a few wire/terminal marks. No film assets.
const GLYPHS = '0123456789ABCDEF<>/\\=+*:;.#$%&|~^?!{}[]'.split('')

/** Frame interval per speed setting (ms between steps). */
const SPEED_MS: Record<string, number> = { slow: 100, normal: 55, fast: 30 }

/** Rain colors offered in Settings. Green is the default. */
export const RAIN_COLORS: [string, string][] = [
  ['#3ddc84', 'Green'], ['#5fd3f0', 'Cyan'], ['#e9a53c', 'Amber'], ['#e8eef0', 'White'], ['#f05a5a', 'Red'], ['#b48ee0', 'Violet']
]

function mixWhite(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t))
  return `rgb(${c.join(',')})`
}

/** Live check for the Code Rain palette, so the effect appears and disappears with the theme. An animated wallpaper replaces it. */
export function useCodeRainActive(): boolean {
  const read = () => document.documentElement.dataset.palette === 'coderain' && document.documentElement.dataset.wall !== 'on'
  const [on, setOn] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setOn(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette', 'data-wall'] })
    return () => mo.disconnect()
  }, [])
  return on
}

/**
 * Faint falling-characters background. Fills its parent (which must be positioned),
 * runs at ~18 fps, pauses when the window is hidden, and draws one still frame
 * under reduced motion.
 */
export function CodeRain({ strength = 'faint' }: { strength?: 'faint' | 'splash' }) {
  // Brightness is set in CSS from the Rain intensity setting (html[data-rain]).
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const size = 16
    let cols: number[] = []
    let w = 0
    let h = 0
    const root = document.documentElement
    // Color and speed come from settings (html[data-rain-color], html[data-rain-speed]) and update live.
    let color = '#3ddc84'
    let head = '#e4ffee'
    let interval = 55
    const readPrefs = () => {
      color = /^#[0-9a-f]{6}$/i.test(root.dataset.rainColor ?? '') ? root.dataset.rainColor! : '#3ddc84'
      head = mixWhite(color, 0.78)
      interval = SPEED_MS[root.dataset.rainSpeed ?? 'normal'] ?? 55
    }
    readPrefs()
    const prefs = new MutationObserver(readPrefs)
    prefs.observe(root, { attributes: true, attributeFilter: ['data-rain-color', 'data-rain-speed'] })
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#000'
    const fit = () => {
      const r = canvas.parentElement!.getBoundingClientRect()
      w = Math.max(1, Math.floor(r.width))
      h = Math.max(1, Math.floor(r.height))
      canvas.width = w
      canvas.height = h
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      const n = Math.ceil(w / size)
      cols = Array.from({ length: n }, () => Math.floor(Math.random() * -h / size))
      ctx.font = `${size - 2}px 'Cascadia Code', Consolas, monospace`
    }
    const frame = () => {
      ctx.globalAlpha = 0.09 // long, slowly fading trails
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      ctx.globalAlpha = 1
      for (let i = 0; i < cols.length; i++) {
        const y = cols[i] * size
        if (y > 0) {
          // Repaint the old head in the theme green, then draw a bright new head.
          ctx.fillStyle = bg
          ctx.fillRect(i * size, y - size * 2 + 3, size, size)
          ctx.fillStyle = color
          ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], i * size, y - size)
          ctx.fillStyle = head
          ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], i * size, y)
        }
        cols[i] = y > h && Math.random() > 0.97 ? 0 : cols[i] + 1
      }
    }
    fit()
    if (reduce) {
      // A still, scattered field: same look, no movement.
      for (let k = 0; k < 60; k++) frame()
      return () => prefs.disconnect()
    }
    let last = 0
    let raf = 0
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden || t - last < interval) return
      last = t
      frame()
    }
    raf = requestAnimationFrame(loop)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas.parentElement!)
    return () => (cancelAnimationFrame(raf), ro.disconnect(), prefs.disconnect())
  }, [strength])
  return <canvas ref={ref} className={'code-rain ' + strength} aria-hidden />
}
