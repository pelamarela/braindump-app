import { useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { AddTask } from '../home/Home.jsx'
import { cover } from '../home/Brick.jsx'
import { Pop } from '../gifts/Pop.jsx'
import { openListMenu } from '../common/ItemMenu.jsx'
import { OWN, allLists, allTasks, keyOf, newList } from '../lists/data.js'
import { addRem, connectRem, hourOf, idOf, rem, remSettings, tickOf, useRem } from '../rem/data.js'

// The Tasks page. On the left every task list, wherever it was made (lists/data.js): All, braindump's loose tasks, the
// lists from Areas, the Apple Reminders lists. On the right the chosen one, grouped Overdue / Today / Later, done ones
// behind "Show done"; only that side scrolls. A task typed into a list is saved in that list, and a task can be dragged
// onto a list. Right click on a task or a list (or the list's "…") opens its menu: common/ItemMenu.jsx.
// Ticking, adding (Enter), "Show done", opening, dragging and picking several are handled by the shared handlers on the
// middle area; for reminders by rem/RemHost.jsx.

const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/u
const words = l => l.icon ? l.name : l.name.replace(EMOJI, '').trim()
const Mark = ({ l, px }) => l.icon ? <Ic n={l.icon} px={px} /> : <span className="tkem">{(l.name.match(EMOJI) || [''])[0]}</span>

function TaskRow({ i, l }) {
  const X = L(), S = X.S
  const du = X.dueInfo(i.due), st = i.rem ? null : X.steps(i), picked = S.multi.has(i.id), hour = hourOf(i)
  const sel = S.sel === i.id && document.getElementById('panel').classList.contains('open')
  return (
    <div className={'trow' + (i.done ? ' isdone' : '') + (sel ? ' sel' : '') + (picked ? ' picked' : '')} {...idOf(i)} draggable>
      <span className="pick">{picked ? '✓' : ''}</span>
      <button className={'tcheck ' + (i.done ? 'done' : '')} {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
      <span className="tt">{i.title}</span>
      <span className="tkin">
        {l && l.kind !== OWN ? <span className="tkl" style={{ '--cal': l.color || 'var(--ink)' }}>{l.icon ? <span className="kci"><Ic n={l.icon} px={14} /></span> : <Mark l={l} />}{words(l)}</span>
          : l && X.areaNames(i) && <span className="tkl"><AreaMark id={i.area_id} px={12} />{X.areaNames(i)}</span>}
        {st && <span className="tsteps"><u><b style={{ width: Math.round(100 * st.dn / st.tot) + '%' }}></b></u>{`${st.dn}/${st.tot}`}</span>}
      </span>
      <span className="tkdue">{du && !i.done && <span className={'tdue ' + du.cls}>{du.txt.replace(' ' + new Date().getFullYear(), '')}{hour && ' ' + hour}</span>}</span>
    </div>
  )
}

// a new task in one list
function AddIn({ l }) {
  const label = 'Add a task to ' + l.name
  const add = e => { const v = e.target.value.trim(); if (e.key !== 'Enter' || !v) return; e.target.value = ''; addRem(l.id, v) }
  return <div className="addt"><span className="tcheck ghost"></span>{l.kind === 'rem'
    ? <input placeholder="Add a task" aria-label={label} autoComplete="off" onKeyDown={add} />
    : <input data-listin={l.id} placeholder="Add a task" aria-label={label} autoComplete="off" />}</div>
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
  const [tab, setTab] = useState(lastTab), [pop, setPop] = useState(null), [hid, setHid] = useState(false), close = useRef(() => setPop(null)).current
  useRem()
  const go = t => { setTab(t); try { localStorage.setItem(TAB, t) } catch { /* ignore */ } }
  const lists = allLists(), by = new Map(lists.map(l => [l.key, l])), tasks = allTasks().map(i => [i, by.get(keyOf(i))])
  const chosen = by.get(tab), shown = lists.filter(l => !l.offTasks), hidden = lists.filter(l => l.offTasks)
  // the chosen list was hidden or deleted: back to All
  const l = chosen && (!chosen.offTasks || hid) ? chosen : null
  const all = tasks.filter(([, x]) => l ? x === l : x && !x.offTasks), open = all.filter(([i]) => !i.done), done = all.filter(([i]) => i.done)
  const left = x => tasks.filter(([i, y]) => !i.done && (x ? y === x : y && !y.offTasks)).length
  const t = X.todayStr()
  const groups = [['Overdue', open.filter(([i]) => i.due && i.due < t)], ['Today', open.filter(([i]) => i.due === t)], ['Later', open.filter(([i]) => !i.due || i.due > t)]]
  const lone = groups.slice(0, 2).every(([, g]) => !g.length), when = i => i.doneAt || i.created_at
  const add = e => {
    const at = { rect: e.currentTarget.getBoundingClientRect(), align: 'left', label: 'New list' }
    const name = inRem => setPop({ ...at, rename: { title: '', submit: async n => { const k = await newList(n, inRem); if (k) go(k) } } })
    if (rem.access !== 'full') { name(false); return }
    setPop({ ...at, items: [{ label: 'In braindump', icon: 'list-checks', keep: true, act: () => name(false) }, { label: 'In Reminders', icon: 'smartphone', keep: true, act: () => name(true) }] })
  }
  const Row = x => {
    const on = l === x, drop = x.kind === 'rem' ? (x.writable ? { 'data-dropremlist': x.id } : {}) : { 'data-droplist': x.id || '' }
    return (
      <button key={x.key} className={on ? 'on' : ''} aria-pressed={on} aria-label={`${x.name}, ${left(x)}`} data-list={x.key} {...drop} onClick={() => go(x.key)}>
        <span className={'tkb1 ' + (x.item ? cover(x.item) : '')} style={x.shade && { '--cv-bg': `var(--${x.shade}-light)` }}><Mark l={x} px={16} /></span>
        <b>{words(x)}</b><em>{left(x)}</em>
      </button>
    )
  }
  const rows = g => g.map(([i, x]) => <TaskRow key={i.id} i={i} l={l ? null : x} />)
  const sorted = g => g.sort(([a], [b]) => X.taskOrder(a, b))
  return (
    <div className="tkb">
      <nav aria-label="Task lists">
        <div className="tkh"><h1>Tasks</h1><button className="ib" title="New list" aria-label="New list" aria-haspopup="menu" onClick={add}><Ic n="plus" px={16} /></button></div>
        <button className={l ? '' : 'on'} aria-pressed={!l} onClick={() => go('all')}><span className="tkb1"><Ic n="inbox" px={16} /></span><b>All</b><em>{left()}</em></button>
        {shown.map(Row)}
        {hidden.length > 0 && <button className="tkmore" aria-expanded={hid} onClick={() => setHid(!hid)}><span className="tkb1"><Ic n={hid ? 'chevron-up' : 'chevron-down'} px={16} /></span><b>Hidden lists</b><em>{hidden.length}</em></button>}
        {hid && hidden.map(Row)}
      </nav>
      <section className="tkr" aria-label={l ? l.name : 'All'}>
        <header>
          <h2>{l ? l.name : 'All'}</h2><span>{`${open.length} open`}</span>
          {done.length > 0 && <button className="tksd" data-showdone="" aria-pressed={!!S.showDone}>{S.showDone ? 'Hide done' : 'Show done'}</button>}
          {l && <button className="ib" title="List settings" aria-label="List settings" aria-haspopup="menu" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); openListMenu(l.key, { left: r.left, right: r.right, top: r.top, bottom: r.bottom }) }}><Ic n="ellipsis" px={16} /></button>}
        </header>
        <div className="tkin2" key={l ? l.key : 'all'}>
          <Connect />
          {!l || l.kind === OWN ? (l || !by.get(OWN).offTasks) && <AddTask /> : l.writable && <AddIn l={l} />}
          {groups.map(([n, g]) => g.length > 0 && [!lone && <h3 key={n}>{n}</h3>, ...rows(sorted(g))])}
          {!open.length && <div className="tempty">Nothing to do</div>}
          {S.showDone && done.length > 0 && <><h3>Done</h3>{rows(done.sort(([a], [b]) => when(b) - when(a)))}</>}
        </div>
      </section>
      <Pop pop={pop} close={close} />
    </div>
  )
}
