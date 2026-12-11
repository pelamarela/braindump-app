import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from './Masonry.jsx'

// Home: Tasks (narrow, scrolls on its own) next to Recently added (wide). Same as the old homeHTML.
// Ticking, adding a task (Enter), pinning, "See all" and "All items" are still handled by the old
// shared handlers on the middle area, which then ask this to redraw.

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

export default function Home() {
  const X = L(), S = X.S
  const open = X.openTodos().sort(X.taskOrder)
  const recent = S.items.filter(i => !i.in_import && i.kind !== 'todo').sort((x, y) => y.created_at - x.created_at).slice(0, 12)
  return (
    <div className="hcols">
      <section className="hcol" aria-label="Tasks">
        <div className="hsh"><h2>Tasks</h2><span>{`${open.length} open`}</span><button data-go="tasks">See all<Ic n="chevron-right" px={14} /></button></div>
        <div className="hbox">
          <AddTask />
          {open.length ? open.map(t => <TaskLine key={t.id} i={t} />) : <div className="tempty">Nothing to do</div>}
        </div>
      </section>
      <section className="hcol" aria-label="Recently added">
        <div className="hsh"><h2>Recently added</h2><button data-go="all">All items<Ic n="chevron-right" px={14} /></button></div>
        {recent.length ? <div className="hrec2"><Masonry items={recent} /></div> : <div className="tempty">Nothing saved yet</div>}
      </section>
    </div>
  )
}
