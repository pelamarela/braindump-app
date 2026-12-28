import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { AddTask } from '../home/Home.jsx'

// The Tasks page: every task, grouped Overdue / Today / Later, then done tasks behind "Show done".
// One line per task across the page: title, then Area and list, tags, and the date, each in its own column
// (on phones they wrap under the title). A lone "Later" group gets no heading. Ticking, adding (Enter), "Show done", opening a task and
// picking several are still handled by the old shared handlers on the middle area.

function TaskRow({ i }) {
  const X = L(), S = X.S
  const du = X.dueInfo(i.due), st = X.steps(i), ln = X.listName(i), picked = S.multi.has(i.id)
  const sel = S.sel === i.id && document.getElementById('panel').classList.contains('open')
  return (
    <div className={'trow' + (i.done ? ' isdone' : '') + (sel ? ' sel' : '') + (picked ? ' picked' : '')} data-id={i.id}>
      <span className="pick">{picked ? '✓' : ''}</span>
      <button className={'tcheck ' + (i.done ? 'done' : '')} data-tick={i.id} aria-label="Done"></button>
      <div className="tmain">
        <div className="tt">{i.title}</div>
        <div className="tm">
          <span className="tc">
            {X.areaNames(i) && <span className="tarea"><AreaMark id={i.area_id} px={12} />{X.areaNames(i)}</span>}
            {ln && <span className="tlist"><Ic n="list-todo" px={12} />{ln}</span>}
          </span>
          <span className="tc">
            {i.tags.slice(0, 2).map(t => <span key={t} className={'pill ' + X.tagClass(t)}>{t}</span>)}
            {st && <span className="tsteps"><u><b style={{ width: Math.round(100 * st.dn / st.tot) + '%' }}></b></u>{`${st.dn}/${st.tot}`}</span>}
          </span>
          <span className="tc tcdue">{du && !i.done && <span className={'tdue ' + du.cls}>{du.txt}</span>}</span>
        </div>
      </div>
    </div>
  )
}

export default function Tasks() {
  const X = L(), S = X.S
  const all = S.items.filter(i => i.kind === 'todo' && !i.in_import && X.inMainTasks(i)), open = all.filter(i => !i.done), done = all.filter(i => i.done)
  const t = X.todayStr()
  const groups = [['Overdue', open.filter(i => i.due && i.due < t)], ['Today', open.filter(i => i.due === t)], ['Later', open.filter(i => !i.due || i.due > t)]]
  const lone = groups.slice(0, 2).every(([, l]) => !l.length)
  return (
    <>
      <div className="crumbs"><button data-aback="">Home</button><Ic n="chevron-right" px={13} /><b>Tasks</b></div>
      <div className="heading"><h1>Tasks</h1><span>{`${open.length} open`}</span></div>
      <div className="tpage">
        <AddTask />
        {groups.map(([n, l]) => l.length > 0 && [
          !lone && <div key={n} className="tg">{n}</div>,
          ...l.sort(X.taskOrder).map(i => <TaskRow key={i.id} i={i} />),
        ])}
        {!open.length && <div className="tempty">Nothing to do</div>}
        {done.length > 0 && <>
          <button className="sd" data-showdone=""><span>{S.showDone ? 'Hide done' : 'Show done'}</span><span>{done.length}</span></button>
          {S.showDone && done.sort((a, b) => b.created_at - a.created_at).map(i => <TaskRow key={i.id} i={i} />)}
        </>}
      </div>
    </>
  )
}
