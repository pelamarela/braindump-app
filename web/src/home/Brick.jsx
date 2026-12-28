import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'

// The item tile (23 Dec 2026): one coloured, shaped card for every kind of item, used on Home and in the
// whole Library. Title, then a preview of what is inside, then the Area as a pill and the date.
// Clicks are handled by the shared handler on the middle area (open, tick, pin, show more), through
// the data-* attributes.

const SHAPES = ['scallop', 'arch', 'wave', 'bubble', 'ticket', 'plain']

// Colours and shapes are dealt out from the oldest item to the newest: each takes the first one, in an
// order shuffled from its id, that the few items before it do not have. So neighbours differ, and an item
// keeps its look when new ones arrive. Tasks are dealt separately and are always plain.
export const shuffled = (n, seed) => {
  const a = Array.from({ length: n }, (_, k) => k)
  let x = Math.imul(seed + 1, 2654435761) >>> 0
  for (let k = n - 1; k > 0; k--) { x = (Math.imul(x ^ (x >>> 15), 1597334677) + 12345) >>> 0; const j = x % (k + 1); [a[k], a[j]] = [a[j], a[k]] }
  return a
}
let dealt = { key: '', looks: new Map() }
export function look(i) {
  const all = L().S.items, key = all.length + ':' + (all[0] || {}).id
  if (dealt.key !== key || !dealt.looks.has(i.id)) {
    const looks = new Map()
    for (const todo of [true, false]) {
      const cols = [], shapes = []
      all.filter(x => (x.kind === 'todo') === todo).sort((x, y) => x.created_at - y.created_at || x.id - y.id).forEach(x => {
        const c = shuffled(8, x.id).find(k => !cols.slice(-5).includes(k)), s = shuffled(SHAPES.length, x.id + 7).find(k => !shapes.slice(-3).includes(k))
        cols.push(c); shapes.push(s)
        looks.set(x.id, { c, s: todo ? 'plain' : SHAPES[s] })
      })
    }
    dealt = { key, looks }
  }
  return dealt.looks.get(i.id) || { c: i.id % 8, s: 'plain' }
}
// `cover` gives the item its colour (also the dot in the Home week)
export const cover = i => 'cv cv-' + look(i).c
const shape = i => ' tl-' + look(i).s

// boards: one of six marker drawings
const DRAW = [
  'M10 74C18 30 60 8 66 40C71 68 38 72 44 44C50 16 100 16 122 58M100 62L123 60L122 36', // arrow
  spiral(),
  loops(),
  'M14 82L36 20L48 78L70 20L82 78L104 20L122 74', // zigzag
  'M24 84L16 30L44 54L68 14L92 54L120 30L112 84Z', // crown
  'M73 95C44 74 14 54 22 28C30 8 58 10 68 34C76 8 108 6 114 28C120 54 90 74 61 95', // heart
]
function trace(f, n = 160) {
  return 'M' + Array.from({ length: n + 1 }, (_, k) => f(k / n).map(v => v.toFixed(1)).join(' ')).join('L')
}
function spiral() {
  return trace(t => { const a = 2 * Math.PI * 2.9 * t; return [68 + (6 + 38 * t) * Math.cos(a), 50 + (5 + 36 * t) * Math.sin(a)] })
}
function loops() {
  return trace(t => { const a = 8 * Math.PI * t; return [16 + 104 * t - 15 * Math.sin(a), 50 - 28 * Math.cos(a) * (1 - 0.25 * t)] })
}
const Drawing = ({ i }) => <svg className="tldraw" viewBox="0 0 136 100" aria-hidden="true"><path d={DRAW[i.id % DRAW.length]} /></svg>

