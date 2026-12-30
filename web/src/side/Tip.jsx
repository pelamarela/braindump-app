import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// The name beside an icon in the collapsed column, at once on hover or with the keyboard (she asked, 30 Dec 2026).
// It shows data-tip of the button; the open column has the names already.
export default function Tip() {
  const [tip, setTip] = useState(null)
  useEffect(() => {
    const side = document.getElementById('side'), hide = () => setTip(null)
    const at = b => {
      if (!b) { hide(); return }
      const r = b.getBoundingClientRect(); setTip({ name: b.dataset.tip, x: side.getBoundingClientRect().right, y: r.top + r.height / 2 })
    }
    const show = e => { const b = e.target.closest('[data-tip]'); at(e.type === 'focusin' && b && !b.matches(':focus-visible') ? null : b) }
    // scrolled: the icon that is under the pointer now
    const moved = () => at(side.querySelector('[data-tip]:hover'))
    const on = [['pointerover', show], ['focusin', show], ['pointerleave', hide], ['focusout', hide], ['pointerdown', hide], ['click', hide], ['scroll', moved]]
    on.forEach(([k, f]) => side.addEventListener(k, f))
    return () => on.forEach(([k, f]) => side.removeEventListener(k, f))
  }, [])
  return tip && createPortal(<div className="stip" style={{ left: tip.x, top: tip.y }} aria-hidden="true">{tip.name}</div>, document.body)
}
