import { useEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from './Masonry.jsx'
import { cover } from './Brick.jsx'
import { addDays, eventsOn, fullOn, hourOn, useCal } from '../cal/data.js'
import { Away } from '../cal/Away.jsx'
import { EventCard, EventForm, draftOf } from '../cal/Event.jsx'

// Home: all open Tasks (left), Latest notes (middle) and a week panel (right) with the days stacked.
// Drag a task or any other item onto a day to give it that date (its `due`). Drop it back on the
// Tasks box to clear the date. The drop itself is handled by the shared handler on the middle area
// (data-dropday), which then asks this to redraw. Ticking, adding a task (Enter), pinning, "See all"
// and "All items" are handled there too.

// one line per task: tick, title, then its list and Areas as small pills, then the due date
export function TaskLine({ i, inList, draggable }) {
  const X = L()
  const du = X.dueInfo(i.due), ln = !inList && X.listName(i)
  return (
    <div className={'tline' + (i.done ? ' isdone' : '')} data-id={i.id} draggable={draggable || undefined}>
      <button className={'tcheck ' + (i.done ? 'done' : '')} data-tick={i.id} aria-label={'Done: ' + i.title}></button>
      <span className="tt">{i.title}</span>
      <span className="tm">
        {!inList && ln && <span className="tlist"><Ic n="list-todo" px={12} />{ln}</span>}
        {!inList && X.areasOf(i).filter(a => X.areaById(a)).map(a => (
          <span key={a} className="tarea" style={{ '--ac': X.areaColor(a) }}><AreaMark id={a} px={12} /><span className="tn">{X.areaName(a)}</span></span>
        ))}
        {du && !i.done && <span className={'tdue ' + du.cls}>{du.txt}</span>}
      </span>
    </div>
  )
}

export const AddTask = () => (
  <div className="addt"><span className="tcheck ghost"></span><input id="taskin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></div>
)

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// the seven days of the week `off` weeks from now, Monday first (noon, so clock changes never skip a day)
function weekDays(X, off) {
  const n = new Date(), lead = (n.getDay() + 6) % 7
  return DAYS.map((name, k) => {
    const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - lead + off * 7 + k, 12)
    return { name, d, key: X.dateInput(d.getTime()) }
  })
}

function WeekItem({ i }) {
  return (
    <div className={'wki' + (i.kind === 'todo' && i.done ? ' isdone' : '')} data-id={i.id} draggable>
      {i.kind === 'todo'
        ? <button className={'tcheck ' + (i.done ? 'done' : '')} data-tick={i.id} aria-label={'Done: ' + i.title}></button>
        : <i className={'wkdot ' + cover(i)}></i>}
      <span>{i.title}</span>
    </div>
  )
}

// an event from Apple Calendar: its calendar's icon in its own colour, the name, the hour on the right edge
const WeekEvent = ({ e, k, open }) => (
  <button className="wki wkev" style={{ '--cal': e.c.color }} title={e.title} onClick={x => open(e, x.currentTarget.getBoundingClientRect())}>
    <span className="kci"><Ic n={e.c.icon} px={16} /></span><span>{e.title}</span><time>{hourOn(e, k) || (fullOn(e, k) ? 'All day' : '')}</time>
  </button>
)

// An Area can be kept off Home (Area settings), with everything inside it. Something that is also in another Area still shows.
const offHome = (X, id) => { for (let a = X.areaById(id), n = 0; a && n < 20; a = a.parent_id != null && X.areaById(a.parent_id), n++) if (a.off_home) return a; return null }
const onHome = (X, i) => { const l = X.areasOf(i).filter(a => X.areaById(a)); return !l.length || l.some(a => !offHome(X, a)) }

