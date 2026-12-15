import { useEffect, useState } from 'react'
import { ago, bw, errMsg, type ForecastPeriod, type HourlyPeriod, type WeatherData } from '../api'
import { Empty } from '../components/Bits'
import { Icon } from '../components/Icon'

const hourLabel = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric' })
const timeLabel = (t: number) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/** Full forecast from the National Weather Service: alerts, next 24 hours and the week. */
export function Weather({ initial, embedded }: { initial: WeatherData | null; embedded?: boolean }) {
  const [w, setW] = useState<WeatherData | null>(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null)
  useEffect(() => {
    void bw().weather().then(setW, (e) => setErr(errMsg(e)))
    void bw().settings().then((s) => setCoords({ lat: s.weather.lat, lon: s.weather.lon }))
    return bw().on('weather', (x) => setW(x as WeatherData | null))
  }, [])
  const reload = async () => {
    setBusy(true)
    try { setW(await bw().weather(true)) } catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  if (!w) return <div className="page"><Empty icon="alert" title="Weather is off or unavailable">{err ?? 'Turn weather on in Settings → Weather.'}</Empty></div>
  const periods = w.forecast?.periods ?? []
  const now = periods[0]
  const days = pairDays(periods)
  return (
    <div className={embedded ? 'weather-page embedded' : 'page weather-page'}>
      <header className="masthead">
        <div className="eyebrow">Weather{w.illustrative && <span className="tag">illustrative</span>}</div>
        <div className="row spread">
          <h1 className="page-title">{w.place}</h1>
          <button className="btn" disabled={busy} onClick={reload}><Icon name="refresh" size={14} className={busy ? 'spin' : ''} /> Update</button>
        </div>
        <p className="masthead-sub">From the National Weather Service · updated {ago(w.updated)}{w.error ? ` · ${w.error}` : ''}</p>
      </header>

      {w.alerts.map((a) => (
        <section key={a.id} className={'wx-full-alert sev-' + a.severity.toLowerCase()}>
          <div className="wx-full-head"><Icon name="alert" size={16} /> <b>{a.event}</b> <span className="meta-text">{a.severity} · {a.urgency}{a.ends ? ` · until ${timeLabel(a.ends)}` : ''}</span></div>
          <p className="wx-full-headline">{a.headline}</p>
          {a.description && <p className="wx-full-text">{a.description}</p>}
          {a.instruction && <p className="wx-full-text"><b>What to do:</b> {a.instruction}</p>}
          <p className="meta-text">{a.areas}{a.sender ? ` · ${a.sender}` : ''}</p>
        </section>
      ))}

      {now && (
        <section className="wx-now">
          <WxIcon icon={now.icon} size={84} short={now.short} />
          <div className="wx-now-temp">{now.temperature}°<span>{now.unit}</span></div>
          <div className="wx-now-body">
            <div className="wx-now-name">{now.name} · {now.short}</div>
            {now.detail && <p className="wx-now-detail">{now.detail}</p>}
            <div className="meta-text">Wind {now.wind || 'calm'}{now.precip != null ? ` · ${now.precip}% chance of precipitation` : ''}</div>
          </div>
        </section>
      )}

      {w.forecast?.hourly && w.forecast.hourly.length > 0 && (
        <section>
          <h2 className="wx-h">Next 24 hours</h2>
          <Hourly hours={w.forecast.hourly} />
        </section>
      )}

      {days.length > 0 && (
        <section>
          <h2 className="wx-h">The week</h2>
          <div className="wx-week">
            {days.map(([d, n]) => (
              <div key={(d ?? n)!.name} className="wx-day" title={(d ?? n)!.detail}>
                <span className="wx-day-name">{(d ?? n)!.name.replace(/ Night$/, '')}</span>
                <WxIcon icon={(d ?? n)!.icon} size={36} short={(d ?? n)!.short} />
                <span className="wx-day-short">{(d ?? n)!.short}</span>
                <span className="wx-day-precip">{maxPrecip(d, n)}</span>
                <span className="wx-day-temps"><b>{d ? `${d.temperature}°` : '–'}</b> <span className="meta-text">{n ? `${n.temperature}°` : ''}</span></span>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="meta-text wx-foot">
        Forecasts cover US locations. Change the place in Settings → Weather.
        {coords && <> <a onClick={() => bw().openExternal(`https://forecast.weather.gov/MapClick.php?lat=${coords.lat}&lon=${coords.lon}`)}>Open on weather.gov</a></>}
      </p>
    </div>
  )
}

function Hourly({ hours }: { hours: HourlyPeriod[] }) {
  const temps = hours.map((h) => h.temperature)
  const lo = Math.min(...temps)
  const hi = Math.max(...temps)
  return (
    <div className="wx-hours">
      {hours.map((h) => (
        <div key={h.start} className="wx-hour" title={`${h.short} · wind ${h.wind}`}>
          <span className="wx-hour-t">{hourLabel(h.start)}</span>
          <span className="wx-hour-bar"><i style={{ height: `${20 + ((h.temperature - lo) / Math.max(1, hi - lo)) * 60}%` }} /></span>
          <b>{h.temperature}°</b>
          <span className="wx-hour-p">{h.precip != null && h.precip > 0 ? `${h.precip}%` : ''}</span>
        </div>
      ))}
    </div>
  )
}

function WxIcon({ icon, size, short = '' }: { icon?: string; size: number; short?: string }) {
  const [bad, setBad] = useState(false)
  const name = /snow|sleet|flurr|ice/i.test(short) ? 'snow' : /rain|shower|storm|drizzle/i.test(short) ? 'rain' : /sun|clear/i.test(short) ? 'sun' : 'cloud'
  if (!icon || bad) return <span className="wx-icon-fallback" style={{ width: size, height: size }}><Icon name={name} size={Math.round(size * 0.5)} /></span>
  return <img className="wx-icon" src={icon.replace('size=medium', 'size=large')} width={size} height={size} alt="" referrerPolicy="no-referrer" onError={() => setBad(true)} />
}

/** Group NWS day/night periods into [day, night] pairs. */
function pairDays(periods: ForecastPeriod[]): [ForecastPeriod | null, ForecastPeriod | null][] {
  const out: [ForecastPeriod | null, ForecastPeriod | null][] = []
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i]
    if (p.isDaytime) {
      const next = periods[i + 1]
      out.push([p, next && !next.isDaytime ? next : null])
      if (next && !next.isDaytime) i++
    } else out.push([null, p])
  }
  return out.slice(0, 7)
}

function maxPrecip(d: ForecastPeriod | null, n: ForecastPeriod | null): string {
  const v = Math.max(d?.precip ?? 0, n?.precip ?? 0)
  return v > 0 ? `${v}%` : ''
}
