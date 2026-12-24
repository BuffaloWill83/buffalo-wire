import { useEffect, useRef, useState } from 'react'
import { bw } from '../api'
import { run, type Running } from './engine'
import { sceneById, withDefaults } from './index'
import { DEFAULT_WALLPAPER, type WallpaperPrefs } from './types'
import './wallpapers.css'

/** Sent by Settings on every slider move, so the change shows at once. */
export const announce = (w: WallpaperPrefs) => window.dispatchEvent(new CustomEvent('bw-wallpaper', { detail: w }))
/** Hides the app so only the wallpaper shows. Any click or key brings it back. */
export const viewWallpaper = () => (document.documentElement.dataset.wallView = 'on')

/** The animated wallpaper behind the whole window. Draws nothing when none is chosen. */
export function WallpaperLayer({ reading }: { reading: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const running = useRef<Running | null>(null)
  const [w, setW] = useState<WallpaperPrefs>(DEFAULT_WALLPAPER)
  const def = sceneById(w.scene)
  const opts = def && withDefaults(def, w.options[def.id])

  useEffect(() => {
    void bw().settings().then((s) => setW({ ...DEFAULT_WALLPAPER, ...s.wallpaper }))
    const on = (e: Event) => setW((e as CustomEvent<WallpaperPrefs>).detail)
    window.addEventListener('bw-wallpaper', on)
    return () => window.removeEventListener('bw-wallpaper', on)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (!def || !opts || !host.current) return
    const r = run(host.current, def, opts, w.fps)
    running.current = r
    root.dataset.wall = 'on'
    return () => {
      r.stop()
      running.current = null
      delete root.dataset.wall
      delete root.dataset.wallView
    }
  }, [w.scene]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (opts) running.current?.set(opts)
    running.current?.setFps(w.fps)
    document.documentElement.style.setProperty('--wall-see', String(w.see / 100))
  }, [w]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sync = () => running.current?.hold(w.pauseAway && !document.hasFocus())
    sync()
    window.addEventListener('focus', sync)
    window.addEventListener('blur', sync)
    return () => {
      window.removeEventListener('focus', sync)
      window.removeEventListener('blur', sync)
    }
  }, [w.pauseAway, w.scene])

  useEffect(() => {
    const root = document.documentElement
    const back = (e: Event) => {
      if (root.dataset.wallView !== 'on') return
      e.preventDefault()
      e.stopPropagation()
      delete root.dataset.wallView
    }
    window.addEventListener('keydown', back, true)
    window.addEventListener('click', back, true)
    return () => {
      window.removeEventListener('keydown', back, true)
      window.removeEventListener('click', back, true)
    }
  }, [])

  return (
    <div className={'wall-full' + (reading ? ' reading' : '')} hidden={!def} ref={host}>
      <div className="wall-hint">Click or press any key to go back</div>
    </div>
  )
}
