import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { Button, Seg } from '../ui/ui.jsx'
import { idOf, tickOf } from '../rem/data.js'
import { DAYS, MONTHS, addDays, cal, connect, ask, awayOn, dayOf, eventsOn, flip, jobsOn, hm, hourOn, itemsOn, keyFor, keyOf, mon3, shown, useCal, weekStart, firstDay, fullOn, lastDay, shortName } from './data.js'
import { DayCard, EventCard, EventForm, Float, draftOf, newDraft } from './Event.jsx'
import { Away } from './Away.jsx'
import Month from './Month.jsx'
import { WorkChip, WorkRow } from '../work/Work.jsx'
import { useWork } from '../work/data.js'
import { Box } from './drawings.jsx'

// The Calendar page: Month (the planner), Week and List, on top of Apple Calendar and the items that have a date.

const VIEW = 'bd-cal-view'
const views = ['Month', 'Week', 'List']

function range(view, d) {
  if (view === 'Week') { const a = weekStart(d); return [a, addDays(a, 7)] }
  const a = new Date(d.getFullYear(), d.getMonth(), 1), z = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  if (view === 'List') return [a, addDays(z, 7)]
  const from = weekStart(a); return [from, addDays(from, Math.round((weekStart(addDays(z, -1)) - from) / 864e5) + 7)]
}
function title(view, d) {
  if (view !== 'Week') return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  const a = weekStart(d), z = addDays(a, 6)
  return a.getMonth() === z.getMonth() ? `${a.getDate()} – ${z.getDate()} ${MONTHS[z.getMonth()]}` : `${a.getDate()} ${mon3(a)} – ${z.getDate()} ${mon3(z)}`
}

// one item with a date (usually a task) in the clean views
export const DayItem = ({ i, className }) => (
  <div className={className + (i.done && i.kind === 'todo' ? ' dn' : '')} {...idOf(i)} draggable title={i.title}>
    {i.kind === 'todo' ? <button className={'tcheck ' + (i.done ? 'done' : '')} {...tickOf(i)} aria-label={'Done: ' + i.title}></button> : <Ic n="file-text" px={14} />}
    <span>{i.title}</span>
  </div>
)

function Access() {
  if (cal.access === 'full' || cal.access === 'wait') return cal.error ? <div className="kco"><div><h2>Your calendar didn’t load</h2><p>{cal.error}</p></div></div> : null
  if (cal.access === 'none') return <div className="kco"><div><h2>Your events show in the braindump app</h2><p>A browser can’t open Apple Calendar. Tasks and pictures work here as usual.</p></div></div>
  if (cal.access === 'ask') return <div className="kco"><div><h2>Show your Apple Calendar here</h2><p>Your Mac asks for permission once. After that, every calendar in the Calendar app shows up next to your tasks.</p></div><button onClick={connect}>Connect calendar</button></div>
  return <div className="kco"><div><h2>braindump can’t see your calendar</h2><p>Turn braindump on under Privacy & Security, Calendars, then come back here.</p></div><button onClick={() => ask({ op: 'settings' }).catch(() => {})}>Open settings</button></div>
}

// The calendars, always on one line: what doesn't fit is behind "+2 more"
function Keys({ list, planner }) {
  const row = useRef(null), [fit, setFit] = useState(99), [more, setMore] = useState(null)
  useLayoutEffect(() => {
    const put = () => {
      const gap = parseFloat(getComputedStyle(row.current).columnGap) || 0, w = [...row.current.querySelectorAll('[data-k]')].map(b => b.offsetWidth + gap), last = row.current.querySelector('[data-end]').offsetWidth + gap
      let room = row.current.clientWidth - last + gap, n = 0
      if (w.reduce((a, b) => a + b, 0) > room) room -= 72 + gap
      while (n < w.length && w[n] <= room) room -= w[n++]
      setFit(n)
    }
    put(); const o = new ResizeObserver(put); o.observe(row.current); document.fonts.ready.then(() => row.current && put()); return () => o.disconnect()
  }, [list.map(c => c.id + c.name).join(), planner])
  return (
    <div className={'kch' + (planner ? ' hl' : '')} ref={row}>
      {list.map((c, i) => <button key={c.id} data-k="" className={i < fit ? undefined : 'kout'} tabIndex={i < fit ? undefined : -1} aria-hidden={i < fit ? undefined : true} style={{ '--cal': c.color }} aria-pressed={shown(c.id)} title={c.name} onClick={() => flip(c.id)}>{!planner && <span className="kci"><Ic n={c.icon} px={16} /></span>}<span>{shortName(c.name)}</span></button>)}
      {fit < list.length && <button className="plain kplus" aria-haspopup="dialog" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setMore({ left: b.left, right: b.left - 8, top: b.bottom + 8, bottom: b.bottom }) }}>{`+${list.length - fit} more`}</button>}
      <button className="plain" data-end="" aria-pressed={shown('tasks')} onClick={() => flip('tasks')}>{planner ? <Box /> : <span className="tcheck"></span>}<span>Tasks</span></button>
      {more && <Float rect={more} label="More calendars" close={() => setMore(null)}><div className="kday">{list.slice(fit).map(c => <button key={c.id} className={'kdr' + (shown(c.id) ? '' : ' koff')} aria-pressed={shown(c.id)} style={{ '--cal': c.color }} onClick={() => flip(c.id)}><span className="kci"><Ic n={c.icon} px={16} /></span><span>{c.name}</span></button>)}</div></Float>}
    </div>
  )
}

