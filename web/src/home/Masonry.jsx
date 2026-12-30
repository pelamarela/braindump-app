import { useLayoutEffect, useRef, useState, useCallback, useEffect } from 'react'
import { L } from '../core/start.js'
import Brick from './Brick.jsx'

// Pinterest-style columns: equal widths, each brick as tall as its content, each next brick goes
// into the shortest column (same rule as the old layoutMas). Columns are counted from the width
// (200px bricks, 14px gaps, at least 2). Heights are measured after drawing, and again when a
// picture arrives, because pictures change a brick's height.

// `lead` is something that always stays on top of the first column (Home's task list); `min` is the narrowest
// a column may get, and then one column is allowed too. With `wide` the lead takes two columns, and tiles go on under it;
// with `half` (a list in an opened Area) it takes half of them, whatever their number
const place = (ids, heights, n, gap, lead, span) => {
  const cols = Array.from({ length: n }, () => ({ ids: [], h: 0 }))
  if (lead) cols.slice(0, span).forEach(c => { c.h = lead + gap })
  ids.forEach(id => {
    const c = cols.reduce((a, b) => (b.h < a.h ? b : a))
    c.h += (c.ids.length ? gap : 0) + (heights[id] || 0)
    c.ids.push(id)
  })
  return cols.map(c => c.ids)
}

export default function Masonry({ items, canDrag, lead, min, wide: two, half }) {
  const X = L(), wide = two || half
  const ref = useRef(null)
  const [n, setN] = useState(0)
  const span = half ? Math.max(1, Math.round(n / 2)) : wide ? 2 : 1
  const [cols, setCols] = useState(null)
  const [, bump] = useState(0)
  const [leadH, setLeadH] = useState(0)
  const ids = items.map(i => i.id)
  const byId = new Map(items.map(i => [i.id, i]))

  // how many columns fit
  useLayoutEffect(() => {
    const el = ref.current
    const fit = () => Math.max(min ? 1 : 2, Math.floor((el.clientWidth + X.MAS_GAP) / ((min || X.MAS_W) + X.MAS_GAP)))
    const count = () => half ? fit() - fit() % 2 : fit() // an even number, so half is really half
    setN(count())
    const ro = new ResizeObserver(() => setN(count()))
    ro.observe(el)
    return () => ro.disconnect()
  }, [X.MAS_GAP, X.MAS_W, min, half])

  // after every draw: measure each brick and place them again; only redraw if the places changed
  useLayoutEffect(() => {
    if (!n) return
    const el = ref.current, heights = {}
    el.querySelectorAll(':scope > .mcol > .mini').forEach(t => { heights[t.dataset.rem || +t.dataset.id] = t.offsetHeight })
    const lh = lead ? el.querySelector('.mlead').offsetHeight : 0
    if (lh !== leadH) setLeadH(lh)
    const next = place(ids, heights, n, X.MAS_GAP, lh, span)
    if (JSON.stringify(next) !== JSON.stringify(cols)) setCols(next)
  })

  // the lead grew or shrank by itself (a task added, a name on two lines)
  useEffect(() => {
    const el = half && ref.current.querySelector('.mlead'); if (!el) return
    const ro = new ResizeObserver(() => bump(x => x + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [half, n])

  // a picture arrived: measure again a moment later (several arrive together)
  const timer = useRef(null)
  const onImg = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(() => bump(x => x + 1), 120) }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  // first draw, or bricks added or removed: start from simple left-to-right placement, then measure
  const known = cols ? new Set(cols.flat()) : null
  const fresh = !cols || cols.length !== n || known.size !== ids.length || ids.some(id => !known.has(id))
  const shown = fresh ? Array.from({ length: n || 1 }, (_, c) => ids.filter((_, k) => k % (n || 1) === c)) : cols

  return (
    <div className="mas" data-react="" ref={ref}>
      {n > 0 && lead && wide && <div className="mlead wide" style={{ '--n': n, '--span': span }}>{lead}</div>}
      {n > 0 && shown.map((col, c) => (
        <div className="mcol" key={c}>
          {lead && !wide && c === 0 && <div className="mlead">{lead}</div>}
          {lead && wide && c < span && <div aria-hidden="true" style={{ height: leadH }}></div>}
          {col.map(id => byId.get(id) && <Brick key={id} i={byId.get(id)} eager onImg={onImg} draggable={canDrag && canDrag(byId.get(id))} />)}
        </div>
      ))}
    </div>
  )
}
