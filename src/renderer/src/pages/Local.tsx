import { useEffect, useState } from 'react'
import { bw, type Place, type Settings, type StoryCard, type WeatherData } from '../api'
import type { Go } from '../nav'
import { useLayout } from '../layout'
import { Empty } from '../components/Bits'
import { Icon } from '../components/Icon'
import { PlacesPanel } from '../components/Places'
import { Tile } from './Home'
import { Weather } from './Weather'

type LocalTab = 'news' | 'weather' | 'schools' | 'sports' | 'roads'

/** Keyword sorting for the local tabs. A story can land in more than one tab. */
const TOPIC: Record<Exclude<LocalTab, 'news' | 'weather'>, RegExp> = {
  schools: /\b(schools?|school board|school district|superintendent|vigo county school|vcsc|isu|indiana state|rose-hulman|ivy tech|saint mary-of-the-woods|students?|teachers?|classroom|campus|universit(y|ies)|college|graduat\w*|enrollment|kindergarten|high school|elementary|middle school)\b/i,
  sports: /\b(sycamores|engineers|fightin'? engineers|athletics|basketball|football|baseball|softball|soccer|volleyball|wrestling|track and field|cross country|golf|tennis|coach\w*|playoffs?|tournament|sectional|regional|semi-?state|season opener|scored?|wins?|loss|game|ihsaa|mvc|valley football)\b/i,
  roads: /\b(i-?70|i-?69|us ?41|u\.s\. 41|us ?40|u\.s\. 40|sr ?\d+|state road \d+|indot|crash(es)?|collision|closure|closed|lane restrictions?|detour|traffic|construction|road work|roadwork|bridge|paving|pothole|accident|rollover|semi|jackknif\w*|road conditions|slick roads)\b/i
}

const LABEL: Record<LocalTab, string> = { news: 'News', weather: 'Weather', schools: 'Schools', sports: 'Sports', roads: 'Roads & traffic' }
const NOTE: Record<LocalTab, string> = {
  news: 'Everything from your local sources and stories that name this place, newest first.',
  weather: '',
  schools: 'Schools, ISU, Rose-Hulman, Ivy Tech and the school corporation, found by keywords.',
  sports: 'Local teams: Sycamores, Rose-Hulman Engineers and high schools, found by keywords.',
  roads: 'Crashes, closures and construction on I-70, US 41 and local roads, found by keywords.'
}

export function Local({ go, version, weather }: { go: Go; version: number; weather: WeatherData | null }) {
  const { sportsOn } = useLayout()
  const [places, setPlaces] = useState<{ place: Place; stories: StoryCard[] }[] | null>(null)
  const [placeId, setPlaceId] = useState<string | null>(localStorage.getItem('bw.localPlace'))
  const [manage, setManage] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => void bw().settings().then(setSettings), [])
  const changed = (n: Settings) => (setSettings(n), void bw().local().then(setPlaces))
  const [picked, setTab] = useState<LocalTab>((localStorage.getItem('bw.localTab') as LocalTab) || 'news')
  const tab = !sportsOn && picked === 'sports' ? 'news' : picked
  useEffect(() => void bw().local().then(setPlaces, () => setPlaces([])), [version])
  const pickTab = (t: LocalTab) => (setTab(t), localStorage.setItem('bw.localTab', t))
  const pickPlace = (id: string) => (setPlaceId(id), localStorage.setItem('bw.localPlace', id))
  const open = (s: StoryCard) => go({ page: 'local', storyId: s.id })

  if (places && places.length === 0)
    return (
      <div className="page">
        <header className="masthead"><h1 className="page-title">Local</h1></header>
        <Empty icon="pin" title="No places yet">Add your town and its local news, schools{sportsOn ? ', sports' : ''} and roads show up here.</Empty>
        {settings && <PlacesPanel s={settings} setS={changed} />}
      </div>
    )
  const current = places?.find((p) => p.place.id === placeId) ?? places?.[0]
  const stories = current?.stories ?? []
  const byTab = (t: LocalTab) => (t === 'news' ? stories : t === 'weather' ? [] : stories.filter((s) => TOPIC[t].test(`${s.title} ${s.summary.join(' ')}`)))
  const list = byTab(tab)
  return (
    <div className="page wide">
      <header className="masthead">
        <div className="eyebrow">Local</div>
        <div className="masthead-row">
          <h1 className="page-title">{current?.place.name.split(',')[0] ?? 'Local'}</h1>
          <div className="chip-row">
            {(places ?? []).length > 1 && places!.map(({ place }) => (
              <button key={place.id} className={'chip' + (place.id === current?.place.id ? ' on' : '')} onClick={() => pickPlace(place.id)}><Icon name="pin" size={12} /> {place.name.split(',')[0]}</button>
            ))}
            <button className={'chip' + (manage ? ' on' : '')} onClick={() => setManage(!manage)}><Icon name={manage ? 'x' : 'plus'} size={12} /> {manage ? 'Done' : 'Add or remove areas'}</button>
          </div>
        </div>
      </header>
      {manage && settings && <div className="local-manage"><PlacesPanel s={settings} setS={changed} /></div>}
      <div className="tab-row" role="tablist">
        {(Object.keys(LABEL) as LocalTab[]).filter((t) => sportsOn || t !== 'sports').map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'tab-btn' + (tab === t ? ' on' : '')} onClick={() => pickTab(t)}>
            {LABEL[t]} {t !== 'weather' && <span className="tab-count">{byTab(t).length}</span>}
            {t === 'weather' && (weather?.alerts.length ?? 0) > 0 && <span className="tab-count alert">{weather!.alerts.length} alert</span>}
          </button>
        ))}
      </div>
      {tab === 'weather' ? (
        <Weather initial={weather} embedded />
      ) : (
        <>
          <p className="meta-text tab-note">{NOTE[tab]}</p>
          {!places ? null : list.length === 0 ? (
            <Empty icon="pin" title={`No ${LABEL[tab].toLowerCase()} stories right now`}>Nothing in the last two days matched. Add local sources under Sources to widen what shows up here.</Empty>
          ) : (
            <div className="grid-3 fill">
              {list.slice(0, 30).map((s) => <Tile key={s.id} s={s} onOpen={open} />)}
            </div>
          )}
        </>
      )}
    </div>
  )
}
