import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { Button, FieldBox, IconButton, Input } from '../ui/ui.jsx'
import { idOf, tickOf } from '../rem/data.js'
import { DAYS, MONTHS, addDays, ask, dayOf, eventsOn, hourOn, itemsOn, jobsOn, keyOf } from './data.js'
import { sticker } from './sticker.js'
import { Away } from './Away.jsx'
import { WorkChip } from '../work/Work.jsx'
import { Box, DRAW, Pen, penTitle } from './drawings.jsx'

// The planner month: every event in handwriting on its calendar's colour, with its hour, and pictures,
// drawings and words on top. Those can only be touched in Edit month and are saved with Done.

const HEAD = 30, LINE = 24
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
let nid = 0

const Row = ({ e, k, wrap, open }) => {
  const { t, draw } = penTitle(e.title || 'No title')
  return <button className={'pe' + (wrap ? ' wr' : '')} style={{ '--cal': e.c.color }} title={e.title} onClick={x => { x.stopPropagation(); open(e, x.currentTarget.getBoundingClientRect()) }}><span className="ptt"><em>{t}</em></span>{draw && <Pen n={draw} />}<time>{hourOn(e, k)}</time></button>
}
const Task = ({ i }) => {
  const { t, draw } = penTitle(i.title)
  return <div className={'pe ptk' + (i.done && i.kind === 'todo' ? ' off' : '')} {...idOf(i)} draggable title={i.title}>{i.kind === 'todo' ? <button {...tickOf(i)} aria-label={'Done: ' + i.title}><Box done={i.done} /></button> : <Ic n="file-text" px={13} />}<span className="ptt"><em>{t}</em></span>{draw && <Pen n={draw} />}</div>
}

function Day({ d, k, out, today, room, style, openEvent, addAt, openDay }) {
  const ev = eventsOn(k), it = itemsOn(k), jobs = jobsOn(k), n = ev.length + jobs.length + it.length, cut = n > room ? Math.max(0, room - 1) : n
  const all = [...ev.map(e => <Row key={e.id + e.occ} e={e} k={k} wrap={n < 3 && n * 2 <= room} open={openEvent} />), ...jobs.map(t => <WorkChip key={'w' + t.id} t={t} className="pe" />), ...it.map(i => <Task key={'i' + i.id} i={i} />)]
  const add = e => { if (addAt && !e.target.closest('button,[data-id],[data-rem]')) addAt(k, 540, e.currentTarget.getBoundingClientRect()) }
  return (
    <div className={'pd' + (out ? ' out' : '') + (today ? ' now' : '')} data-dropday={k} style={style} onClick={add}>
      <b className="pno">{d.getDate()}</b>
      <span className="paw"><Away k={k} open={openEvent} pen /></span>
      {all.slice(0, cut)}
      {n > cut && <button className="pmore" onClick={e => openDay(k, e.currentTarget.parentNode.getBoundingClientRect())}>{`+${n - cut} more`}</button>}
    </div>
  )
}

