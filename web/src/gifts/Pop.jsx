import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'

// A person's letter in their colour (light shade behind, dark letter)
export function Av({ p, size = 'sm' }) {
  if (!p) return null
  return <span className={'gav gav-' + size} style={{ '--pl': `var(--${p.color}-light)`, '--pd': `var(--${p.color}-dark)` }} aria-hidden="true">{(p.name || '?').charAt(0)}</span>
}

/* A small menu next to what opened it: { rect, items: [{ label, right, person, icon, on, act, danger }] }
   or a form for an occasion: { rect, form: { title, name, month, submit(name, month) } }.
   Closes on a click outside, Escape, or scrolling the page. A danger item asks for a second click. */
export function Pop({ pop, close }) {
  const ref = useRef(null)
  const [sure, setSure] = useState(null)
  const [at, setAt] = useState(null)
  useLayoutEffect(() => {
    if (!pop || !ref.current) return
    const r = pop.rect, w = ref.current.offsetWidth, h = ref.current.offsetHeight, gap = 8
    let x = pop.align === 'left' ? r.left : r.right - w, y = r.bottom + gap
    x = Math.max(gap, Math.min(x, innerWidth - w - gap))
    if (y + h > innerHeight - gap) y = Math.max(gap, r.top - h - gap)
    setAt({ x, y })
  }, [pop])
  useEffect(() => {
    if (!pop) return
    setSure(null)
    const out = e => { if (ref.current && !ref.current.contains(e.target)) close() }
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); close() } }
    const scroll = e => { if (ref.current && !ref.current.contains(e.target)) close() }
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key); document.addEventListener('scroll', scroll, true)
    const f = ref.current && ref.current.querySelector('input,button'); if (f) f.focus({ preventScroll: true })
    return () => { document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key); document.removeEventListener('scroll', scroll, true) }
  }, [pop, close])
  if (!pop) return null
  const style = at ? { left: at.x, top: at.y } : { left: -9999, top: 0 }
  return createPortal(
    <div className="gpop" ref={ref} style={style} role="menu" aria-label={pop.label || 'Menu'}>
      {pop.form ? <OccForm form={pop.form} close={close} /> : pop.items.map((it, k) => (
        <button key={k} role="menuitem" className={(it.danger && sure === k ? 'sure' : '') + (it.muted ? ' muted' : '')} onClick={() => {
          if (it.danger && sure !== k) { setSure(k); return }
          if (!it.keep) close()
          it.act()
        }}>
          {it.person && <Av p={it.person} />}
          {it.icon && <Ic n={it.icon} px={16} />}
          <span className="gpl">{it.danger && sure === k ? 'Click again to delete' : it.label}</span>
          {it.on && <Ic n="check" px={16} />}
          {it.right && <span className="gpr">{it.right}</span>}
        </button>
      ))}
    </div>, document.body)
}

// a new or changed occasion: its name and its month
function OccForm({ form, close }) {
  const X = L(), months = X.nextMonths(24)
  if (form.month && !months.includes(form.month)) months.unshift(form.month)
  const [name, setName] = useState(form.name || ''), [month, setMonth] = useState(form.month || months[0])
  const go = e => { e.preventDefault(); if (!name.trim()) return; close(); form.submit(name.trim(), month) }
  return (
    <form className="gform" onSubmit={go}>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="Name day, wedding…" aria-label="Occasion" autoComplete="off" maxLength={60} />
      <label className="gsel"><span>{X.monthShort(month)}</span><Ic n="chevron-down" px={16} />
        <select value={month} onChange={e => setMonth(e.target.value)} aria-label="Month">{months.map(k => <option key={k} value={k}>{X.monthShort(k)}</option>)}</select>
      </label>
      <button type="submit" className="gbtn" disabled={!name.trim()}>{form.button || 'Add'}</button>
    </form>
  )
}
