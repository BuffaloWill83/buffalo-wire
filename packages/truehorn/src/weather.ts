// Weather alerts and a short forecast from the US National Weather Service (api.weather.gov).
// Free, no key. NWS asks clients to send a User-Agent that identifies the app.

const UA = 'BuffaloWire/0.7 (personal news reader; Truehorn)'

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
  humidity?: number | null
  dewpointF?: number | null
  short: string
  precip: number | null
  wind: string
  icon?: string
}

/** Latest observation from the nearest NWS station. Values are converted to US units. */
export interface Conditions {
  station: string
  at: number
  text: string
  tempF: number | null
  feelsF: number | null
  dewpointF: number | null
  humidity: number | null
  windMph: number | null
  gustMph: number | null
  windDir: string | null
  pressureInHg: number | null
  visibilityMi: number | null
  icon?: string
}

export interface Forecast {
  place: string
  /** Current conditions from the nearest station, when available. */
  current?: Conditions | null
  /** NWS radar site for this point, e.g. KIND (used for the radar loop image). */
  radarStation?: string | null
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
    humidity: num(p?.relativeHumidity?.value),
    dewpointF: p?.dewpoint?.value != null ? round(cToF(p.dewpoint.value)) : null,
    wind: [p.windSpeed, p.windDirection].filter(Boolean).join(' '),
    icon: typeof p.icon === 'string' ? p.icon : undefined
  }))
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const round = (v: number | null, d = 0): number | null => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d)
const cToF = (c: number) => (c * 9) / 5 + 32
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export function parseObservation(json: unknown, stationName = ''): Conditions {
  const p = (json as J)?.properties
  if (!p || typeof p !== 'object') throw new Error('Unexpected observation format')
  const c = num(p.temperature?.value)
  const feels = num(p.windChill?.value) ?? num(p.heatIndex?.value)
  const kmh = (v: unknown) => { const x = num(v); return x == null ? null : round(x * 0.621371) }
  const dir = num(p.windDirection?.value)
  const pa = num(p.barometricPressure?.value)
  const vis = num(p.visibility?.value)
  return {
    station: stationName || String(p.stationName ?? p.station ?? ''),
    at: Date.parse(p.timestamp ?? '') || Date.now(),
    text: String(p.textDescription ?? ''),
    tempF: c == null ? null : round(cToF(c)),
    feelsF: feels == null ? null : round(cToF(feels)),
    dewpointF: num(p.dewpoint?.value) == null ? null : round(cToF(p.dewpoint.value)),
    humidity: round(num(p.relativeHumidity?.value)),
    windMph: kmh(p.windSpeed?.value),
    gustMph: kmh(p.windGust?.value),
    windDir: dir == null ? null : DIRS[Math.round(dir / 22.5) % 16],
    pressureInHg: pa == null ? null : round(pa / 3386.39, 2),
    visibilityMi: vis == null ? null : round(vis / 1609.34, 1),
    icon: typeof p.icon === 'string' ? p.icon : undefined
  }
}

async function fetchConditions(stationsUrl: string, fetchFn: typeof fetch): Promise<Conditions | null> {
  const st = await getJson(stationsUrl, fetchFn)
  const f = (st?.features ?? [])[0]
  const id = f?.properties?.stationIdentifier
  if (!id) return null
  const obs = await getJson(`https://api.weather.gov/stations/${id}/observations/latest`, fetchFn)
  return parseObservation(obs, f?.properties?.name ? `${f.properties.name} (${id})` : id)
}

/** Sunrise and sunset (NOAA's simplified solar equations), as epoch ms. Null in polar day or night. */
export function sunTimes(lat: number, lon: number, date = new Date()): { sunrise: number | null; sunset: number | null } {
  const rad = Math.PI / 180
  const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  const n = Math.floor((day0 - Date.UTC(2000, 0, 1, 12)) / 86400_000) + 1
  const jStar = n - lon / 360
  const M = (357.5291 + 0.98560028 * jStar) % 360
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad)
  const L = (M + C + 180 + 102.9372) % 360
  const jTransit = 2451545 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad)
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad))
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec))
  if (cosH < -1 || cosH > 1) return { sunrise: null, sunset: null }
  const H = Math.acos(cosH) / rad
  const toMs = (j: number) => (j - 2440587.5) * 86400_000
  return { sunrise: Math.round(toMs(jTransit - H / 360)), sunset: Math.round(toMs(jTransit + H / 360)) }
}

export async function fetchForecast(lat: number, lon: number, fetchFn: typeof fetch = fetch): Promise<Forecast> {
  const points = await getJson(`https://api.weather.gov/points/${pt(lat, lon)}`, fetchFn)
  const url = points?.properties?.forecast
  if (!url) throw new Error('No forecast for this location (NWS covers the US only)')
  const hourlyUrl = points?.properties?.forecastHourly
  const stationsUrl = points?.properties?.observationStations
  const [daily, hourly, current] = await Promise.all([
    getJson(url, fetchFn),
    hourlyUrl ? getJson(hourlyUrl, fetchFn).then((j) => parseHourly(j)).catch(() => undefined) : Promise.resolve(undefined),
    stationsUrl ? fetchConditions(stationsUrl, fetchFn).catch(() => null) : Promise.resolve(null)
  ])
  return { ...parseForecast(points, daily), hourly, current, radarStation: points?.properties?.radarStation ?? null }
}
