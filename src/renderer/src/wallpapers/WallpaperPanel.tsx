import { useEffect, useRef, useState } from 'react'
import { bw, type Settings } from '../api'
import { Icon } from '../components/Icon'
import { Row, Switch } from '../components/SetupBits'
import { run } from './engine'
import { SCENES, sceneById, withDefaults } from './index'
import { savePhoto } from './photo'
import codecity from './thumbs/codecity.webp'
import firework from './thumbs/fireworks.jpg'
import hearth from './thumbs/hearth.jpg'
import lights from './thumbs/lights.jpg'
import neon from './thumbs/neon.jpg'
import rain from './thumbs/rain.jpg'
import village from './thumbs/village.jpg'
import { DEFAULT_WALLPAPER, type Opts, type OptValue, type SceneDef, type WallpaperPrefs } from './types'
import { announce, viewWallpaper } from './WallpaperLayer'

const THUMB: Record<string, string> = { rain, neon, codecity, lights, village, hearth, fireworks: firework }

function Range({ value, label, onChange }: { value: number; label: string; onChange: (v: number) => void }) {
  return <input className="wall-range" type="range" min={0} max={100} value={value} aria-label={label} style={{ '--at': `${value}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
}

/** A picker card. The scene plays inside it while the mouse is over it. */
function Card({ def, on, opts, onPick }: { def: SceneDef; on: boolean; opts: Opts; onPick: () => void }) {
  const box = useRef<HTMLSpanElement>(null)
  const [hover, setHover] = useState(false)
  useEffect(() => {
    if (!hover || !box.current) return
    let r: ReturnType<typeof run> | null = null
    const t = setTimeout(() => box.current && (r = run(box.current, def, opts, 30)), 180)
    return () => (clearTimeout(t), r?.stop())
  }, [hover]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button className={'wall-card' + (on ? ' on' : '')} aria-pressed={on} onClick={onPick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <span className="wall-thumb" ref={box} style={{ backgroundImage: `url(${THUMB[def.id]})` }} />
      <span className="wall-name">{def.name}</span>
    </button>
  )
}

export function WallpaperPanel({ s, setS }: { s: Settings; setS: React.Dispatch<React.SetStateAction<Settings | null>> }) {
  const w: WallpaperPrefs = { ...DEFAULT_WALLPAPER, ...s.wallpaper }
  const def = sceneById(w.scene)
  const file = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState<string | null>(null)
  const pending = useRef<{ t: ReturnType<typeof setTimeout>; w: WallpaperPrefs } | null>(null)

  // Shown at once, saved a moment after the last move. Only the wallpaper is written, so half-typed
  // fields elsewhere on the page are left alone.
  const write = async (next: WallpaperPrefs) => {
    pending.current = null
    await bw().saveSettings({ ...(await bw().settings()), wallpaper: next })
  }
  const change = (patch: Partial<WallpaperPrefs>) => {
    const next = { ...w, ...patch }
    setS((x) => x && { ...x, wallpaper: next })
    announce(next)
    if (pending.current) clearTimeout(pending.current.t)
    pending.current = { w: next, t: setTimeout(() => void write(next), 350) }
  }
  useEffect(() => () => {
    if (pending.current) (clearTimeout(pending.current.t), void write(pending.current.w))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const opts = def ? withDefaults(def, w.options[def.id]) : {}
  const setOpt = (key: string, v: OptValue) => def && change({ options: { ...w.options, [def.id]: { ...w.options[def.id], [key]: v } } })
  const pickPhoto = async (f: File | undefined) => {
    if (!f) return
    try {
      setErr(null)
      await savePhoto(f)
      // A new value each time, so replacing one picture with another reloads it
      setOpt('picture', 'own-' + Date.now())
    } catch {
      setErr('That file could not be opened as a picture. Try a JPG, PNG or WebP.')
    }
  }
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <div className="panel" id="wallpapers">
      <div className="panel-title"><Icon name="image" size={16} /> Animated wallpaper</div>
      <p className="muted panel-intro">A moving scene behind the whole app. It works with every theme and takes the place of Code Rain while it is on. Point at one to see it move.</p>
      {still && def && <p className="muted panel-intro">Windows is set to show fewer animations, so wallpapers stay still. Turn on Animation effects in Windows Settings under Accessibility, Visual effects.</p>}

      <div className="wall-group">
        <div className="wall-grid">
          <button className={'wall-card' + (!def ? ' on' : '')} aria-pressed={!def} onClick={() => change({ scene: 'none' })}>
            <span className="wall-thumb none"><Icon name="block" size={20} /></span>
            <span className="wall-name">None</span>
          </button>
          {SCENES.filter((x) => x.group === 'everyday').map((x) => <Card key={x.id} def={x} on={def?.id === x.id} opts={withDefaults(x, w.options[x.id])} onPick={() => change({ scene: x.id })} />)}
        </div>
        <div className="setting-label wall-sub">Christmas and New Year</div>
        <div className="wall-grid">
          {SCENES.filter((x) => x.group === 'holiday').map((x) => <Card key={x.id} def={x} on={def?.id === x.id} opts={withDefaults(x, w.options[x.id])} onPick={() => change({ scene: x.id })} />)}
        </div>
      </div>

      {def && (
        <>
          <Row label="Show through the pages" hint="Lower is easier to read. Higher shows more of the wallpaper.">
            <Range label="Show through the pages" value={w.see} onChange={(see) => change({ see })} />
          </Row>
          <Row label="Brightness">
            <Range label="Brightness" value={Number(opts.brightness)} onChange={(v) => setOpt('brightness', v)} />
          </Row>
          {def.controls.map((c) => (
            <Row key={def.id + c.key} label={c.label} hint={c.kind === 'switch' ? c.hint : undefined}>
              {c.kind === 'range' ? (
                <Range label={c.label} value={Number(opts[c.key])} onChange={(v) => setOpt(c.key, v)} />
              ) : c.kind === 'switch' ? (
                <Switch checked={!!opts[c.key]} onChange={(v) => setOpt(c.key, v)} />
              ) : (
                <div className="segmented">
                  {c.choices.map(([v, name]) => (
                    <button key={v} className={String(opts[c.key]).split('-')[0] === v ? 'on' : ''} onClick={() => (v === 'own' ? file.current?.click() : setOpt(c.key, v))}>{name}</button>
                  ))}
                </div>
              )}
            </Row>
          ))}
          {err && <p className="meta-text">{err}</p>}
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => (void pickPhoto(e.target.files?.[0]), (e.target.value = ''))} />
          <Row label="Smoothness" hint="30 frames a second is easier on the graphics card.">
            <div className="segmented">
              {([30, 60] as const).map((f) => <button key={f} className={w.fps === f ? 'on' : ''} onClick={() => change({ fps: f })}>{f}</button>)}
            </div>
          </Row>
          <Row label="Pause when I'm in another program" hint="It always stops while the window is minimized or hidden.">
            <Switch checked={w.pauseAway} onChange={(pauseAway) => change({ pauseAway })} />
          </Row>
          <div className="wall-actions">
            <button className="btn btn-accent btn-sm" onClick={viewWallpaper}>View wallpaper only</button>
            <button className="btn btn-quiet btn-sm" onClick={() => change({ options: { ...w.options, [def.id]: {} } })}>Reset {def.name}</button>
          </div>
        </>
      )}
    </div>
  )
}
