import { useEffect } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { openRem, remById, saveRem } from './data.js'

export const ListMark = ({ l, px = 16 }) => l.icon ? <span className="kci" style={{ '--cal': l.color }}><Ic n={l.icon} px={px} /></span> : null

// One place for every reminder on any page: a tick and a click. It opens in the item panel like any task (panel/Panel.jsx);
// right click is in common/ItemMenu.jsx.
export default function RemHost() {
  useEffect(() => {
    const click = e => {
      const t = e.target.closest('[data-remtick]')
      if (t) { e.stopPropagation(); const i = remById(t.dataset.remtick); if (i) saveRem(i.id, { done: !i.done }); return }
      const el = e.target.closest('#content [data-rem], #panel [data-rem]'); if (!el || e.target.closest('.iwhen,.ined,[data-details],[data-pin]')) return
      if (el.closest('#panel')) L().openPanel(el.dataset.rem, L().S.pfull); else openRem(el.dataset.rem)
    }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [])
  return null
}
