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
  const cur = w.forecast?.current ?? null
  const radar = w.forecast?.radarStation ?? null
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

      {(now || cur) && (
        <section className="wx-now">
          <WxIcon icon={cur?.icon ?? now?.icon} size={84} short={cur?.text || now?.short} />
          <div className="wx-now-temp">{cur?.tempF ?? now?.temperature}°<span>F</span></div>
          <div className="wx-now-body">
            <div className="wx-now-name">{cur ? <>Right now · {cur.text || now?.short}</> : <>{now!.name} · {now!.short}</>}</div>
            {cur?.feelsF != null && cur.feelsF !== cur.tempF && <div className="wx-feels">Feels like {cur.feelsF}°</div>}
            {now?.detail && <p className="wx-now-detail"><b>{now.name}:</b> {now.detail}</p>}
            <div className="meta-text">{cur ? `Observed ${ago(cur.at)} at ${cur.station}` : `Wind ${now?.wind || 'calm'}`}</div>
          </div>
        </section>
      )}

      <section className="wx-stats">
        {cur?.windMph != null && <Stat label="Wind" value={`${cur.windDir ?? ''} ${cur.windMph} mph`} note={cur.gustMph ? `gusts ${cur.gustMph} mph` : undefined} />}
        {cur?.humidity != null && <Stat label="Humidity" value={`${cur.humidity}%`} />}
        {cur?.dewpointF != null && <Stat label="Dew point" value={`${cur.dewpointF}°`} />}
        {cur?.pressureInHg != null && <Stat label="Pressure" value={`${cur.pressureInHg.toFixed(2)} in`} />}
        {cur?.visibilityMi != null && <Stat label="Visibility" value={`${cur.visibilityMi} mi`} />}
        {now?.precip != null && <Stat label={`Precip ${now.name.toLowerCase()}`} value={`${now.precip}%`} />}
        {w.sun?.sunrise != null && <Stat label="Sunrise" value={clock(w.sun.sunrise)} icon="sun" />}
        {w.sun?.sunset != null && <Stat label="Sunset" value={clock(w.sun.sunset)} icon="moon" note={w.sun.sunrise != null ? `${daylight(w.sun.sunrise, w.sun.sunset)} of daylight` : undefined} />}
      </section>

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

      {radar && (
        <section>
          <h2 className="wx-h">Radar</h2>
          <RadarLoop station={radar} />
        </section>
      )}

      {periods.length > 0 && (
        <section>
          <h2 className="wx-h">Day by day</h2>
          <ul className="wx-detail-list">
            {periods.map((p) => (
              <li key={p.name + (p.start ?? '')} className={p.isDaytime ? '' : 'night'}>
                <WxIcon icon={p.icon} size={40} short={p.short} />
                <div className="wx-dl-name">{p.name}<span>{p.isDaytime ? 'High' : 'Low'} {p.temperature}°{p.precip ? ` · ${p.precip}% precip` : ''}</span></div>
                <p>{p.detail || p.short}{p.wind ? ` Wind ${p.wind}.` : ''}</p>
              </li>
            ))}
          </ul>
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
        <div key={h.start} className="wx-hour" title={`${h.short} · wind ${h.wind}${h.humidity != null ? ` · humidity ${h.humidity}%` : ""}`}>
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

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const daylight = (a: number, b: number) => { const m = Math.round((b - a) / 60000); return `${Math.floor(m / 60)}h ${m % 60}m` }

function Stat({ label, value, note, icon }: { label: string; value: string; note?: string; icon?: string }) {
  return (
    <div className="wx-stat">
      <span className="wx-stat-l">{icon && <Icon name={icon} size={12} />} {label}</span>
      <b>{value}</b>
      {note && <span className="meta-text">{note}</span>}
    </div>
  )
}

/** The NWS radar loop for the nearest radar site (public domain, radar.weather.gov). */
function RadarLoop({ station }: { station: string }) {
  const [bad, setBad] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 5 * 60_000); return () => clearInterval(t) }, [])
  const src = `https://radar.weather.gov/ridge/standard/${station}_loop.gif?t=${n}`
  return (
    <div className="wx-radar">
      {bad ? (
        <div className="wx-radar-off"><Icon name="cloud" size={22} /> The radar image from radar.weather.gov didn't load. <a onClick={() => bw().openExternal(`https://radar.weather.gov/station/${station.toLowerCase()}/standard`)}>Open radar in the browser</a></div>
      ) : (
        <img src={src} alt={`Radar loop, ${station}`} referrerPolicy="no-referrer" onError={() => setBad(true)} />
      )}
      <span className="meta-text">NWS radar {station} · loop of the last hour · refreshes every 5 minutes</span>
    </div>
  )
}
