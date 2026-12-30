import { memo } from 'react'
import { L } from '../core/start.js'
import { IconButton } from '../ui/ui.jsx'

// A board's frame: the canvas area, the bar with Back, the name and Details, and the slot for the tools.
// Same as the old renderBoard. The drawing engine itself (moving things, pen, connectors, undo, zoom) is
// the old board.js: it starts inside this frame and adds its own buttons and floating bars to it, so this
// is drawn once per opening and never redrawn over the engine's work.
function BoardFrame({ id }) {
  const X = L(), it = X.item(id) || {}
  const blur = e => {
    const t = e.target.textContent.trim()
    if (t && t !== it.title) { X.patch(id, { title: t }); X.renderSide() } else e.target.textContent = it.title
  }
  const key = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } }
  return (
    <>
      <div className="board" id="board"></div>
      <div className="boardbar">
        <IconButton icon="chevron-left" id="bback" label="Back" onClick={() => window.BoardApp.back()} />
        <span className="bt" id="btitle" contentEditable="plaintext-only" suppressContentEditableWarning onBlur={blur} onKeyDown={key}>{it.title || ''}</span>
        <IconButton icon="ellipsis" id="bdetails" label="Details" onClick={() => X.openPanel(id)} />
      </div>
      <div className="toolbar"></div>
    </>
  )
}

export default memo(BoardFrame, (a, b) => a.id === b.id)
