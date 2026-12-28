import { useEffect, useRef, useState } from 'react'
import { tok } from '../design/tokens.js'
import { Button } from '../ui/ui.jsx'
import { Ic } from '../common/bits.jsx'

// The folder designer in Area settings. While a colour or size is being dragged only the big folder
// follows; the swatches and patterns catch up when the drag ends, and only then is the design saved.
const F = () => window.FOLDER
const isPre = S => S.p.indexOf('pre:') === 0
const Svg = ({ cls, title, d, on, ...rest }) => <button type="button" className={cls} title={title} onClick={on} dangerouslySetInnerHTML={{ __html: F().svg(d) }} {...rest} />

// "change" here means the drag ended, which React's onChange does not tell apart from each step
function useDragEnd(onEnd) {
  const ref = useRef(null), fn = useRef(onEnd)
  fn.current = onEnd
  useEffect(() => {
    const el = ref.current; if (!el) return
    const h = e => fn.current(e)
    el.addEventListener('change', h)
    return () => el.removeEventListener('change', h)
  }, [])
  return ref
}

const light = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 150 }
function Swatches({ k, S, set, step, end }) {
  const { COLORS, hex } = F()
  const input = useDragEnd(end)
  const pick = v => { const n = { ...S, [k]: v }; if (k === 'bg' && isPre(S)) n.p = 'Plain'; return n }
  return (
    <>
      {COLORS.map(col => {
        const on = !(k === 'bg' && isPre(S)) && S[k].toLowerCase() === col.toLowerCase()
        return <button key={col} type="button" className={on ? 'fc-swb on' : 'fc-swb'} style={{ background: col, color: light(col) ? tok('ink') : tok('card') }} title={col} aria-label={col} aria-pressed={on ? 'true' : 'false'} onClick={() => set(pick(col))}>{on && <Ic n="check" px={14} />}</button>
      })}
      <input ref={input} type="color" aria-label={k === 'bg' ? 'Custom background colour' : 'Custom design colour'} defaultValue={hex(S[k], tok('line'))} key={S[k]} onInput={e => step(pick(e.target.value))} />
    </>
  )
}

export default function FolderDesigner({ design, name, count, onChange, children }) {
  const { PATS, PRE, COLORS, norm, fgFor } = F()
  const start = useRef(norm(design)).current
  const [S, setS] = useState(() => ({ ...start }))  // what the big folder shows
  const [L, setL] = useState(() => ({ ...start }))  // what the swatches and patterns show
  const live = useRef(S)
  const step = n => { live.current = n; setS(n) }
  const set = n => { step(n); setL(n); onChange({ ...n }) }
  const pre = isPre(S), P = pre ? null : (PATS.find(p => p[0] === S.p) || PATS[0])
  const r = a => a[Math.floor(Math.random() * a.length)]
  const shuffle = () => { const bg = r(COLORS.filter(x => x !== tok('card'))); set({ ...live.current, p: r(PATS)[0], bg, fg: r(COLORS.filter(x => x !== bg)), sc: 100 }) }
  const scale = useDragEnd(e => { const n = { ...live.current, sc: +e.target.value }; step(n); setL(n); onChange({ ...n }) })
  const end = () => { setL(live.current); onChange({ ...live.current }) }

  return (
    <div className="fc-wrap">
      <div className="fc-left"><div className="fc-prev">
        <div className="fc-big" dangerouslySetInnerHTML={{ __html: F().svg(S) }}></div>
        <div className="fc-lbl">{name != null ? String(name) : ''}{count != null && count !== '' && <>{' '}<span className="fc-cnt">{String(count)}</span></>}</div>
        <div className="fc-bar">
          <div className="fc-szrow" style={{ display: P && P[1] && !P[3] ? '' : 'none' }}>
            <span className="fc-szl">Size</span>
            <input ref={scale} type="range" aria-label="Folder size" min={50} max={200} step={5} style={{ '--at': ((S.sc || 100) - 50) / 1.5 + '%' }} value={S.sc || 100} onChange={e => step({ ...live.current, sc: +e.target.value })} />
          </div>
          <div className="fc-btns">
            <Button kind="plain" size="sm" onClick={shuffle}>Surprise me</Button>
            <Button kind="plain" size="sm" onClick={() => set({ ...start })}>Reset</Button>
          </div>
        </div>
      </div>{children}</div>
      <div className="fc-right">
        <div className="fc-sec"><h6 className="fc-h">Background</h6><div className="fc-sw"><Swatches k="bg" S={L} set={set} step={step} end={end} /></div></div>
        <div className="fc-sec"><h6 className="fc-h">Pattern</h6><div className="fc-pats">
          {PATS.map(p => <Svg key={p[0]} cls={'fc-pat' + (p[0] === L.p ? ' on' : '')} title={p[0]} d={{ p: p[0], bg: L.bg, fg: p[1] && L.fg === L.bg ? fgFor(L.bg) : L.fg, sc: 100 }} on={() => { const n = { ...live.current, p: p[0] }; if (p[1] && n.fg === n.bg) n.fg = fgFor(n.bg); set(n) }} />)}
        </div></div>
        <div className="fc-sec" style={{ display: P && P[1] ? '' : 'none' }}><h6 className="fc-h">Design colour</h6><div className="fc-sw"><Swatches k="fg" S={L} set={set} step={step} end={end} /></div></div>
        <div className="fc-sec"><h6 className="fc-h">Premade</h6><div className="fc-pats">
          {PRE.map(d => <Svg key={d[0]} cls={'fc-pat' + (L.p === 'pre:' + d[0] ? ' on' : '')} title={d[0]} d={{ p: 'pre:' + d[0] }} on={() => set({ ...live.current, p: 'pre:' + d[0] })} />)}
        </div></div>
      </div>
    </div>
  )
}
