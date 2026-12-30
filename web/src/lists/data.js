import { L } from '../core/start.js'
import { deleteRemList, listIcon, newRemList, prefRem, redrawRems, rem, renameRemList, saveRem, taskToRem } from '../rem/data.js'

// Every task list is the same kind of thing, wherever it was made: braindump's loose tasks ('own'), a list in an Area
// (an item of kind 'list', key 'i:12') and an Apple Reminders list (key: its own id). The Tasks page, Home, folders,
// menus and settings all go through here. A list can be kept off Home (off_home) and out of Tasks (hide_tasks):
// for a list in braindump that is saved on the item, for the others in list_prefs (S.listPrefs).
export const OWN = 'own'
const prefs = k => (L().S.listPrefs || {})[k] || {}

// Reminders colours become the nearest soft shade of the app; two lists get two shades while there are enough
const SHADES = [['orange', 28], ['yellow', 50], ['teal', 185], ['blue', 205], ['purple', 270], ['pink', 340]]
function hue(hex) {
  const [r, g, b] = [1, 3, 5].map(k => parseInt(String(hex).slice(k, k + 2), 16) / 255), top = Math.max(r, g, b), d = top - Math.min(r, g, b)
  return !d ? 0 : 60 * (top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4)
}
// the groceries are always teal, whatever their colour in Reminders
const groKey = () => { try { return localStorage.getItem('bd-groceries') } catch { return null } }
function shades(lists) {
  const used = new Set(), out = new Map(), g = groKey()
  if (lists.some(l => l.id === g)) { used.add('teal'); out.set(g, 'teal') }
  lists.forEach(l => {
    if (out.has(l.id)) return
    const h = hue(l.color), near = SHADES.map(([n, x]) => [n, Math.min(Math.abs(x - h), 360 - Math.abs(x - h))]).sort((a, b) => a[1] - b[1]).map(([n]) => n)
    const n = near.find(x => !used.has(x)) || near[0]; used.add(n); out.set(l.id, n)
  })
  return out
}

export function allLists() {
  const X = L(), sh = shades(rem.lists), own = prefs(OWN)
  const made = X.S.items.filter(i => i.kind === 'list').sort((x, y) => x.created_at - y.created_at)
  return [
    { key: OWN, kind: OWN, name: 'braindump', icon: listIcon(OWN, 'braindump'), shade: 'green', offHome: !!own.off_home, offTasks: !!own.hide_tasks, writable: true },
    ...made.map(i => ({ key: 'i:' + i.id, kind: 'item', id: i.id, item: i, name: i.title, icon: listIcon('i:' + i.id, i.title), offHome: !!i.off_home, offTasks: !!i.hide_tasks, writable: true })),
    ...rem.lists.map(l => ({ key: l.id, kind: 'rem', id: l.id, name: l.name, icon: l.icon, color: l.color, shade: sh.get(l.id), offHome: !!prefs(l.id).off_home, offTasks: !!prefs(l.id).hide_tasks, writable: l.writable })),
  ]
}
// the Areas a list is shown in
export const areasOfList = l => (l.item ? L().areasOf(l.item) : prefs(l.key).areas || []).filter(a => L().areaById(a))
export const listByKey = k => allLists().find(l => l.key === k)
// the list a task is in. A reminder can be sorted into a braindump list (S.remPrefs): then it shows there and not in its
// own list, but it stays in Apple Reminders, so ticking and dates keep working both ways
const remPref = i => (L().S.remPrefs || {})[i.rid] || {}
const local = i => { const id = i.rem ? remPref(i).list_id : i.list_id; return id && L().item(id) }
export const keyOf = i => { const l = local(i); return l ? 'i:' + l.id : i.rem && remPref(i).list_id !== 0 ? i.list : OWN }
// a reminder's Areas: its own, else those of the braindump list it is in, else those its Reminders list shows in
const ownAreas = i => remPref(i).areas || (local(i) ? L().areasOf(local(i)) : null)
export const areasOfRem = i => (ownAreas(i) || (remPref(i).list_id === 0 ? [] : prefs(i.list).areas) || []).filter(a => L().areaById(a))
// the ones that count for "Hide from Home" and that put it in an opened Area by itself
export const setAreasOf = i => i.rem ? (ownAreas(i) || []).filter(a => L().areaById(a)) : L().areasOf(i).filter(a => L().areaById(a))
// what a braindump task can't take along when it becomes a reminder, in words
export function lostInRem(i) {
  return [i.image && 'its picture', (i.links || []).length && 'links to other items'].filter(Boolean).join(' and ')
}
// into another list, from any page
export function moveTask(i, l) {
  if (!i.rem) return l.kind === 'rem' ? taskToRem(i, l.id) : L().patch(i.id, { list_id: l.id || null })
  if (l.kind !== 'rem') return prefRem(i.id, { list_id: l.id || 0 })
  if (remPref(i).list_id != null) prefRem(i.id, { list_id: null })
  if (i.list !== l.id) return saveRem(i.id, { list: l.id })
}
export const setAreas = (i, areas) => i.rem ? prefRem(i.id, { areas }) : L().patch(i.id, { areas })

