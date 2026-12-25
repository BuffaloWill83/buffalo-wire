import type { Picture } from './stage'
import type { Opts, Scene, SceneDef } from './types'

export interface Running {
  set(o: Opts): void
  setFps(fps: number): void
  /** Hold the current frame (window hidden, another program in front). */
  hold(on: boolean): void
  stop(): void
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Runs one scene inside `host`. Costs are kept down on purpose, since the graphics card is often busy:
 * capped frame rate, a canvas smaller than the window, nothing drawn while hidden, and a smaller
 * canvas again when frames can't keep up.
 */
export function run(host: HTMLElement, def: SceneDef, first: Opts, fpsLimit = 30): Running {
  let opts = first
  let fps = fpsLimit
  let canvas!: HTMLCanvasElement
  let scene: Scene | null = null
  let quality = 1
  let raf = 0
  let last = 0
  let clock = 20 // start mid-scene, not from an empty one
  let held = false
  let slow = 0
  let seen = 0
  let stopped = false
  let retry: ReturnType<typeof setTimeout> | undefined

  const bright = () => (canvas.style.filter = `brightness(${(0.3 + (Number(opts.brightness ?? 70) / 100) * 1).toFixed(2)})`)

  const size = () => {
    const w = host.clientWidth || 1
    const h = host.clientHeight || 1
    const k = Math.min(def.scale, 1600 / Math.max(w, h)) * quality
    return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]
  }
  const fit = () => {
    const [w, h] = size()
    if (!scene || (canvas.width === w && canvas.height === h && seen)) return
    scene.resize(w, h)
    if (held || reduced()) scene.frame(clock, 0)
  }

  const build = () => {
    canvas = document.createElement('canvas')
    canvas.className = 'wall-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    // The graphics card can drop a page's 3D work when another program needs the memory. Start again after.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      if (stopped) return
      clearTimeout(retry)
      retry = setTimeout(() => {
        if (stopped) return
        const old = canvas
        scene = null
        build()
        old.remove()
      }, 4000)
    })
    // A picture arrived late: show it even while holding still
    canvas.addEventListener('wall-redraw', () => (held || reduced()) && scene?.frame(clock, 0))
    host.append(canvas)
    seen = 0
    const mine = canvas
    const start = (pics: Record<string, Picture>) => {
      // Stopped, or rebuilt, while the pictures were loading
      if (stopped || canvas !== mine) return
      try {
        scene = def.create(canvas, opts, pics)
        fit()
        bright()
        // Settle the scene so it never opens empty
        const from = performance.now()
        for (let i = 0; i < 40 && performance.now() - from < 400; i++) scene.frame((clock += 1 / 20), 1 / 20)
        seen = 1
        canvas.classList.add('ready')
      } catch (e) {
        console.warn('Wallpaper could not start:', e)
        scene = null
      }
    }
    if (def.load) def.load(opts).then(start, (e) => console.warn('Wallpaper pictures could not load:', e))
    else start({})
  }

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const gap = now - last
    if (gap < 1000 / fps - 3) return
    last = now
    if (!scene) return
    if (++seen > 60) {
      slow += gap > (1000 / fps) * 1.7 ? 1 : -0.5
      if (slow < 0) slow = 0
      if (slow > 45 && quality > 0.5) {
        quality *= 0.75
        slow = 0
        fit()
      }
    }
    // A long gap (a busy computer, waking up) counts as one short step, so things never jump
    const dt = Math.min(0.1, gap / 1000)
    scene.frame((clock += dt), dt)
  }
  const sync = () => {
    cancelAnimationFrame(raf)
    if (stopped || held || document.hidden || reduced()) return
    last = performance.now()
    raf = requestAnimationFrame(loop)
  }

  build()
  const ro = new ResizeObserver(fit)
  ro.observe(host)
  document.addEventListener('visibilitychange', sync)
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  mq.addEventListener('change', sync)
  const onMove = (e: MouseEvent) => scene?.pointer?.((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  window.addEventListener('mousemove', onMove, { passive: true })
  sync()

  return {
    set(o) {
      opts = o
      scene?.set(o)
      bright()
      if (held || reduced()) scene?.frame(clock, 0)
    },
    setFps: (f) => void (fps = f),
    hold(on) {
      if (on === held) return
      held = on
      sync()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      clearTimeout(retry)
      ro.disconnect()
      document.removeEventListener('visibilitychange', sync)
      mq.removeEventListener('change', sync)
      window.removeEventListener('mousemove', onMove)
      scene?.dispose?.()
      canvas.remove()
    }
  }
}
