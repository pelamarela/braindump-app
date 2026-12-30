import { useEffect, useReducer } from 'react'
import { L } from '../core/start.js'
import { ask } from '../cal/data.js'
import { say } from '../brand/data.js'
import { areasOfRem } from '../lists/data.js'

// Apple Reminders, as the screens see it. The Mac app answers (scripts/app/reminders.swift); a normal browser has none.
// A reminder looks like a task ({ kind:'todo', title, due, done, created_at }) with `rem: true` and an id that starts with "r:",
// so it can sit in the same lists. Nothing is copied into braindump: Reminders stays the one place they are kept.
export const rem = { access: 'none', lists: [], items: [], error: '' }
const subs = new Set()
const tell = () => { subs.forEach(f => f()); const X = L(); if (X && X.renderSide) X.renderSide() }
export const redrawRems = tell
export const onRem = f => { subs.add(f); start(); return () => { subs.delete(f) } }

const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const WORDS = [[/essential|grocer|hrana|spar|mercator|lidl/, 'shopping-basket'], [/shop|nakup|buy|kupi/, 'shopping-bag'], [/some ?day|later|enkrat/, 'calendar-days'], [/job|work|sluzb|delo|office/, 'briefcase'],
  [/home|\bdom\b|doma|house/, 'house'], [/gift|daril/, 'gift'], [/famil|druzin|friend|prijatel/, 'users'], [/travel|trip|potovan/, 'plane'], [/read|book|knjig/, 'bookmark'], [/health|zdrav/, 'heart']]
// a list named with an emoji already has its own picture
export const iconFor = n => /\p{Extended_Pictographic}/u.test(n) ? null : (WORDS.find(([r]) => r.test(plain(n))) || [0, 'list-todo'])[1]
// a list without a word it knows gets an icon of its own: picked at random once, never one another list has, then kept
const FUN = ['cherry', 'rocket', 'cloud', 'paw-print', 'sailboat', 'moon', 'puzzle', 'croissant', 'umbrella', 'anchor', 'leaf', 'crown', 'guitar', 'turtle', 'sun', 'feather', 'pizza', 'gem', 'tent', 'cookie', 'snowflake', 'key', 'bird', 'rabbit', 'coffee', 'shell', 'zap', 'lamp', 'clover', 'fish', 'mountain', 'ghost', 'candy', 'telescope', 'sprout', 'drum', 'citrus', 'music']
const ICONS = 'bd-list-icons'
let given = null
export function listIcon(key, name) {
  const own = iconFor(name); if (own !== 'list-todo' && key !== 'own') return own
  if (!given) try { given = JSON.parse(localStorage.getItem(ICONS)) || {} } catch { given = {} }
  if (!given[key]) {
    let pins = []; try { pins = Object.values(JSON.parse(localStorage.getItem('bd-pins')) || {}).map(p => p[0]) } catch { /* ignore */ } // icons of pinned items (side/pinIcon.js)
    const used = new Set([...Object.values(given), ...pins]), free = FUN.filter(n => !used.has(n)), from = free.length ? free : FUN
    given[key] = from[Math.floor(Math.random() * from.length)]
    try { localStorage.setItem(ICONS, JSON.stringify(given)) } catch { /* ignore */ }
  }
  return given[key]
}

