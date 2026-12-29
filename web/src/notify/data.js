import { L } from '../core/start.js'
import { __late } from '../core/late.js'
import { allLists, allTasks, keyOf as listKeyOf } from '../lists/data.js'
import { DAYS, MONTHS, addDays, ask, dayOf, hm, keyOf, mon3, shortName, tidy } from '../cal/data.js'
import { hourOf, onRem, openRem, remById, saveRem } from '../rem/data.js'

// Notifications: which banner comes when. The page works out the list of coming banners and hands all of it to the Mac app
// (scripts/app/notify.swift), which gives it to macOS, so banners also come while braindump is closed.
// The settings (the Notifications page) are kept on this Mac, like the calendars you hide.

/* ---------- settings ---------- */
export const SOUNDS = ['Glass', 'Ping', 'Pop', 'Purr', 'Submarine', '']
export const HOURS = Array.from({ length: 24 }, (_, h) => h + ':00')
export const LATER = [['10', '10 min'], ['30', '30 min'], ['60', '1 hour'], ['180', '3 hours'], ['tomorrow', 'Tomorrow']]
const EARLY = [['5', '5 min before'], ['10', '10 min before'], ['30', '30 min before'], ['60', '1 hour before'], ['1440', '1 day before']]
export const KINDS = [
  { k: 'events', name: 'Events', icon: 'calendar', shade: 'blue', when: [['0', 'At the start'], ...EARLY, ['own', 'The event’s own alert']] },
  { k: 'tasks', name: 'Tasks', icon: 'list-checks', shade: 'green', when: [['0', 'At the time'], ...EARLY] },
  { k: 'items', name: 'Items with a date', icon: 'calendar-clock', shade: 'yellow', when: [['0', 'On the day'], ['1', '1 day before'], ['7', '1 week before']] },
  { k: 'gifts', name: 'Gifts', icon: 'gift', shade: 'pink', when: [['month', '1 month before'], ['14', '2 weeks before'], ['first', 'On the 1st of the month']] },
]
const FIRST = {
  events: { on: true, when: '10', sound: 'Glass' }, tasks: { on: true, when: '0', sound: 'Glass' },
  items: { on: true, when: '0', sound: 'Glass' }, gifts: { on: true, when: 'month', sound: 'Glass' },
  offCals: [], offLists: [], hour: '9:00', hourWas: '9:00', later: '60', laterWas: '60', quiet: { on: true, from: '22:00', to: '8:00' },
}
const KEY = 'bd-notify'
function read() {
  let o; try { o = JSON.parse(localStorage.getItem(KEY)) || {} } catch { o = {} }
  const s = { ...FIRST, ...o }
  for (const k of ['events', 'tasks', 'items', 'gifts', 'quiet']) s[k] = { ...FIRST[k], ...o[k] }
  return s
}
// what the page draws from
export const ntf = { access: 'none', set: read(), cals: [], events: null, error: '' }
const subs = new Set(), tell = () => subs.forEach(f => f())
export const onNtf = f => { subs.add(f); return () => { subs.delete(f) } }
export function change(k, v) {
  const old = ntf.set[k]
  ntf.set = { ...ntf.set, [k]: old && typeof old === 'object' && !Array.isArray(old) ? { ...old, ...v } : v }
  try { localStorage.setItem(KEY, JSON.stringify(ntf.set)) } catch { /* ignore */ }
  tell(); send()
}
export const flipIn = (k, id) => { const a = ntf.set[k]; change(k, a.includes(id) ? a.filter(x => x !== id) : [...a, id]) }

/* ---------- which banner comes when ---------- */
const MIN = 60000, DAY = 1440
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const onDay = (day, m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60).getTime()

// Quiet hours: a banner waits until they end. If that is too late (the thing has started by then), it comes just before they begin.
export function quietly(at, end, q) {
  if (!q.on) return at
  const a = mins(q.from), z = mins(q.to), d = new Date(at), m = d.getHours() * 60 + d.getMinutes()
  if (a === z || !(a < z ? m >= a && m < z : m >= a || m < z)) return at
  const eve = a > z && m < z // after midnight: they began yesterday
  const after = onDay(a > z && !eve ? addDays(d, 1) : d, z)
  return after <= end ? after : onDay(eve ? addDays(d, -1) : d, a) - MIN
}
// "Today", "Tomorrow" or "Fri 1 Jan", seen from the moment the banner shows
function dayWord(ms, at) {
  const d = new Date(ms), k = keyOf(d), t = new Date(at)
  return k === keyOf(t) ? 'Today' : k === keyOf(addDays(t, 1)) ? 'Tomorrow' : `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${mon3(d)}`
}
const endOf = day => addDays(day, 1).getTime() - 1

