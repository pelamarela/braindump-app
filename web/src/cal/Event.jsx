import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ic } from '../common/bits.jsx'
import { Button, Input, Switch } from '../ui/ui.jsx'
import { ALERTS, addDays, alertName, ask, at, awayOn, cal, dayOf, eventsOn, hm, hourOn, itemsOn, jobsOn, keyOf, reload, whenText } from './data.js'
import { parse } from './parse.js'
import { WorkRow } from '../work/Work.jsx'
import { L } from '../core/start.js'

// The windows next to an event or a day: details, a new or changed event, and everything on one day.

const GAP = 8
export function Float({ rect, label, close, wide, children }) {
  const ref = useRef(null), [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    const place = () => {
      const b = ref.current.getBoundingClientRect(), W = innerWidth, H = innerHeight
      let x = rect.right + GAP; if (x + b.width > W - GAP) x = rect.left - GAP - b.width
      if (x < GAP) x = Math.min(Math.max(GAP, rect.left), W - b.width - GAP)
      setPos({ left: Math.max(GAP, x), top: Math.max(GAP, Math.min(rect.top, H - b.height - GAP)) })
    }
    place(); const o = new ResizeObserver(place); o.observe(ref.current); return () => o.disconnect()
  }, [rect])
  useEffect(() => {
    const from = document.activeElement
    const out = e => { if (ref.current && !ref.current.contains(e.target)) close() }
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true)
    const f = ref.current.querySelector('[data-first]') || ref.current; f.focus({ preventScroll: true })
    return () => { document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); if (from && from.isConnected) from.focus({ preventScroll: true }) }
  }, [])
  return createPortal(<div className={'kpop' + (wide ? ' kform' : '')} ref={ref} role="dialog" aria-label={label} tabIndex={-1} style={pos || { left: -9999, top: 0 }}>{children}</div>, document.body)
}

const Row = ({ icon, children }) => <div className="kpr"><Ic n={icon} px={16} /><div>{children}</div></div>

export function EventCard({ e, rect, close, edit, other }) {
  const [sure, setSure] = useState(false), [err, setErr] = useState('')
  const c = e.c, del = async all => {
    try { await ask({ op: 'delete', id: e.id, occ: e.occ, all }); close(); reload() } catch (x) { setErr(x.message) }
  }
  const link = /^https?:\/\//i.test(e.url) ? e.url : ''
  return (
    <Float rect={rect} label={e.title} close={close}>
      <div className="kpt"><h2>{e.title || 'No title'}</h2><button className="kib" aria-label="Close" onClick={close}><Ic n="x" px={16} /></button></div>
      <Row icon="clock">{whenText(e)}</Row>
      <div className="kpr" style={{ '--cal': c.color }}><span className="kci"><Ic n={c.icon} px={16} /></span><div>{c.name}</div></div>
      {(e.also || []).map(o => <div key={o.id + o.occ} className="kpr" style={{ '--cal': o.c.color }}><span className="kci"><Ic n={o.c.icon} px={16} /></span><div><button className="klink" onClick={() => other(o)}>Also in {o.c.name}</button></div></div>)}
      {e.place && <Row icon="map-pin"><span className="kwrap">{e.place}</span></Row>}
      {e.alert != null && <Row icon="bell">{alertName(e.alert)}</Row>}
      {e.repeats && <Row icon="repeat">Repeats</Row>}
      {link && <Row icon="link"><button className="klink" onClick={() => window.openOut(link)}>{new URL(link).hostname.replace(/^www\./, '')}</button></Row>}
      {e.notes && <p className="knotes">{e.notes}</p>}
      {err && <p className="kerr" role="alert">{err}</p>}
      {e.locked
        ? <p className="kquiet">{e.guests ? 'This event has guests, so it can only be changed in Calendar.' : 'This calendar can only be read here.'}</p>
        : sure
          ? <div className="kbt">
              <Button kind="sure" onClick={() => del(false)}>{e.repeats ? 'Delete only this one' : 'Delete event'}</Button>
              {e.repeats && <Button kind="sure" onClick={() => del(true)}>Delete this and later ones</Button>}
              <Button kind="plain" onClick={() => setSure(false)}>Keep</Button>
            </div>
          : <div className="kbt"><Button kind="plain" data-first="" onClick={edit}>Edit event</Button><Button kind="del" onClick={() => setSure(true)}>Delete</Button></div>}
    </Float>
  )
}

