import { useEffect, useReducer } from 'react'
import { L } from '../core/start.js'
import { ask } from '../cal/data.js'
import { say } from '../brand/data.js'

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

const shape = r => ({ ...r, rid: r.id, id: 'r:' + r.id, rem: true, kind: 'todo', created_at: r.created, tags: [], l: rem.lists.find(l => l.id === r.list) })
let turn = 0
async function load() {
  const n = ++turn
  try {
    const r = await ask({ op: 'remList' }); if (n !== turn) return
    rem.lists = r.lists.map(l => ({ ...l, icon: iconFor(l.name) }))
    rem.items = r.items.map(shape).filter(i => i.l); rem.access = 'full'; rem.error = ''
  } catch (e) { if (n !== turn) return; rem.error = e.message }
  tell()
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
  return change({ op: 'remSave', id: i.rid, ...g }, l => l.map(x => x.id === id ? { ...x, ...g, l: rem.lists.find(y => y.id === (g.list || x.list)) } : x))
}
export const addRem = (list, title) => change({ op: 'remSave', list, title })
export const deleteRem = id => { const i = remById(id); return i && change({ op: 'remDelete', id: i.rid }, l => l.filter(x => x.id !== id)) }
export const newRemList = name => change({ op: 'remNewList', name })
export const deleteRemList = list => change({ op: 'remDeleteList', list }, l => l.filter(x => x.list !== list))
export const renameRemList = (list, name) => change({ op: 'remRenameList', list, name })

/* ---------- what any row with a task carries, so the shared handlers know whose it is ---------- */
export const idOf = i => i.rem ? { 'data-rem': i.id } : { 'data-id': i.id }
export const tickOf = i => i.rem ? { 'data-remtick': i.id } : { 'data-tick': i.id }
export const hourOf = i => i.rem && i.time ? i.time.replace(/^0/, '') : ''
let opener = null
export const setOpener = f => { opener = f }
export const openRem = (id, rect) => opener && opener(id, rect)