// everything between now and `until`, soonest first: { id, key, kind, at, title, body, sound }
export function plan({ now, until, set, events = [], tasks = [], items = [], gifts = [] }) {
  // Off: what has no hour gets no banner (all-day events, tasks with only a day, items and gifts)
  const out = [], noHour = set.hour === 'off', hour = noHour ? 0 : mins(set.hour)
  const put = (kind, key, at, end, title, body, more) => {
    const t = quietly(at, end, set.quiet)
    if (t > now && t <= until) out.push({ id: key, key, kind, at: t, title: title || 'No name', body: body(t), sound: set[kind].sound, ...more })
  }
  if (set.events.on) for (const e of events) {
    if (set.offCals.includes(e.cal)) continue
    const w = set.events.when, day = new Date(e.start), early = w === 'own' ? e.alert : +w
    if (early == null || (noHour && e.allDay && w !== 'own')) continue
    const at = w === 'own' || !e.allDay ? e.start - early * MIN : onDay(addDays(day, early >= DAY ? -1 : 0), hour)
    put('events', `e:${e.id}@${e.occ}`, at, e.allDay ? endOf(day) : e.start, e.title,
      t => [e.allDay ? dayWord(e.start, t) : `${dayWord(e.start, t)}, ${hm(e.start)} – ${hm(e.end)}`, e.place].filter(Boolean).join('\n'), { start: e.start })
  }
  if (set.tasks.on) for (const i of tasks) {
    if (i.done || !i.due || set.offLists.includes(i.list) || (noHour && !i.time)) continue
    const early = +set.tasks.when, day = dayOf(i.due), start = i.time ? onDay(day, mins(i.time)) : 0
    put('tasks', i.key, start ? start - early * MIN : onDay(addDays(day, early >= DAY ? -1 : 0), hour), start || endOf(day), i.title,
      t => dayWord(day.getTime(), t) + (i.time ? ', ' + hm(start) : ''))
  }
  if (set.items.on && !noHour) for (const i of items) {
    if (i.done || !i.due) continue
    const day = dayOf(i.due)
    put('items', i.key, onDay(addDays(day, -set.items.when), hour), endOf(day), i.title, t => dayWord(day.getTime(), t))
  }
  if (set.gifts.on && !noHour) for (const g of gifts) {
    if (g.done || !g.month) continue
    const [y, m] = g.month.split('-').map(Number), xmas = g.name === 'Christmas', day = new Date(y, m - 1, xmas ? 25 : 1), w = set.gifts.when
    const at = w === 'first' ? new Date(y, m - 1, 1) : w === 'month' ? new Date(y, m - 2, day.getDate()) : addDays(day, -w)
    put('gifts', 'g:' + g.id, onDay(at, hour), endOf(new Date(y, m, 0)), [g.name || 'Gifts', g.person].filter(Boolean).join(', '),
      () => `${xmas ? '25 December' : MONTHS[m - 1] + ' ' + y}\n${g.chosen ? g.chosen + (g.chosen > 1 ? ' gifts chosen' : ' gift chosen') : 'No gift chosen yet'}`, { person: g.person_id })
  }
  return out.sort((a, b) => a.at - b.at)
}

/* ---------- from braindump's data to the Mac app ---------- */
const MOST = 60 // macOS keeps a limited number of coming banners; the rest follow as these pass
function collect() {
  const X = L(), S = X.S, own = S.items.filter(i => !i.in_import)
  return {
    events: ntf.events || [],
    tasks: allTasks().map(i => ({ key: i.rem ? i.id : 't:' + i.id, title: i.title, due: i.due, time: hourOf(i), done: i.done, list: listKeyOf(i) })),
    items: own.filter(i => i.kind !== 'todo').map(i => ({ key: 'i:' + i.id, title: i.title, due: i.due, done: i.done })),
    gifts: X.occasions().map(o => ({ ...o, done: X.isPast(o), person: (X.person(o.person_id) || {}).name, chosen: X.chosenFor(o.id).length })),
  }
}
const ready = () => { const X = L(); return !!(X && X.S && X.S.listPrefs && X.occasions) && ntf.access === 'full' }
let last = ''
export function send() {
  if (!ready() || !started) return
  const from = collect(), now = Date.now()
  const list = plan({ now, until: now + 60 * DAY * MIN, set: ntf.set, ...from }).slice(0, MOST)
  // tasks that are still open: a banner put off with Later goes away once its task is done or deleted
  const open = from.tasks.filter(i => !i.done).map(i => i.key)
  // Later is off: task banners only have Done ("tasks-done" in notify.swift)
  if (ntf.set.later === 'off') list.forEach(b => { if (b.kind === 'tasks') b.kind = 'tasks-done' })
  const msg = { op: 'ntfPlan', list, open, later: ntf.set.later, hour: ntf.set.hour === 'off' ? 540 : mins(ntf.set.hour) }, s = JSON.stringify(msg)
  if (s === last) return
  last = s; ask(msg).catch(() => { last = '' })
}