// how a picture looks: a die-cut sticker, cut out, or an instant photo. New ones get the look she used last.
const LOOK = 'bd-month-look'
const lastLook = () => { try { return localStorage.getItem(LOOK) } catch { return null } }
const newLook = cut => lastLook() === 'sticker' ? 'sticker' : cut && lastLook() !== 'photo' ? 'cut' : 'photo'
const lookOf = a => a.look === 'sticker' ? 'sticker' : a.look === 'cut' && a.cut ? 'cut' : 'photo'
const LOOKS = [['sticker', 'Sticker', 'sticker'], ['cut', 'Cut out', 'scissors'], ['photo', 'Photo', 'image']]
function Pic({ a }) {
  const src = lookOf(a) === 'photo' ? a.file : a.cut || a.file, stick = lookOf(a) === 'sticker' && !a.wait, [made, setMade] = useState({})
  useEffect(() => { if (!stick) return; let on = true; sticker(src).then(url => on && setMade({ src, url }), () => {}); return () => { on = false } }, [src, stick])
  return <img alt="" draggable={false} src={stick && made.src === src ? made.url : src} />
}
function Art({ a, cw, ch, left, top, editing, sel, down, write, box }) {
  const st = { left, top, transform: `rotate(${a.rot}deg)` }
  const cls = 'part ' + a.kind + (a.kind === 'pic' ? ' ' + ({ sticker: 'stk', cut: 'cut', photo: 'pho' })[lookOf(a)] : '') + (sel ? ' sel' : '')
  const ed = editing ? { onPointerDown: e => down(e, a), 'data-art': a.id, tabIndex: 0, role: 'button', 'aria-label': a.kind === 'pic' ? 'Picture' : a.kind === 'draw' ? 'Drawing' : a.text || 'Words' } : { 'aria-hidden': a.kind !== 'text' || undefined }
  if (a.kind === 'text') {
    return <div ref={box} className={cls} style={{ ...st, fontSize: a.w * cw }} {...ed}>
      {sel ? <span className="ptx" contentEditable="plaintext-only" suppressContentEditableWarning autoCapitalize="off" spellCheck={false} data-ph="Write" onInput={e => write(a.id, e.currentTarget.textContent)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} ref={n => { if (n && !n.dataset.on) { n.dataset.on = 1; n.textContent = a.text; if (!a.text) n.focus() } }}></span> : a.text}
    </div>
  }
  return <div ref={box} className={cls} style={{ ...st, width: a.w * cw }} {...ed}>{a.kind === 'draw' ? <Pen n={a.name} /> : <Pic a={a} />}</div>
}

