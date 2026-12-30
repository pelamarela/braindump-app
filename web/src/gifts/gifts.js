import { __late } from '../core/late.js'
import { S, api, closePanel, leaveBoard, render, safeName, startPoll } from '../core/app.js'
import { clearFilters, renderBody, renderSide } from '../core/layout.js'

/* Gifts (since 10 Dec 2026): the people you give to, their occasions, and the gifts.
   A gift with no person waits in Unassigned. A gift for a person is an idea until you choose it for one
   of their occasions; once that occasion's month has passed it counts as given.
   The page is drawn by web/src/gifts/Gifts.jsx, the people chips by web/src/side/Side.jsx. */

const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
const nowKey = () => monthKey(new Date())
const gifts = () => (S.shop || []).filter(i => i.source === 'gift')
const gitem = id => (S.shop || []).find(i => i.id === id)

const people = () => (S.giftPeople || []).slice().sort((a, b) => a.id - b.id)
const person = id => (S.giftPeople || []).find(p => p.id === id)
const occasions = () => S.giftBlocks || []
const occasion = id => occasions().find(o => o.id === id)
// over: its month has passed, or it was marked as completed
const monthOver = o => !!(o && o.month && o.month < nowKey())
const isPast = o => !!(o && (o.done || monthOver(o)))
const upcomingOf = pid => occasions().filter(o => o.person_id === pid && !isPast(o)).sort(byMonth)
const byMonth = (a, b) => (a.month || '9999').localeCompare(b.month || '9999') || a.id - b.id
const byNew = (a, b) => b.created_at - a.created_at

const unassigned = () => gifts().filter(i => !i.gift_person && !i.gift_for).sort(byNew)
const ideasOf = pid => gifts().filter(i => i.gift_person === pid && !i.gift_for).sort(byNew)
const chosenFor = oid => gifts().filter(i => i.gift_for === oid).sort(byNew)
// what a person has, in the order the page lists it: ideas, then chosen (soonest first), then given (latest first)
function giftsOf(pid) {
  const mine = gifts().filter(i => (i.gift_person === pid && !i.gift_for) || (i.gift_for && (occasion(i.gift_for) || {}).person_id === pid))
  const state = i => !i.gift_for ? 'idea' : isPast(occasion(i.gift_for)) ? 'given' : 'chosen'
  const ideas = mine.filter(i => state(i) === 'idea').sort(byNew)
  const chosen = mine.filter(i => state(i) === 'chosen').sort((a, b) => byMonth(occasion(a.gift_for), occasion(b.gift_for)) || byNew(a, b))
  const given = mine.filter(i => state(i) === 'given').sort((a, b) => byMonth(occasion(b.gift_for), occasion(a.gift_for)) || byNew(a, b))
  return { ideas, chosen, given, state }
}

// "December" this year, "September 2027" in another; short ones for menus: "Nov 2027"
const monthTitle = key => { if (!key) return 'No date'; const [y, m] = key.split('-').map(Number), d = new Date(y, m - 1, 1); return d.toLocaleDateString('en-GB', y === new Date().getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }) }
const monthShort = key => { if (!key) return 'No date'; const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).replace('Sept', 'Sep') }
const occName = o => o ? (o.name || monthShort(o.month)) : ''
// a past occasion carries its year: "Birthday 2026"
const occDone = o => o ? (o.name ? o.name + (o.month ? ' ' + o.month.slice(0, 4) : '') : monthShort(o.month)) : ''
const occWhen = o => o && o.name === 'Christmas' && o.month ? '25 Dec' : monthShort(o && o.month)
const nextMonths = (n = 24) => { const d = new Date(), out = []; for (let k = 0; k < n; k++) out.push(monthKey(new Date(d.getFullYear(), d.getMonth() + k, 1))); return out }

