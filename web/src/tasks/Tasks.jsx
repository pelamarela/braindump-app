import { useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { AddTask } from '../home/Home.jsx'
import { Pop } from '../gifts/Pop.jsx'
import { addRem, connectRem, hourOf, idOf, newRemList, rem, remSettings, renameRemList, tickOf, useRem } from '../rem/data.js'
import { ListMark } from '../rem/RemHost.jsx'

// The Tasks page. On top: All, braindump's own tasks, then every Apple Reminders list. Below: the tasks of the chosen
// one, grouped Overdue / Today / Later, then done ones behind "Show done". A task typed into a list is saved in that list.
// One line per task across the page: title, then Area and list, tags, and the date, each in its own column
// (on phones they wrap under the title). A lone "Later" group gets no heading. Ticking, adding (Enter), "Show done", opening a task and
// picking several are handled by the shared handlers on the middle area; for reminders by rem/RemHost.jsx.

function TaskRow({ i, inList }) {
  const X = L(), S = X.S
  const du = X.dueInfo(i.due), st = i.rem ? null : X.steps(i), ln = i.rem ? '' : X.listName(i), picked = S.multi.has(i.id), hour = hourOf(i)
  const sel = S.sel === i.id && document.getElementById('panel').classList.contains('open')
  return (
    <div className={'trow' + (i.done ? ' isdone' : '') + (sel ? ' sel' : '') + (picked ? ' picked' : '')} {...idOf(i)}>
      <span className="pick">{picked ? '✓' : ''}</span>
      <button className={'tcheck ' + (i.done ? 'done' : '')} {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
      <div className="tmain">
        <div className="tt">{i.title}</div>
        <div className="tm">
          <span className="tc">
            {i.rem ? !inList && <span className="tlist"><ListMark l={i.l} px={12} />{i.l.name}</span> : X.areaNames(i) && <span className="tarea"><AreaMark id={i.area_id} px={12} />{X.areaNames(i)}</span>}
            {ln && <span className="tlist"><Ic n="list-todo" px={12} />{ln}</span>}
          </span>
          <span className="tc">
            {i.tags.slice(0, 2).map(t => <span key={t} className={'pill ' + X.tagClass(t)}>{t}</span>)}
            {st && <span className="tsteps"><u><b style={{ width: Math.round(100 * st.dn / st.tot) + '%' }}></b></u>{`${st.dn}/${st.tot}`}</span>}
          </span>
          <span className="tc tcdue">{du && !i.done && <span className={'tdue ' + du.cls}>{du.txt}{hour && ' ' + hour}</span>}</span>
        </div>
      </div>
    </div>
  )
}

// a new task in one Reminders list
function AddRem({ l }) {
  const add = e => { const v = e.target.value.trim(); if (e.key !== 'Enter' || !v) return; e.target.value = ''; addRem(l.id, v) }
  return <div className="addt"><span className="tcheck ghost"></span><input placeholder="Add a task" aria-label={'Add a task to ' + l.name} autoComplete="off" onKeyDown={add} /></div>
}

function Connect() {
  if (rem.access === 'ask') return <div className="kco"><div><h2>Show your Reminders here</h2><p>Your Mac asks for permission once.</p></div><button onClick={connectRem}>Connect Reminders</button></div>
  if (rem.access === 'denied') return <div className="kco"><div><h2>braindump can’t see your reminders</h2><p>Turn braindump on under Privacy & Security, Reminders, then come back here.</p></div><button onClick={remSettings}>Open settings</button></div>
  if (rem.access === 'full' && rem.error) return <div className="kco"><div><h2>Your reminders didn’t load</h2><p>{rem.error}</p></div></div>
  return null
}

const TAB = 'bd-task-list'
const lastTab = () => { try { return localStorage.getItem(TAB) || 'all' } catch { return 'all' } }

export default function Tasks() {
  const X = L(), S = X.S
  const [tab, setTab] = useState(lastTab), [pop, setPop] = useState(null), close = useRef(() => setPop(null)).current
  useRem()
  const go = t => { setTab(t); try { localStorage.setItem(TAB, t) } catch { /* ignore */ } }
  const l = rem.lists.find(x => x.id === tab), at = l ? tab : tab === 'own' && rem.lists.length ? 'own' : 'all'
  const own = S.items.filter(i => i.kind === 'todo' && !i.in_import && X.inMainTasks(i))
  const all = l ? rem.items.filter(i => i.list === l.id) : at === 'own' ? own : [...own, ...rem.items]
  const open = all.filter(i => !i.done), done = all.filter(i => i.done), left = f => f.filter(i => !i.done).length
  const t = X.todayStr()
  const groups = [['Overdue', open.filter(i => i.due && i.due < t)], ['Today', open.filter(i => i.due === t)], ['Later', open.filter(i => !i.due || i.due > t)]]
  const lone = groups.slice(0, 2).every(([, g]) => !g.length)
  const when = i => i.doneAt || i.created_at
  const name = (e, old, submit) => { e.preventDefault(); setPop({ rect: e.currentTarget.getBoundingClientRect(), align: 'left', label: 'List', rename: { title: old, submit } }) }
  const make = async n => { const r = await newRemList(n); if (r && r.id) go(r.id) }
  const Tab = ({ id, children, n, ...more }) => <button className={at === id ? 'on' : ''} aria-pressed={at === id} onClick={() => go(id)} {...more}>{children}<em>{n}</em></button>
  return (
    <>
      <div className="crumbs"><button data-aback="">Home</button><Ic n="chevron-right" px={13} /><b>Tasks</b></div>
      <div className="heading"><h1>Tasks</h1><span>{`${open.length} open`}</span></div>
      <Connect />
      {rem.lists.length > 0 && <div className="tklists" role="group" aria-label="Lists">
        {Tab({ id: 'all', n: left(own) + left(rem.items), children: 'All' })}
        {Tab({ id: 'own', n: left(own), children: 'braindump' })}
        {rem.lists.map(x => <span key={x.id}>{Tab({ id: x.id, n: left(rem.items.filter(i => i.list === x.id)), onContextMenu: x.writable ? e => name(e, x.name, v => renameRemList(x.id, v)) : undefined, children: <><ListMark l={x} />{x.name}</> })}</span>)}
        <button className="ib" title="New list" aria-label="New list" onClick={e => name(e, '', make)}><Ic n="plus" px={16} /></button>
      </div>}
      <div className="tpage">
        {l ? l.writable && <AddRem key={l.id} l={l} /> : <AddTask />}
        {groups.map(([n, g]) => g.length > 0 && [
          !lone && <div key={n} className="tg">{n}</div>,
          ...g.sort(X.taskOrder).map(i => <TaskRow key={i.id} i={i} inList={!!l} />),
        ])}
        {!open.length && <div className="tempty">Nothing to do</div>}
        {done.length > 0 && <>
          <button className="sd" data-showdone=""><span>{S.showDone ? 'Hide done' : 'Show done'}</span><span>{done.length}</span></button>
          {S.showDone && done.sort((a, b) => when(b) - when(a)).map(i => <TaskRow key={i.id} i={i} inList={!!l} />)}
        </>}
      </div>
      <Pop pop={pop} close={close} />
    </>
  )
}