/* ---------- Week ---------- */
const mins = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
// events that overlap sit side by side
function columns(list) {
  const out = []; let group = [], end = -1
  const close = () => { const n = Math.max(0, ...group.map(g => g.c + 1)); group.forEach(g => { g.n = n }); out.push(...group); group = [] }
  for (const b of list.sort((x, y) => x.a - y.a || y.z - x.z)) {
    if (b.a >= end && group.length) close()
    const used = new Set(group.filter(g => g.z > b.a).map(g => g.c)); let c = 0; while (used.has(c)) c++
    group.push({ ...b, c }); end = Math.max(group.length === 1 ? -1 : end, b.z)
  }
  if (group.length) close()
  return out
}
function Week({ from, today, sel, ghost, openEvent, addAt }) {
  const days = DAYS.map((n, i) => { const d = addDays(from, i); return { n, d, k: keyOf(d) } })
  const [now, setNow] = useState(() => mins(Date.now()))
  useEffect(() => { const t = setInterval(() => setNow(mins(Date.now())), 60000); return () => clearInterval(t) }, [])
  const timed = days.map(({ d, k }) => columns(eventsOn(k).filter(e => !fullOn(e, k)).map(e => {
    const s0 = d.getTime(), e0 = addDays(d, 1).getTime(), a = e.start <= s0 ? 0 : mins(e.start), z = e.end >= e0 ? 1440 : mins(e.end)
    return { e, a, z: Math.max(z, a + 30), t: hourOn(e, k) }
  })))
  const all = timed.flat()
  const lo = Math.floor(Math.min(480, ...all.map(b => b.a)) / 60), hi = Math.ceil(Math.max(1320, ...all.map(b => b.z)) / 60), span = (hi - lo) * 60
  const pc = m => (m - lo * 60) / span * 100, hours = []; for (let h = lo; h < hi; h++) if (h > lo && h % 2 === 0) hours.push(h)
  const box = (i, a, z, c = 0, n = 1) => ({ left: `calc(48px + (100% - 48px) * ${(i + c / n) / 7} + 2px)`, width: `calc((100% - 48px) / ${7 * n} - 4px)`, top: `calc(${pc(a)}% + 1px)`, height: `calc(${pc(z) - pc(a)}% - 2px)` })
  const click = (e, k) => { const r = e.currentTarget.getBoundingClientRect(), m = Math.floor((lo * 60 + (e.clientY - r.top) / r.height * span) / 30) * 30; addAt(k, m, { left: r.left, right: r.right, top: e.clientY - 40, bottom: e.clientY }) }
  const g = ghost && !ghost.allDay && ghost.st && ghost.et ? days.findIndex(d => d.k === ghost.sd) : -1, gm = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  return (
    <>
      <div className="kwh"><div></div>{days.map(({ n, d, k }) => <div key={k} className={'kdn' + (k === today ? ' now' : '')}><b>{n}</b><span className="kno">{d.getDate()}</span><Away k={k} open={openEvent} /></div>)}</div>
      <div className="kwh kal"><small>All day</small>{days.map(({ k }) => (
        <div key={k} data-dropday={k}>
          {eventsOn(k).filter(e => fullOn(e, k)).map(e => <button key={e.id + e.occ} className="ke" style={{ '--cal': e.c.color }} title={e.title} onClick={x => openEvent(e, x.currentTarget.getBoundingClientRect())}>{e.title}</button>)}
          {jobsOn(k).map(t => <WorkChip key={t.id} t={t} className="kt" />)}
          {itemsOn(k).map(i => <DayItem key={i.id} i={i} className="kt" />)}
        </div>))}</div>
      <div className="kgr">
        {hours.map(h => <div key={h} className="khr" style={{ top: pc(h * 60) + '%' }}><small>{h}:00</small></div>)}
        {days.map(({ k }, i) => <div key={k} className="kslot" style={{ left: `calc(48px + (100% - 48px) * ${i / 7})`, width: 'calc((100% - 48px) / 7)' }} onClick={e => addAt && click(e, k)}></div>)}
        {timed.flatMap((l, i) => l.map(({ e, a, z, c, n, t }) => (
          <button key={e.id + e.occ + i} className={'kbl' + (z - a < 75 ? ' sh' : '') + (sel === e.id + e.occ ? ' sel' : '')} style={{ '--cal': e.c.color, ...box(i, a, z, c, n) }} title={`${e.title}, ${hm(e.start)} – ${hm(e.end)}`} onClick={x => openEvent(e, x.currentTarget.getBoundingClientRect())}><b>{e.title}</b>{(z - a >= 75 || n === 1) && t}</button>)))}
        {g >= 0 && gm(ghost.et) > gm(ghost.st) && gm(ghost.st) >= lo * 60 && <div className="kbl gst" style={box(g, gm(ghost.st), Math.min(gm(ghost.et), hi * 60))}><b>{ghost.title}</b></div>}
        {days.some(d => d.k === today) && now >= lo * 60 && now <= hi * 60 && <div className="know" style={{ left: `calc(48px + (100% - 48px) * ${days.findIndex(d => d.k === today) / 7})`, width: 'calc((100% - 48px) / 7)', top: pc(now) + '%' }}></div>}
      </div>
    </>
  )
}

