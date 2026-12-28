import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { look, num, shuffled } from '../home/Brick.jsx'
import { idOf, tickOf, useRem } from '../rem/data.js'

// When bored: every item (tasks too) is a big coloured shape with a tick, stacked in the same kind of columns
// as the tiles in Areas. The dice picks one: it comes to the middle, bigger, with its choices; "Put it back",
// Escape or a click outside closes it. Ticking, opening, rolling and putting back go through the shared
// handlers on the middle area (data-tick, data-open, data-roll, data-putback).

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const anyFace = () => 1 + Math.floor(Math.random() * 6)

const Die = ({ n }) => (
  <span className="wdie" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => <i key={k} className={PIPS[n].includes(k) ? 'p' : ''}></i>)}</span>
)

// the shapes. `box` is the part of the sheet each one fills, so it touches the edges of its column; their
// heights differ, which staggers the columns. `fits` is the longest title that still sits well inside.
const at = (r, a, cy = 100) => `${(100 + r * Math.sin(a)).toFixed(1)} ${(cy - r * Math.cos(a)).toFixed(1)}`
const points = (n, out, inn, cy) => 'M' + Array.from({ length: n * 2 }, (_, k) => at(k % 2 ? inn : out, Math.PI * k / n, cy)).join('L') + 'Z'
const petals = (n, r, R) => 'M' + at(r, -Math.PI / n) + Array.from({ length: n }, (_, k) => `A${R} ${R} 0 0 1 ${at(r, Math.PI * (2 * k + 1) / n)}`).join('') + 'Z'
const SHAPES = [
  { n: 'flower', d: petals(8, 75, 29), box: [6, 6, 188, 188] },
  { n: 'arch', d: 'M12 198V92A88 88 0 0 1 188 92V198A16 16 0 0 1 172 214H28A16 16 0 0 1 12 198Z', box: [12, 4, 176, 210] },
  { n: 'burst', d: points(16, 95, 80), box: [3, 3, 194, 194] },
  { n: 'clover', d: petals(4, 69, 49), box: [6, 6, 188, 188] },
  { n: 'bubble', d: 'M100 6A92 74 0 1 1 78 151.9L34 172L42 137.4A92 74 0 0 1 100 6Z', box: [8, 6, 184, 166] },
  { n: 'heart', d: 'M100 190C44 148 6 114 6 68C6 34 30 12 58 12C78 12 92 22 100 38C108 22 122 12 142 12C170 12 194 34 194 68C194 114 156 148 100 190Z', box: [6, 12, 188, 178], fits: 24 },
  { n: 'ticket', d: 'M26 30H174A16 16 0 0 1 190 46V84A16 16 0 0 0 190 116V154A16 16 0 0 1 174 170H26A16 16 0 0 1 10 154V116A16 16 0 0 0 10 84V46A16 16 0 0 1 26 30Z', box: [10, 30, 180, 140] },
  { n: 'star', d: points(5, 98, 64, 106), box: [2, 2, 196, 188], fits: 16 },
]
const tall = s => s.box[3] / s.box[2]

// from the oldest to the newest: an item keeps the colour of its tile unless a neighbour has it already
function deal(items) {
  const cols = [], shapes = [], out = new Map()
  ;[...items].reverse().forEach(i => {
    const c = [look(i).c, ...shuffled(8, num(i))].find(k => !cols.slice(-4).includes(k))
    const s = shuffled(SHAPES.length, num(i) + 3).find(k => !shapes.slice(-5).includes(k) && i.title.length <= (SHAPES[k].fits || 999)) ?? 0
    cols.push(c); shapes.push(s)
    out.set(i.id, { c, s: SHAPES[s] })
  })
  return out
}

// the columns: each next shape goes into the shortest one, as in Masonry.jsx
function stack(items, looks, n, w, gap) {
  const cols = Array.from({ length: n }, () => ({ items: [], h: 0 }))
  items.forEach(i => {
    const c = cols.reduce((a, b) => (b.h < a.h - 1 ? b : a))
    c.items.push(i); c.h += tall(looks.get(i.id).s) * w + gap
  })
  return cols.map(c => c.items)
}

const Area = ({ i }) => {
  const X = L()
  return i.area_id && X.areaById(i.area_id) ? <span className="warea"><span>{X.areaName(i.area_id)}</span></span> : null
}
const Shape = ({ s }) => <svg className={'wsh wsh-' + s.n} viewBox={s.box.join(' ')} aria-hidden="true"><path d={s.d} /></svg>

function Sticker({ i, lk, cls }) {
  return (
    <div className={`wst cv-${lk.c} in-${lk.s.n}` + cls} {...idOf(i)} data-key={i.id} style={{ aspectRatio: 1 / tall(lk.s) }}>
      <button className="wsthit" aria-label={'Open ' + i.title}><Shape s={lk.s} /></button>
      <div className="wsti">
        {i.kind === 'todo' && <button className="tcheck" {...tickOf(i)} aria-label={'Done: ' + i.title}></button>}
        <b>{i.title}</b><Area i={i} />
      </div>
    </div>
  )
}

