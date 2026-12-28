import { useReducer, useState } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { DAYS, MONTHS, addDays, dayOf, keyOf, weekStart } from './data.js'
import { Float } from './Event.jsx'
import { isRem, remById, saveRem } from '../rem/data.js'

// When: a day from a calendar, and the Horizon above it. Opens from a task in the Inbox and from an opened item.
export const euDate = k => { const d = dayOf(k); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}` }
// just below what was clicked, on the same left edge
export const under = el => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.left - 8, top: b.bottom + 8, bottom: b.bottom } }

export default function When({ id, rect, close, changed }) {
  const X = L(), own = !isRem(id), i = own ? X.item(id) : remById(id), today = X.todayStr()
  const [, redraw] = useReducer(x => x + 1, 0)
  const [at, setAt] = useState(() => { const d = dayOf((i && i.due) || today); return new Date(d.getFullYear(), d.getMonth(), 1) })
  if (!i) return null
  const save = f => { if (!own) { saveRem(id, f); return } X.patch(id, f); X.refreshLists(); if (changed) changed() }
  const pick = due => { close(); save({ due }) }
  const step = n => setAt(new Date(at.getFullYear(), at.getMonth() + n, 1))
  const from = weekStart(at), last = new Date(at.getFullYear(), at.getMonth() + 1, 0), days = []
  for (let d = from; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d)
  return (
    <Float rect={rect} label={'When: ' + i.title} close={close}>
      {own && <div className="ksg whz" role="group" aria-label="Horizon">
        {X.S.horizons.map(h => { const on = i.horizon_id === h.id; return <button key={h.id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => { save({ horizon_id: on ? null : h.id }); redraw() }}>{h.name}</button> })}
      </div>}
      <div className="whm">
        <b>{MONTHS[at.getMonth()]} {at.getFullYear()}</b>
        <button className="kib" aria-label="Previous month" onClick={() => step(-1)}><Ic n="chevron-left" px={16} /></button>
        <button className="kib" aria-label="Next month" onClick={() => step(1)}><Ic n="chevron-right" px={16} /></button>
      </div>
      <div className="whg">
        {DAYS.map(d => <small key={d}>{d}</small>)}
        {days.map(d => {
          const k = keyOf(d)
          return <button key={k} className={(d.getMonth() !== at.getMonth() ? 'out ' : '') + (k === today ? 'now ' : '') + (k === i.due ? 'sel' : '')} aria-label={euDate(k)} aria-pressed={k === i.due} onClick={() => pick(k)}>{d.getDate()}</button>
        })}
      </div>
      {i.due && <div className="whc"><button onClick={() => pick(null)}>Clear date</button></div>}
    </Float>
  )
}
