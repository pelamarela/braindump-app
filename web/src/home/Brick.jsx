import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'

// The item brick: media on top, then title, then a preview, then a strip with Area, date and kind icon.
// The star pins it. Same as the old miniTile + brickHTML. Clicks are still handled by the old shared
// handler on the middle area (open, tick, pin, show more), so data-* attributes stay as they were.

function Media({ i, k, src, eager, onImg }) {
  const X = L()
  if (src) return <img className="bmedia" src={src} alt="" loading={eager ? 'eager' : 'lazy'} onLoad={onImg} />
  if (k === 'board') return <div className="bmedia bboard"><div className="mtb" style={{ '--c': X.areaColor(i.area_id) }} dangerouslySetInnerHTML={{ __html: X.boardArt }}></div></div>
  return null
}

function Content({ i, k, src }) {
  const X = L(), S = X.S
  if (i.kind === 'todo') {
    const du = i.due && !i.done ? X.dueInfo(i.due) : null
    if (!du) return null
    return <div className="bcnt ind">{'Due ' + (/^[A-Z][a-z]+$/.test(du.txt) ? du.txt.toLowerCase() : du.txt)}</div>
  }
  if (i.kind === 'list') {
    const open = X.listTasks(i.id).filter(x => !x.done).sort(X.taskOrder), big = S.lexp.has(i.id)
    const rows = (big ? open : open.slice(0, 3)).map(x => big
      ? <div key={x.id} className="btask"><span>{x.title}</span><button className="tcheck" data-tick={x.id} aria-label={'Done: ' + x.title}></button></div>
      : <div key={x.id} className="btask"><span className="tcheck ghost"></span><span>{x.title}</span></div>)
    return (
      <div className="bcnt bl">
        {rows.length ? rows : <div className="bmuted">No open tasks</div>}
        {open.length > 3 && <button className="lmore" data-lexp={i.id} aria-expanded={big}>{big ? 'Show less' : `+ ${open.length - 3} more`}</button>}
      </div>
    )
  }
  if (i.kind === 'bookmark' && !src) {
    let w = i.brand || ''
    if (!w && i.url) { try { w = new URL(i.url).hostname.replace(/^www\./, '') } catch { /* not a web address */ } }
    return w ? <div className="bcnt bmuted">{w}</div> : null
  }
  const body = X.bodyPlain(i.body || '').trim()
  if (!src && k !== 'board' && body) return <div className="bcnt"><p>{body}</p></div>
  return null
}

// what every brick holds, inside its frame (old brickHTML)
export function BrickInner({ i, eager, onImg }) {
  const X = L()
  const k = X.tileKind(i), src = X.thumbSrc(i)
  const icon = i.kind === 'note' && k === 'sticky' ? 'sticky-note' : X.BRICK_ICON[i.kind] || 'notebook-pen'
  const as = X.areasOf(i).filter(a => X.areaById(a)), a0 = as[0]
  const col = a0 != null ? X.areaColor(a0) : null
  return (
    <>
      <Media i={i} k={k} src={src} eager={eager} onImg={onImg} />
      <div className={'bttl' + (i.kind === 'todo' && i.done ? ' bdone' : '')}>
        {i.kind === 'todo' && <button className={'tcheck' + (i.done ? ' done' : '')} data-tick={i.id} aria-label={'Done: ' + i.title}></button>}
        <h3>{i.title}</h3>
      </div>
      <Content i={i} k={k} src={src} />
      <div className="bstrip">
        {a0 != null && <span className="bpl" style={{ '--ac': col, '--tx': X.areaInk(col) }}><span>{X.areaName(a0)}</span></span>}
        {as.length > 1 && <span className="bpl bdt">{'+' + (as.length - 1)}</span>}
        <span className="bpl bdt" title={X.fmtDate(i.created_at)}>{X.shortDate(i.created_at)}</span>
        <span className="bsp"></span>
        <Ic n={icon} px={18} />
      </div>
    </>
  )
}

const Pin = ({ i }) => {
  const X = L()
  return <button className={'bpin' + (i.pinned ? ' on' : '')} data-pin={i.id} title={i.pinned ? 'Unpin' : 'Pin'} aria-label={i.pinned ? 'Unpin' : 'Pin'}><svg viewBox="0 0 24 24"><path d={X.STAR_PATH} /></svg></button>
}

// a brick in the Pinterest-style columns (old miniTile)
export default function Brick({ i, eager, onImg, draggable }) {
  const picked = L().S.multi.has(i.id)
  return (
    <div className={'mini brick' + (picked ? ' picked' : '')} data-id={i.id} title={i.title} draggable={draggable || undefined}>
      <span className="pick">{picked ? '✓' : ''}</span>
      <Pin i={i} />
      <BrickInner i={i} eager={eager} onImg={onImg} />
    </div>
  )
}

// a brick in the even Grid (old cardHTML): shows when searching, in New and in Imported
export function Card({ i, draggable }) {
  const S = L().S, picked = S.multi.has(i.id)
  return (
    <div className={'card brick' + (S.sel === i.id ? ' sel' : '') + (picked ? ' picked' : '')} data-id={i.id} draggable={draggable || undefined}>
      <span className="pick">{picked ? '✓' : ''}</span>
      {S.f.imported && i.in_import && <button className="place" data-place={i.id} aria-label="Place">✓</button>}
      <Pin i={i} />
      <BrickInner i={i} />
    </div>
  )
}
