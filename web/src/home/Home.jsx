import { useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from './Masonry.jsx'
import { cover } from './Brick.jsx'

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

function weekTitle(off) { return off === 0 ? 'This week' : off === 1 ? 'Next week' : off === -1 ? 'Last week' : 'Week' }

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

function Week({ days, off, setOff }) {
  const X = L(), S = X.S, today = X.todayStr()
  const a = days[0].d, z = days[6].d
  const range = a.getMonth() === z.getMonth()
    ? `${a.getDate()} – ${z.getDate()} ${MONTHS[z.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${z.getDate()} ${MONTHS[z.getMonth()]}`
  const on = new Map(days.map(d => [d.key, []]))
  S.items.forEach(i => { if (i.due && on.has(i.due) && !i.in_import) on.get(i.due).push(i) })
  return (
    <section className="hcol wk-col hc-week" aria-label="Week">
      <div className="wk">
        <div className="wkh">
          <h2>{weekTitle(off)}</h2><span className="wkr">{range}</span>
          <span className="wkn">
            {off !== 0 && <button className="wkt" onClick={() => setOff(0)}>Today</button>}
            <button aria-label="Previous week" onClick={() => setOff(off - 1)}><Ic n="chevron-left" px={16} /></button>
            <button aria-label="Next week" onClick={() => setOff(off + 1)}><Ic n="chevron-right" px={16} /></button>
          </span>
        </div>
        <div className="wkb">
          {days.map(d => (
            <div key={d.key} className={'wkd' + (d.key === today ? ' today' : '')} data-dropday={d.key}>
              <div className="wkdt"><b>{d.name}</b><span>{d.d.getDate()}</span></div>
              {on.get(d.key).sort((x, y) => (x.kind === 'todo' ? 0 : 1) - (y.kind === 'todo' ? 0 : 1) || x.created_at - y.created_at).map(i => <WeekItem key={i.id} i={i} />)}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  const X = L(), S = X.S
  const [off, setOff] = useState(0)
  const days = weekDays(X, off)
  const open = X.openTodos().sort(X.taskOrder)
  const recent = S.items.filter(i => !i.in_import && i.kind !== 'todo').sort((x, y) => y.created_at - x.created_at).slice(0, 12)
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
