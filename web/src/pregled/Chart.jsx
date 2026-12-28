import { useLayoutEffect, useRef, useState } from 'react'
import { eur } from './sums.js'

// Columns by month, stacked; a dot is last year. Pointing at a month (or moving to it with Tab) shows its numbers.
// data: [{ label, name, parts: [n, ...], dot }], series: [{ name, color }]
export default function Chart({ data, series, step, label, dotName, height = 248 }) {
  const box = useRef(null), [W, setW] = useState(532), [on, setOn] = useState(null)
  useLayoutEffect(() => { const fit = () => setW(Math.max(160, Math.round(box.current.clientWidth))), ro = new ResizeObserver(fit); fit(); ro.observe(box.current); return () => ro.disconnect() }, [])
  const total = d => d.parts.reduce((a, b) => a + b, 0), most = Math.max(1, ...data.map(d => Math.max(total(d), d.dot || 0)))
  while (most / step > 6) step *= 2
  const top = Math.ceil(most * 1.04 / step) * step, left = 56, foot = 28, head = 20, ph = height - foot - head, y = v => head + ph - v / top * ph, slot = (W - left) / data.length, bw = Math.min(24, slot - 8)
  const lines = []; for (let v = 0; v <= top + .1; v += step) lines.push(v)
  const cur = on != null && data[on]
  return (
    <div className="zchart" ref={box} onPointerLeave={() => setOn(null)}>
      <svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} role="group" aria-label={label}>
        {lines.map(v => <g key={v}><line x1={left} x2={W} y1={y(v)} y2={y(v)} className="zgrid" /><text x={left - 12} y={y(v) + 4} textAnchor="end">{v.toLocaleString('sl-SI', { useGrouping: 'always' })}</text></g>)}
        {data.map((d, i) => {
          const x = left + slot * i + slot / 2 - bw / 2, parts = d.parts.map((v, k) => [v, k]).filter(p => p[0] > 0); let a = 0
          return (
            <g key={i} tabIndex={0} role="img" aria-label={`${d.name}: ${eur(total(d), 2)}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
              <rect x={left + slot * i} y={head} width={slot} height={ph + foot} fill="transparent" />
              {parts.map(([v, k], n) => {
                const y0 = y(a), y1 = y(a + v), h = Math.max(1, y0 - y1 - (n ? 2 : 0)); a += v
                return n === parts.length - 1 && h > 5
                  ? <path key={k} d={`M${x} ${y1 + h}V${y1 + 4}a4 4 0 0 1 4-4h${bw - 8}a4 4 0 0 1 4 4V${y1 + h}z`} style={{ fill: series[k].color }} />
                  : <rect key={k} x={x} y={y1} width={bw} height={h} style={{ fill: series[k].color }} />
              })}
              {d.dot > 0 && <circle cx={x + bw / 2} cy={y(d.dot)} r="5" className="zdot" />}
              <text x={x + bw / 2} y={height - 6} textAnchor="middle">{d.label}</text>
            </g>
          )
        })}
      </svg>
      {cur && (
        <div className="ztip" style={on < data.length / 2 ? { left: left + slot * (on + 1) } : { right: W - left - slot * on }}>
          <strong>{cur.name}</strong>
          {series.map((s, k) => cur.parts[k] > 0 && <div key={k}><span><i className="zkey" style={{ background: s.color }}></i>{s.name}</span><b>{eur(cur.parts[k], 2)}</b></div>)}
          <div className="zall"><span>Skupaj</span><b>{eur(total(cur), 2)}</b></div>
          {cur.dot > 0 && <div><span><i className="zkey dot"></i>{dotName}</span><b>{eur(cur.dot, 2)}</b></div>}
        </div>
      )}
    </div>
  )
}
