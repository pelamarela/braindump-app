import { useEffect, useReducer } from 'react'
import { L } from '../core/start.js'
import { onRem, remsOn } from '../rem/data.js'
import { workOn } from '../work/data.js'

// Apple Calendar, as the screens see it. The Mac app answers through window.webkit (scripts/app/calendar.swift);
// in a normal browser there is no calendar and only tasks and month pictures show.
export const native = () => { const w = window.webkit; return w && w.messageHandlers && w.messageHandlers.calendar }
export const ask = msg => native() ? native().postMessage(msg).then(r => r, e => { throw new Error(String((e && e.message) || e)) }) : Promise.reject(new Error('Open braindump from its Mac app'))

/* ---------- days ---------- */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const mon3 = d => MONTHS[d.getMonth()].slice(0, 3)
const p2 = n => String(n).padStart(2, '0')
export const keyOf = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const dayOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const weekStart = d => addDays(d, -((d.getDay() + 6) % 7))
export const hm = ms => { const d = new Date(ms); return `${d.getHours()}:${p2(d.getMinutes())}` }
export const at = (k, t) => { const d = dayOf(k), [h, m] = t.split(':').map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime() }

/* ---------- the shared state ---------- */
export const cal = { access: native() ? 'wait' : 'none', calendars: [], events: [], from: 0, to: 0, error: '' }
const subs = new Set()
const tell = () => subs.forEach(f => f())
let turn = 0

async function load(from, to) {
  const n = ++turn
  try {
    const r = await ask({ op: 'list', from, to })
    if (n !== turn) return
    const by = new Map(r.calendars.map((c, k) => [c.id, { ...c, icon: iconFor(c, k) }]))
    Object.assign(cal, { access: 'full', calendars: [...by.values()], events: r.events.filter(e => by.has(e.cal)).map(e => ({ ...e, c: by.get(e.cal) })), from, to, error: '' })
  } catch (e) { if (n !== turn) return; cal.error = e.message }
  tell()
}
let started = false
async function start() {
  if (started || !native()) return
  started = true
  window.__calChanged = () => { if (cal.access === 'full' && cal.to) load(cal.from, cal.to); else check() }
  // access given or taken back in System Settings, and a new day
  addEventListener('focus', () => window.__calChanged())
  await check()
}
async function check() {
  try { cal.access = (await ask({ op: 'status' })).access } catch (e) { cal.access = 'denied'; cal.error = e.message }
  tell()
}
export async function connect() { try { cal.access = (await ask({ op: 'connect' })).access } catch (e) { cal.error = e.message } tell() }
export const reload = () => load(cal.from, cal.to)

// Shows the events between two days; loads more only when the page moves outside what is already here
export function useCal(from, to) {
  const [, redraw] = useReducer(x => x + 1, 0), a = from.getTime(), z = to.getTime()
  useEffect(() => { subs.add(redraw); start(); const un = onRem(redraw); return () => { subs.delete(redraw); un() } }, [])
  const full = cal.access === 'full'
  useEffect(() => { if (full && (a < cal.from || z > cal.to)) load(addDays(from, -14).getTime(), addDays(to, 45).getTime()) }, [a, z, full])
  return cal
}

/* ---------- which calendars show ---------- */
const OFF = 'bd-cal-off'
let off; try { off = new Set(JSON.parse(localStorage.getItem(OFF) || '[]')) } catch { off = new Set() }
export const shown = id => !off.has(id)
export const flip = id => { off.has(id) ? off.delete(id) : off.add(id); try { localStorage.setItem(OFF, JSON.stringify([...off])) } catch { /* ignore */ } tell() }

export const lastDay = e => keyOf(new Date(e.end > e.start ? e.end - 1 : e.end))
export const firstDay = e => keyOf(new Date(e.start))
export const covers = (e, k) => firstDay(e) <= k && lastDay(e) >= k
// fills the whole day, also when it was saved as 0:00 to 24:00 instead of all-day; only how it shows, the event itself stays as it is
export const fullOn = (e, k) => e.allDay || (e.start <= dayOf(k).getTime() && e.end >= addDays(dayOf(k), 1).getTime() - 60000)
const order = k => (x, y) => (fullOn(y, k) ? 1 : 0) - (fullOn(x, k) ? 1 : 0) || x.start - y.start || x.title.localeCompare(y.title)