// The scalloped and wavy backgrounds: a whole number of scallops or waves along each side, redrawn when
// the tile changes size. One watcher for all tiles; it only sets the path, so nothing re-renders.
const R = 10
function scallop(w, h) {
  const nx = Math.max(2, Math.round((w - 2 * R) / (2 * R))), ny = Math.max(2, Math.round((h - 2 * R) / (2 * R)))
  const sx = (w - 2 * R) / nx, sy = (h - 2 * R) / ny
  const arc = (n, s, dx, dy) => `a${s / 2} ${s / 2} 0 0 1 ${dx * s} ${dy * s}`.repeat(n)
  return `M${R} ${R}` + arc(nx, sx, 1, 0) + arc(ny, sy, 0, 1) + arc(nx, sx, -1, 0) + arc(ny, sy, 0, -1) + 'Z'
}
function wave(w, h) {
  const n = 2 * Math.max(1, Math.round(w / 84)), s = w / n, y = 8, a = 12
  let d = `M0 ${y}`
  for (let k = 0; k < n; k++) d += `q${s / 2} ${k % 2 ? a : -a} ${s} 0`
  d += `V${h - y}`
  for (let k = 0; k < n; k++) d += `q${-s / 2} ${k % 2 ? -a : a} ${-s} 0`
  return d + 'Z'
}
const drawBg = el => { const w = el.clientWidth, h = el.clientHeight; if (w && h) el.firstChild.setAttribute('d', (el.dataset.shape === 'wave' ? wave : scallop)(w, h)) }
const watcher = new ResizeObserver(es => es.forEach(e => drawBg(e.target)))
const watch = el => { if (!el) return; drawBg(el); watcher.observe(el); return () => watcher.unobserve(el) }
function Bg({ s }) {
  if (s === 'scallop' || s === 'wave') return <svg key={s} className="tlbg" data-shape={s} aria-hidden="true" ref={watch}><path /></svg>
  return <span className="tlbg" aria-hidden="true"></span>
}

const site = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

// what a note says: its first ticks if it starts with a checklist, its links if it is only links, else its text
function NotePreview({ body, title }) {
  const lines = body.split('\n').map(x => x.trim()).filter(Boolean)
  if (lines[0].toLowerCase() === title.trim().toLowerCase()) lines.shift() // the title again
  if (!lines.length) return null
  if (/^[☐☑]/.test(lines[0])) {
    const ticks = lines.filter(x => /^[☐☑]\s*\S/.test(x))
    if (ticks.length) return <Rows rows={ticks.map((x, k) => ({ id: k, title: x.replace(/^[☐☑]\s*/, ''), done: x[0] === '☑' }))} />
  }
  if (lines.every(x => /^https?:\/\/\S+$/.test(x) && site(x))) {
    return <div className="tlrows">{lines.slice(0, 3).map((x, k) => <span key={k} className="tllink">{site(x)}</span>)}{lines.length > 3 && <span>{lines.length - 3} more</span>}</div>
  }
  return <p>{lines.join('\n')}</p>
}
function Rows({ rows }) {
  return (
    <div className="tlrows">
      {rows.slice(0, 3).map(x => <div key={x.id} className={'tlrow' + (x.done ? ' isdone' : '')}><i></i><span>{x.title}</span></div>)}
      {rows.length > 3 && <span>{rows.length - 3} more</span>}
    </div>
  )
}

// a list you can work in (opened Areas): tick, drag and add tasks right in the tile
const MANY = 20
function LiveList({ i }) {
  const X = L(), S = X.S, big = S.lexp.has(i.id)
  const open = X.listTasks(i.id).filter(x => !x.done).sort(X.taskOrder), cut = big ? open : open.slice(0, MANY)
  return (
    <div className="tlrows tllive">
      {cut.map(x => {
        const du = x.due ? X.dueInfo(x.due) : null
        return (
          <div key={x.id} className="tlrow" data-id={x.id} draggable>
            <button className="tcheck" data-tick={x.id} aria-label={'Done: ' + x.title}></button>
            <span>{x.title}{du && <small>{du.txt}</small>}</span>
          </div>
        )
      })}
      {open.length > MANY && <button className="tlmore" data-lexp={i.id} aria-expanded={big}>{big ? 'Show less' : `${open.length - MANY} more`}</button>}
      <label className="tladd"><i></i><input data-listin={i.id} placeholder="Add a task" aria-label={'Add a task to ' + i.title} autoComplete="off" /></label>
    </div>
  )
}