// what the dice picked: the shape grows out of its place on the board into the middle
function Picked({ i, lk, box }) {
  useLayoutEffect(() => {
    const el = box.current.querySelector('.wbig'), from = document.querySelector(`#content .wst[data-key="${i.id}"]`)
    box.current.querySelector('.wgo').focus({ preventScroll: true })
    if (from && !still()) el.animate([{ transform: fly(from, el) }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3,1.35,.5,1)' })
  }, [i.id, box])
  return (
    <div className="wpk" role="dialog" aria-modal="true" aria-label={'The dice picked ' + i.title} ref={box}>
      <button className="wpkbg" data-putback="" tabIndex={-1} aria-hidden="true"></button>
      <div className={`wbig cv-${lk.c} in-${lk.s.n}`} style={{ aspectRatio: 1 / tall(lk.s) }}>
        <Shape s={lk.s} />
        <div className="wsti"><b>{i.title}</b><Area i={i} /></div>
      </div>
      <div className="wacts">
        <button className="btn b-plain" data-putback="">Put it back</button>
        <button className="btn b-plain" data-roll="">Roll again</button>
        <button className="btn wgo" data-open={i.id}>Open it</button>
      </div>
    </div>
  )
}
function fly(from, el) {
  const a = from.getBoundingClientRect(), b = el.getBoundingClientRect()
  return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`
}

export default function Bored({ v }) {
  const X = L(), S = X.S
  useRem()
  const all = X.boredItems().sort((x, y) => y.created_at - x.created_at || num(y) - num(x))
  const looks = deal(all)

  // the roll: a highlight hops between the shapes, slows down and lands on one
  const [roll, setRoll] = useState(null) // { flash: id } while rolling
  const [face, setFace] = useState({ n: 5, v })
  const [, redraw] = useState(0)
  const timer = useRef(null), pool = useRef([]), last = useRef(null), box = useRef(null), dice = useRef(null)
  pool.current = all.map(i => i.id)
  const n = face.v === v ? face.n : 5

  const board = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = board.current; if (!el) return
    const o = new ResizeObserver(() => setW(el.clientWidth)); o.observe(el); setW(el.clientWidth)
    return () => o.disconnect()
  }, [all.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  const cn = Math.max(2, Math.floor((w + X.MAS_GAP) / (X.MAS_W + X.MAS_GAP)))
  const cols = w ? stack(all, looks, cn, (w - (cn - 1) * X.MAS_GAP) / cn, X.MAS_GAP) : []

  useEffect(() => {
    // the picked shape shrinks back to its place, then `then` runs
    const back = then => {
      const b = box.current, id = S.boredPick
      const done = () => { S.boredPick = null; redraw(x => x + 1); if (then) then(); else if (dice.current) dice.current.focus({ preventScroll: true }) }
      const el = b && b.querySelector('.wbig'), to = document.querySelector(`#content .wst[data-key="${id}"]`)
      if (!el || !to || still()) { done(); return }
      b.classList.add('off')
      el.animate([{ transform: 'none' }, { transform: fly(to, el) }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).onfinish = done
    }
    const go = () => {
      const ids = pool.current; if (!ids.length) return
      clearTimeout(timer.current)
      // never the same one twice in a row
      const can = ids.length > 1 ? ids.filter(x => x !== last.current) : ids
      const end = ids.indexOf(can[Math.floor(Math.random() * can.length)]), steps = still() ? 0 : 12 + Math.floor(Math.random() * 5)
      let k = 0, cur = Math.floor(Math.random() * ids.length)
      const hop = () => {
        if (k >= steps) {
          last.current = S.boredPick = ids[end]
          const el = document.querySelector(`#content .wst[data-key="${ids[end]}"]`)
          if (el) el.scrollIntoView({ block: 'nearest' })
          setRoll(null); setFace({ n: anyFace(), v })
          return
        }
        cur = k === steps - 1 ? end : (cur + 1 + Math.floor(Math.random() * Math.max(1, ids.length - 1))) % ids.length
        setRoll({ flash: ids[cur] }); setFace({ n: anyFace(), v }); k++
        timer.current = setTimeout(hop, k === steps ? 420 : 45 + k * k * 0.7)
      }
      hop()
    }
    window.__boredRoll = () => S.boredPick ? back(go) : go()
    window.__boredBack = () => back()
    return () => { delete window.__boredRoll; delete window.__boredBack }
  }, [S, v])
  useEffect(() => () => clearTimeout(timer.current), [])

  const pick = roll ? null : all.find(i => i.id === S.boredPick)
  const pid = pick && pick.id
  // Escape puts it back; Tab stays among the choices
  useEffect(() => {
    if (!pid) return
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); window.__boredBack() }
      if (e.key !== 'Tab' || !box.current) return
      const bs = [...box.current.querySelectorAll('.wacts button')], at = bs.indexOf(document.activeElement)
      e.preventDefault(); bs[(at + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus()
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [pid])

  const cls = id => roll && roll.flash === id ? ' flash' : pid === id ? ' away' : ''
  return (
    <>
      {/* on the same line as Home's switch, outside the part that scrolls */}
      {all.length > 0 && createPortal(<button className={'wroll' + (roll ? ' rolling' : '')} disabled={!!roll} ref={dice} onClick={() => X.rollDice()}><Die n={n} />Roll the dice</button>, document.getElementById('topend'))}
      <label className="fbox wadd"><Ic n="plus" px={16} /><input id="taskin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></label>
      {all.length
        ? <div className={'wboard' + (roll ? ' rolling' : '')} ref={board}>{cols.map((c, k) => <div className="wcol" key={k}>{c.map(i => <Sticker key={i.id} i={i} lk={looks.get(i.id)} cls={cls(i.id)} />)}</div>)}</div>
        : <div className="empty">Nothing here</div>}
      {pick && <Picked key={pid} i={pick} lk={looks.get(pid)} box={box} />}
    </>
  )
}