/* ---------- List ---------- */
function List({ from, to, today, openEvent }) {
  const box = useRef(null), X = L(), days = []
  for (let d = from; d < to; d = addDays(d, 1)) { const k = keyOf(d), ev = eventsOn(k), it = itemsOn(k), jobs = jobsOn(k); if (ev.length || it.length || jobs.length || awayOn(k).length) days.push({ d, k, ev, it, jobs }) }
  const ready = days.length > 0
  // opens at today; earlier days are above it
  useLayoutEffect(() => { const b = box.current, t = b && [...b.children].find(x => x.dataset.day >= today); if (b) b.scrollTop = t && keyOf(from) <= today ? t.offsetTop - b.offsetTop : 0 }, [from.getTime(), ready])
  const near = k => k === today ? 'Today' : k === keyOf(addDays(dayOf(today), 1)) ? 'Tomorrow' : DAYS[(dayOf(k).getDay() + 6) % 7]
  return (
    <div className="kls" ref={box}>
      {days.map(({ d, k, ev, it, jobs }) => (
        <div key={k} className="klr" data-day={k}>
          <div><div className="kdh">{near(k)}<span>{d.getDate()} {mon3(d)}</span></div><Away k={k} open={openEvent} /></div>
          <div className="kli" data-dropday={k}>
            {ev.map(e => <button key={e.id + e.occ} className="kle" style={{ '--cal': e.c.color }} onClick={x => openEvent(e, x.currentTarget.getBoundingClientRect())}><span className="kci"><Ic n={e.c.icon} px={16} /></span><span>{e.title}</span><time>{fullOn(e, k) ? 'All day' : firstDay(e) === lastDay(e) ? `${hm(e.start)} – ${hm(e.end)}` : hourOn(e, k) || (lastDay(e) === k ? 'until ' + hm(e.end) : 'All day')}</time></button>)}
            {jobs.map(t => <WorkRow key={t.id} t={t} />)}
            {it.map(i => <DayItem key={i.id} i={i} className="kle tk" />)}
          </div>
        </div>
      ))}
      {!ready && <div className="tempty">Nothing planned</div>}
    </div>
  )
}

