import { ago, type WeatherAlert, type WeatherData } from '../api'
import { Icon } from './Icon'

const SEV: Record<WeatherAlert['severity'], 'bad' | 'warn' | 'info'> = { Extreme: 'bad', Severe: 'bad', Moderate: 'warn', Minor: 'info', Unknown: 'info' }

export function WeatherPill({ w, onClick }: { w: WeatherData | null; onClick: () => void }) {
  if (!w || (!w.forecast && !w.alerts.length)) return null
  const now = w.forecast?.periods[0]
  const top = w.alerts[0]
  return (
    <button className={'weather-pill' + (top ? ' sev-' + SEV[top.severity] : '')} onClick={onClick} title={top ? top.headline : now ? `${now.name}: ${now.short}` : w.place}>
      <Icon name={top ? 'alert' : 'sun'} size={14} />
      {now && <b>{now.temperature}°</b>}
      <span>{top ? top.event : now?.short}</span>
    </button>
  )
}

export function WeatherAlerts({ w, compact = false }: { w: WeatherData | null; compact?: boolean }) {
  if (!w || !w.alerts.length) return null
  return (
    <div className="wx-alerts">
      {w.alerts.slice(0, compact ? 1 : 3).map((a) => (
        <div key={a.id} className={'wx-alert sev-' + SEV[a.severity]}>
          <Icon name="alert" size={15} />
          <div>
            <div className="wx-event">{a.event}{w.illustrative && <span className="tag">illustrative</span>}</div>
            <div className="wx-headline">{a.headline}</div>
            {!compact && a.instruction && <div className="meta-text">{a.instruction.split('\n')[0]}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Intel panel section: alerts plus the next few forecast periods (National Weather Service). */
export function WeatherSection({ w, onOpen }: { w: WeatherData | null; onOpen?: () => void }) {
  if (!w) return null
  return (
    <section className={'intel-sec' + (onOpen ? ' clickable' : '')} onClick={onOpen} title={onOpen ? 'Open the full forecast' : undefined}>
      <div className="intel-label"><Icon name="sun" size={13} /> Weather · {w.place}</div>
      {w.error && !w.forecast ? (
        <p className="intel-empty">{w.error}</p>
      ) : (
        <>
          <WeatherAlerts w={w} compact />
          <div className="wx-periods">
            {w.forecast?.periods.slice(0, 3).map((p) => (
              <div key={p.name} className="wx-period" title={p.detail}>
                <span className="wx-name">{p.name}</span>
                <b>{p.temperature}°{p.unit}</b>
                <span className="meta-text">{p.short}</span>
              </div>
            ))}
          </div>
          <p className="intel-foot meta-text">{w.illustrative ? 'Illustrative demo weather. ' : ''}National Weather Service · {ago(w.updated)}{onOpen && <> · <a>Full forecast</a></>}</p>
        </>
      )}
    </section>
  )
}
