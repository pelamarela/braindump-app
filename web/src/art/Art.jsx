import { useEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { ask } from '../cal/data.js'
import { Button } from '../ui/ui.jsx'

// The live artifact in an opened item. The Mac app lays the real page over this box (scripts/app/artifact.swift);
// here is only its place, and the last picture of it while it loads or while something of braindump's lies on top.
const native = () => !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.calendar)
const say = m => ask(m).catch(() => {})
export const isArtifact = u => /^https:\/\/claude\.(ai|site)\/(public\/|code\/)?artifacts?\/[\w-]+/.test(String(u || '').trim())

let open = null // the artifact that is on screen: the panel is drawn anew after every change, the page must not reload
let closing = 0
const told = new Set()
window.__artTold = d => {
  if (open !== d.id) return
  told.forEach(f => f(d))
  if (!d.picture) return
  const bytes = Uint8Array.from(atob(d.picture), c => c.charCodeAt(0))
  fetch(`/api/items/${d.id}/picture`, { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-title': encodeURIComponent((d.title || '').replace(/ [-–] Claude$/, '')) }, body: bytes })
    .then(r => r.ok ? r.json() : null).then(i => {
      const X = L(), k = X.S.items.findIndex(x => x.id === d.id); if (!i || !i.id || k < 0) return
      const named = X.S.items[k].title !== i.title
      X.S.items[k] = i; X.refreshLists()
      if (named && X.S.sel === i.id) X.openPanel(i.id)
    }).catch(() => {})
}

let shown = false
export default function Artifact({ i }) {
  const box = useRef(null), [state, setState] = useState(open === i.id && shown ? 'shown' : 'wait')
  const mac = native()
  const load = () => { const r = spot(box.current); shown = false; setState('wait'); say({ op: 'art-open', id: i.id, url: i.url, ...r }) }
  useEffect(() => {
    if (!mac) return
    clearTimeout(closing)
    const hear = d => { if (d.shown) { shown = true; setState('shown') } if (d.failed) { shown = false; setState('failed') } }
    told.add(hear)
    if (open !== i.id) { open = i.id; load() }
    let last = ''
    const panel = document.getElementById('panel'); let seen = false // the panel opens just after this is drawn
    const put = () => {
      if (panel.classList.contains('open')) seen = true
      else { if (seen && open === i.id) { open = null; shown = false; say({ op: 'art-close' }) } return } // a closed panel stays drawn
      const r = spot(box.current), s = JSON.stringify(r); if (s !== last) { last = s; say({ op: 'art-place', ...r }) }
    }
    put()
    const eye = new ResizeObserver(put); eye.observe(box.current)
    const change = new MutationObserver(put); change.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] }) // a window or menu opening on top
    const t = setInterval(put, 200) // and whatever moves without a change in the page
    return () => {
      told.delete(hear); eye.disconnect(); change.disconnect(); clearInterval(t)
      closing = setTimeout(() => { open = null; shown = false; say({ op: 'art-close' }) }, 0)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="artslot" ref={box}>
      {i.image && <img src={i.image} alt="" />}
      {!mac && <p>The live page shows in the Mac app</p>}
      {mac && state === 'wait' && !i.image && <p role="status">Loading</p>}
      {mac && state === 'failed' && <p role="alert">The artifact did not load. Check the internet connection. <Button onClick={load}>Try again</Button></p>}
    </div>
  )
}

// where the box is, and whether something else on the page (Search, Add, a menu) lies over it
function spot(el) {
  const r = el.getBoundingClientRect()
  let covered = false
  for (let a = 1; a < 12 && !covered; a++) for (let b = 1; b < 10; b++) {
    const t = document.elementFromPoint(r.left + r.width * a / 12, r.top + r.height * b / 10)
    if (t && !el.contains(t) && !t.contains(el)) { covered = true; break }
  }
  return { x: r.left, y: r.top, w: r.width, h: r.height, covered }
}