// what the Choose menu offers a person: their own coming occasions, then Christmas and their next
// birthday when they don't have one yet (made the moment you pick it)
function chooseOptions(pid) {
  const mine = upcomingOf(pid), out = mine.map(o => ({ id: o.id, name: occName(o), when: occWhen(o) }))
  const has = n => mine.some(o => o.name === n)
  const year = new Date().getFullYear()
  // one that is already completed is offered for the year after
  const over = (n, month) => occasions().some(o => o.person_id === pid && o.done && o.name === n && o.month === month)
  if (!has('Christmas')) out.push({ make: { name: 'Christmas', month: (over('Christmas', year + '-12') ? year + 1 : year) + '-12' }, name: 'Christmas', when: '25 Dec' })
  const lastBday = occasions().filter(o => o.person_id === pid && o.name === 'Birthday' && o.month).sort(byMonth).pop()
  if (!has('Birthday') && lastBday) {
    let y = Number(lastBday.month.slice(0, 4)); const m = lastBday.month.slice(5)
    while (y + '-' + m < nowKey() || over('Birthday', y + '-' + m)) y++
    out.push({ make: { name: 'Birthday', month: y + '-' + m }, name: 'Birthday', when: monthShort(y + '-' + m) })
  }
  return out
}

/* ---------- going there ---------- */
function goGift(pid = null) {
  leaveBoard(); closePanel(); S.keepNew.clear(); clearFilters()
  S.mode = 'gift'; S.view = 'grid'; S.giftPerson = pid; S.giftTray = false
  document.getElementById('side').classList.remove('open')
  render()
}
const redraw = () => { renderSide(); renderBody() }

/* ---------- changing things ---------- */
async function gpatch(id, fields) {
  const i = gitem(id); if (!i) return
  Object.assign(i, fields)
  const r = await api('PATCH', '/api/items/' + id, fields)
  if (r && r.id === id) { const k = S.shop.findIndex(x => x.id === id); if (k >= 0) S.shop[k] = r }
}
async function addGift(text, pid) {
  // the person goes with the new gift, so it is theirs from the first save
  const it = await api('POST', '/api/items', { text, source: 'gift', gift_person: pid })
  if (!it || !it.id) return
  S.shop.unshift(it)
  if (pid && it.gift_person !== pid) await gpatch(it.id, { gift_person: pid })
  redraw(); startPoll()
  if (it.url && (!it.image || !it.price)) setTimeout(() => __late.browserFill(gitem(it.id) || it), 1500)
}
async function uploadGift(file, pid) {
  const it = await fetch('/api/upload', { method: 'POST', headers: { 'x-filename': safeName(file.name), 'x-source': 'gift', 'x-gift-person': String(pid || '') }, body: file }).then(r => r.json()).catch(() => null)
  if (!it || !it.id) return
  S.shop.unshift(it)
  if (pid && it.gift_person !== pid) await gpatch(it.id, { gift_person: pid })
  redraw()
}
// a paste or a drop on the Gifts page: for the person you're looking at, else for whoever "For…" says
const targetPerson = () => S.giftPerson || S.giftFor || null
function giftTake(files, text) {
  if (text) { addGift(text, targetPerson()); return }
  files.forEach(f => uploadGift(f, targetPerson()))
}
async function forPerson(id, pid) { await gpatch(id, { gift_person: pid || null, gift_for: null }); redraw() }
async function choose(id, opt) {
  let oid = opt.id
  if (!oid && opt.make) oid = await addOccasion(gitem(id).gift_person, opt.make.name, opt.make.month)
  if (oid) { await gpatch(id, { gift_for: oid }); redraw() }
}
async function backToIdeas(id) { await gpatch(id, { gift_for: null }); redraw() }
async function editGift(id, fields) { await gpatch(id, fields); redraw() }
async function deleteGift(id) { await api('DELETE', '/api/items/' + id); S.shop = S.shop.filter(x => x.id !== id); redraw() }