const prefOf = rid => (L().S.remPrefs || {})[rid] || {}
const extraOf = rid => prefOf(rid).extra || {}
const same = (a, b) => String(a || '').replace(/\r/g, '').trim() === String(b || '').replace(/\r/g, '').trim()
// The note. Reminders keeps plain text; braindump also remembers how it looked. When the text was changed in Reminders, that
// text wins, and the pictures and links of the note are put back into it.
const notes = new Map()
function noteOf(rid, text) {
  const x = extraOf(rid); if (!x.body) return text || ''
  if (same(x.plain, text)) return x.body
  const was = notes.get(rid); if (was && was.from === x.body && was.text === text) return was.out
  const X = L(), old = new DOMParser().parseFromString(X.bodyHTML(x.body), 'text/html')
  let html = X.bodyHTML(text || '')
  old.querySelectorAll('a[href]').forEach(a => { const t = X.esc(a.textContent.trim()); if (t && html.includes(t)) html = html.replace(t, () => a.outerHTML) })
  old.querySelectorAll('img').forEach(m => { html += `<div>${m.outerHTML}</div>` })
  const out = X.RTE + html; notes.set(rid, { from: x.body, text, out }); return out
}
// A reminder with everything a task has. What Reminders keeps comes from there; the rest is braindump's own (S.remPrefs).
const shape = r => {
  let body = null
  return { ...r, rid: r.rid || r.id, id: 'r:' + (r.rid || r.id), rem: true, kind: 'todo', l: rem.lists.find(l => l.id === r.list), links: [], is_new: false, in_import: false,
    get areas() { return areasOfRem(this) },
    get area_id() { return this.areas[0] ?? null },
    get tags() { return extraOf(this.rid).tags || [] },
    get pinned() { return !!extraOf(this.rid).pinned },
    get horizon_id() { const h = extraOf(this.rid).horizon_id; return h != null && L().S.horizons.some(x => x.id === h) ? h : null },
    get subs() { return extraOf(this.rid).subs || [] }, set subs(v) { /* kept in S.remPrefs */ },
    get created_at() { return extraOf(this.rid).created_at || this.created },
    get body() { return body ?? noteOf(this.rid, this.notes) }, set body(v) { body = v },
  }
}
// Dates that wait on the server to become repeating reminders (moved from Pregled, 28 Dec 2026). Each is added once: a reminder
// with the same name is never doubled, and the server forgets the date as soon as Reminders has it.
let asked = false
async function waiting() {
  const X = L(); if (asked || !X || !(X.S.areas || []).length) return // the page is still starting: the next load does it
  asked = true
  const r = await X.api('GET', '/api/pregled/dates'), list = (r && r.dates) || []; if (!list.length) return
  const have = new Set(rem.items.map(i => plain(i.title).trim())), to = rem.lists.find(l => l.writable && plain(l.name).trim() === 'personal'), made = []
  for (const d of list) {
    try {
      if (!have.has(plain(d.title).trim())) made.push([(await ask({ op: 'remSave', ...(to ? { list: to.id } : {}), title: d.title, due: d.due, time: null, repeat: { every: d.every, unit: d.unit } })).id, d.area])
      await X.api('DELETE', '/api/pregled/dates/' + d.id)
    } catch (e) { say(e.message); break }
  }
  if (!made.length) return
  await load()
  for (const [rid, area] of made) if (X.areaById(area)) await prefRid(rid, { areas: [area] })
}
let turn = 0
async function load() {
  const n = ++turn, seen = shownRem(), was = seen && raw(seen)
  try {
    const r = await ask({ op: 'remList' }); if (n !== turn) return
    rem.lists = r.lists.map(l => ({ ...l, icon: listIcon(l.id, l.name) }))
    rem.items = r.items.map(shape).filter(i => i.l); rem.access = 'full'; rem.error = ''; await findAgain(); if (n !== turn) return
    waiting()
  } catch (e) { if (n !== turn) return; rem.error = e.message }
  tell()
  if (seen && L().S.sel === seen.id) { const now = remById(seen.id); if (!now) L().closePanel(); else if (raw(now) !== was) drawPanel(seen.id) }
}
// the reminder in the opened detail page; it is drawn again when it changed in Reminders, but never while you type in it
const raw = i => JSON.stringify([i.title, i.due, i.time, i.done, i.list, i.notes, i.repeats])
const shownRem = () => { const X = L(), id = X && X.S && X.S.sel; return isRem(id) ? remById(id) : null }
function drawPanel(id) {
  const X = L(), p = document.getElementById('panel'), a = document.activeElement
  if (X.S.sel !== id || !p.classList.contains('open') || (a !== p && p.contains(a))) return
  const b = p.querySelector('.pbody'), y = b ? b.scrollTop : 0
  X.openPanel(id); const c = p.querySelector('.pbody'); if (c) c.scrollTop = y
}
// Apple can give a reminder a new id (a full sync, a move to another account): it is found again by when it was made
async function findAgain() {
  const p = L().S.remPrefs || {}, have = new Set(rem.items.map(i => i.rid)); if (!rem.items.length) return
  for (const [rid, x] of Object.entries(p)) {
    const made = x.extra && x.extra.made; if (!made || have.has(rid)) continue
    const to = rem.items.filter(i => i.created === made && !p[i.rid]); if (to.length !== 1) continue
    if (await prefRid(to[0].rid, { list_id: x.list_id, areas: x.areas, extra: x.extra })) await prefRid(rid, { list_id: null, areas: null, extra: {} })
  }
}
async function check() {
  try { rem.access = (await ask({ op: 'remStatus' })).access || 'none' } catch { rem.access = 'none' } // an older braindump app doesn't know reminders
  if (rem.access === 'full') load(); else { rem.lists = []; rem.items = []; tell() }
}
let started = false
function start() {
  if (started || !(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.calendar)) return
  started = true
  window.__remChanged = check
  addEventListener('focus', check)
  check()
}
export async function connectRem() { try { rem.access = (await ask({ op: 'remConnect' })).access } catch (e) { rem.error = e.message } check() }
export const remSettings = () => ask({ op: 'remSettings' }).catch(() => {})
export function useRem() { const [, redraw] = useReducer(x => x + 1, 0); useEffect(() => onRem(redraw), []); return rem }