export default function Month({ first, to, month, today, editing, done, keyRow, openEvent, addAt, openDay }) {
  const X = L(), grid = useRef(null), [size, setSize] = useState({ w: 0, h: 0 })
  const [saved, setSaved] = useState([]), [art, setArt] = useState([]), [sel, setSel] = useState(null), [note, setNote] = useState(''), [leave, setLeave] = useState(false), [ghost, setGhost] = useState(null), [busy, setBusy] = useState(false), [lib, setLib] = useState([])
  const jobs = useRef(new Set()), selBox = useRef(null), live = useRef(null)
  const rows = Math.round((to - first) / 6048e5), cw = size.w / 7, ch = size.h / rows
  const days = Array.from({ length: rows * 7 }, (_, i) => { const d = addDays(first, i); return { d, k: keyOf(d) } })
  const room = Math.max(1, Math.floor((ch - HEAD) / LINE))
  live.current = { art, sel, cw, ch, days, editing }

  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(grid.current); return () => o.disconnect() }, [])
  useEffect(() => { let on = true; X.api('GET', '/api/month/' + month).then(r => { if (on && r && r.art) setSaved(r.art) }); return () => { on = false } }, [month])

  /* ---------- Edit month ---------- */
  const loadLib = () => fetch('/api/month/library').then(r => r.ok ? r.json() : { pics: [] }).then(r => setLib(r.pics)).catch(() => {})
  useEffect(() => {
    if (!editing) return
    loadLib(); setArt(saved); setSel(null); setNote(''); setLeave(false)
    document.body.classList.add('caledit'); const side = document.getElementById('side'); side.inert = true
    return () => { document.body.classList.remove('caledit'); side.inert = false }
  }, [editing])

  const change = (id, f) => setArt(l => l.map(a => a.id === id ? { ...a, ...(typeof f === 'function' ? f(a) : f) } : a))
  const at = a => { const i = days.findIndex(x => x.k === a.date); return i < 0 ? null : { left: (i % 7 + a.x) * cw, top: (Math.floor(i / 7) + a.y) * ch } }
  // the day of this month under (or nearest to) a point in the grid, and the place inside its square
  const spot = (left, top, w = 0, h = 0) => {
    const { cw, ch, days } = live.current, cx = (left + w / 2) / cw, cy = (top + h / 2) / ch
    let best = 0, dist = 1e9
    days.forEach((x, i) => { if (!x.k.startsWith(month)) return; const q = Math.hypot(i % 7 + .5 - cx, Math.floor(i / 7) + .5 - cy); if (q < dist) { dist = q; best = i } })
    return { date: days[best].k, x: left / cw - best % 7, y: top / ch - Math.floor(best / 7) }
  }
  const keep = (left, top, w, h) => [clamp(left, -16, Math.max(-16, size.w + 16 - w)), clamp(top, -h / 3, size.h - h / 2)]
  // free: an empty day, else the least busy one, first from today on
  const free = () => {
    const taken = new Set(live.current.art.map(a => a.date)), l = days.filter(x => x.k.startsWith(month)).map(x => ({ k: x.k, n: eventsOn(x.k).length + itemsOn(x.k).length + jobsOn(x.k).length + (taken.has(x.k) ? 9 : 0) + (x.k < today ? .5 : 0) }))
    return l.reduce((a, b) => b.n < a.n ? b : a).k
  }
  const add = (thing, p) => {
    const id = 'n' + ++nid, w = thing.w || (thing.kind === 'draw' ? .34 : .6)
    const put = p && keep(p.x - w * cw / 2, p.y - w * cw / 2, w * cw, w * cw), place = p ? spot(...put, w * cw, w * cw) : { date: free(), x: .28, y: .24 }
    setArt(l => [...l, { id, name: '', text: '', file: null, cut: null, look: 'photo', rot: thing.kind === 'text' ? -4 : Math.round(Math.random() * 14 - 7), w, ...place, ...thing }]); setSel(id)
    return id
  }
  const job = p => { jobs.current.add(p); p.finally(() => jobs.current.delete(p)) }

  // a picture from anywhere: saved in braindump, then its background is cut away on this Mac if something stands out
  const send = (body, headers) => fetch('/api/month/picture', { method: 'POST', headers, body }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'That picture could not be added'); return j })
  const cutOut = async (id, file) => {
    try {
      const buf = new Uint8Array(await (await fetch(file)).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768))
      const r = await ask({ op: 'cutout', data: btoa(s) }); if (!r || !r.png) { if (newLook() === 'sticker') change(id, a => a.file === file ? { look: 'sticker' } : {}); return }
      const png = Uint8Array.from(atob(r.png), c => c.charCodeAt(0)), { file: cut } = await send(png, { 'content-type': 'image/png', 'x-filename': 'cut.png', 'x-cut-of': file })
      change(id, a => a.file === file ? { cut, look: newLook(true) } : {})
    } catch { /* it stays an instant photo */ }
  }
  const picture = (get, preview, p) => {
    setNote(''); const old = live.current.sel != null && live.current.art.find(a => a.id === live.current.sel && a.kind === 'pic' && !p)
    const id = old ? old.id : add({ kind: 'pic', file: preview, wait: true }, p), was = old && { ...old }
    if (old) change(id, { file: preview || old.file, cut: null, look: 'photo', wait: true })
    job((async () => {
      try {
        const { file, cut } = await get(); change(id, { file, cut: cut || null, look: cut ? newLook(true) : 'photo', wait: false }); loadLib()
        if (!cut) { await cutOut(id, file); loadLib() }
      }
      catch (e) { setNote(e.message); if (was) change(id, was); else { setArt(l => l.filter(a => a.id !== id)); setSel(null) } }
    })())
  }
  const fromFile = (f, p) => picture(() => send(f, { 'content-type': f.type || 'application/octet-stream', 'x-filename': encodeURIComponent(f.name || 'picture') }), URL.createObjectURL(f), p)
  const fromUrl = (u, p) => picture(() => send(JSON.stringify({ url: u }), { 'content-type': 'application/json' }), null, p)
  const fromItem = (i, p) => picture(() => send(JSON.stringify({ item: i.id }), { 'content-type': 'application/json' }), i.image, p)
  const fromLib = (l, p) => picture(async () => l, l.cut || l.file, p)
  const dropLib = l => fetch('/api/month/library/' + l.id, { method: 'DELETE' }).then(r => r.json()).then(r => setLib(r.pics)).catch(() => {})
  const remove = id => { setArt(l => l.filter(a => a.id !== id)); setSel(null) }

  const setLook = (look, all) => {
    try { localStorage.setItem(LOOK, look) } catch { /* ignore */ }
    setArt(l => l.map(a => a.kind === 'pic' && (all || a.id === sel) ? { ...a, look: look === 'cut' && !a.cut ? 'photo' : look } : a))
  }

  // moving and resizing
  const down = (e, a) => {
    if (e.button) return
    const el = e.currentTarget, typing = sel === a.id && a.kind === 'text' && e.target.classList.contains('ptx')
    e.stopPropagation(); setSel(a.id); setNote('')
    if (typing) return
    const g = grid.current.getBoundingClientRect(), p0 = at(a), sx = e.clientX, sy = e.clientY, w = el.offsetWidth, h = el.offsetHeight
    const move = m => { if (Math.hypot(m.clientX - sx, m.clientY - sy) < 3 && !move.on) return; move.on = true; m.preventDefault(); const [l, t] = keep(p0.left + m.clientX - sx, p0.top + m.clientY - sy, w, h); change(a.id, spot(l, t, w, h)) }
    drag(move, g)
  }
  const drag = (move, _, end) => { const up = e => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); end && end(e) }; addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up) }
  const resize = e => {
    e.preventDefault(); e.stopPropagation()
    const a = art.find(x => x.id === sel), el = selBox.current, r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d0 = Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy)), p0 = at(a), w0 = el.offsetWidth, h0 = el.offsetHeight
    drag(m => { const lim = a.kind === 'text' ? [.09, .6] : [.15, 3], w = clamp(a.w * Math.hypot(m.clientX - cx, m.clientY - cy) / d0, ...lim), f = w / a.w; change(a.id, { w, ...spot(p0.left - w0 * (f - 1) / 2, p0.top - h0 * (f - 1) / 2, w0 * f, h0 * f) }) })
  }
  // a picture or drawing dragged out of the side; a plain click puts it on a free day
  const pull = (e, src, put) => {
    if (e.button) return; e.preventDefault(); const sx = e.clientX, sy = e.clientY; let on = false
    drag(m => { if (!on && Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return; on = true; setGhost({ ...src, x: m.clientX, y: m.clientY }) }, null, u => {
      setGhost(null); if (u.type === 'pointercancel') return
      const g = grid.current.getBoundingClientRect(), inside = u.clientX > g.left && u.clientX < g.right && u.clientY > g.top && u.clientY < g.bottom
      if (on && !inside) return
      put(on ? { x: u.clientX - g.left, y: u.clientY - g.top } : null)
    })
  }

  useEffect(() => {
    if (!editing) return
    const field = t => t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable), stop = e => { e.preventDefault(); e.stopImmediatePropagation() }
    const key = e => {
      const { sel, art, cw, ch } = live.current
      if (e.key === 'Escape') { stop(e); if (field(document.activeElement)) document.activeElement.blur(); setSel(null); return }
      if (field(e.target)) return
      if (e.key === '/') { e.stopImmediatePropagation(); return }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.art) { stop(e); setSel(art.find(a => String(a.id) === e.target.dataset.art).id); return }
      const a = art.find(x => x.id === sel); if (!a) return
      if (e.key === 'Backspace' || e.key === 'Delete') { stop(e); remove(sel) }
      const m = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]
      if (m) { stop(e); change(sel, { x: clamp(a.x + m[0] / cw, -7, 7), y: clamp(a.y + m[1] / ch, -7, 7) }) }
    }
    const paste = e => {
      const f = [...(e.clipboardData.files || [])].find(x => x.type.startsWith('image/')), t = e.clipboardData.getData('text/plain').trim()
      if (f) { stop(e); fromFile(f); return }
      if (field(e.target)) return
      e.stopImmediatePropagation(); if (/^https?:\/\/\S+$/i.test(t)) { e.preventDefault(); fromUrl(t) }
    }
    const drop = e => {
      if (!e.dataTransfer) return; stop(e)
      const g = grid.current.getBoundingClientRect(), p = e.clientX > g.left ? { x: e.clientX - g.left, y: e.clientY - g.top } : null, fs = [...e.dataTransfer.files].filter(x => /^image\//.test(x.type) || /\.heic$/i.test(x.name)), u = (e.dataTransfer.getData('text/uri-list') || '').split('\n')[0].trim()
      if (fs.length) fs.forEach((f, n) => fromFile(f, p && { x: p.x + n * 24, y: p.y + n * 24 })); else if (/^https?:/i.test(u)) fromUrl(u, p)
    }
    document.addEventListener('keydown', key, true); document.addEventListener('paste', paste, true); document.addEventListener('drop', drop, true)
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('paste', paste, true); document.removeEventListener('drop', drop, true) }
  }, [editing])

  const finish = async () => {
    if (busy) return
    setBusy(true); setSel(null)
    while (jobs.current.size) await Promise.allSettled([...jobs.current])
    const list = live.current.art.filter(a => a.kind !== 'text' || a.text.trim())
    const r = await X.api('PUT', '/api/month/' + month, { art: list })
    setBusy(false)
    if (!r || !r.art) { setNote('Not saved. Quit braindump, open it again and try once more.'); return }
    setSaved(r.art); done()
  }
  const changed = JSON.stringify(art) !== JSON.stringify(saved)
  const cancel = () => { if (changed && !leave) { setLeave(true); return } done() }

  const list = editing ? art : saved, cur = editing && art.find(a => a.id === sel), curAt = cur && at(cur)
  const [m] = [dayOf(month + '-01')]
  return (
    <>
      {editing && <div className="kh"><h1>{MONTHS[m.getMonth()]} {m.getFullYear()}</h1>
        <Button kind="plain" className="kedit" hold="Drop changes?" onClick={cancel}>{leave && changed ? 'Drop changes?' : 'Cancel'}</Button><Button className="kdone" hold="Saving" disabled={busy} onClick={finish}>{busy ? 'Saving' : 'Done'}</Button></div>}
      {editing && <div className="kdim" inert>{keyRow}</div>}
      <div className="pwn">{DAYS.map(x => <span key={x}>{x}</span>)}</div>
      <div className={'plgrid' + (editing ? ' edm' : '')} ref={grid} onPointerDown={editing ? () => setSel(null) : undefined}>
        <div className="pdays" inert={editing}>
          {ch > 0 && days.map(({ d, k }, i) => <Day key={k} d={d} k={k} out={!k.startsWith(month)} today={k === today} room={room} style={{ left: i % 7 * cw, top: Math.floor(i / 7) * ch, width: cw, height: ch }} openEvent={openEvent} addAt={addAt} openDay={openDay} />)}
        </div>
        {ch > 0 && list.map(a => { const p = at(a); return p && (a.file || a.kind !== 'pic') && <Art key={a.id} a={a} cw={cw} ch={ch} {...p} editing={editing} sel={editing && sel === a.id} down={down} write={(id, text) => change(id, { text })} box={editing && sel === a.id ? selBox : undefined} /> })}
        {cur && <Handles el={selBox} deps={[cur, cw, ch]} resize={resize}>
          {cur.kind === 'pic' && !cur.wait && LOOKS.filter(([l]) => l !== 'cut' || cur.cut).map(([l, name, icon]) => <Button key={l} kind="text" size="sm" icon={icon} aria-pressed={lookOf(cur) === l} onClick={() => setLook(l)}>{name}</Button>)}
          {cur.kind === 'pic' && !cur.wait && art.some(a => a.kind === 'pic' && lookOf(a) !== lookOf(cur) && !(lookOf(cur) === 'cut' && !a.cut)) && <Button kind="text" size="sm" icon="copy-check" onClick={() => setLook(lookOf(cur), true)}>Same for all</Button>}
          <Button kind="text" size="sm" icon="trash-2" onClick={() => remove(cur.id)}>Remove</Button>
        </Handles>}
      </div>
      {editing && createPortal(<Tray swap={cur && cur.kind === 'pic'} note={note} fromFile={fromFile} fromUrl={fromUrl} pull={pull} fromItem={fromItem} lib={lib} fromLib={fromLib} dropLib={dropLib} draw={(n, p) => add({ kind: 'draw', name: n }, p)} write={() => add({ kind: 'text', w: .15 })} />, document.body)}
      {ghost && createPortal(<div className="kghost" style={{ left: ghost.x, top: ghost.y }}>{ghost.draw ? <Pen n={ghost.draw} /> : <img alt="" src={ghost.img} />}</div>, document.body)}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="kwob" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="4" /></filter></svg>
    </>
  )
}

