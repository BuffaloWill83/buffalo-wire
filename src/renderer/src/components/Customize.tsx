import { useEffect, useState } from 'react'
import { HOME_SECTIONS, type HomeSection } from '../api'
import { DEFAULT_NAV, FIXED, groupId, isHidden, loadLayout, orderedGroups, saveLayout, sectionOrder, setGroupHidden, setNavOrder, shownPages, step, toggleTab, useLayout, type Layout } from '../layout'
import { Icon } from './Icon'
import { Switch } from './SetupBits'
import { useSort } from './useSort'

const SECTION_LABEL: Record<HomeSection, [string, string]> = {
  myteams: ['My teams', 'Next games and last scores for the teams you follow. Always above the top story.'],
  today: ['Today', 'Greeting, what changed since your last visit, and one line of weather.'],
  tabs: ['For you · Local · Following', 'Tabs of stories picked for you.'],
  developing: ['Developing', 'Stories still changing.'],
  briefing: ['Your briefing and trending', 'The top stories, numbered, with rising topics.'],
  blindspot: ['Blindspot', 'Stories only one kind of outlet is covering.'],
  topics: ['Your topics', 'Up to three of your categories.']
}
const SPORTY = ['Sports', 'Fight Sports']

interface RowProps { id: string; icon?: string; label: string; hint?: string; on: boolean; fixed?: boolean; first: boolean; last: boolean; dragging: boolean; onGrab?: (e: React.PointerEvent) => void; onMove: (d: 1 | -1) => void; onToggle: (on: boolean) => void; children?: React.ReactNode }

function SortRow({ id, icon, label, hint, on, fixed, first, last, dragging, onGrab, onMove, onToggle, children }: RowProps) {
  return (
    <li data-sort={onGrab ? id : undefined} className={(on ? '' : 'off') + (dragging ? ' dragging' : '') + (onGrab ? '' : ' pinned')} onPointerDown={onGrab}>
      <span className="cz-grip" aria-hidden="true">{onGrab ? '⠿' : ''}</span>
      {icon && <Icon name={icon} size={17} />}
      <div className="cz-main">
        <b>{label}</b>
        {hint && <span className="meta-text">{hint}</span>}
        {children}
      </div>
      <div className="cz-actions" data-no-drag>
        {onGrab && <button className="icon-btn" title="Move up" aria-label={`Move ${label} up`} disabled={first} onClick={() => onMove(-1)}><Icon name="up" size={14} /></button>}
        {onGrab && <button className="icon-btn" title="Move down" aria-label={`Move ${label} down`} disabled={last} onClick={() => onMove(1)}><Icon name="down" size={14} /></button>}
        {fixed ? <span className="meta-text cz-always">Always on</span> : <span title={on ? 'Showing' : 'Off'}><Switch checked={on} onChange={onToggle} /></span>}
      </div>
    </li>
  )
}

