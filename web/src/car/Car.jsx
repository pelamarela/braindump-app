import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Car chats: a link like /#car=<encoded lines> opens a check, then adds the items.
// One item per line. "t: " = to-do, "n: " = note (no prefix = to-do).
// Text after " :: " on a line is the item's note/body. Every item gets the tag "from car".
function readHash() {
  const m = /^#car=(.+)$/s.exec(location.hash)
  if (!m) return null
  let raw = m[1]
  try { raw = decodeURIComponent(raw) } catch { /* use as is */ }
  const items = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    let kind = 'todo'
    const p = /^(t|n|todo|note)\s*:\s*/i.exec(l)
    if (p) { kind = /^n/i.test(p[1]) ? 'note' : 'todo'; l = l.slice(p[0].length) }
    const [title, ...rest] = l.split(' :: ')
    return { kind, title: title.trim().slice(0, 300), body: rest.join(' :: ').trim() }
  }).filter(i => i.title)
  history.replaceState(null, '', location.pathname + location.search)
  if (!items.length) return null
  const key = 'car-imported:' + raw
  return { items, key, before: localStorage.getItem(key) }
}

function Check({ data, onClose }) {
  const { items, key, before } = data
  const [on, setOn] = useState(() => items.map(() => true))
  const [state, setState] = useState(null) // null, 'adding', or how many failed
  const yes = useRef(null)
  useEffect(() => { requestAnimationFrame(() => yes.current && yes.current.focus()) }, [])
  const n = on.filter(Boolean).length

  const add = async () => {
    setState('adding')
    let failed = 0
    for (const it of items.filter((_, k) => on[k])) {
      try {
        const r = await fetch('/api/items', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ kind: it.kind, title: it.title, text: it.body, tags: ['from car'] }) })
        if (!r.ok) failed++
      } catch { failed++ }
    }
    if (failed) { setState(failed); return }
    localStorage.setItem(key, String(Date.now()))
    location.reload()
  }

  return createPortal(
    <div className="scrim open" id="carScrim" onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <div className="modal carimp" role="dialog" aria-modal="true" aria-labelledby="carH">
        <h2 id="carH">From the car</h2>
        {before && <p className="carwarn">{`Already added on ${new Date(+before).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. Adding again makes copies.`}</p>}
        <ul>
          {items.map((it, k) => (
            <li key={k}><label>
              <input type="checkbox" checked={on[k]} data-n={k} onChange={e => { const c = e.target.checked; setOn(o => o.map((v, j) => j === k ? c : v)) }} />
              <span><b>{it.title}</b>{it.body && <small>{it.body}</small>}</span>
              <em>{it.kind === 'note' ? 'Note' : 'To-do'}</em>
            </label></li>
          ))}
        </ul>
        <div className="carfoot">
          <button className="btn b-plain" type="button" id="carNo" onClick={onClose}>Cancel</button>
          <button className="btn" type="button" id="carYes" ref={yes} disabled={state === 'adding' || !n} onClick={add}>
            {state === 'adding' ? 'Adding…' : typeof state === 'number' ? `${state} not added. Try again` : `Add ${n}`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function Car() {
  const [data, setData] = useState(null)
  const showing = useRef(false)
  useEffect(() => {
    const look = () => {
      if (showing.current) return
      const d = readHash()
      if (d) { showing.current = true; setData(d) }
    }
    look()
    window.addEventListener('hashchange', look)
    return () => window.removeEventListener('hashchange', look)
  }, [])
  if (!data) return null
  return <Check data={data} onClose={() => { showing.current = false; setData(null) }} />
}
