import { useEffect, useRef, useState } from 'react'
import { bw, type BrandAsset, type BrandInfo } from '../api'
import appIcon from '../assets/app-icon.png'
import splashBg from '../assets/splash-bg.jpg'
import { CodeRain, useCodeRainActive } from './CodeRain'
import { Mascot } from './Mascot'
export { appIcon }

/** The Buffalo Studios mascot, used wherever no brand file is dropped in. */
export function Logo({ size = 28, anim }: { size?: number; anim?: 'glint' | 'wave' }) {
  return <Mascot size={size} anim={anim ?? 'idle'} />
}
export { splashBg }

let cached: Promise<BrandInfo> | null = null
export const brandInfo = (fresh = false): Promise<BrandInfo> => {
  if (!cached || fresh) cached = bw().brand().catch(() => ({ splash: null, logo: null, folder: '' }))
  return cached
}

function LottieMark({ url, size, loop }: { url: string; size: number; loop: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let anim: { destroy(): void } | null = null
    let dead = false
    void (async () => {
      try {
        const [{ default: lottie }, data] = await Promise.all([import('lottie-web/build/player/lottie_light'), fetch(url).then((r) => r.json())])
        if (dead || !el.current) return
        anim = lottie.loadAnimation({ container: el.current, renderer: 'svg', loop, autoplay: true, animationData: data })
      } catch {
        if (!dead) setFailed(true)
      }
    })()
    return () => {
      dead = true
      anim?.destroy()
    }
  }, [url, loop])
  if (failed) return <Logo size={size} />
  return <div ref={el} className="brand-lottie" style={{ width: size, height: size }} />
}

/** Renders a brand asset (video, image or Lottie), falling back to the built-in logo. */
export function AssetMark({ asset, size, loop = true, onEnd, anim }: { asset: BrandAsset | null; size: number; loop?: boolean; onEnd?: () => void; anim?: 'glint' | 'wave' }) {
  const [broken, setBroken] = useState(false)
  if (!asset || broken) return <Logo size={size} anim={anim} />
  if (asset.kind === 'video')
    return <video className="brand-media" src={asset.url} width={size} height={size} autoPlay muted playsInline loop={loop} onEnded={onEnd} onError={() => setBroken(true)} />
  if (asset.kind === 'lottie') return <LottieMark url={asset.url} size={size} loop={loop} />
  return <img className="brand-media" src={asset.url} width={size} height={size} alt="Buffalo Studios" onError={() => setBroken(true)} />
}

/** The Buffalo Studios logo slot (title bar, About). */
export function BrandMark({ size = 28, wave }: { size?: number; slot?: 'logo' | 'splash'; wave?: boolean }) {
  // The mascot is the brand everywhere now (brand-folder files are no longer used).
  return <AssetMark asset={null} size={size} anim={wave ? 'wave' : undefined} />
}

/** Startup screen: plays the animated logo once (max 4 s), or a short draw-on of the built-in mark. */
export function Splash({ onDone, onLeave }: { onDone: () => void; onLeave?: () => void }) {
  const [info, setInfo] = useState<BrandInfo | null>(null)
  const [leaving, setLeaving] = useState(false)
  const rain = useCodeRainActive()
  // The app redraws many times while the first refresh runs. The timer must not start over each time.
  const calls = useRef({ onDone, onLeave })
  calls.current = { onDone, onLeave }
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    void brandInfo().then(setInfo)
    if (localStorage.getItem('bwHoldSplash')) return // dev aid for screenshots
    let done = false
    const finish = () => {
      if (done) return
      done = true
      setLeaving(true)
      calls.current.onLeave?.()
      setTimeout(() => calls.current.onDone(), reduce ? 0 : 650)
    }
    const t = setTimeout(finish, reduce ? 300 : 2600)
    const max = setTimeout(finish, 4000)
    return () => (clearTimeout(t), clearTimeout(max))
  }, [])
  return (
    <div className={'splash' + (leaving ? ' leaving' : '')} aria-hidden style={{ backgroundImage: `url(${splashBg})` }}>
      {rain && <div className="splash-rain"><CodeRain strength="splash" /></div>}
      <div className="splash-mark">
        <span className="splash-icon"><Logo size={190} anim="glint" /></span>
      </div>
      <div className="splash-word">Buffalo Wire</div>
      <div className="splash-tag">Beyond the Headlines</div>
      <div className="splash-by">Buffalo Studios</div>
    </div>
  )
}
