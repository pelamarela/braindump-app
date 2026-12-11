import { memo } from 'react'
import { L } from '../core/start.js'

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
        <button className="chip" id="bback" aria-label="Back" onClick={() => window.BoardApp.back()}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg></button>
        <span className="bt" id="btitle" contentEditable="plaintext-only" suppressContentEditableWarning onBlur={blur} onKeyDown={key}>{it.title || ''}</span>
        <button className="chip" id="bdetails" aria-label="Details" onClick={() => X.openPanel(id)}>…</button>
      </div>
      <div className="toolbar"></div>
    </>
  )
}

export default memo(BoardFrame, (a, b) => a.id === b.id)
