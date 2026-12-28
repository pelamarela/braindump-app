import { useCallback, useEffect, useState } from 'react'
import { L } from '../core/start.js'
import { Pop } from '../gifts/Pop.jsx'

// Right click on any item (a tile, a row, a task, a pinned pill in the side column): open, rename, pin, delete.
// Gifts, Shopping, boards and guidebooks keep their own menus.
export default function ItemMenu() {
  const [pop, setPop] = useState(null)
  const close = useCallback(() => setPop(null), [])
  useEffect(() => {
    const show = e => {
      const X = L(), el = X && e.target.closest('#content [data-id], #side [data-item]')
      if (!el || e.target.closest('input,textarea,[contenteditable]')) return
      if (el.closest('#content') && (X.S.view === 'canvas' || X.onBoard() || X.isGift() || X.isBrand())) return
      const id = +(el.dataset.id || el.dataset.item), i = X.item(id); if (!i) return
      e.preventDefault()
      const at = { rect: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY - 8 }, align: 'left', label: i.title }
      const save = async f => { await X.patch(id, f); X.refreshLists(); if (X.S.sel === id) X.openPanel(id) }
      setPop({ ...at, items: [
        { label: 'Open', icon: i.kind === 'bookmark' && i.url && !X.ownFile(i.url) ? 'external-link' : 'maximize-2', act: () => X.openItem(id) },
        { label: 'Rename', icon: 'pencil', keep: true, act: () => setPop({ ...at, rename: { title: i.title, submit: title => save({ title }) } }) },
        { label: i.pinned ? 'Unpin' : 'Pin', icon: i.pinned ? 'star-off' : 'star', act: () => save({ pinned: !i.pinned }) },
        { label: 'Delete', icon: 'trash-2', danger: true, act: () => X.delItem(id) },
      ] })
    }
    document.addEventListener('contextmenu', show)
    return () => document.removeEventListener('contextmenu', show)
  }, [])
  return <Pop pop={pop} close={close} />
}
