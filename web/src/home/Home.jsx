import { useEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import Masonry from './Masonry.jsx'
import { cover } from './Brick.jsx'
import { DayShape } from './DayShape.jsx'
import { DAYS, addDays, eventsOn, fullOn, hourOn, keyOf, mon3, useCal, weekStart } from '../cal/data.js'
import { Away } from '../cal/Away.jsx'
import { EventCard, EventForm, draftOf } from '../cal/Event.jsx'
import { groceries, nameGroceries, keyOf as keyOfList, offHome as listOff, openOnHome, setAreasOf } from '../lists/data.js'
import { AddTask, ListCard, TaskLine } from '../lists/ListCard.jsx'
import { hourOf, idOf, rem, tickOf, useRem } from '../rem/data.js'
import When from '../cal/When.jsx'
import { WorkRow } from '../work/Work.jsx'
import { useWork, workOn } from '../work/data.js'

// Home, Focused: what has no day yet on the left (the task list, then the newest items), the week on the right.
// Drag anything onto a day to give it that date (its `due`); drop it back on the left to clear the date.
// The drop itself is handled by the shared handler on the middle area (data-dropday), which then asks this
// to redraw. Ticking, adding a task (Enter) and pinning are handled there too.

// What Home shows on top, in Focused and in All: the task list, and under it the groceries as a list of their own
// The task list on Home sorts itself: late, pinned, today, month, then the rest (a later date, no Horizon, someday, when
// bored). Horizons are found by name, else by their place in Manage. Inside a group: by date, then the newest first.
function sortHome(X, tasks) {
  const hz = X.S.horizons, at = (re, n) => { const k = hz.findIndex(h => re.test(h.name)); return k < 0 ? n : k }
  const today = X.todayStr(), kT = at(/today/i, 0), kM = at(/month/i, 1)
  const rank = i => {
    const k = hz.findIndex(h => h.id === i.horizon_id)
    if (i.due && i.due < today) return 0
    if (i.pinned) return 1
    if (i.due === today || (!i.due && k === kT)) return 2
    if (i.due ? i.due.slice(0, 7) === today.slice(0, 7) : k === kM) return 3
    return i.due ? 4 : k < 0 ? 5 : 6 + k
  }
  return [...tasks].sort((a, b) => rank(a) - rank(b) || X.taskOrder(a, b))
}

export function HomeLists({ tasks, setWhen, open, toggle }) {
  const g = groceries(), key = g && g.key
  useEffect(() => { if (key) nameGroceries() }, [key])
  const apart = g && !g.offHome, mine = i => apart && keyOfList(i) === g.key
  return (
    <div className="hlists">
      <div className="ilist">
        {sortHome(L(), tasks.filter(i => !mine(i))).map(i => <TaskLine key={i.id} i={i} setWhen={setWhen} />)}
        <AddTask />
      </div>
      {apart && <ListCard l={g} tasks={tasks.filter(mine)} fold={{ open, toggle }} />}
    </div>
  )
}
// closed when the app opens; it stays open while you go from page to page
export function useGroceries() {
  const S = L().S, [open, set] = useState(!!S.groOpen)
  return { open, toggle: () => { S.groOpen = !open; set(!open) } }
}

const FLOWER = 'M71.3 30.7A29 29 0 0 1 128.7 30.7A29 29 0 0 1 169.3 71.3A29 29 0 0 1 169.3 128.7A29 29 0 0 1 128.7 169.3A29 29 0 0 1 71.3 169.3A29 29 0 0 1 30.7 128.7A29 29 0 0 1 30.7 71.3A29 29 0 0 1 71.3 30.7Z'

// an item on its day: a tick for a task, a small flower in its own colour for the rest
const WeekItem = ({ i }) => (
  <div className={'wki' + (i.kind === 'todo' && i.done ? ' isdone' : '')} {...idOf(i)} draggable>
    {i.kind === 'todo'
      ? <button className={'tcheck ' + (i.done ? 'done' : '')} {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
      : <svg className={'wkf ' + cover(i)} viewBox="6 6 188 188" aria-hidden="true"><path d={FLOWER} /></svg>}
    <span className="wkt">{i.title}</span>{hourOf(i) && <time>{hourOf(i)}</time>}
  </div>
)

// an event from Apple Calendar: its calendar's icon in its own colour, the name, the hour on the right edge
const WeekEvent = ({ e, k, open }) => (
  <button className="wki wkev" style={{ '--cal': e.c.color }} onClick={x => open(e, x.currentTarget.getBoundingClientRect())}>
    <span className="kci"><Ic n={e.c.icon} px={16} /></span><span className="wkt">{e.title}</span><time>{hourOn(e, k) || (fullOn(e, k) ? 'All day' : '')}</time>
  </button>
)

// An Area can be kept off Home (Area settings), with everything inside it. Something that is also in another Area still shows.
const offHome = (X, id) => { for (let a = X.areaById(id), n = 0; a && n < 20; a = a.parent_id != null && X.areaById(a.parent_id), n++) if (a.off_home) return a; return null }
// so can one task list (lists/data.js), wherever it is
export const onHome = (X, i) => { if (listOff(i)) return false; const l = setAreasOf(i); return !l.length || l.some(a => !offHome(X, a)) }

function Week({ off, setOff }) {
  const X = L(), S = X.S, today = X.todayStr(), from = addDays(weekStart(new Date()), off * 7), to = addDays(from, 6)
  const [pop, setPop] = useState(null), openEvent = (e, rect) => setPop({ e, rect })
  const c = useCal(from, addDays(from, 7))
  useWork()
  const days = DAYS.map((name, n) => { const d = addDays(from, n); return { name, n, d, k: keyOf(d) } })
  const on = new Map(days.map(d => [d.k, []]))
  S.items.forEach(i => { if (i.due && on.has(i.due) && !i.in_import && onHome(X, i)) on.get(i.due).push(i) })
  rem.items.forEach(i => { if (on.has(i.due) && onHome(X, i)) on.get(i.due).push(i) })
  // today is always in sight, however full the days before it are
  const box = useRef(null), first = days[0].k
  useEffect(() => {
    const b = box.current, t = b.querySelector('.today'); if (!t) { b.scrollTop = 0; return }
    const over = t.offsetTop - b.offsetTop + t.offsetHeight - b.clientHeight; if (over > 0) b.scrollTop = Math.min(t.offsetTop - b.offsetTop, over + 80)
  }, [first, today, c.events.length > 0])
  return (
    <section className="wkp" aria-label="Week">
      <div className="wkh">
        <h2>{from.getMonth() === to.getMonth() ? from.getDate() : `${from.getDate()} ${mon3(from)}`} – {to.getDate()} {mon3(to)}</h2>
        <button aria-label="Previous week" title="Previous week" onClick={() => setOff(off - 1)}><Ic n="chevron-left" px={16} /></button>
        <button aria-label="This week" title="This week" aria-pressed={off === 0} onClick={() => setOff(0)}><Ic n="calendar-check" px={16} /></button>
        <button aria-label="Next week" title="Next week" onClick={() => setOff(off + 1)}><Ic n="chevron-right" px={16} /></button>
      </div>
      <div className="wkb" ref={box}>
        {days.map(({ name, n, d, k }) => {
          const ev = eventsOn(k), it = on.get(k).sort((x, y) => (x.kind === 'todo' ? 0 : 1) - (y.kind === 'todo' ? 0 : 1) || x.created_at - y.created_at)
          return (
            <div key={k} className={'wkd' + (k === today ? ' today' : '')} data-dropday={k}>
              <div className="wkdt"><DayShape day={n} /><b>{name}</b><span>{d.getDate()}</span><div className="wkaw"><Away k={k} open={openEvent} /></div></div>
              <div className="wkl">
                {ev.map(e => <WeekEvent key={e.id + e.occ} e={e} k={k} open={openEvent} />)}
                {workOn(k).map(t => <WorkRow key={t.id} t={t} />)}
                {it.map(i => <WeekItem key={i.id} i={i} />)}
              </div>
            </div>
          )
        })}
      </div>
      {pop && (pop.draft
        ? <EventForm draft={pop.draft} rect={pop.rect} close={() => setPop(null)} />
        : <EventCard key={pop.e.id + pop.e.occ} e={pop.e} rect={pop.rect} close={() => setPop(null)} other={e => setPop({ e, rect: pop.rect })} edit={() => setPop({ draft: draftOf(pop.e), rect: pop.rect })} />)}
    </section>
  )
}

export default function Home() {
  const X = L(), S = X.S
  const [off, setOff] = useState(0), [when, setWhen] = useState(null), gro = useGroceries()
  useRem()
  // no day yet; a task whose day passed before this week comes back here, so it is never lost
  const monday = keyOf(weekStart(new Date()))
  const tasks = openOnHome().filter(i => onHome(X, i)).filter(i => !i.due || i.due < monday).sort(X.taskOrder)
  const recent = S.items.filter(i => !i.in_import && !i.due && !i.done && i.kind !== 'todo' && onHome(X, i)).sort((x, y) => y.created_at - x.created_at).slice(0, 12)
  return (
    <div className="foc">
      <section className="inb" aria-label="Inbox" data-dropday="">
        <Masonry items={recent} canDrag={() => true} min={252} lead={<HomeLists tasks={tasks} setWhen={setWhen} {...gro} />} />
      </section>
      <Week off={off} setOff={setOff} />
      {when && <When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />}
    </div>
  )
}