const LASTCAL = 'bd-cal-last'
const writable = () => cal.calendars.filter(c => c.writable)
function firstCal() {
  const w = writable(); let last = null; try { last = localStorage.getItem(LASTCAL) } catch { /* ignore */ }
  return (w.find(c => c.id === last) || w.find(c => c.main) || w[0] || {}).id
}
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const time = n => { n = Math.max(0, Math.min(1439, n)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` }
const clock = ms => time(mins(hm(ms)))

// what the form holds: days as 'YYYY-MM-DD', hours as 'HH:MM'
export const newDraft = (day, from = 540, to) => ({ title: '', cal: firstCal(), allDay: false, sd: day, st: time(from), ed: day, et: time(to ?? from + 60), alert: null, place: '' })
export const draftOf = e => ({ id: e.id, occ: e.occ, repeats: e.repeats, old: e, title: e.title, cal: e.cal, allDay: e.allDay, sd: keyOf(new Date(e.start)), st: e.allDay ? '09:00' : clock(e.start), ed: keyOf(new Date(e.allDay && e.end > e.start ? e.end - 1 : e.end)), et: e.allDay ? '10:00' : clock(e.end), alert: e.alert ?? null, place: e.place })

export function EventForm({ draft, rect, close, onDraft }) {
  const [d, setD] = useState(draft), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const mine = useRef({}) // what was set by hand stays, whatever is typed after
  const isNew = !d.id
  useEffect(() => { onDraft && onDraft(d) }, [d])
  const set = (k, v) => { mine.current[k] = 1; setD(o => {
    const n = { ...o, [k]: v }
    if (k === 'sd' && v) { const len = Math.round((dayOf(o.ed) - dayOf(o.sd)) / 864e5); n.ed = keyOf(addDays(dayOf(v), len)) } // the length stays
    if (k === 'st' && v && o.st && o.et && o.sd === o.ed) n.et = time(mins(v) + mins(o.et) - mins(o.st))
    return n
  }) }
  const type = v => {
    setText(v); const p = parse(v), m = mine.current
    setD(o => {
      const n = { ...o, title: p.title }
      if (!m.sd) { n.sd = p.day ? keyOf(p.day) : draft.sd; n.ed = n.sd }
      if (!m.allDay) n.allDay = !!p.allDay
      if (!m.st) { n.st = p.from != null ? time(p.from) : draft.st; if (!m.et) n.et = time(p.to != null ? p.to : p.from != null ? p.from + 60 : mins(draft.et)); if (p.to != null && p.to <= p.from && !m.ed) n.ed = keyOf(addDays(dayOf(n.sd), 1)) }
      return n
    })
  }
  const ok = d.title.trim() && d.cal && d.sd && d.ed && (d.allDay || (d.st && d.et))
  const save = async all => {
    if (!ok || busy) return
    const start = d.allDay ? dayOf(d.sd).getTime() : at(d.sd, d.st), end = d.allDay ? dayOf(d.ed).getTime() : at(d.ed, d.et)
    if (end < start) { setErr('The end is before the start'); return }
    const o = d.old, msg = { op: 'save' }
    if (o) Object.assign(msg, { id: d.id, occ: d.occ, all: !!all })
    if (!o || d.title.trim() !== o.title) msg.title = d.title.trim()
    if (!o || d.cal !== o.cal) msg.cal = d.cal
    const was = o && draftOf(o)
    if (!o || ['allDay', 'sd', 'ed', 'st', 'et'].some(k => d[k] !== was[k])) Object.assign(msg, { allDay: d.allDay, start, end })
    if (d.alert !== (o ? o.alert ?? null : null)) msg.alert = d.alert
    if (d.place.trim() !== (o ? o.place : '')) msg.place = d.place.trim()
    setBusy(true); setErr('')
    try { await ask(msg); try { if (!o) localStorage.setItem(LASTCAL, d.cal) } catch { /* ignore */ } close(); reload() } catch (x) { setErr(x.message); setBusy(false) }
  }
  const c = cal.calendars.find(x => x.id === d.cal) || {}
  const alerts = ALERTS.some(a => a[0] === d.alert) ? ALERTS : [...ALERTS, [d.alert, alertName(d.alert)]]
  const long = d.ed !== d.sd, ends = <Input className="noic" type="time" value={d.et} onChange={e => set('et', e.target.value)} aria-label="Ends" />
  const enter = e => { if (e.key === 'Enter' && !d.repeats) { e.preventDefault(); save(false) } }
  return (
    <Float wide rect={rect} label={isNew ? 'New event' : 'Edit event'} close={close}>
      <div className="kpt"><h2>{isNew ? 'New event' : 'Edit event'}</h2><button className="kib" aria-label="Close" onClick={close}><Ic n="x" px={16} /></button></div>
      {isNew
        ? <Input data-first="" value={text} onChange={e => type(e.target.value)} onKeyDown={enter} placeholder="Lunch with Ana tuesday 13:00" aria-label="Describe the event" />
        : <Input data-first="" value={d.title} onChange={e => set('title', e.target.value)} onKeyDown={enter} aria-label="Name" />}
      {isNew && <div className="kpr"><Ic n="type" px={16} /><div className={d.title ? '' : 'kfaint'}>{d.title || 'Name'}</div></div>}
      <div className="kpr"><Ic n="clock" px={16} /><div className="kwhen">
        <span><Input type="date" value={d.sd} onChange={e => set('sd', e.target.value)} aria-label="Day" />{!d.allDay && <Input className="noic" type="time" value={d.st} onChange={e => set('st', e.target.value)} aria-label="Starts" />}{!d.allDay && !long && ends}</span>
        {(d.allDay || long) && <span><Input type="date" min={d.sd} value={d.ed} onChange={e => set('ed', e.target.value)} aria-label="Last day" />{!d.allDay && ends}</span>}
      </div></div>
      <label className="kpr"><Ic n="sun" px={16} /><div>All day</div><Switch label="All day" on={d.allDay} flip={() => set('allDay', !d.allDay)} /></label>
      <label className="kpr" style={{ '--cal': c.color }}><span className="kci"><Ic n={c.icon || 'calendar'} px={16} /></span>
        <select className="fld" value={d.cal || ''} onChange={e => set('cal', e.target.value)} aria-label="Calendar">{writable().map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="kpr"><Ic n="bell" px={16} />
        <select className="fld" value={String(d.alert)} onChange={e => set('alert', e.target.value === 'null' ? null : +e.target.value)} aria-label="Reminder">{alerts.map(([v, n]) => <option key={String(v)} value={String(v)}>{n}</option>)}</select></label>
      <label className="kpr"><Ic n="map-pin" px={16} /><Input value={d.place} onChange={e => set('place', e.target.value)} placeholder="Place" aria-label="Place" /></label>
      {err && <p className="kerr" role="alert">{err}</p>}
      <div className="kbt">
        {d.repeats
          ? <><Button disabled={!ok || busy} onClick={() => save(false)}>Save only this one</Button><Button kind="plain" disabled={!ok || busy} onClick={() => save(true)}>This and later ones</Button></>
          : <Button disabled={!ok || busy} onClick={() => save(false)}>Save event</Button>}
        <Button kind="plain" onClick={close}>Cancel</Button>
      </div>
    </Float>
  )
}

// "+3 more": the whole day
export function DayCard({ k, rect, close, openEvent, add }) {
  const d = dayOf(k), X = L()
  return (
    <Float rect={rect} label="Day" close={close}>
      <div className="kpt"><h2>{d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button className="kib" aria-label="Close" onClick={close}><Ic n="x" px={16} /></button></div>
      <div className="kday">
        {[...eventsOn(k), ...awayOn(k)].map(e => <button key={e.id + e.occ} className="kdr" style={{ '--cal': e.c.color }} onClick={ev => openEvent(e, ev.currentTarget.getBoundingClientRect())}><span className="kci"><Ic n={e.c.icon} px={16} /></span><span>{e.title}</span><time>{hourOn(e, k) || 'All day'}</time></button>)}
        {jobsOn(k).map(t => <WorkRow key={t.id} t={t} />)}
        {itemsOn(k).map(i => <button key={i.id} className={'kdr' + (i.done ? ' dn' : '')} onClick={e => { close(); X.openItem(i.id) }}><Ic n={i.kind === 'todo' ? (i.done ? 'circle-check' : 'circle') : 'file-text'} px={16} /><span>{i.title}</span></button>)}
      </div>
      {add && <div className="kbt"><Button kind="plain" onClick={add}>New event</Button></div>}
    </Float>
  )
}