async function addOccasion(pid, name, month) {
  const r = await api('POST', '/api/giftblocks', { person_id: pid, name, month })
  if (!r || !r.giftBlocks) return null
  S.giftBlocks = r.giftBlocks
  return r.giftBlocks.slice().sort((a, b) => a.id - b.id).pop().id
}
async function changeOccasion(id, name, month) { const r = await api('PATCH', '/api/giftblocks/' + id, { name, month }); if (r && r.giftBlocks) S.giftBlocks = r.giftBlocks; redraw() }
async function completeOccasion(id, done) { const r = await api('PATCH', '/api/giftblocks/' + id, { done }); if (r && r.giftBlocks) S.giftBlocks = r.giftBlocks; redraw() }
async function deleteOccasion(id) {
  const r = await api('DELETE', '/api/giftblocks/' + id); if (r && r.giftBlocks) S.giftBlocks = r.giftBlocks
  S.shop.forEach(i => { if (i.gift_for === id) { i.gift_for = null; i.bought = false } }); redraw()
}

async function addPerson(name) {
  const r = await api('POST', '/api/giftpeople', { name })
  if (!r || !r.giftPeople) return null
  S.giftPeople = r.giftPeople; redraw()
  return r.giftPeople.slice().sort((a, b) => a.id - b.id).pop().id
}
async function renamePerson(id, name) { const r = await api('PATCH', '/api/giftpeople/' + id, { name }); if (r && r.giftPeople) S.giftPeople = r.giftPeople; redraw() }
async function deletePerson(id) {
  const r = await api('DELETE', '/api/giftpeople/' + id)
  if (r && r.giftPeople) { S.giftPeople = r.giftPeople; S.giftBlocks = r.giftBlocks; S.shop = r.shop }
  if (S.giftPerson === id) S.giftPerson = null
  if (S.giftFor === id) S.giftFor = null
  redraw()
}

/* ---------- dragging a gift onto a person, a tile or back to Unassigned (mouse and touch) ---------- */
let drag = null
const clearOn = () => document.querySelectorAll('.gdropon').forEach(x => x.classList.remove('gdropon'))
document.addEventListener('pointerdown', e => {
  if (!isGift() || e.button !== 0 || e.target.closest('input,button,a,select,label')) return
  const el = e.target.closest('[data-gift]'); if (!el) return
  const r = el.getBoundingClientRect()
  drag = { el, id: +el.dataset.gift, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, moved: false, touch: e.pointerType !== 'mouse' }
})
document.addEventListener('pointermove', e => {
  if (!drag) return
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return
    if (drag.touch && Math.abs(e.clientY - drag.sy) > Math.abs(e.clientX - drag.sx)) { drag = null; return } // a finger scrolling the list
    drag.moved = true; S.giftDrag = true
    drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('gghost'); drag.ghost.style.width = drag.w + 'px'
    document.body.appendChild(drag.ghost); drag.el.classList.add('gdragging')
  }
  e.preventDefault()
  drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px,${e.clientY - drag.dy}px)`
  const z = document.elementFromPoint(e.clientX, e.clientY), zone = z && z.closest('[data-gdrop]')
  if (zone !== drag.zone) { clearOn(); if (zone) zone.classList.add('gdropon'); drag.zone = zone }
}, { passive: false })
const endDrag = async e => {
  if (!drag) return
  const d = drag; drag = null; S.giftDrag = false
  if (d.ghost) d.ghost.remove(); clearOn(); d.el.classList.remove('gdragging')
  if (!d.moved) return
  // the click that ends a drag must not open the gift
  const eat = ev => { ev.stopPropagation(); ev.preventDefault() }
  addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, { capture: true }), 0)
  if (!d.zone || e.type !== 'pointerup') return
  const [kind, key] = d.zone.dataset.gdrop.split(':')
  if (kind === 'person') await forPerson(d.id, +key)
  if (kind === 'tray') await forPerson(d.id, null)
}
document.addEventListener('pointerup', endDrag)
document.addEventListener('pointercancel', endDrag)

const isGift = () => S.mode === 'gift' && !S.f.q.trim() && !S.ask

Object.assign(__late, {
  isGift, goGift, giftTake, people, person, occasion, occasions, isPast, monthOver, completeOccasion, upcomingOf, unassigned, ideasOf, chosenFor, giftsOf,
  monthTitle, monthShort, occName, occDone, occWhen, nextMonths, chooseOptions, addGift, forPerson, choose, backToIdeas, editGift, deleteGift,
  addOccasion, changeOccasion, deleteOccasion, addPerson, renamePerson, deletePerson, gitem,
})