export default function Calendar() {
  const X = L(), S = X.S
  if (!S.calAt) S.calAt = X.todayStr()
  const [view, setV] = useState(() => { try { const v = localStorage.getItem(VIEW); return views.includes(v) ? v : 'Month' } catch { return 'Month' } })
  const [atKey, setAtKey] = useState(S.calAt), [pop, setPop] = useState(null), [editing, setEditing] = useState(false), [ghost, setGhost] = useState(null)
  const d = dayOf(atKey), [from, to] = range(view, d), today = X.todayStr(), head = useRef(null)
  useCal(from, to); useWork()
  const can = cal.access === 'full' && cal.calendars.some(c => c.writable)
  const go = k => { S.calAt = k; setAtKey(k) }
  const step = n => go(keyOf(view === 'Week' ? addDays(d, n * 7) : new Date(d.getFullYear(), d.getMonth() + n, 1)))
  const setView = v => { try { localStorage.setItem(VIEW, v) } catch { /* ignore */ } setV(v) }
  const close = () => { setPop(null); setGhost(null) }
  const openEvent = (e, rect) => setPop({ e, rect })
  const addAt = can ? (k, m, rect) => setPop({ draft: newDraft(k, m), rect }) : null
  // the round Add button makes an event while the calendar is open
  useEffect(() => {
    window.__calAdd = can ? () => {
      const n = new Date(), k = atKey > today || keyOf(from) > today || keyOf(to) <= today ? (view === 'Week' ? keyOf(from) : atKey) : today
      const m = k === today ? Math.min(1380, (n.getHours() + 1) * 60) : 540, b = document.getElementById('fadd').getBoundingClientRect()
      setPop({ draft: newDraft(k, m), rect: { left: b.left - 344, right: b.left - 344, top: b.top - 440, bottom: b.top } })
    } : null
    return () => { delete window.__calAdd }
  })
  // opened from a banner (notify/data.js): go to its day, then show the event
  useEffect(() => {
    const o = S.calOpen; if (!o) return
    if (atKey !== S.calAt) { setAtKey(S.calAt); return }
    const e = cal.events.find(x => x.id === o.id && x.occ === o.occ)
    if (e) { S.calOpen = null; const x = innerWidth / 2 - 170; setPop({ e, rect: { left: x, right: x, top: 160, bottom: 160 } }) }
  })
  const keys = keyFor(from, to), planner = view === 'Month'
  const key = <Keys list={keys} planner={planner} />
  const top = (
    <div className="kh" ref={head}>
      <button className="kib kprev" aria-label="Previous" onClick={() => step(-1)}><Ic n="chevron-left" px={16} /></button>
      <button className="kib" aria-label="Next" onClick={() => step(1)}><Ic n="chevron-right" px={16} /></button>
      <h1>{title(view, d)}</h1>
      <button className="ktoday" aria-label="Today" title="Today" onClick={() => go(today)}><Ic n="calendar-check" px={16} /></button>
      {planner && <Button kind="plain" icon="pencil" className="kedit" onClick={() => { close(); setEditing(true) }}>Edit month</Button>}
      <Seg className="ksg" label="View" at={view} set={setView} list={views.map(v => [v, v])} />
    </div>
  )
  return (
    <div className={'kx' + (planner ? ' pl' : '')}>
      {!editing && <>{top}<Access />{key}</>}
      {planner && <Month key={atKey.slice(0, 7)} first={from} to={to} month={atKey.slice(0, 7)} today={today} editing={editing} done={() => setEditing(false)} keyRow={key}
        openEvent={openEvent} addAt={addAt} openDay={(k, rect) => setPop({ day: k, rect })} />}
      {view === 'Week' && <Week from={from} today={today} sel={pop && pop.e && pop.e.id + pop.e.occ} ghost={ghost} openEvent={openEvent} addAt={addAt} />}
      {view === 'List' && <List from={from} to={to} today={today} openEvent={openEvent} />}
      {pop && pop.e && <EventCard key={'e' + pop.e.id + pop.e.occ} e={pop.e} rect={pop.rect} close={close} other={e => openEvent(e, pop.rect)} edit={() => setPop({ draft: draftOf(pop.e), rect: pop.rect })} />}
      {pop && pop.draft && <EventForm key="form" draft={pop.draft} rect={pop.rect} close={close} onDraft={x => setGhost(x.id ? null : x)} />}
      {pop && pop.day && <DayCard key={'d' + pop.day} k={pop.day} rect={pop.rect} close={close} openEvent={e => openEvent(e, pop.rect)} add={addAt && (() => addAt(pop.day, 540, pop.rect))} />}
    </div>
  )
}
