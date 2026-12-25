import { useEffect, useRef, useState } from 'react'

/**
 * Drag to reorder a vertical list. Give the list `ref`, each row `data-sort={id}` and
 * `onPointerDown={(e) => start(e, id)}`, and draw the rows in the order of `list`.
 */
export function useSort<T extends string>(ids: T[], onDrop: (order: T[]) => void) {
  const ref = useRef<HTMLElement | null>(null)
  const [drag, setDrag] = useState<{ id: T; order: T[] } | null>(null)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const start = (e: React.PointerEvent, id: T) => {
    if (e.button !== 0 || (e.target as Element).closest('[data-no-drag]')) return
    const y0 = e.clientY
    let order: T[] | null = null
    const move = (ev: PointerEvent) => {
      // A few pixels of slack, so a click stays a click.
      if (!order && Math.abs(ev.clientY - y0) < 6) return
      const rows = [...(ref.current?.querySelectorAll<HTMLElement>('[data-sort]') ?? [])]
      const others = rows.filter((r) => r.dataset.sort !== id)
      const above = others.filter((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < ev.clientY })
      const next = others.map((r) => r.dataset.sort as T)
      next.splice(above.length, 0, id)
      // Entries that aren't on screen keep their neighbor above.
      const full: T[] = [...next]
      ids.forEach((x, i) => !full.includes(x) && full.splice(i === 0 ? 0 : full.indexOf(ids[i - 1]) + 1, 0, x))
      order = full
      setDrag({ id, order })
      const box = ref.current?.closest<HTMLElement>('.drawer')
      if (box) {
        const b = box.getBoundingClientRect()
        if (ev.clientY > b.bottom - 40) box.scrollTop += 10
        else if (ev.clientY < b.top + 40) box.scrollTop -= 10
      }
    }
    const end = (save: boolean) => {
      stop.current?.()
      if (!order) return
      // The click that follows a drag must not open the page.
      const eat = (ev: MouseEvent) => (ev.stopPropagation(), ev.preventDefault())
      window.addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0)
      if (save && order.join() !== ids.join()) onDrop(order)
      setDrag(null)
    }
    const up = () => end(true)
    const cancel = () => end(false)
    const key = (ev: KeyboardEvent) => ev.key === 'Escape' && order && (ev.stopPropagation(), end(false))
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
    stop.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
      stop.current = null
    }
  }
  return { ref, list: drag?.order ?? ids, dragging: drag?.id ?? null, start }
}
