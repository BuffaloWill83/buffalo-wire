import { useEffect, useRef, useState } from 'react'

// Original glyph set: digits, hex, and a few wire/terminal marks. No film assets.
const GLYPHS = '0123456789ABCDEF<>/\\=+*:;.#$%&|~^?!{}[]'.split('')

/** Live check for the Code Rain palette, so the effect appears and disappears with the theme. */
export function useCodeRainActive(): boolean {
  const read = () => document.documentElement.dataset.palette === 'coderain'
  const [on, setOn] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setOn(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette'] })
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
    const color = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim() || '#3ddc84'
    const head = '#e4ffee'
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
      return
    }
    let last = 0
    let raf = 0
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden || t - last < 55) return
      last = t
      frame()
    }
    raf = requestAnimationFrame(loop)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas.parentElement!)
    return () => (cancelAnimationFrame(raf), ro.disconnect())
  }, [strength])
  return <canvas ref={ref} className={'code-rain ' + strength} aria-hidden />
}