function Week({ days, off, setOff }) {
  const X = L(), S = X.S, today = X.todayStr()
  const [pop, setPop] = useState(null), mid = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const c = useCal(mid(days[0].d), addDays(days[6].d, 1))
  // today is always in sight, however full the days before it are
  const box = useRef(null), first = days[0].key
  useEffect(() => {
    const b = box.current, t = b.querySelector('.today'); if (!t) { b.scrollTop = 0; return }
    const over = t.offsetTop - b.offsetTop + t.offsetHeight - b.clientHeight; if (over > 0) b.scrollTop = Math.min(t.offsetTop - b.offsetTop, over + 80)
  }, [first, today, c.events.length > 0])
  const a = days[0].d, z = days[6].d
  const range = a.getMonth() === z.getMonth()
    ? `${a.getDate()} – ${z.getDate()} ${MONTHS[z.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${z.getDate()} ${MONTHS[z.getMonth()]}`
  const on = new Map(days.map(d => [d.key, []]))
  S.items.forEach(i => { if (i.due && on.has(i.due) && !i.in_import && onHome(X, i)) on.get(i.due).push(i) })
  return (
    <section className="hcol wk-col hc-week" aria-label="Week">
      {/* the same header as Tasks and Latest notes; the icon between the arrows is this week: dark when it shows, and the way back when it doesn't */}
      <div className="hsh"><h2>{range}</h2>
        <div className="wkn">
          <button aria-label="Previous week" title="Previous week" onClick={() => setOff(off - 1)}><Ic n="chevron-left" px={16} /></button>
          <button aria-label="This week" title="This week" aria-pressed={off === 0} onClick={() => setOff(0)}><Ic n="calendar-check" px={16} /></button>
          <button aria-label="Next week" title="Next week" onClick={() => setOff(off + 1)}><Ic n="chevron-right" px={16} /></button>
        </div>
      </div>
      <div className="wk">
        <div className="wkb" ref={box}>
          {days.map(d => (
            <div key={d.key} className={'wkd' + (d.key === today ? ' today' : '')} data-dropday={d.key}>
              <div className="wkdt"><b>{d.name}</b><span>{d.d.getDate()}</span><Away k={d.key} open={(e, rect) => setPop({ e, rect })} /></div>
              {eventsOn(d.key).map(e => <WeekEvent key={e.id + e.occ} e={e} k={d.key} open={(e, rect) => setPop({ e, rect })} />)}
              {on.get(d.key).sort((x, y) => (x.kind === 'todo' ? 0 : 1) - (y.kind === 'todo' ? 0 : 1) || x.created_at - y.created_at).map(i => <WeekItem key={i.id} i={i} />)}
            </div>
          ))}
        </div>
      </div>
      {pop && (pop.draft
        ? <EventForm draft={pop.draft} rect={pop.rect} close={() => setPop(null)} />
        : <EventCard key={pop.e.id + pop.e.occ} e={pop.e} rect={pop.rect} close={() => setPop(null)} other={e => setPop({ e, rect: pop.rect })} edit={() => setPop({ draft: draftOf(pop.e), rect: pop.rect })} />)}
    </section>
  )
}

export default function Home() {
  const X = L(), S = X.S
  const [off, setOff] = useState(0)
  const days = weekDays(X, off)
  const open = X.openTodos().filter(i => onHome(X, i)).sort(X.taskOrder)
  const recent = S.items.filter(i => !i.in_import && i.kind !== 'todo' && onHome(X, i)).sort((x, y) => y.created_at - x.created_at).slice(0, 12)
  return (
    <div className="hcols hcols3">
      <section className="hcol hc-tasks" aria-label="Tasks">
        <div className="hsh"><h2>Tasks</h2><span>{`${open.length} open`}</span><button data-go="tasks">See all<Ic n="chevron-right" px={14} /></button></div>
        <div className="hbox" data-dropday="">
          <AddTask />
          {open.length ? open.map(t => <TaskLine key={t.id} i={t} draggable />) : <div className="tempty">Nothing to do</div>}
        </div>
      </section>
      <section className="hcol hc-notes" aria-label="Latest notes">
        <div className="hsh"><h2>Latest notes</h2><button data-go="all">All items<Ic n="chevron-right" px={14} /></button></div>
        <div className="hrec2">{recent.length ? <Masonry items={recent} canDrag={() => true} still /> : <div className="tempty">Nothing saved yet</div>}</div>
      </section>
      <Week days={days} off={off} setOff={setOff} />
    </div>
  )
}
