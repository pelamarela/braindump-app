import { L } from '../core/start.js'
import { addDays, ask, covers, dayOf, fullOn, hourOn, keyOf, shown } from '../cal/data.js'
import { hourOf, rem } from '../rem/data.js'
import { cover } from '../home/Brick.jsx'
import { onHome } from '../home/Home.jsx'
import { ntf } from '../notify/data.js'

// The widget on the desktop and in Notification Centre (scripts/app/widget). It shows what the week on Home shows, from today on.
// The page hands the next two weeks to the Mac app, so the widget also works while braindump is closed.
// It is only for looking: nothing in it can be ticked or clicked (she asked, 28 Dec 2026).
const DAYS_ON = 14, MOST = 80

// colours as the widget can read them: "#rrggbb"
const pen = () => (pen.c ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }))
const hex = css => { const p = pen(); p.clearRect(0, 0, 1, 1); p.fillStyle = css; p.fillRect(0, 0, 1, 1); return '#' + [...p.getImageData(0, 0, 1, 1).data].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('') }
const seen = new Map()
function colour(id, make) {
  if (!seen.has(id)) {
    const el = document.createElement('i'); el.hidden = true; make(el); document.body.append(el)
    seen.set(id, hex(getComputedStyle(el).color)); el.remove()
  }
  return seen.get(id)
}
const ofCal = c => colour('c' + c, el => { el.style.setProperty('--cal', c); el.style.color = 'var(--cal-line)' })
const ofItem = i => { const c = cover(i); return colour(c, el => { el.className = c; el.style.color = 'var(--cv-bg)' }) }

// exported for tests: made-up events, tasks and items in, the widget's list out
export function planOf({ from, events, items, calColour = ofCal, itemColour = ofItem, hour = hourOf }) {
  const out = []
  for (let n = 0; n < DAYS_ON && out.length < MOST; n++) {
    const day = addDays(from, n), k = keyOf(day)
    events.filter(e => covers(e, k)).sort((x, y) => (fullOn(y, k) ? 1 : 0) - (fullOn(x, k) ? 1 : 0) || x.start - y.start || x.title.localeCompare(y.title))
      .forEach(e => out.push({ key: `e:${e.id}@${e.occ}`, day: k, kind: 'event', title: e.title || 'No name', time: hourOn(e, k), end: fullOn(e, k) ? addDays(day, 1).getTime() : e.end, icon: e.c.icon, color: calColour(e.c.color) }))
    // work tasks are not in here: the Mac app reads their file itself (scripts/app/workfeed.swift)
    items.filter(i => i.due === k && !i.done).sort((x, y) => (x.kind === 'todo' ? 0 : 1) - (y.kind === 'todo' ? 0 : 1) || x.created_at - y.created_at)
      .forEach(i => { const task = i.kind === 'todo'; out.push({ key: i.rem ? i.id : (task ? 't:' : 'i:') + i.id, day: k, kind: task ? 'task' : 'item', title: i.title || 'No name', time: hour(i) || '', ...(task ? {} : { color: itemColour(i) }) }) })
  }
  return out.slice(0, MOST)
}

let last = ''
function send() {
  const X = L(); if (!(X && X.S && X.S.listPrefs && ntf.events)) return
  const list = planOf({ from: dayOf(keyOf(new Date())), events: ntf.events.filter(e => shown(e.cal)), items: [...X.S.items.filter(i => !i.in_import), ...rem.items].filter(i => i.due && onHome(X, i)) })
  const s = JSON.stringify(list); if (s === last) return
  last = s; ask({ op: 'wdgPlan', list }).catch(() => { last = '' })
}
export function startWdg() {
  if (!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.calendar)) return
  addEventListener('blur', send)
  // reminders need a moment to load; a list without them would take them off the widget
  setTimeout(() => { send(); setInterval(send, 5000) }, 4000)
}