const off = (i, what) => { const l = local(i); return !!(l ? l[what] : prefs(keyOf(i))[what]) }
export const offHome = i => i.kind === 'list' ? !!i.off_home : i.kind === 'todo' && off(i, 'off_home')
export const offTasks = i => off(i, 'hide_tasks')
export const allTasks = () => [...L().S.items.filter(i => i.kind === 'todo' && !i.in_import), ...rem.items]
export const openInTasks = () => allTasks().filter(i => !i.done && !offTasks(i))
export const openOnHome = () => allTasks().filter(i => !i.done && !offHome(i))

// The groceries list is special: on Home it stands apart from the other tasks, closed until you open it. It is found by its
// name once and then remembered, so it can be renamed.
export function groceries() {
  const all = allLists(), k = groKey()
  const l = all.find(x => x.key === k) || all.find(x => x.kind !== OWN && /^\W*(essentials|groceries)\W*$/i.test(x.name))
  if (l && l.key !== k) try { localStorage.setItem('bd-groceries', l.key) } catch { /* ignore */ }
  return l || null
}

// "essentials" becomes "groceries", in Reminders too (she asked, 28 Dec 2026). Once: a name she gives it later stays.
export async function nameGroceries() {
  const l = groceries(), done = 'bd-groceries-named'
  try { if (!l || l.kind !== 'rem' || !l.writable || localStorage.getItem(done)) return; localStorage.setItem(done, '1') } catch { return }
  if (!/^\W*essentials\W*$/i.test(l.name)) return
  await renameList(l, 'groceries')
  if (listByKey(l.key)?.name !== 'groceries') localStorage.removeItem(done) // it didn't work: again next time
}

/* ---------- settings of one list ---------- */
const again = () => { L().refreshLists(); redrawRems() }
export async function setList(l, f) {
  const X = L(), S = X.S
  if (l.kind === 'item') { const p = X.patch(l.id, f); again(); await p; again(); return }
  S.listPrefs = { ...S.listPrefs, [l.key]: { ...prefs(l.key), ...f } }; again()
  const r = await X.api('PATCH', '/api/list-prefs', { id: l.key, ...f }); if (r && r.listPrefs) { S.listPrefs = r.listPrefs; again() }
}
export async function renameList(l, name) {
  if (l.kind === 'rem') return renameRemList(l.id, name)
  const X = L(); await X.patch(l.id, { title: name }); again(); if (X.S.sel === l.id) X.openPanel(l.id)
}
// the tasks of a braindump list stay, without a list; a Reminders list takes its reminders with it (Reminders has no loose ones)
export async function deleteList(l) {
  if (l.kind === 'rem') return deleteRemList(l.id)
  await L().delItem(l.id)
  L().S.items.forEach(i => { if (i.list_id === l.id) i.list_id = null }); again()
}
// a new list, in braindump or in Reminders; answers with its key
export async function newList(name, inRem) {
  if (inRem) { const r = await newRemList(name); return r && r.id }
  const X = L(), it = await X.api('POST', '/api/items', { kind: 'list', text: name }); if (!it || it.kind !== 'list') return null
  X.S.items.unshift(it); again(); return 'i:' + it.id
}
