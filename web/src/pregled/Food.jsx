import { useCallback, useState } from 'react'
import { Ic } from '../common/bits.jsx'
import { Input, Labelled } from '../ui/ui.jsx'
import { Pop } from '../gifts/Pop.jsx'
import { addFood, day, longDay, removeFood, usePregled } from './data.js'

// Oli's food in the Area oli: how much is left, dry and wet, and the day to order by (tile C, 28 Dec 2026).
const n1 = v => v.toLocaleString('sl-SI', { maximumFractionDigits: 1 })
const kgOf = g => n1(g >= 9500 ? Math.round(g / 1000) : Math.round(g / 100) / 10) + '\u00a0kg'
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return v >= 0 ? v : null }
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function FoodForm({ f, type, close }) {
  const now = iso(new Date()), came = type === 'dostava'
  const [at, setAt] = useState(now), [kg, setKg] = useState(came ? String(f.bagKg) : String(Math.round(f.dry / 100) / 10).replace('.', ',')), [cans, setCans] = useState(String(came ? f.cansPerOrder : Math.round(f.cans)))
  const ok = num(kg) != null && num(cans) != null && (!came || (at && at <= now && num(kg) + num(cans) > 0))
  return (
    <form className="gform" onSubmit={e => { e.preventDefault(); if (ok) { close(); addFood({ type, at, kg: num(kg), cans: num(cans) }) } }}>
      {came && <Labelled label="Datum"><Input type="date" value={at} max={now} onChange={e => setAt(e.target.value)} /></Labelled>}
      <Labelled label="Suha, kg"><Input value={kg} onChange={e => setKg(e.target.value)} inputMode="decimal" /></Labelled>
      <Labelled label="Mokra, kosov"><Input value={cans} onChange={e => setCans(e.target.value)} inputMode="decimal" /></Labelled>
      <button type="submit" className="btn" disabled={!ok}>Shrani</button>
    </form>
  )
}
function Log() {
  const f = usePregled().food, [sure, setSure] = useState(null)
  if (!f.log.length) return <div className="zlog">Ni še naročil.</div>
  return (
    <div className="zlog"><table className="ztab">
      <thead><tr><th>Datum</th><th></th><th className="n">Suha</th><th className="n">Mokra</th><th></th></tr></thead>
      <tbody>{f.log.map(x => <tr key={x.id}><td>{longDay(x.at)}</td><td>{x.type === 'dostava' ? 'Dostava' : 'Popravek'}</td><td className="n">{x.type === 'dostava' ? `+${n1(x.kg)} kg` : `${n1(x.dryG / 1000)} kg`}</td><td className="n">{x.type === 'dostava' ? '+' + n1(x.cans) : n1(x.cansN)}</td>
        <td className="n">{sure === x.id ? <button type="button" className="zlink" onClick={() => removeFood(x.id)}>Izbriši</button> : <button type="button" className="ib" aria-label={`Izbriši, ${longDay(x.at)}`} onClick={() => setSure(x.id)}><Ic n="trash-2" px={16} /></button>}</td></tr>)}</tbody>
    </table></div>
  )
}

export default function Food({ f, alone }) {
  const [pop, setPop] = useState(null), close = useCallback(() => setPop(null), [])
  const menu = e => {
    const at = { rect: e.currentTarget.getBoundingClientRect(), align: 'left' }, show = (label, body) => () => setPop({ ...at, label, body })
    setPop({ ...at, label: 'Hrana', items: [
      { label: 'Dostava prispela', icon: 'truck', keep: true, act: show('Dostava prispela', <FoodForm f={f} type="dostava" close={close} />) },
      { label: 'Popravi zalogo', icon: 'pencil', keep: true, act: show('Popravi zalogo', <FoodForm f={f} type="popravek" close={close} />) },
      { label: 'Vsa naročila', icon: 'history', keep: true, act: show('Vsa naročila', <Log />) },
    ] })
  }
  const cans = `${Math.round(f.cans)}\u00a0kos`, dry = kgOf(f.dry)
  return (
    <section className={'zfood' + (alone ? ' alone' : '')} aria-label="Hrana" lang="sl">
      <header><h3>Hrana</h3><button type="button" className="ib" aria-label="Več" title="Več" aria-haspopup="menu" onClick={menu}><Ic n="ellipsis" px={16} /></button></header>
      <ul>
        <li title="Suha" aria-label={`Suha, še ${dry}`}><i style={{ width: f.pDry * 100 + '%' }}></i><Ic n="bone" px={16} /><b>{dry}</b></li>
        <li title="Mokra" aria-label={`Mokra, še ${cans}`}><i style={{ width: f.pCans * 100 + '%' }}></i><Ic n="soup" px={16} /><b>{cans}</b></li>
        <li className="by"><span>Naroči do</span><b>{day(f.orderBy)}</b></li>
      </ul>
      <Pop pop={pop} close={close} />
    </section>
  )
}
