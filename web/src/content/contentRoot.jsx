import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import Home from '../home/Home.jsx'
import Library from '../library/Library.jsx'
import Tasks from '../tasks/Tasks.jsx'
import Calendar from '../cal/Calendar.jsx'
import Bored from '../bored/Bored.jsx'
import Shop from '../shop/Shop.jsx'
import Gifts from '../gifts/Gifts.jsx'
import Notify from '../notify/Notify.jsx'
import { Manage } from '../extras/Extras.jsx'
import Brand from '../brand/Brand.jsx'
import Pregled from '../pregled/Pregled.jsx'
import Panel from '../panel/Panel.jsx'
import BoardFrame from '../board/BoardFrame.jsx'

// The middle area (#content). Every page is drawn here by React. A board is the one special case: its
// drawing engine adds its own floating bars next to the frame, so a board always gets a fresh start and
// the box is emptied when it closes.

let root = null, current = null, n = 0, boardOpen = false

function off() {
  if (root) { const r = root; root = null; current = null; r.unmount() }
  if (boardOpen) { boardOpen = false; document.getElementById('content').innerHTML = '' }
}

function show(Page) {
  if (boardOpen) off()
  const c = document.getElementById('content')
  if (!root) { c.innerHTML = ''; root = createRoot(c) }
  current = Page
  flushSync(() => root.render(<Page v={++n} />))
}

window.__reactContent = {
  home: () => show(Home),
  library: () => show(Library),
  tasks: () => show(Tasks),
  calendar: () => show(Calendar),
  bored: () => show(Bored),
  shop: () => show(Shop),
  gifts: () => show(Gifts),
  brand: () => show(Brand),
  pregled: () => show(Pregled),
  notify: () => show(Notify),
  manage: () => show(Manage),
  board: id => {
    off()
    const c = document.getElementById('content')
    c.innerHTML = ''; root = createRoot(c); boardOpen = true
    current = () => <BoardFrame id={id} />
    flushSync(() => root.render(<BoardFrame id={id} />))
  },
  on: () => !!root,
  redraw: () => { if (boardOpen) return; const Page = current; if (root && Page) flushSync(() => root.render(<Page v={++n} />)) },
  off,
}

// The item panel (#panel) is drawn by React too, fresh each time it is opened
let proot = null, pv = 0
window.__panelShow = id => {
  const p = document.getElementById('panel')
  if (!proot) { p.innerHTML = ''; proot = createRoot(p) }
  flushSync(() => proot.render(<Panel id={id} v={++pv} />))
}