// the corners to resize by, and the small bar under what is selected
function Handles({ el, deps, resize, children }) {
  const [b, setB] = useState(null), bar = useRef(null), [half, setHalf] = useState(110)
  useLayoutEffect(() => { if (bar.current && bar.current.offsetWidth / 2 !== half) setHalf(bar.current.offsetWidth / 2) })
  useLayoutEffect(() => {
    const n = el.current; if (!n) return
    const put = () => setB({ l: n.offsetLeft, t: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight, tr: n.style.transform })
    put(); const o = new ResizeObserver(put); o.observe(n); return () => o.disconnect()
  }, deps)
  if (!b) return null
  const g = el.current && el.current.parentNode, low = g && b.t + b.h + 64 > g.clientHeight + 60
  return <>
    <div className="khs" style={{ left: b.l, top: b.t, width: b.w, height: b.h, transform: b.tr }}>{['tl', 'tr', 'bl', 'br'].map(c => <i key={c} className={c} onPointerDown={resize}></i>)}</div>
    <div className="kbar" ref={bar} style={{ left: clamp(b.l + b.w / 2, half, g ? g.clientWidth - half : 9999), top: low ? b.t - 64 : b.t + b.h + 20 }} onPointerDown={e => e.stopPropagation()}>{children}</div>
  </>
}

