import { useEffect, useState } from 'react'
import { Ic } from '../common/bits.jsx'
import { Float } from '../cal/Event.jsx'
import { deleteRem, openRem, rem, remById, saveRem, setOpener, useRem } from './data.js'

export const ListMark = ({ l, px = 16 }) => l.icon ? <span className="kci" style={{ '--cal': l.color }}><Ic n={l.icon} px={px} /></span> : null

// An opened reminder: name, list, day and hour, notes
function RemCard({ i, rect, close }) {
  const [d, setD] = useState({ title: i.title, list: i.list, due: i.due || '', time: i.time || '', notes: i.notes || '' }), [sure, setSure] = useState(false)
  const set = (k, v) => setD(o => ({ ...o, [k]: v })), l = rem.lists.find(x => x.id === d.list) || {}, ok = d.title.trim(), ro = !i.l.writable
  const save = () => {
    if (!ok) return
    const f = {}
    if (d.title.trim() !== i.title) f.title = d.title.trim()
    if (d.list !== i.list) f.list = d.list
    if (d.due !== (i.due || '') || d.time !== (i.time || '')) { f.due = d.due || null; f.time = d.due && d.time ? d.time : null }
    if (d.notes !== (i.notes || '')) f.notes = d.notes
    close(); if (Object.keys(f).length) saveRem(i.id, f)
  }
  return (
    <Float rect={rect} label={i.title} close={close}>
      <div className="kpt"><h2>Reminder</h2><button className="kib" aria-label="Close" onClick={close}><Ic n="x" px={16} /></button></div>
      <input className="kin" data-first="" value={d.title} readOnly={ro} onChange={e => set('title', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }} aria-label="Name" autoComplete="off" />
      <label className="kpr">{l.icon ? <ListMark l={l} /> : <Ic n="list-todo" px={16} />}
        <select value={d.list} disabled={ro} onChange={e => set('list', e.target.value)} aria-label="List">{rem.lists.filter(x => x.writable || x.id === i.list).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <div className="kpr"><Ic n="calendar" px={16} /><div className="kwhen"><span>
        <input type="date" value={d.due} readOnly={ro} onChange={e => set('due', e.target.value)} aria-label="Day" />
        {d.due && <input type="time" value={d.time} readOnly={ro} onChange={e => set('time', e.target.value)} aria-label="Hour" />}
      </span></div></div>
      {i.repeats && <div className="kpr"><Ic n="repeat" px={16} /><div>Repeats</div></div>}
      <label className="kpr rnote"><Ic n="align-left" px={16} /><textarea value={d.notes} readOnly={ro} rows={2} onChange={e => set('notes', e.target.value)} placeholder="Notes" aria-label="Notes" /></label>
      {!ro && (sure
        ? <div className="kbt"><button className="dng" onClick={() => { close(); deleteRem(i.id) }}>Delete reminder</button><button onClick={() => setSure(false)}>Keep</button></div>
        : <div className="kbt"><button className="pr" disabled={!ok} onClick={save}>Save</button><button onClick={() => setSure(true)}>Delete</button></div>)}
    </Float>
  )
}

// One place for every reminder on any page: a tick and a click (opens it); right click is in common/ItemMenu.jsx
export default function RemHost() {
  const [card, setCard] = useState(null)
  useRem()
  useEffect(() => {
    setOpener((id, rect) => setCard({ id, rect }))
    const click = e => {
      const t = e.target.closest('[data-remtick]')
      if (t) { e.stopPropagation(); const i = remById(t.dataset.remtick); if (i) saveRem(i.id, { done: !i.done }); return }
      const el = e.target.closest('#content [data-rem]')
      if (el && !e.target.closest('.iwhen')) { const b = el.getBoundingClientRect(); openRem(el.dataset.rem, { left: e.clientX, right: e.clientX, top: b.bottom, bottom: b.bottom }) }
    }
    document.addEventListener('click', click)
    return () => { setOpener(null); document.removeEventListener('click', click) }
  }, [])
  const i = card && remById(card.id)
  return i ? <RemCard key={i.id} i={i} rect={card.rect} close={() => setCard(null)} /> : null
}
