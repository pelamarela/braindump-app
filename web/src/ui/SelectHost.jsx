import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ic } from '../common/bits.jsx'
import { FieldBox } from './ui.jsx'

// braindump's own open list for every <select> in the app, wherever it is written. The <select> stays the real field (its
// value, its change event); only the Mac's grey list is replaced. data-find="Area" on a <select> adds a search on top.
const MANY = 8
const depth = t => { const m = /^(— )+/.exec(t); return m ? m[0].length / 2 : 0 }
const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
const touch = () => matchMedia('(pointer:coarse)').matches

export default function SelectHost() {
  const [open, setOpen] = useState(null), [q, setQ] = useState(''), [at, setAt] = useState(0), [pos, setPos] = useState(null)
  const box = useRef(null), now = useRef({})
  const all = open ? [...open.el.options].map((o, k) => ({ k, text: o.text.replace(/^(— )+/, ''), d: depth(o.text), off: o.disabled, value: o.value })).filter(o => !(o.value === '' && /^Add /i.test(o.text))) : [] // "Add area" is only the field's own words
  const find = open && open.el.dataset.find, search = find && all.length > MANY, w = q.trim().toLowerCase()
  const list = w ? all.filter(o => o.value !== '' && o.text.toLowerCase().includes(w)) : all
  const close = back => {
    const el = now.current.open && now.current.open.el; if (!el) return
    now.current.open = null
    el.removeAttribute('data-open'); el.removeAttribute('aria-expanded'); setOpen(null); setPos(null)
    if (back && el.isConnected) el.focus({ preventScroll: true })
  }
  const choose = o => {
    if (!o || o.off) return
    const el = now.current.open.el; close(true)
    if (!el.isConnected || el.selectedIndex === o.k) return
    setValue.call(el, o.value); el.selectedIndex = o.k
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  Object.assign(now.current, { list, at, search, close, choose })

  useEffect(() => {
    const show = el => {
      setQ(''); setAt(Math.max(0, el.options[0] && el.options[0].value === '' && /^Add /i.test(el.options[0].text) ? el.selectedIndex - 1 : el.selectedIndex)); setPos(null)
      el.setAttribute('data-open', ''); el.setAttribute('aria-expanded', 'true')
      now.current.open = { el }; setOpen({ el })
    }
    const sel = e => { const el = e.target.closest && e.target.closest('select'); return el && !el.disabled && !el.multiple && !touch() ? el : null }
    const inside = e => box.current && box.current.contains(e.target)
    let typed = '', last = 0
    // first of all listeners, so that a click in the list never counts as a click outside the window under it
    const down = e => {
      const n = now.current
      if (n.open) {
        if (inside(e) && e.target.closest('input')) { e.stopPropagation(); return }
        e.preventDefault(); e.stopPropagation(); return
      }
      const el = e.type === 'mousedown' && e.button === 0 && sel(e)
      if (el) { e.preventDefault(); el.focus({ preventScroll: true }); show(el) }
    }
    const click = e => {
      const n = now.current; if (!n.open) return
      e.preventDefault(); e.stopPropagation()
      if (!inside(e)) return // the first click on the field itself
      const b = e.target.closest('[data-o]')
      if (b) n.choose(n.list.find(o => o.k === +b.dataset.o)); else if (e.target.closest('.ddback')) n.close(true)
    }
    const key = e => {
      const n = now.current, el = sel(e)
      if (!n.open) {
        if (el && !e.metaKey && !e.ctrlKey && [' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); show(el) }
        return
      }
      if (e.isComposing) return
      const step = d => { let k = n.at; do k += d; while (n.list[k] && n.list[k].off); if (n.list[k]) setAt(k) }
      const does = { ArrowDown: () => step(1), ArrowUp: () => step(-1), Home: () => setAt(0), End: () => setAt(n.list.length - 1), Enter: () => n.choose(n.list[n.at]), Escape: () => n.close(true), Tab: () => n.close(true) }[e.key]
      e.stopPropagation()
      if (does) { e.preventDefault(); does(); return }
      if (n.search || e.metaKey || e.ctrlKey) return
      e.preventDefault()
      if (e.key === ' ') { n.choose(n.list[n.at]); return }
      if (e.key.length !== 1) return
      typed = Date.now() - last < 700 ? typed + e.key.toLowerCase() : e.key.toLowerCase(); last = Date.now()
      const k = n.list.findIndex(o => o.text.toLowerCase().startsWith(typed)); if (k >= 0) setAt(k)
    }
    const scroll = e => { if (now.current.open && inside(e)) e.stopPropagation() }
    const away = () => now.current.close(false)
    const on = [['pointerdown', down], ['mousedown', down], ['click', click], ['keydown', key], ['scroll', scroll]]
    on.forEach(([t, f]) => addEventListener(t, f, true)); addEventListener('resize', away); addEventListener('blur', away)
    return () => { on.forEach(([t, f]) => removeEventListener(t, f, true)); removeEventListener('resize', away); removeEventListener('blur', away) }
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const r = (open.el.closest('.fbox') || open.el).getBoundingClientRect(), gap = 8, width = Math.max(r.width, 160)
    const under = innerHeight - r.bottom - gap * 2, over = r.top - gap * 2, up = under < Math.min(200, list.length * 32 + 8) && over > under
    setPos({ minWidth: width, maxWidth: Math.max(width, 320), left: Math.max(gap, Math.min(r.left, innerWidth - width - gap)), maxHeight: Math.min(328, up ? over : under), ...(up ? { bottom: innerHeight - r.top + gap } : { top: r.bottom + gap }) })
  }, [open])
  useLayoutEffect(() => { const b = box.current && box.current.querySelector('.at'); if (b) b.scrollIntoView({ block: 'nearest' }) }, [at, pos])
  useLayoutEffect(() => { if (pos && search) box.current.querySelector('input').focus({ preventScroll: true }) }, [pos, search])
  if (!open) return null
  return createPortal(
    <div ref={box}>
      <div className="ddback"></div>
      <div className="gpop ddl" style={pos || { left: -9999, top: 0 }}>
        {search && <FieldBox icon="search"><input value={q} onChange={e => { setQ(e.target.value); setAt(0) }} placeholder="Search" aria-label={'Search ' + find} autoComplete="off" /></FieldBox>}
        <div role="listbox" aria-label={open.el.getAttribute('aria-label') || undefined}>
          {list.map((o, k) => <div key={o.k} data-o={o.k} role="option" aria-selected={o.k === open.el.selectedIndex} aria-disabled={o.off || undefined} className={k === at ? 'at' : ''} style={!w && o.d ? { paddingLeft: 12 + o.d * 20 } : undefined} onPointerMove={() => k !== at && setAt(k)}><span>{o.text}</span>{o.k === open.el.selectedIndex && <Ic n="check" px={16} />}</div>)}
          {!list.length && <p>{`No ${find} with this name`}</p>}
        </div>
      </div>
    </div>, document.body)
}