/** Side panel to put the menu and Home in any order and turn things off. The app behind it changes as you go. */
export function Customize({ onClose }: { onClose: () => void }) {
  const l = useLayout()
  const [undo, setUndo] = useState<Layout | null>(null)
  useEffect(() => void loadLayout(), []) // topics may have been changed on their own page
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const groups = orderedGroups(l)
  const menu = useSort(groups.map((g) => groupId(g) as string), (o) => void setNavOrder(o))
  const sections = sectionOrder(l.home)
  // My teams has a fixed place above the top story, so it is not part of the order.
  const home = useSort(sections.filter((x) => x !== 'myteams'), (o) => void saveLayout({ home: { ...l.home, order: ['myteams', ...o] } }))
  const setSection = (id: HomeSection, on: boolean) => void saveLayout({ home: { ...l.home, hidden: on ? l.home.hidden.filter((x) => x !== id) : [...l.home.hidden, id] } })
  const reset = () => {
    setUndo(l)
    void saveLayout({ nav: DEFAULT_NAV, home: { order: HOME_SECTIONS, hidden: [] }, sportsOn: true })
  }
  const topics = l.categories.filter((c) => !SPORTY.includes(c.name))

  return (
    <div className="drawer-scrim cz-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer cz" role="dialog" aria-label="Customize Buffalo Wire">
        <div className="drawer-head">
          <div>
            <h2 className="drawer-title">Make it yours</h2>
            <p className="meta-text">Drag things into the order you want. Switch off what you don't use. It saves by itself.</p>
          </div>
          <button className="btn btn-accent btn-sm" onClick={onClose}>Done</button>
        </div>

        <h3 className="section-label">Menu</h3>
        <ul className="cz-list" ref={(el) => { menu.ref.current = el }}>
          {menu.list.map((id, i) => {
            const g = groups.find((x) => groupId(x) === id)!
            const sports = id === 'center:sports'
            const pages = shownPages(l, g)
            return (
              <SortRow key={id} id={id} icon={g.icon} label={g.label} on={!isHidden(l, id)} fixed={FIXED.includes(id)} first={i === 0} last={i === menu.list.length - 1} dragging={menu.dragging === id}
                hint={sports ? (l.sportsOn ? 'Off removes sports everywhere: stories, scores and alerts too.' : 'Off everywhere. Your teams are kept in case you turn it back on.') : undefined}
                onGrab={(e) => menu.start(e, id)} onMove={(d) => void setNavOrder(step(menu.list, id, d, () => true))} onToggle={(on) => void setGroupHidden(id, !on)}>
                {g.pages.length > 1 && id !== 'settings' && !isHidden(l, id) && (
                  <div className="chips cz-tabs" data-no-drag>
                    {g.pages.map(([k, label]) => {
                      const on = pages.some(([p]) => p === k)
                      const only = on && pages.length === 1
                      return <button key={k} className={'chip' + (on ? ' on' : '')} aria-pressed={on} disabled={only || k === 'home'} title={k === 'home' ? 'Home always shows' : only ? 'The last page of an entry stays. Switch off the whole entry instead.' : on ? `Hide ${label}` : `Show ${label}`} onClick={() => void toggleTab(k)}>{label}</button>
                    })}
                  </div>
                )}
              </SortRow>
            )
          })}
        </ul>
        <p className="meta-text cz-note">You can also drag or right-click the menu itself. Pages you hide still open from Ctrl+K.</p>

        <h3 className="section-label">Home page</h3>
        <ul className="cz-list" ref={(el) => { home.ref.current = el }}>
          {l.sportsOn && <SortRow id="myteams" label={SECTION_LABEL.myteams[0]} hint={SECTION_LABEL.myteams[1]} on={!l.home.hidden.includes('myteams')} first last dragging={false} onMove={() => undefined} onToggle={(on) => setSection('myteams', on)} />}
          {home.list.map((id, i) => (
            <SortRow key={id} id={id} label={SECTION_LABEL[id][0]} hint={SECTION_LABEL[id][1]} on={!l.home.hidden.includes(id)} first={i === 0} last={i === home.list.length - 1} dragging={home.dragging === id}
              onGrab={(e) => home.start(e, id)} onMove={(d) => void saveLayout({ home: { ...l.home, order: ['myteams', ...(step(home.list, id, d, () => true) as HomeSection[])] } })} onToggle={(on) => setSection(id, on)} />
          ))}
        </ul>

        <h3 className="section-label">Topics in your news</h3>
        <p className="meta-text cz-note">Click a topic to leave its stories out of Home, briefings and alerts.</p>
        <div className="chips">
          {topics.map((c) => (
            <button key={c.name} className={'chip' + (c.hidden ? '' : ' on')} aria-pressed={!c.hidden} onClick={() => void saveLayout({ categories: l.categories.map((x) => (x.name === c.name ? { ...x, hidden: !x.hidden } : x)) })}>{c.name}</button>
          ))}
        </div>

        <div className="cz-foot">
          <button className="btn btn-quiet btn-sm" onClick={reset}>Back to the original menu and Home</button>
          {undo && <button className="link-btn" onClick={() => (void saveLayout({ nav: undo.nav, home: undo.home, sportsOn: undo.sportsOn }), setUndo(null))}>Undo</button>}
        </div>
      </aside>
    </div>
  )
}
