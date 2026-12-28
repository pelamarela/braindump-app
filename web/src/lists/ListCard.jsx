import { useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { cover } from '../home/Brick.jsx'
import { addRem, idOf, tickOf } from '../rem/data.js'
import { ListMark } from '../rem/RemHost.jsx'
import When, { under } from '../cal/When.jsx'
import { allTasks, areasOfList, keyOf, listByKey } from './data.js'

// How a task list looks, everywhere outside the Tasks page: one white card with the same rows. Home's task list, the
// groceries on Home, the lists in an opened Area and a list between other tiles are all made of these pieces.
// The circle with the icon is the same one as on the Tasks page.

const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/u
export const words = l => l.icon ? l.name : l.name.replace(EMOJI, '').trim()
export const Mark = ({ l, px }) => l.icon ? <Ic n={l.icon} px={px} /> : <span className="tkem">{(l.name.match(EMOJI) || [''])[0]}</span>
export const Circle = ({ l }) => <span className={'tkb1 ' + (l.item ? cover(l.item) : '')} style={l.shade && { '--cv-bg': `var(--${l.shade}-light)` }}><Mark l={l} px={16} /></span>

export const AddTask = () => (
  <div className="addt"><span className="tcheck ghost"></span><input id="taskin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></div>
)
// a new task in one list
export function AddIn({ l }) {
  const label = 'Add a task to ' + l.name
  const add = e => { const v = e.target.value.trim(); if (e.key !== 'Enter' || !v) return; e.target.value = ''; addRem(l.id, v) }
  return <div className="addt"><span className="tcheck ghost"></span>{l.kind === 'rem'
    ? <input placeholder="Add a task" aria-label={label} autoComplete="off" onKeyDown={add} />
    : <input data-listin={l.id} placeholder="Add a task" aria-label={label} autoComplete="off" />}</div>
}

// one task: tick, title, date, and where it is from (not inside its own list); on hover the names and the calendar.
// `flat` is a list between other tiles: only the tick works, a click opens the list
export function TaskLine({ i, setWhen, inList, flat }) {
  const X = L(), du = X.dueInfo(i.due)
  const home = inList && i.rem ? listByKey(keyOf(i)) : null, same = home ? areasOfList(home) : []
  const areas = X.areasOf(i).filter(a => X.areaById(a) && !same.includes(a))
  const tail = inList && !i.rem ? null : !areas.length ? !inList && i.rem && <span className="tarea" style={{ '--ac': i.l.color }}><ListMark l={i.l} px={12} /><span className="tn">{i.l.name}</span></span>
    : areas.map(a => <span key={a} className="tarea" style={{ '--ac': X.areaColor(a) }}><AreaMark id={a} px={12} /><span className="tn">{X.areaName(a)}</span></span>)
  // on hover the list always has its name too, "braindump" as much as any other
  const l = !inList && listByKey(keyOf(i))
  const from = l && <span className="tarea tfrom" title={l.name} style={{ '--ac': l.color || (l.shade ? `var(--${l.shade}-dark)` : 'var(--ink)') }}><Mark l={l} px={12} /><span className="tn">{words(l)}</span></span>
  return (
    <div className="irow" {...(flat ? {} : idOf(i))} draggable={!flat || undefined} title={i.title}>
      <button className="tcheck" {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
      <span className="inm">{i.title}</span>
      {du && <span className={'tdue ' + du.cls}>{du.txt}</span>}
      {tail}
      {/* on hover the same things with their names and the calendar, over the end of the row, so the row never changes height */}
      {!flat && <span className="iov">{from}{(inList || areas.length > 0) && tail}<button className="iwhen" aria-label={'Set a date: ' + i.title} title="Set a date" onClick={e => setWhen({ id: i.id, rect: under(e.currentTarget.closest('.irow')) })}><Ic n="calendar" px={16} /></button></span>}
    </div>
  )
}

// A named list as a card. `tasks`: which ones to show (default: all open ones); `fold`: { open, toggle } makes the header
// open and close it (groceries on Home); `live`: you can work in it (opened Areas), else it shows the first three.
const MANY = 20
export function ListCard({ l, tasks, fold, live, draggable, cls = '' }) {
  const X = L(), S = X.S, i = l.item, [when, setWhen] = useState(null), [more, setMore] = useState(false)
  const open = tasks || allTasks().filter(t => !t.done && keyOf(t) === l.key).sort(X.taskOrder)
  const most = fold ? Infinity : live ? MANY : 3, big = i ? S.lexp.has(i.id) : more, cut = big ? open : open.slice(0, most)
  const picked = i && S.multi.has(i.id), shut = fold && !fold.open, area = i && !live && X.areasOf(i).find(a => X.areaById(a))
  const name = <><Circle l={l} /><b>{words(l)}</b><em>{open.length}</em></>
  const box = i ? { 'data-id': i.id, 'data-droplist': live ? i.id : undefined, draggable: draggable || undefined } : { 'data-list': l.key, 'data-dropremlist': live && l.writable ? l.id : undefined }
  return (
    <div className={`ilist lcard ${cls}${i ? ' mini' : ''}${i && S.sel === i.id ? ' sel' : ''}${picked ? ' picked' : ''}`} {...box}>
      {fold ? <button className="lch" aria-expanded={fold.open} aria-label={`${l.name}, ${open.length}`} onClick={fold.toggle}>{name}<Ic n={fold.open ? 'chevron-up' : 'chevron-down'} px={16} /></button>
        : !i ? <div className="lch">{name}</div>
        : <div className="lch">{name}
          {area && <span className="lca"><AreaMark id={area} px={12} />{X.areaName(area)}</span>}
          <button className={'ib lpin' + (i.pinned ? ' on' : '')} data-pin={i.id} title={i.pinned ? 'Unpin' : 'Pin'} aria-label={i.pinned ? 'Unpin' : 'Pin'}><svg viewBox="0 0 24 24"><path d={X.STAR_PATH} /></svg></button>
          <span className="pick">{picked ? '✓' : ''}</span>
        </div>}
      {!shut && cut.map(t => <TaskLine key={t.id} i={t} setWhen={setWhen} inList flat={!fold && !live} />)}
      {!shut && open.length > most && <button className="lcm" data-lexp={i ? i.id : undefined} onClick={i ? undefined : () => setMore(!more)} aria-expanded={big}>{big ? 'Show less' : `${open.length - most} more`}</button>}
      {!shut && (fold || live) && l.writable && <AddIn l={l} />}
      {when && createPortal(<When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />, document.body)}
    </div>
  )
}

// naming a new list, as the first card of the Area
export const NewListCard = () => (
  <div className="ilist lcard">
    <div className="lch"><span className="tkb1"><Ic n="list-todo" px={16} /></span><input id="newlistin" placeholder="List name" aria-label="New list name" autoComplete="off" /><button className="lsave" data-savelist="">Save list</button></div>
  </div>
)
