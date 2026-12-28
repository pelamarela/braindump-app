import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { cover } from '../home/Brick.jsx'
import { addRem, idOf, tickOf } from '../rem/data.js'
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

// a name you change right in the row (groceries on Home): click it and type. Enter or a click elsewhere saves, Escape
// takes it back, and an empty name stays as it was. The rest of the item opens with a right click.
function EditName({ i, on, set }) {
  const ref = useRef(null), at = useRef(null)
  useLayoutEffect(() => {
    if (!on) return
    const el = ref.current, sel = getSelection(); el.focus()
    let r = at.current && document.caretRangeFromPoint && document.caretRangeFromPoint(...at.current)
    if (!r || !el.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(el); r.collapse(false) }
    sel.removeAllRanges(); sel.addRange(r)
  }, [on])
  const done = () => {
    const el = ref.current, v = el.textContent.replace(/\s+/g, ' ').trim(); set(false)
    if (!v || v === i.title) { el.textContent = i.title; return }
    L().patch(i.id, { title: v })
  }
  const key = e => {
    if (!on) { if (e.key === 'Enter') { e.preventDefault(); at.current = null; set(true) } return }
    e.stopPropagation()
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); ref.current.blur() }
    if (e.key === 'Escape') { e.preventDefault(); ref.current.textContent = i.title; ref.current.blur() }
  }
  return <span ref={ref} className="inm ined" role="textbox" tabIndex={0} aria-label={'Name: ' + i.title} contentEditable={on ? 'plaintext-only' : undefined} suppressContentEditableWarning spellCheck={false}
    onClick={e => { if (!on) { at.current = [e.clientX, e.clientY]; set(true) } }} onKeyDown={key} onBlur={() => on && done()}>{i.title}</span>
}

// one task: tick, title, date and its Areas; on hover their names and the calendar.
// `flat` is a list between other tiles: only the tick works, a click opens the list
export function TaskLine({ i, setWhen, inList, flat, edit }) {
  const [on, setOn] = useState(false), X = L(), du = X.dueInfo(i.due)
  const home = inList && i.rem ? listByKey(keyOf(i)) : null, same = home ? areasOfList(home) : []
  const areas = X.areasOf(i).filter(a => X.areaById(a) && !same.includes(a))
  // only its Areas, never the list it is in (she asked, 28 Dec)
  const tail = (!inList || i.rem) && areas.map(a => <span key={a} className="tarea" style={{ '--ac': X.areaColor(a) }}><AreaMark id={a} px={12} /><span className="tn">{X.areaName(a)}</span></span>)
  return (
    <div className="irow" {...(flat ? {} : idOf(i))} draggable={on ? false : !flat || undefined} title={edit ? undefined : i.title}>
      <button className="tcheck" {...tickOf(i)} aria-label={'Done: ' + i.title}></button>
      {edit ? <EditName key={i.title} i={i} on={on} set={setOn} /> : <span className="inm">{i.title}</span>}
      {du && <span className={'tdue ' + du.cls}>{du.txt}</span>}
      {tail}
      {/* on hover the same things with their names and the calendar, over the end of the row, so the row never changes height */}
      {!flat && <span className="iov">{tail}<button className="iwhen" aria-label={'Set a date: ' + i.title} title="Set a date" onClick={e => setWhen({ id: i.id, rect: under(e.currentTarget.closest('.irow')) })}><Ic n="calendar" px={16} /></button></span>}
    </div>
  )
}

// A named list as a card. `tasks`: which ones to show (default: all open ones); `fold`: { open, toggle } makes the header
// open and close it (groceries on Home, drawn as a receipt in the list's own colour, only its name until you open it); `live`: you can work in it (opened Areas), else it shows the first three.
const MANY = 20
export function ListCard({ l, tasks, fold, live, draggable, cls = '' }) {
  const X = L(), S = X.S, i = l.item, [when, setWhen] = useState(null), [more, setMore] = useState(false)
  const open = tasks || allTasks().filter(t => !t.done && keyOf(t) === l.key).sort(X.taskOrder)
  const most = fold ? Infinity : live ? MANY : 3, big = i ? S.lexp.has(i.id) : more, cut = big ? open : open.slice(0, most)
  const picked = i && S.multi.has(i.id), shut = fold && !fold.open, area = i && !live && X.areasOf(i).find(a => X.areaById(a))
  const name = <><Circle l={l} /><b>{words(l)}</b><em>{open.length}</em></>
  const box = i ? { 'data-id': i.id, 'data-droplist': live ? i.id : undefined, draggable: draggable || undefined } : { 'data-list': l.key, 'data-dropremlist': live && l.writable ? l.id : undefined }
  return (
    <div style={fold && { '--rc': `var(--${l.shade || 'teal'}-light)`, '--rd': `var(--${l.shade || 'teal'}-dark)` }} className={`ilist lcard ${fold ? 'rcp ' : ''}${cls}${i ? ' mini' : ''}${i && S.sel === i.id ? ' sel' : ''}${picked ? ' picked' : ''}`} {...box}>
      {fold ? <button className="lch" aria-expanded={fold.open} aria-label={`${l.name}, ${open.length}`} onClick={fold.toggle}><b>{words(l)}</b><em>{open.length}</em><Ic n={fold.open ? 'chevron-up' : 'chevron-down'} px={16} /></button>
        : !i ? <div className="lch">{name}</div>
        : <div className="lch">{name}
          {area && <span className="lca"><AreaMark id={area} px={12} />{X.areaName(area)}</span>}
          <button className={'ib lpin' + (i.pinned ? ' on' : '')} data-pin={i.id} title={i.pinned ? 'Unpin' : 'Pin'} aria-label={i.pinned ? 'Unpin' : 'Pin'}><svg viewBox="0 0 24 24"><path d={X.STAR_PATH} /></svg></button>
          <span className="pick">{picked ? '✓' : ''}</span>
        </div>}
      {!shut && cut.map(t => <TaskLine key={t.id} i={t} setWhen={setWhen} inList flat={!fold && !live} edit={!!fold && l.writable} />)}
      {!shut && open.length > most && <button className="lcm" data-lexp={i ? i.id : undefined} onClick={i ? undefined : () => setMore(!more)} aria-expanded={big}>{big ? 'Show less' : `${open.length - most} more`}</button>}
      {!shut && (fold || live) && l.writable && <AddIn l={l} />}
      {when && createPortal(<When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />, document.body)}
    </div>
  )
}

// naming a new list, as the first card of the Area
export const NewListCard = () => (
  <div className="ilist lcard">
    <div className="lch"><span className="tkb1"><Ic n="list-todo" px={16} /></span><input id="newlistin" placeholder="List name" aria-label="New list name" autoComplete="off" /><button className="btn b-sm" data-savelist="">Save list</button></div>
  </div>
)
