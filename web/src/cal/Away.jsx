import { Ic } from '../common/bits.jsx'
import { awayHours, awayOn } from './data.js'
import { Pen } from './drawings.jsx'

// "Out of office" as a palm tree next to the date: drawn on Month, an icon elsewhere. Short hours (14–18), so they fit next to the date. Clicking opens the event.
export const Away = ({ k, open, pen }) => awayOn(k).map(e => {
  const h = awayHours(e, k), label = 'Out of office' + (h ? ', ' + h : '')
  return <button key={e.id + e.occ} className="kaw" style={{ '--cal': e.c.color }} title={label} aria-label={label} onClick={x => { x.stopPropagation(); open(e, x.currentTarget.getBoundingClientRect()) }}>{pen ? <Pen n="palm" /> : <Ic n="tree-palm" px={16} />}{h && <time>{h.replace(/:00/g, '').replace(' – ', '–').replace(/^(\d+)$/, '$1:00')}</time>}</button>
})