function Tray({ swap, note, fromFile, fromUrl, fromItem, lib, fromLib, dropLib, pull, draw, write }) {
  const X = L(), file = useRef(null), [q, setQ] = useState(''), [link, setLink] = useState(null), [over, setOver] = useState(false), [allLib, setAllLib] = useState(false)
  const words = q.trim().toLowerCase(), all = [...X.S.items, ...(X.S.shop || [])].filter(i => i.image && (!words || (i.title + ' ' + i.tags.join(' ') + ' ' + (i.summary || '')).toLowerCase().includes(words)))
  const goLink = () => { const u = (link || '').trim(); if (!u) return; fromUrl(/^https?:/i.test(u) ? u : 'https://' + u); setLink(null) }
  const press = f => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f() } }
  return (
    <aside className="ktray" aria-label="Edit month">
      <h2 className="ktt">{swap ? 'Swap picture' : 'Edit month'}</h2>
      <div className={'kdz' + (over ? ' on' : '')} onDragOver={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
        <Ic n="upload" px={20} /><b>Drop or paste any picture</b>
        {link == null
          ? <div><Button kind="plain" size="sm" onClick={() => file.current.click()}>Upload</Button><Button kind="plain" size="sm" onClick={() => setLink('')}>Paste link</Button></div>
          : <Input autoFocus value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') goLink() }} onBlur={() => { if (!link.trim()) setLink(null) }} placeholder="Link, then Enter" aria-label="Link to a picture" autoComplete="off" />}
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { [...e.target.files].forEach(f => fromFile(f)); e.target.value = '' }} />
      {note && <p className="kerr" role="alert">{note}</p>}
      {lib.length > 0 && <>
        <h3>Your pictures</h3>
        <div className="kths k3">{(allLib ? lib : lib.slice(0, 6)).map(l => (
          <div key={l.id} className="klib">
            <button aria-label="Your picture" onPointerDown={e => pull(e, { img: l.cut || l.file }, p => fromLib(l, p))} onKeyDown={press(() => fromLib(l))}><img alt="" loading="lazy" src={l.cut || l.file} draggable={false} /></button>
            <IconButton icon="x" over className="klx" label="Remove from your pictures" title="Remove from your pictures" onClick={() => dropLib(l)} />
          </div>))}</div>
        {lib.length > 6 && <Button kind="text" size="sm" className="kall" hold={`Show all ${lib.length}`} onClick={() => setAllLib(!allLib)}>{allLib ? 'Show less' : `Show all ${lib.length}`}</Button>}
      </>}
      <h3>From braindump</h3>
      <FieldBox icon="search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search pictures in braindump" autoComplete="off" /></FieldBox>
      <div className="kths k3">{all.slice(0, words ? 60 : 6).map(i => <button key={i.id} title={i.title} aria-label={i.title} onPointerDown={e => pull(e, { img: i.image }, p => fromItem(i, p))} onKeyDown={press(() => fromItem(i))}><img alt="" loading="lazy" src={i.image} draggable={false} /></button>)}{!all.length && <p className="kfaint">Nothing found</p>}</div>
      <h3>Drawings</h3>
      <div className="kths k4">{Object.keys(DRAW).map(n => <button key={n} aria-label={'Drawing: ' + n} onPointerDown={e => pull(e, { draw: n }, p => draw(n, p))} onKeyDown={press(() => draw(n))}><Pen n={n} /></button>)}</div>
      <Button kind="plain" icon="pencil" className="kwr" onClick={write}>Write something</Button>
    </aside>
  )
}