function Preview({ i, src, still, live }) {
  const X = L(), S = X.S
  if (i.kind === 'board') return <Drawing i={i} />
  if (i.kind === 'todo') {
    const du = i.due && !i.done ? X.dueInfo(i.due) : null
    return du ? <div className="tldue">{'Due ' + (/^[A-Z][a-z]+$/.test(du.txt) ? du.txt.toLowerCase() : du.txt)}</div> : null
  }
  if (i.kind === 'list' && live) return <LiveList i={i} />
  if (i.kind === 'list') {
    const open = X.listTasks(i.id).filter(x => !x.done).sort(X.taskOrder)
    if (!open.length) return <div>No open tasks</div>
    if (still) return <Rows rows={open} />
    const big = S.lexp.has(i.id)
    return (
      <div className="tlrows">
        {big
          ? open.map(x => <div key={x.id} className="tlrow"><button className="tcheck" data-tick={x.id} aria-label={'Done: ' + x.title}></button><span>{x.title}</span></div>)
          : open.slice(0, 3).map(x => <div key={x.id} className="tlrow"><i></i><span>{x.title}</span></div>)}
        {open.length > 3 && <button className="tlmore" data-lexp={i.id} aria-expanded={big}>{big ? 'Show less' : `${open.length - 3} more`}</button>}
      </div>
    )
  }
  if (src) return null
  if (i.kind === 'bookmark') { const w = i.brand || site(i.url); return w ? <span className="tllink">{w}</span> : null }
  const body = X.bodyPlain(i.body || '').trim()
  return body ? <NotePreview body={body} title={i.title} /> : null
}

// in an opened Area a list keeps a plain shape and full rows, so it reads as a list
function Inner({ i, eager, onImg, still, live }) {
  const X = L()
  const src = i.kind === 'board' ? null : X.thumbSrc(i)
  const as = X.areasOf(i).filter(a => X.areaById(a))
  return (
    <>
      <Bg s={live ? 'plain' : look(i).s} />
      <div className={'tltitle' + (i.kind === 'todo' && i.done ? ' isdone' : '')}>
        {i.kind === 'todo' && <button className={'tcheck' + (i.done ? ' done' : '')} data-tick={i.id} aria-label={'Done: ' + i.title}></button>}
        <h3>{i.title}</h3>
      </div>
      {src && <img className="tlpic" src={src} alt="" loading={eager ? 'eager' : 'lazy'} onLoad={onImg} />}
      <Preview i={i} src={src} still={still} live={live} />
      <div className="tlfoot">
        {as.length > 0 && <span className="tlarea"><span>{X.areaName(as[0])}</span></span>}
        {as.length > 1 && <span title={as.slice(1).map(a => X.areaName(a)).join(', ')}>{'+' + (as.length - 1)}</span>}
        <span className="tldate" title={X.fmtDate(i.created_at)}>{X.shortDate(i.created_at)}</span>
        {i.kind !== 'todo' && !!i.done && <span className="tlok" role="img" aria-label="Done" title="Done"><Ic n="check" px={14} /></span>}
      </div>
    </>
  )
}

const Pin = ({ i }) => {
  const X = L()
  return <button className={'bpin' + (i.pinned ? ' on' : '')} data-pin={i.id} title={i.pinned ? 'Unpin' : 'Pin'} aria-label={i.pinned ? 'Unpin' : 'Pin'}><svg viewBox="0 0 24 24"><path d={X.STAR_PATH} /></svg></button>
}

// a tile in the Pinterest-style columns; `still` (Home) never opens up inside the tile,
// `live` (opened Areas) makes a list tile workable and lets tasks be dropped on it
export default function Brick({ i, eager, onImg, draggable, still, live }) {
  const S = L().S, picked = S.multi.has(i.id)
  return (
    <div className={'mini brick ' + cover(i) + (live ? ' tl-plain' : shape(i)) + (S.sel === i.id ? ' sel' : '') + (picked ? ' picked' : '')} data-id={i.id} title={live ? undefined : i.title} draggable={draggable || undefined} data-droplist={live ? i.id : undefined}>
      <span className="pick">{picked ? '✓' : ''}</span>
      <Pin i={i} />
      <Inner i={i} eager={eager} onImg={onImg} still={still} live={live} />
    </div>
  )
}

// naming a new list, as the first tile of the Area
export const NewListTile = () => (
  <div className="mini brick cv-1 tl-plain mhead">
    <span className="tlbg" aria-hidden="true"></span>
    <input id="newlistin" placeholder="List name" aria-label="New list name" autoComplete="off" />
    <button className="tlsave" data-savelist="">Save list</button>
  </div>
)

// a tile in the even Grid: shows when searching, in New and in Imported
export function Card({ i, draggable }) {
  const S = L().S, picked = S.multi.has(i.id)
  return (
    <div className={'card brick ' + cover(i) + shape(i) + (S.sel === i.id ? ' sel' : '') + (picked ? ' picked' : '')} data-id={i.id} draggable={draggable || undefined}>
      <span className="pick">{picked ? '✓' : ''}</span>
      {S.f.imported && i.in_import && <button className="place" data-place={i.id} aria-label="Place">✓</button>}
      <Pin i={i} />
      <Inner i={i} />
    </div>
  )
}
