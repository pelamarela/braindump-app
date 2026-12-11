import { useEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { tok, fam } from '../design/tokens.js'

// When bored: a sticker board. Tasks are round stickers you pop, ideas are chunky stickers,
// the dice picks one. Same as the old boredHTML, sticker, pickBar and rollDice.
// Ticking, adding a task (Enter), "Open it" and opening a sticker are still handled by the old
// shared handlers on the middle area; "Roll the dice" and "Roll again" come here.

const WB_COL = [fam('yellow', 'base'), fam('pink', 'base'), fam('green', 'base'), fam('blue', 'base'), fam('pink', 'dark'), tok('ink')]
const WB_SH = ['blob', 'circ', 'pill', 'squ', 'blob2']
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
const hashN = id => (Number(id) * 2654435761) >>> 0
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const anyFace = () => 1 + Math.floor(Math.random() * 6)

const Die = ({ n }) => (
  <span className="wdie" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => <i key={k} className={PIPS[n].includes(k) ? 'p' : ''}></i>)}</span>
)

// a little context under the title: its Area
function Ctx({ i }) {
  const X = L()
  if (!(i.area_id && X.areaById(i.area_id))) return null
  return <span className="wctx"><span className="pill wctxa"><AreaMark id={i.area_id} px={13} />{X.areaName(i.area_id)}</span></span>
}
function Sticker({ i, k, cls }) {
  const X = L()
  const h = hashN(i.id), c = WB_COL[h % WB_COL.length], dark = c === WB_COL[4] || c === WB_COL[5]
  const sh = i.title.length <= 14 && h % 4 === 0 ? 'star' : WB_SH[(h >>> 3) % WB_SH.length], src = X.thumbSrc(i)
  const delay = Math.min(k, 14) * 45 + 'ms'
  if (src) return <button className={'wst s-circ img' + cls} data-id={i.id} style={{ backgroundImage: `url('${src}')`, animationDelay: delay }} title={i.title} aria-label={i.title}><Ctx i={i} /></button>
  // the star is drawn, so it can carry the same white edge as the other shapes
  const fill = sh === 'star'
    ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-6 -6 112 112'><polygon points='50,0 61,34 97,35 68,56 79,91 50,70 21,91 32,56 3,35 39,34' fill='${c}' stroke='${tok('card')}' stroke-width='7' stroke-linejoin='round' paint-order='stroke'/></svg>`)}") center/100% 100% no-repeat`
    : c
  return (
    <button className={`wst s-${sh}` + cls} data-id={i.id} style={{ background: fill, color: dark ? tok('card') : tok('ink'), animationDelay: delay }}>
      <span className="wsti"><b>{i.title}</b><Ctx i={i} /></span>
    </button>
  )
}

export default function Bored({ v }) {
  const X = L(), S = X.S
  const all = X.boredItems().sort((x, y) => y.created_at - x.created_at)
  const tasks = all.filter(i => i.kind === 'todo'), ideas = all.filter(i => i.kind !== 'todo')

  // the roll: a highlight hops between stickers, slows down and lands on one
  const [roll, setRoll] = useState(null) // { flash: id } while rolling
  const [face, setFace] = useState({ n: 5, v })
  const [landed, setLanded] = useState(0)
  const timer = useRef(null)
  const pool = useRef([])
  pool.current = [...tasks, ...ideas].map(i => i.id)
  // a redraw from outside shows the die at five again, as before
  const n = face.v === v ? face.n : 5

  useEffect(() => {
    window.__boredRoll = () => {
      const ids = pool.current; if (!ids.length) return
      clearTimeout(timer.current)
      const end = Math.floor(Math.random() * ids.length), steps = still() ? 0 : 12 + Math.floor(Math.random() * 5)
      let k = 0, cur = Math.floor(Math.random() * ids.length)
      setRoll({ flash: null })
      const hop = () => {
        if (k >= steps) {
          setRoll(null); setFace({ n: anyFace(), v })
          S.boredPick = ids[end]; setLanded(x => x + 1)
          return
        }
        cur = k === steps - 1 ? end : (cur + 1 + Math.floor(Math.random() * Math.max(1, ids.length - 1))) % ids.length
        setRoll({ flash: ids[cur] }); setFace({ n: anyFace(), v }); k++
        timer.current = setTimeout(hop, 45 + k * k * 0.7)
      }
      hop()
    }
    return () => { delete window.__boredRoll }
  }, [S, v])
  useEffect(() => () => clearTimeout(timer.current), [])

  // the picked sticker comes into view
  useEffect(() => {
    if (!landed) return
    const el = document.querySelector(`#content .wst[data-id="${S.boredPick}"], #content .wtk[data-id="${S.boredPick}"]`)
    if (el) el.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' })
  }, [landed, S])

  const pick = roll ? null : all.find(i => i.id === S.boredPick)
  const cls = id => roll ? (roll.flash === id ? ' flash' : '') : pick ? (id === pick.id ? ' picked' : ' wdim') : ''

  return (
    <>
      <div className="whead">
        <h1 className="wsy">When bored</h1>
        {all.length > 0 && <button className={'wroll' + (roll ? ' rolling' : '')} data-roll=""><Die n={n} />Roll the dice</button>}
      </div>
      <div className="wtasks">
        {tasks.map((i, k) => (
          <div key={i.id} className={'wtk' + cls(i.id)} data-id={i.id} style={{ animationDelay: k * 45 + 'ms' }}>
            <button className="tcheck" data-tick={i.id} aria-label={'Done: ' + i.title}></button><span>{i.title}</span>
          </div>
        ))}
        <label className="wtk add"><Ic n="plus" px={14} /><input id="taskin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></label>
      </div>
      {ideas.length
        ? <div className="wboard">{ideas.map((i, k) => <Sticker key={i.id} i={i} k={k} cls={cls(i.id)} />)}</div>
        : <div className="empty">Nothing here</div>}
      {pick && (
        <div className="wpick">
          <span><Ic n="sparkles" px={16} />The dice picked <b>{pick.title}</b></span>
          <button className="ghost wagain" data-roll="">Roll again</button>
          <button className="wgo" data-open={pick.id}>Open it</button>
        </div>
      )}
    </>
  )
}
