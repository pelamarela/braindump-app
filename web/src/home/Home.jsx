import { useEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from './Masonry.jsx'
import { cover } from './Brick.jsx'
import { DayShape } from './DayShape.jsx'
import { DAYS, addDays, eventsOn, fullOn, hourOn, keyOf, mon3, useCal, weekStart } from '../cal/data.js'
import { Away } from '../cal/Away.jsx'
import { EventCard, EventForm, draftOf } from '../cal/Event.jsx'
import { offHome as listOff, openOnHome } from '../lists/data.js'
import { hourOf, idOf, rem, tickOf, useRem } from '../rem/data.js'
import { ListMark } from '../rem/RemHost.jsx'
import When, { under } from '../cal/When.jsx'

// Home, Focused: what has no day yet on the left (the task list, then the newest items), the week on the right.
// Drag anything onto a day to give it that date (its `due`); drop it back on the left to clear the date.
// The drop itself is handled by the shared handler on the middle area (data-dropday), which then asks this
// to redraw. Ticking, adding a task (Enter) and pinning are handled there too.

export const AddTask = () => (
  <div className="addt"><span className="tcheck ghost"></span><input id="taskin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></div>
)

// the task list as one tile: tick, title, a dot per Area (its name opens on hover), a date, and a row to add one
export function TaskTile({ tasks, setWhen }) {
  const X = L()
  return (
    <div className="ilist">
      {tasks.map(i => {
        const du = X.dueInfo(i.due)
        const tail = <>
          {i.rem ? <span className="tarea" style={{ '--ac': i.l.color }}><ListMark l={i.l} px={12} /><span className="tn">{i.l.name}</span></span>
            : X.areasOf(i).filter(a => X.areaById(a)).map(a => <span key={a} className="tarea" style={{ '--ac': X.areaColor(a) }}><AreaMark id={a} px={12} /><span className="tn">{X.areaName(a)}</span></span>)}
        </>
        return (
          <div key={i.id} className="irow" {...idOf(i)} draggable title={i.title}>
            <button className="tcheck" {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
            <span className="inm">{i.title}</span>
            {du && <span className={'tdue ' + du.cls}>{du.txt}</span>}
            {tail}
            {/* on hover the same things with their names and the calendar, over the end of the row, so the row never changes height */}
            <span className="iov">{tail}<button className="iwhen" aria-label={'Set a date: ' + i.title} title="Set a date" onClick={e => setWhen({ id: i.id, rect: under(e.currentTarget.closest('.irow')) })}><Ic n="calendar" px={16} /></button></span>
          </div>
        )
      })}
      <AddTask />
    </div>
  )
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
const onHome = (X, i) => { if (listOff(i)) return false; if (i.rem) return true; const l = X.areasOf(i).filter(a => X.areaById(a)); return !l.length || l.some(a => !offHome(X, a)) }

function Week({ off, setOff }) {
  const X = L(), S = X.S, today = X.todayStr(), from = addDays(weekStart(new Date()), off * 7), to = addDays(from, 6)
  const [pop, setPop] = useState(null), openEvent = (e, rect) => setPop({ e, rect })
  const c = useCal(from, addDays(from, 7))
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
  const [off, setOff] = useState(0), [when, setWhen] = useState(null)
  useRem()
  // no day yet; a task whose day passed before this week comes back here, so it is never lost
  const monday = keyOf(weekStart(new Date()))
  const tasks = openOnHome().filter(i => onHome(X, i)).filter(i => !i.due || i.due < monday).sort(X.taskOrder)
  const recent = S.items.filter(i => !i.in_import && !i.due && !i.done && i.kind !== 'todo' && onHome(X, i)).sort((x, y) => y.created_at - x.created_at).slice(0, 12)
  return (
    <div className="foc">
      <section className="inb" aria-label="Inbox" data-dropday="">
        <Masonry items={recent} canDrag={() => true} still min={252} lead={<TaskTile tasks={tasks} setWhen={setWhen} />} />
      </section>
      <Week off={off} setOff={setOff} />
      {when && <When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />}
    </div>
  )
}
