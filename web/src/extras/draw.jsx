import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Chips, Pop, Manage, AreaSet, BulkBar, BulkPop } from './Extras.jsx'

// Small parts of the page that the old scripts ask to have (re)drawn. Each box gets its own React root.
const roots = new Map()
function draw(el, node) {
  let r = roots.get(el)
  if (!r) { el.innerHTML = ''; r = createRoot(el); roots.set(el, r) }
  flushSync(() => r.render(node))
}
function undraw(el) { const r = roots.get(el); if (r) { roots.delete(el); r.unmount() } }

let asV = 0
window.__extras = {
  chips: el => draw(el, <Chips />),
  pop: (el, opts, cur) => draw(el, <Pop opts={opts} cur={cur} />),
  manage: el => draw(el, <Manage />),
  areaSet: (el, id) => draw(el, <AreaSet key={++asV} id={id} />),
  bulk: el => draw(el, <BulkBar />),
  bulkPop: (el, k, list) => draw(el, <BulkPop k={k} list={list} />),
  undraw,
}