// The same birthday from two calendars shows once. The names are compared without "34th Birthday", "rojstni dan",
// emoji and accents; one name inside the other is the same person ("Jan", "Jan Kozina"), unless two people fit.
// The one that says the age stays, the others are in its `also`.
const BDAY = /\b(birthdays?|b-?day|rojstni dan|rojstni dnevi|rojstn\w*|rd)\b/
const isBday = e => e.c.icon === 'cake' || BDAY.test(plain(e.title))
const who = e => plain(e.title).replace(/['’]s\b/g, '').replace(BDAY, ' ').replace(/\b\d+(st|nd|rd|th|\.)?/g, ' ').replace(/\b(happy|turns|let|years?|old|dan|praznuje|ima)\b/g, ' ').split(/[^\p{L}]+/u).filter(Boolean)
const inside = (a, b) => a.length > 0 && a.every(w => b.includes(w))
const same = (a, b) => inside(a, b) || inside(b, a)
function once(list) {
  const b = list.filter(isBday).map(e => ({ e, w: who(e) })).sort((x, y) => y.w.length - x.w.length)
  if (b.length < 2) return list
  const people = []
  for (const x of b) { const fit = people.filter(p => same(p[0].w, x.w)); fit.length === 1 ? fit[0].push(x) : people.push([x]) }
  const put = new Map(), gone = new Set()
  for (const p of people) if (p.length > 1) {
    const keep = p.find(x => /\d/.test(x.e.title)) || p[0]
    put.set(keep.e, { ...keep.e, also: p.filter(x => x !== keep).map(x => x.e) }); p.forEach(x => x !== keep && gone.add(x.e))
  }
  return list.filter(e => !gone.has(e)).map(e => put.get(e) || e)
}

// "Out of office" is for colleagues, so here it is only a palm tree by the date (Away.jsx).
// With anything more in the name ("Out of office, dentist") it stays a normal event.
const isAway = e => /^(ooo|out of (the )?office|odsot(en|na|nost))$/.test(plain(e.title).replace(/[^a-z ]/g, '').trim())

// for the banners (notify/data.js): the same birthday once, and no "Out of office"
export function tidy(events, calendars) {
  const by = new Map(calendars.map((c, k) => [c.id, { ...c, icon: iconFor(c, k) }])), days = new Map()
  events.filter(e => by.has(e.cal) && !isAway(e)).forEach(e => { const k = firstDay(e); days.set(k, [...(days.get(k) || []), { ...e, c: by.get(e.cal) }]) })
  return [...days.values()].flatMap(once)
}

const allOn = k => cal.events.filter(e => shown(e.cal) && covers(e, k)).sort(order(k))
export const eventsOn = k => once(allOn(k).filter(e => !isAway(e)))
export const awayOn = k => allOn(k).filter(isAway)
// the part of the day it covers: '' is all of it
export const awayHours = (e, k) => {
  if (fullOn(e, k)) return ''
  const a = firstDay(e) === k && e.start > dayOf(k).getTime(), z = lastDay(e) === k && e.end < addDays(dayOf(k), 1).getTime() - 60000
  return a && z ? `${hm(e.start)} – ${hm(e.end)}` : a ? hm(e.start) : 'until ' + hm(e.end)
}
// the hour next to a name: on a later day of a longer event there is none
export const hourOn = (e, k) => fullOn(e, k) || firstDay(e) !== k ? '' : hm(e.start)
export const itemsOn = k => shown('tasks') ? [...L().S.items.filter(i => i.due === k && !i.in_import), ...remsOn(k)].sort((x, y) => (x.kind === 'todo' ? 0 : 1) - (y.kind === 'todo' ? 0 : 1) || x.created_at - y.created_at) : []
// work tasks (work/data.js) follow the same Tasks button
export const jobsOn = k => shown('tasks') ? workOn(k) : []
// the key above the views: calendars that have something in the days shown (a hidden one stays, so it can come back)
export const keyFor = (from, to) => { const a = keyOf(from), z = keyOf(to), on = new Set(cal.events.filter(e => firstDay(e) <= z && lastDay(e) >= a).map(e => e.cal)); return cal.calendars.filter(c => on.has(c.id)) }

// a short name for the key: "ana@gmail.com" is "gmail", and no emoji
export const shortName = n => { const m = /^\S+@([^.\s]+)\./.exec(n); return m ? m[1] : n.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/\s+/g, ' ').trim() || n }

/* ---------- a calendar's icon, from its name ---------- */
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const WORDS = [[/birth|rojst/, 'cake'], [/holiday|prazni|dopust|vacation/, 'sun'], [/work(?!out)|sluzb|delo|office|job/, 'briefcase'], [/train|trening|sport|gym|fit|yoga|workout/, 'dumbbell'],
  [/friend|prijatel|druzb/, 'users'], [/family|druzin|home|\bdom\b|doma/, 'house'], [/going out|party|\bbar\b|zabav/, 'wine'], [/school|sola|study|faks/, 'graduation-cap'], [/travel|trip|potovan|flight/, 'plane'], [/personal|oseb|private/, 'user']]
const REST = ['calendar', 'star', 'heart', 'bookmark', 'leaf', 'coffee', 'music']
function iconFor(c, k) { if (c.birthdays) return 'cake'; const w = WORDS.find(([r]) => r.test(plain(c.name))); return w ? w[1] : REST[k % REST.length] }

/* ---------- alerts ---------- */
export const ALERTS = [[null, 'No reminder'], [0, 'When it starts'], [5, '5 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']]
export const alertName = m => {
  const k = ALERTS.find(a => a[0] === m); if (k) return k[1]
  if (m == null) return ALERTS[0][1]
  if (m < 0) return `On the day at ${Math.floor(-m / 60)}:${p2(-m % 60)}`
  return m % 1440 === 0 ? `${m / 1440} days before` : m % 60 === 0 ? `${m / 60} hours before` : `${m} minutes before`
}

export function whenText(e) {
  const a = new Date(e.start), z = new Date(e.end > e.start ? e.end - 1 : e.end), d = x => `${DAYS[(x.getDay() + 6) % 7]} ${x.getDate()} ${mon3(x)}`
  const one = keyOf(a) === keyOf(z)
  if (fullOn(e, keyOf(a)) && fullOn(e, keyOf(z))) return one ? `${d(a)}, all day` : `${d(a)} – ${d(z)}`
  return one ? `${d(a)}, ${hm(e.start)} – ${hm(e.end)}` : `${d(a)}, ${hm(e.start)} – ${d(new Date(e.end))}, ${hm(e.end)}`
}