export const isRem = id => typeof id === 'string' && id.startsWith('r:')
export const remById = id => rem.items.find(i => i.id === id)
export const remsOn = k => rem.items.filter(i => i.due === k)

/* ---------- changing: shows at once, goes back if Reminders says no ---------- */
async function change(msg, now) {
  const before = rem.items; ++turn
  if (now) { rem.items = now(before); tell() }
  try { const r = await ask(msg); await load(); return r || true } catch (e) { rem.items = before; tell(); say(e.message); return null }
}
// `due` clears or sets the day; the hour stays unless `time` is sent too
export function saveRem(id, f) {
  const i = remById(id); if (!i) return
  const g = { ...f }
  if ('due' in g && !('time' in g)) g.time = g.due ? i.time || null : null
  return change({ op: 'remSave', id: i.rid, ...g }, l => l.map(x => x.id === id ? shape({ ...x, ...g }) : x))
}
// what braindump keeps about a reminder: `list_id` (a braindump list, 0 for its loose tasks, null for none), `areas` and `extra`
export const prefRem = (id, f) => { const i = remById(id); return i && prefRid(i.rid, f) }
let sent = 0
async function prefRid(rid, f) {
  const X = L(), S = X.S, n = ++sent, was = S.remPrefs || {}, i = remById('r:' + rid), g = { ...f }
  if (!g.extra || !('made' in g.extra)) if (i && i.created && !(g.extra && !Object.keys(g.extra).length)) g.extra = { ...(g.extra || extraOf(rid)), made: i.created }
  S.remPrefs = { ...was, [rid]: { list_id: null, areas: null, extra: {}, ...was[rid], ...g } }; X.refreshLists(); tell()
  const r = await X.api('PATCH', '/api/rem-prefs', { id: rid, ...g })
  // an older server doesn't know `extra` and would drop it without a word
  const ok = !!(r && r.remPrefs && Object.values(r.remPrefs).every(x => x.extra))
  if (n === sent) S.remPrefs = r && r.remPrefs ? r.remPrefs : was
  if (ok) X.setTaxonomy({ tags: r.tags }); else say('Quit and reopen braindump first')
  X.refreshLists(); tell(); return ok
}
// the same call as for a task (X.patch): Reminders gets what it has a place for, braindump keeps the rest
const OWN_FIELDS = ['tags', 'pinned', 'horizon_id', 'subs', 'created_at']
export async function patchRem(id, f) {
  const i = remById(id), X = L(); if (!i) return
  const own = {}, nat = {}, x = { ...extraOf(i.rid) }; let more = false
  for (const k of ['title', 'done', 'due', 'time']) if (k in f) nat[k] = f[k]
  for (const k of OWN_FIELDS) if (k in f) { x[k] = f[k]; more = true }
  if ('body' in f) {
    const plain = X.bodyPlain(f.body).trim()
    if (f.body) { x.body = f.body; x.plain = plain } else { delete x.body; delete x.plain }
    more = true; if (!same(plain, i.notes)) nat.notes = plain
  }
  if ('areas' in f) own.areas = f.areas
  if (more) own.extra = x
  const a = Object.keys(own).length ? prefRid(i.rid, own) : null, b = Object.keys(nat).length ? saveRem(id, nat) : null
  const [ok, saved] = await Promise.all([a, b])
  if ((a && !ok) || (b && !saved)) drawPanel(id)
}
// reminders among other items: in search, under a tag and under a Horizon
export const remsIn = test => rem.items.filter(test)
export const addRem = (list, title) => change({ op: 'remSave', list, title })
// a braindump task becomes a reminder in `list`. The task is only removed once the reminder exists and its Areas are kept
const moving = new Set()
export async function taskToRem(i, list) {
  const X = L(); if (moving.has(i.id)) return
  moving.add(i.id)
  try {
    const body = i.url ? X.RTE + X.bodyHTML(i.body) + `<div>${X.esc(i.url)}</div>` : i.body || '', plain = X.bodyPlain(body).trim()
    const r = await change({ op: 'remSave', list, title: i.title, notes: plain, ...(i.due ? { due: i.due, time: null } : {}), ...(i.done ? { done: true } : {}) })
    if (!r || !r.id) return
    // tags, pin, Horizon, subtasks, date and the look of the note stay with it in braindump
    const areas = X.areasOf(i).filter(a => X.areaById(a))
    const extra = { made: r.created, created_at: i.created_at, ...(body ? { body, plain } : {}), ...(i.tags.length ? { tags: i.tags } : {}), ...(i.pinned ? { pinned: true } : {}), ...(i.horizon_id != null ? { horizon_id: i.horizon_id } : {}), ...((i.subs || []).length ? { subs: i.subs } : {}) }
    if (!await prefRid(r.id, { ...(areas.length ? { areas } : {}), extra })) { await change({ op: 'remDelete', id: r.id }); return }
    await X.delItem(i.id); tell()
  } finally { moving.delete(i.id) }
}
export const deleteRem = id => { const i = remById(id); return i && change({ op: 'remDelete', id: i.rid }, l => l.filter(x => x.id !== id)) }
export const newRemList = name => change({ op: 'remNewList', name })
export const deleteRemList = list => change({ op: 'remDeleteList', list }, l => l.filter(x => x.list !== list))
export const renameRemList = (list, name) => change({ op: 'remRenameList', list, name })

/* ---------- what any row with a task carries, so the shared handlers know whose it is ---------- */
export const idOf = i => i.rem ? { 'data-rem': i.id } : { 'data-id': i.id }
export const tickOf = i => i.rem ? { 'data-remtick': i.id } : { 'data-tick': i.id }
export const hourOf = i => i.rem && i.time ? i.time.replace(/^0/, '') : ''
// a reminder opens in the same detail page as a task
export const openRem = id => L().openItem(id)
// an id from a data-attribute: a reminder's stays text, all others are numbers
export const idFrom = v => isRem(v) ? v : +v
