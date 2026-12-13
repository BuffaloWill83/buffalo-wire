// Weather alerts and a short forecast from the US National Weather Service (api.weather.gov).
// Free, no key. NWS asks clients to send a User-Agent that identifies the app.

const UA = 'BuffaloWire/0.6 (personal news reader; Truehorn)'

export interface WeatherAlert {
  id: string
  event: string
  headline: string
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown'
  urgency: string
  areas: string
  effective: number
  ends: number | null
  description: string
  instruction: string | null
  sender: string
}

export interface ForecastPeriod {
  name: string
  temperature: number
  unit: string
  short: string
  detail: string
  wind: string
  isDaytime: boolean
  /** Chance of precipitation, percent, when NWS gives one. */
  precip?: number | null
  /** NWS condition icon URL (api.weather.gov). */
  icon?: string
  start?: number
}

export interface HourlyPeriod {
  start: number
  temperature: number
  short: string
  precip: number | null
  wind: string
  icon?: string
}

export interface Forecast {
  place: string
  /** Day and night periods, up to 7 days. */
  periods: ForecastPeriod[]
  /** Next 24 hours, when the hourly forecast is available. */
  hourly?: HourlyPeriod[]
}

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

async function getJson(url: string, fetchFn: typeof fetch): Promise<J> {
  const r = await fetchFn(url, { headers: { 'User-Agent': UA, Accept: 'application/geo+json' }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`Weather service unavailable (HTTP ${r.status})`)
  return (await r.json()) as J
}

const SEV = ['Extreme', 'Severe', 'Moderate', 'Minor']
const pt = (lat: number, lon: number) => `${lat.toFixed(4)},${lon.toFixed(4)}`

export function parseAlerts(json: unknown): WeatherAlert[] {
  const features = (json as J)?.features
  if (!Array.isArray(features)) throw new Error('Unexpected alerts format')
  return features
    .map((f: J): WeatherAlert => {
      const p: J = f.properties ?? {}
      const end = Date.parse(p.ends ?? p.expires ?? '')
      return {
        id: String(p.id ?? f.id),
        event: String(p.event ?? 'Weather alert'),
        headline: String(p.headline ?? p.event ?? ''),
        severity: SEV.includes(p.severity) ? p.severity : 'Unknown',
        urgency: String(p.urgency ?? ''),
        areas: String(p.areaDesc ?? ''),
        effective: Date.parse(p.effective ?? p.onset ?? '') || Date.now(),
        ends: Number.isFinite(end) ? end : null,
        description: String(p.description ?? ''),
        instruction: p.instruction ?? null,
        sender: String(p.senderName ?? 'National Weather Service')
      }
    })
    .sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity))
}

export async function fetchAlerts(lat: number, lon: number, fetchFn: typeof fetch = fetch): Promise<WeatherAlert[]> {
  return parseAlerts(await getJson(`https://api.weather.gov/alerts/active?point=${pt(lat, lon)}`, fetchFn))
}

export function parseForecast(points: unknown, forecast: unknown): Forecast {
  const loc = (points as J)?.properties?.relativeLocation?.properties
  const periods = (forecast as J)?.properties?.periods
  if (!Array.isArray(periods)) throw new Error('Unexpected forecast format')
  return {
    place: loc ? `${loc.city}, ${loc.state}` : '',
    periods: periods.slice(0, 14).map((p: J) => ({
      name: String(p.name ?? ''),
      temperature: Number(p.temperature),
      unit: String(p.temperatureUnit ?? 'F'),
      short: String(p.shortForecast ?? ''),
      detail: String(p.detailedForecast ?? ''),
      wind: [p.windSpeed, p.windDirection].filter(Boolean).join(' '),
      isDaytime: !!p.isDaytime,
      precip: precipOf(p),
      icon: typeof p.icon === 'string' ? p.icon : undefined,
      start: Date.parse(p.startTime ?? '') || undefined
    }))
  }
}

const precipOf = (p: J): number | null => {
  const v = p?.probabilityOfPrecipitation?.value
  return typeof v === 'number' ? v : null
}

export function parseHourly(json: unknown, hours = 24): HourlyPeriod[] {
  const periods = (json as J)?.properties?.periods
  if (!Array.isArray(periods)) throw new Error('Unexpected hourly format')
  return periods.slice(0, hours).map((p: J) => ({
    start: Date.parse(p.startTime ?? '') || 0,
    temperature: Number(p.temperature),
    short: String(p.shortForecast ?? ''),
    precip: precipOf(p),
    wind: [p.windSpeed, p.windDirection].filter(Boolean).join(' '),
    icon: typeof p.icon === 'string' ? p.icon : undefined
  }))
}

export async function fetchForecast(lat: number, lon: number, fetchFn: typeof fetch = fetch): Promise<Forecast> {
  const points = await getJson(`https://api.weather.gov/points/${pt(lat, lon)}`, fetchFn)
  const url = points?.properties?.forecast
  if (!url) throw new Error('No forecast for this location (NWS covers the US only)')
  const hourlyUrl = points?.properties?.forecastHourly
  const [daily, hourly] = await Promise.all([
    getJson(url, fetchFn),
    hourlyUrl ? getJson(hourlyUrl, fetchFn).then((j) => parseHourly(j)).catch(() => undefined) : Promise.resolve(undefined)
  ])
  return { ...parseForecast(points, daily), hourly }
}
