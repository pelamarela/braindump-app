import { useCallback, useEffect, useState } from 'react'
import { L } from '../core/start.js'
import { Pop } from '../gifts/Pop.jsx'
import When from '../cal/When.jsx'
import { deleteRem, isRem, openRem, remById, saveRem } from '../rem/data.js'
import { allLists, allTasks, areasOfList, deleteList, keyOf, listByKey, renameList, setList } from '../lists/data.js'

// Right click, one menu for the whole app: any item (a tile, a row, a pinned pill), any task (braindump's or a reminder,
// on every page and inside an opened list) and any task list. Gifts, Shopping, boards and guidebooks keep their own.
let show = null
export const openListMenu = (key, rect) => show && show({ list: key, rect })

// the Area that keeps a list off Home, if there is one
function hidingArea(X, i) {
  let by = null; const l = X.areasOf(i).filter(a => X.areaById(a))
  const open = l.some(id => { for (let a = X.areaById(id), n = 0; a && n < 20; a = a.parent_id != null && X.areaById(a.parent_id), n++) if (a.off_home) { by = a; return false } return true })
  return l.length && !open ? by : null
}

export default function ItemMenu() {
  const [pop, setPop] = useState(null), [when, setWhen] = useState(null)
  const close = useCallback(() => setPop(null), [])
  useEffect(() => {
    const rename = (at, title, submit) => ({ label: 'Rename', icon: 'pencil', keep: true, act: () => setPop({ ...at, rename: { title, submit } }) })
    const pin = (X, i) => ({ label: i.pinned ? 'Unpin' : 'Pin', icon: i.pinned ? 'star-off' : 'star', act: () => save(X, i.id, { pinned: !i.pinned }) })
    const save = async (X, id, f) => {
      await X.patch(id, f); X.refreshLists()
      const s = X.S.sel; if (s === id || (s != null && (X.item(s) || {}).kind === 'list')) X.openPanel(s, X.S.pfull)
    }

    const forTask = (X, i, at) => {
      const set = f => i.rem ? saveRem(i.id, f) : save(X, i.id, f)
      const open = { label: 'Open', icon: 'maximize-2', act: () => i.rem ? openRem(i.id, at.rect) : X.openItem(i.id) }
      if (i.rem && !i.l.writable) return [open]
      // Reminders lists hold reminders, braindump's lists hold braindump's tasks
      const to = allLists().filter(l => l.writable && (l.kind === 'rem') === !!i.rem), now = keyOf(i)
      return [
        open,
        { label: i.done ? 'Mark as not done' : 'Mark as done', icon: 'circle-check', act: () => set({ done: !i.done }) },
        rename(at, i.title, title => set({ title })),
        { label: i.due ? 'Change date' : 'Set a date', icon: 'calendar', act: () => setWhen({ id: i.id, rect: at.rect }) },
        ...(to.length > 1 ? [{ label: 'Move to list', icon: 'folder-input', keep: true, act: () => setPop({ ...at, items: to.map(l => ({ label: l.kind === 'own' ? 'No list' : l.name, icon: l.kind === 'own' ? 'x' : l.icon, on: l.key === now, act: () => l.key !== now && set(i.rem ? { list: l.id } : { list_id: l.id || null }) })) }) }] : []),
        ...(i.rem ? [] : [pin(X, i)]),
        { label: 'Delete', icon: 'trash-2', danger: true, act: () => i.rem ? deleteRem(i.id) : X.delItem(i.id) },
      ]
    }

    // every Area with a check where the list shows; it stays open, so several can be picked
    const pickAreas = (X, key, at) => {
      const l = listByKey(key), now = l && areasOfList(l); if (!l) { setPop(null); return }
      setPop({ ...at, hold: true, label: 'Show in Areas', items: X.areaRows().map(({ a, d }) => ({
        label: a.name, svg: X.folderSVG(a), depth: d, on: now.includes(a.id), keep: true,
        act: async () => { await setList(l, { areas: now.includes(a.id) ? now.filter(x => x !== a.id) : [...now, a.id] }); pickAreas(X, key, at) },
      })) })
    }

    const forList = (X, l, at) => {
      const n = allTasks().filter(i => !i.done && keyOf(i) === l.key).length, tasks = n === 1 ? '1 task' : `${n} tasks`, by = l.item && hidingArea(X, l.item)
      const fixed = l.kind === 'own' || !l.writable
      return [
        ...(l.item ? [{ label: 'Open', icon: 'maximize-2', act: () => X.openItem(l.id) }] : []),
        ...(fixed ? [] : [rename(at, l.name, name => renameList(l, name))]),
        by ? { label: `Hidden from Home with ${by.name}`, icon: 'house', muted: true, act: () => {} }
          : { label: 'Show on Home', icon: 'house', on: !l.offHome, act: () => setList(l, { off_home: !l.offHome }) },
        { label: 'Show in Tasks', icon: 'list-checks', on: !l.offTasks, act: () => setList(l, { hide_tasks: !l.offTasks }) },
        ...(l.kind === 'own' ? [] : [{ label: 'Show in Areas', icon: 'folder', on: areasOfList(l).length > 0, keep: true, act: () => pickAreas(X, l.key, at) }]),
        ...(l.item ? [pin(X, l.item)] : []),
        ...(fixed ? [] : [{ label: 'Delete', icon: 'trash-2', danger: true, sure: !n ? undefined : l.kind === 'rem' ? `Delete with ${tasks}?` : `Delete and keep ${tasks}?`, act: () => deleteList(l) }]),
      ]
    }

    const forItem = (X, i, at) => [
      { label: 'Open', icon: i.kind === 'bookmark' && i.url && !X.ownFile(i.url) ? 'external-link' : 'maximize-2', act: () => X.openItem(i.id) },
      rename(at, i.title, title => save(X, i.id, { title })),
      pin(X, i),
      { label: 'Delete', icon: 'trash-2', danger: true, act: () => X.delItem(i.id) },
    ]

    show = ({ id, list, rect }) => {
      const X = L(), i = id != null ? (isRem(id) ? remById(id) : X.item(id)) : null
      const l = list ? listByKey(list) : i && i.kind === 'list' ? listByKey('i:' + i.id) : null
      if (!i && !l) return false
      const at = { rect, align: 'left', label: l ? l.name : i.title }
      setPop({ ...at, items: l ? forList(X, l, at) : i.kind === 'todo' ? forTask(X, i, at) : forItem(X, i, at) })
      return true
    }
    const menu = e => {
      const X = L(), el = X && e.target.closest('#content :is([data-id],[data-rem],[data-list]), #side [data-item], #panel [data-task]')
      if (!el || e.target.closest('input,textarea,[contenteditable]')) return
      if (el.closest('#content') && (X.S.view === 'canvas' || X.onBoard() || X.isGift() || X.isBrand())) return
      const d = el.dataset
      if (show({ id: d.rem || (d.list ? null : +(d.id || d.item || d.task)), list: d.list, rect: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY - 8 } })) e.preventDefault()
    }
    document.addEventListener('contextmenu', menu)
    return () => { show = null; document.removeEventListener('contextmenu', menu) }
  }, [])
  return <><Pop pop={pop} close={close} />{when && <When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />}</>
}
