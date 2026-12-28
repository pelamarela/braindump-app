import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'

// a tag that exists keeps its own spelling, a new one is in small letters
export const clean = t => { const w = t.trim().toLowerCase(), l = L().S.tags.find(x => x.name.toLowerCase() === w); return l ? l.name : w }

// "Add tag" with suggestions from the tags already in use: click one, or arrow down and Enter.
// Enter (or a comma) without choosing keeps the typed word as a new tag. Escape closes the list.
// The one tag field of the app: an opened item, the Add window and Tags for several items all use it.
export default function TagInput({ id, has, add }) {
  const X = L(), ref = useRef(null)
  const [text, setText] = useState(''), [at, setAt] = useState(-1), [rect, setRect] = useState(null), [shut, setShut] = useState(false)
  const q = text.trim().toLowerCase()
  const found = !q || shut ? [] : X.S.tags.map(t => t.name).filter(t => !has.includes(t) && t.toLowerCase().includes(q))
    .sort((a, b) => b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q) || a.localeCompare(b)).slice(0, 6)
  const open = found.length > 0
  useLayoutEffect(() => { if (open) {
    const b = (ref.current.closest('.tagedit,.addareas') || ref.current).getBoundingClientRect(), high = found.length * 32 + 24
    // under the field, or above it when there is no room
    setRect({ left: b.left, width: Math.max(b.width, 200), ...(b.bottom + 8 + high > innerHeight ? { bottom: innerHeight - b.top + 8 } : { top: b.bottom + 8 }) })
  } }, [open, text])
  const take = t => { setText(''); setAt(-1); add(clean(t)) }
  const key = e => {
    if (e.key === 'ArrowDown' && open) { e.preventDefault(); setAt((at + 1) % found.length) }
    else if (e.key === 'ArrowUp' && open) { e.preventDefault(); setAt(at <= 0 ? found.length - 1 : at - 1) }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setShut(true) }
    else if ((e.key === 'Enter' || e.key === ',') && q) { e.preventDefault(); take(found[at] || text.trim()) }
  }
  return (
    <>
      <input id={id} ref={ref} value={text} placeholder="Add tag" aria-label="Add tag" autoComplete="off" role="combobox" aria-expanded={open} aria-controls={id + 'list'} aria-activedescendant={open && at >= 0 ? id + at : undefined}
        onChange={e => { setText(e.target.value); setAt(-1); setShut(false) }} onKeyDown={key} onBlur={() => setShut(true)} onFocus={() => setShut(false)} />
      {open && rect && createPortal(
        <div className="gpop tagsug" id={id + 'list'} role="listbox" aria-label="Tags" style={rect}>
          {found.map((t, k) => <button key={t} id={id + k} role="option" tabIndex={-1} aria-selected={k === at} className={k === at ? 'at' : ''} onMouseDown={e => e.preventDefault()} onClick={() => take(t)}><span className={'pill ' + X.tagClass(t)}>{t}</span></button>)}
        </div>, document.body)}
    </>
  )
}
