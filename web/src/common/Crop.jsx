import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from '../ui/ui.jsx'

// Crop a picture: it opens large, drag the corners or sides, drag inside to move the frame.
// cropFrame(src, was) answers with the frame as shares of the picture [x, y, width, height], or null after Cancel.
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const LEAST = 24 // px on screen
const between = (v, a, b) => Math.max(a, Math.min(v, b))

// the frame after one side or corner (or all of it, 'move') went dx, dy; never outside the picture
const pulled = ([x, y, w, h], side, dx, dy, mw, mh) => {
  if (side === 'move') return [between(x + dx, 0, 1 - w), between(y + dy, 0, 1 - h), w, h]
  let r = x + w, b = y + h
  if (side.includes('w')) x = between(x + dx, 0, r - mw)
  if (side.includes('e')) r = between(r + dx, x + mw, 1)
  if (side.includes('n')) y = between(y + dy, 0, b - mh)
  if (side.includes('s')) b = between(b + dy, y + mh, 1)
  return [x, y, r - x, b - y]
}

function Crop({ src, size: [W, H], was, done }) {
  const [frame, setFrame] = useState(was || [0, 0, 1, 1]), [win, setWin] = useState([innerWidth, innerHeight]), box = useRef(null), drag = useRef(null)
  useEffect(() => {
    const back = document.activeElement, size = () => setWin([innerWidth, innerHeight])
    box.current.querySelector('.cropf').focus(); addEventListener('resize', size)
    return () => { removeEventListener('resize', size); if (back && back.isConnected) back.focus({ preventScroll: true }) }
  }, [])
  const k = Math.min((win[0] - 96) / W, (win[1] - 176) / H, Math.max(1, 480 / Math.max(W, H))), w = Math.round(W * k), h = Math.round(H * k)
  const mw = Math.min(1, LEAST / w), mh = Math.min(1, LEAST / h)
  const start = e => {
    if (e.button) return
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); box.current.querySelector('.cropf').focus()
    drag.current = { side: e.currentTarget.dataset.side, x: e.clientX, y: e.clientY, frame }
  }
  const move = e => { const d = drag.current; if (d) { e.stopPropagation(); setFrame(pulled(d.frame, d.side, (e.clientX - d.x) / w, (e.clientY - d.y) / h, mw, mh)) } }
  const stop = () => { drag.current = null }
  const hold = side => ({ 'data-side': side, onPointerDown: start, onPointerMove: move, onPointerUp: stop, onPointerCancel: stop })
  const keys = e => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); done(null); return }
    if (e.key === 'Tab') {
      const all = [...box.current.querySelectorAll('.cropf,button')], at = all.indexOf(document.activeElement)
      e.preventDefault(); all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); return
    }
    if (!e.target.classList.contains('cropf')) return
    if (e.key === 'Enter') { e.preventDefault(); done(frame); return }
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!by) return
    e.preventDefault(); setFrame(pulled(frame, e.shiftKey ? 'se' : 'move', by[0] * 8 / w, by[1] * 8 / h, mw, mh))
  }
  const pct = v => v * 100 + '%', at = { left: pct(frame[0]), top: pct(frame[1]), width: pct(frame[2]), height: pct(frame[3]) }
  return (
    <div className="scrim open cropw" ref={box} onKeyDown={keys} onPointerDown={e => { if (e.target === box.current) done(null) }}>
      <div className="modal cropm" role="dialog" aria-modal="true" aria-label="Crop picture">
        <div className="crops" style={{ width: w, height: h }}>
          <img src={src} alt="" draggable={false} />
          <div className="cropd"><i style={at}></i></div>
          <div className="cropf" style={at} tabIndex={0} role="group" aria-label="Frame. Arrow keys move it, with Shift they change its size" {...hold('move')}>
            {HANDLES.map(s => <span key={s} className={'croph h-' + s} {...hold(s)}></span>)}
          </div>
        </div>
        <div className="cropb"><Button kind="plain" onClick={() => done(null)}>Cancel</Button><Button onClick={() => done(frame)}>Crop</Button></div>
      </div>
    </div>
  )
}

export async function cropFrame(src, was) {
  const im = new Image(); im.src = src
  try { await im.decode() } catch { return null }
  if (!im.naturalWidth || !im.naturalHeight) return null
  return new Promise(ok => {
    const el = document.createElement('div'); document.body.append(el)
    const root = createRoot(el), done = f => { setTimeout(() => { root.unmount(); el.remove(); ok(f) }) }
    root.render(<Crop src={src} size={[im.naturalWidth, im.naturalHeight]} was={was} done={done} />)
  })
}

// the part inside the frame as a file of its own; photos stay JPG, the rest PNG (keeps see-through parts)
export async function cutOut(src, [x, y, w, h]) {
  const im = new Image(); im.src = src; await im.decode()
  const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'), k = Math.min(1, Math.sqrt(4e7 / (W * w * H * h)))
  c.width = Math.max(1, Math.round(W * w * k)); c.height = Math.max(1, Math.round(H * h * k))
  c.getContext('2d').drawImage(im, W * x, H * y, W * w, H * h, 0, 0, c.width, c.height)
  const jpg = /\.jpe?g$/i.test(src)
  return new Promise(ok => c.toBlob(ok, jpg ? 'image/jpeg' : 'image/png', .92))
}