async function loadEvents() {
  try {
    if ((await ask({ op: 'status' })).access !== 'full') { ntf.events = []; ntf.cals = []; tell(); return }
    const now = new Date(), r = await ask({ op: 'list', from: addDays(now, -1).getTime(), to: addDays(now, 45).getTime() })
    ntf.cals = r.calendars.map(c => ({ ...c, name: shortName(c.name) })); ntf.events = tidy(r.events, r.calendars)
  } catch { /* the ones from before stay */ }
  tell()
}
async function check() {
  let a; try { a = (await ask({ op: 'ntfStatus' })).access } catch { a = 'old' } // an app from before notifications doesn't know them
  if (a !== ntf.access) { ntf.access = a; last = ''; tell() }
}
export async function allow() { try { ntf.access = (await ask({ op: 'ntfAllow' })).access } catch { /* stays as it was */ } tell(); send() }
export const openSettings = () => ask({ op: 'ntfSettings' }).catch(() => {})
export const test = () => ask({ op: 'ntfTest', sound: ntf.set.events.sound }).catch(() => {})
export const play = sound => { if (sound) ask({ op: 'ntfSound', sound }).catch(() => {}) }

let started = false
export async function startNtf() {
  if (!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.calendar)) return
  onRem(() => started && send())
  addEventListener('focus', () => { check(); loadEvents().then(send) })
  addEventListener('blur', send)
  window.__ntfChanged = () => loadEvents().then(send)
  await check(); await loadEvents()
  window.__ntfAct = act
  if (ntf.access !== 'old') ask({ op: 'ntfReady' }).then(r => (r.acts || []).forEach(act)).catch(() => {})
  // reminders need a moment to load; a plan without them would take their banners away
  setTimeout(() => { started = true; send(); setInterval(send, 5000) }, 3000)
  setInterval(loadEvents, 15 * MIN)
}

/* ---------- a click on a banner ---------- */
const wait = (get, n = 60) => new Promise(ok => { const go = () => { const v = get(); if (v || !n--) ok(v); else setTimeout(go, 250) }; go() })
async function act({ act: what, key, start, person }) {
  if (!await wait(() => { const X = L(); return X && X.S && X.S.listPrefs && X.goGift })) return
  const X = L(), S = X.S, id = key.slice(2), rm = key.startsWith('r:') && await wait(() => remById(key))
  if (what === 'done') {
    if (rm) { if (!rm.done) saveRem(key, { done: true }) }
    else if (key.startsWith('t:') && X.item(+id)) { await X.patch(+id, { done: true }); X.render() }
    return
  }
  // closing an open item steps back in the history first (navRecord in core/app.js); going on at once would be undone by it
  if (document.getElementById('panel').classList.contains('open')) { X.closePanel(); await new Promise(ok => setTimeout(ok, 400)) }
  if (key.startsWith('e:')) { const k = id.lastIndexOf('@'); S.calAt = keyOf(new Date(start)); S.calOpen = { id: id.slice(0, k), occ: +id.slice(k + 1) }; X.goCal(); setTimeout(() => { S.calOpen = null }, 10000) }
  else if (key.startsWith('g:')) X.goGift(X.person(person) ? person : null)
  else if (rm) { X.goTasks(); openRem(key) }
  else if (key.startsWith('t:') || key.startsWith('i:')) X.openItem(+id)
}

/* ---------- the page ---------- */
export const isNotify = () => { const S = __late.S; return S.mode === 'notify' && !S.f.q.trim() && !S.ask }
export function goNotify() { const X = __late; X.leaveBoard(); X.closePanel(); X.S.keepNew.clear(); X.clearFilters(); X.S.mode = 'notify'; X.S.view = 'grid'; X.render() }
export { allLists }
