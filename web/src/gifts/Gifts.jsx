import { useCallback, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { FieldBox } from '../ui/ui.jsx'
import { Av, Pop } from './Pop.jsx'

/* Gifts (round 8 of the redesign, 10 Dec 2026).
   Everyone: a tile per person per coming occasion (by month), then people with no occasion yet.
   A person: All / Ideas / Chosen / Given, and Choose picks one of their occasions for an idea.
   Unassigned, on the right: gifts for nobody yet; drag one onto a person. On a phone it is a page of its own.
   The data and the dragging live in gifts.js. */

const touch = () => matchMedia('(hover: none)').matches
const phone = () => matchMedia('(max-width: 860px)').matches

function Thumb({ i }) {
  const t = L().thumbSrc(i)
  return t ? <img className="gth" src={t} alt="" draggable={false} /> : <span className="gth"><Ic n="gift" px={16} /></span>
}
function meta(i) {
  const X = L(), c = X.costOf(i), price = c != null ? X.eur(c) : X.fxPrice(i)
  let shop = X.shopOf(i)
  // a shop that gave its own name as the brand: show where it is instead
  if (shop && i.url && shop.toLowerCase() === (i.title || '').toLowerCase()) { try { shop = new URL(i.url).hostname.replace(/^www\./, '') } catch (e) { /* keep it */ } }
  return [shop, price].filter(Boolean).join(' · ')
}
// the visible way into a menu (a right click works too)
const More = ({ label, menu }) => <button className="gmore" aria-label={label} title={label} onClick={e => { e.stopPropagation(); menu(e.currentTarget) }} onKeyDown={e => e.stopPropagation()}><Ic n="ellipsis" px={16} /></button>
const Text = ({ i }) => { const m = meta(i); return <span className="gtx"><span className="gtt">{i.title}</span>{m && <span className="gmt">{m}</span>}</span> }

// a gift in a list: a click opens the shop's page, a right click (or a tap on a phone) opens its menu
function Row({ i, right, menu }) {
  const open = e => {
    if (touch()) { menu(e.currentTarget); return }
    if (i.url) window.openOut(i.url)
  }
  return (
    <div className="grow" data-gift={i.id} onClick={open} onContextMenu={e => { e.preventDefault(); menu(e.currentTarget, e) }}>
      <Thumb i={i} /><Text i={i} />
      <span className="grt" onClick={e => e.stopPropagation()}>{right}<More label="Edit or delete" menu={menu} /></span>
    </div>
  )
}

function AddField({ placeholder, onAdd }) {
  return (
    <FieldBox icon="link" className="grow1">
      <input placeholder={placeholder} aria-label={placeholder} autoComplete="off" onKeyDown={e => {
        if (e.key !== 'Enter' || !e.currentTarget.value.trim()) return
        const v = e.currentTarget.value.trim(); e.currentTarget.value = ''; onAdd(v)
      }} />
    </FieldBox>
  )
}

export default function Gifts() {
  const X = L(), S = X.S
  const [pop, setPop] = useState(null)
  const close = useCallback(() => setPop(null), [])
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState(() => X.LS.get('giftTrayView', 'list'))
  const [, again] = useState(0)
  const p = S.giftPerson && X.person(S.giftPerson)
  if (S.giftPerson && !p) S.giftPerson = null
  if (S.giftTrayW == null) S.giftTrayW = X.LS.get('giftTrayW', null)
  const spot = (el, e) => ({ rect: e && e.clientX != null ? { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY } : el.getBoundingClientRect(), align: e && e.clientX != null ? 'left' : 'right' })
  // the button is gone once its page is drawn again; then a second pop-up opens where the first one was
  const lastAt = useRef(null), at = (el, e) => e || el.isConnected ? (lastAt.current = spot(el, e)) : lastAt.current || spot(el, e)

  /* ---------- menus ---------- */
  const peopleItems = (act, cur) => X.people().map(q => ({ label: q.name, person: q, on: cur === q.id, act: () => act(q.id) }))
  const chooseMenu = (el, i, pid) => {
    const opts = X.chooseOptions(pid)
    setPop({ ...at(el), label: 'Choose for', items: [
      ...opts.map(o => ({ label: o.name, right: o.on ? null : o.when, on: o.id && o.id === i.gift_for, act: () => X.choose(i.id, o) })),
      { label: 'New occasion', icon: 'plus', muted: true, keep: true, act: () => setPop({ ...at(el), form: { submit: async (name, month) => { const oid = await X.addOccasion(pid, name, month); if (oid) X.choose(i.id, { id: oid }) } } }) },
      ...(i.gift_for ? [{ label: 'Back to ideas', icon: 'undo-2', act: () => X.backToIdeas(i.id) }] : []),
    ] })
  }
  const rowMenu = (el, e, i, pid) => {
    const items = []
    if (i.url) items.push({ label: 'Open the shop’s page', icon: 'external-link', act: () => window.openOut(i.url) })
    if (pid) {
      items.push({ label: i.gift_for ? 'Choose another occasion' : 'Choose', icon: 'gift', keep: true, act: () => chooseMenu(el, i, pid) })
      if (i.gift_for) items.push({ label: 'Back to ideas', icon: 'undo-2', act: () => X.backToIdeas(i.id) })
      items.push({ label: 'Move to Unassigned', icon: 'inbox', act: () => X.forPerson(i.id, null) })
    } else items.push(...peopleItems(q => X.forPerson(i.id, q)).map(o => ({ ...o, label: 'For ' + o.label })))
    items.push({ label: 'Edit', icon: 'pencil', keep: true, act: () => setPop({ ...at(el, e), label: 'Edit gift', edit: i }) })
    items.push({ label: 'Delete', icon: 'trash-2', danger: true, keep: false, act: () => X.deleteGift(i.id) })
    setPop({ ...at(el, e), label: 'Gift', items })
  }
  const tileMenu = (el, e, o) => setPop({ ...at(el, e), label: 'Occasion', items: [
    // one whose month has passed is over by itself, so there is nothing to reopen
    ...(!X.isPast(o) ? [{ label: 'Complete', icon: 'circle-check', act: () => X.completeOccasion(o.id, true) }] : o.done && !X.monthOver(o) ? [{ label: 'Reopen', icon: 'undo-2', act: () => X.completeOccasion(o.id, false) }] : []),
    { label: 'Change', icon: 'pencil', keep: true, act: () => setPop({ ...at(el, e), form: { name: o.name, month: o.month, button: 'Save', submit: (name, month) => X.changeOccasion(o.id, name, month) } }) },
    { label: 'Delete occasion', icon: 'trash-2', danger: true, act: () => X.deleteOccasion(o.id) },
  ] })
  const personMenu = el => setPop({ ...at(el), align: 'left', label: p.name, items: [
    { label: 'Rename', icon: 'pencil', act: () => { S.giftRename = p.id; X.renderSide(); again(n => n + 1) } },
    { label: 'Delete ' + p.name, icon: 'trash-2', danger: true, act: () => X.deletePerson(p.id) },
  ] })

  /* ---------- the tray: Unassigned ---------- */
  const un = X.unassigned()
  const grip = e => {
    e.preventDefault(); const tray = e.currentTarget.parentElement, x0 = e.clientX, w0 = tray.offsetWidth
    const move = ev => { S.giftTrayW = Math.round(Math.max(240, Math.min(560, w0 - (ev.clientX - x0)))); tray.style.width = S.giftTrayW + 'px' }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); X.LS.set('giftTrayW', S.giftTrayW) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const gripKey = e => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const tray = e.currentTarget.parentElement; S.giftTrayW = Math.max(240, Math.min(560, tray.offsetWidth + (e.key === 'ArrowLeft' ? 20 : -20))); tray.style.width = S.giftTrayW + 'px'; X.LS.set('giftTrayW', S.giftTrayW) }
  const setV = v => { setView(v); X.LS.set('giftTrayView', v) }
  const Tray = (
    <aside className="gtr" data-gdrop="tray" aria-label="Unassigned gifts" style={S.giftTrayW ? { width: S.giftTrayW } : null}>
      <span className="ggrip" role="separator" aria-orientation="vertical" aria-label="Resize Unassigned" tabIndex={0} onPointerDown={grip} onKeyDown={gripKey}></span>
      <button className="gback gph" onClick={() => { S.giftTray = false; again(n => n + 1) }}><Ic n="chevron-left" px={20} />{p ? p.name : 'Gifts'}</button>
      <div className="ghd"><h2>Unassigned</h2><span className="gcnt">{un.length}</span>
        <span className="vsw icn" role="group" aria-label="View">
          <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} aria-label="List" onClick={() => setV('list')}><Ic n="list" px={16} /></button>
          <button className={view === 'grid' ? 'on' : ''} aria-pressed={view === 'grid'} aria-label="Grid" onClick={() => setV('grid')}><Ic n="layout-grid" px={16} /></button>
        </span>
      </div>
      <AddField placeholder="Paste a link or type an idea" onAdd={v => X.addGift(v, null)} />
      <div className={'gtl gtl-' + view}>
        {un.map(i => view === 'grid'
          ? <div key={i.id} className="gcell" data-gift={i.id} onClick={e => touch() ? rowMenu(e.currentTarget, null, i, null) : i.url && window.openOut(i.url)} onContextMenu={e => { e.preventDefault(); rowMenu(e.currentTarget, e, i, null) }}><Thumb i={i} /><span className="gtt">{i.title}</span><More label="Edit or delete" menu={el => rowMenu(el, null, i, null)} /></div>
          : <Row key={i.id} i={i} menu={(el, e) => rowMenu(el, e, i, null)} />)}
        {!un.length && <p className="gnone">Nothing here</p>}
      </div>
      <p className="ghint">{touch() ? 'Tap a gift to give it to someone' : 'Drag a gift onto a person'}</p>
    </aside>
  )
  const trayBtn = <button className="btn b-plain gph" onClick={() => { S.giftTray = true; again(n => n + 1) }}>Unassigned<span className="gcnt">{un.length}</span></button>

  /* ---------- a person ---------- */
  if (p) {
    const g = X.giftsOf(p.id), all = [...g.ideas, ...g.chosen, ...g.given]
    const shown = filter === 'ideas' ? g.ideas : filter === 'chosen' ? g.chosen : filter === 'given' ? g.given : all
    const seg = [['all', 'All', all.length], ['ideas', 'Ideas', g.ideas.length], ['chosen', 'Chosen', g.chosen.length], ['given', 'Given', g.given.length]]
    const right = i => {
      const st = g.state(i), o = X.occasion(i.gift_for)
      if (st === 'idea') return <button className="btn b-sm gchoose" onClick={e => chooseMenu(e.currentTarget, i, p.id)}>Choose</button>
      if (st === 'chosen') return <button className="gpill" onClick={e => chooseMenu(e.currentTarget, i, p.id)}>{X.occName(o)}</button>
      return <span className="gpill"><Ic n="check" px={14} />{X.occDone(o)}</span>
    }
    return (
      <div className={'gf' + (S.giftTray ? ' trayon' : '')}>
        <section className="gpg" data-gdrop={'person:' + p.id} aria-label={p.name}>
          <div className="gtop gph"><button className="gback" onClick={() => X.goGift(null)}><Ic n="chevron-left" px={20} />Gifts</button>{trayBtn}</div>
          <div className="ghd"><Av p={p} size="lg" />
            {S.giftRename === p.id
              ? <input className="gren" defaultValue={p.name} aria-label="Name" autoFocus onBlur={e => { S.giftRename = null; if (e.target.value.trim() && e.target.value.trim() !== p.name) X.renamePerson(p.id, e.target.value.trim()); else X.renderSide(); again(n => n + 1) }} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = p.name; e.target.blur() } }} />
              : <><h1><button onClick={e => personMenu(e.currentTarget)} title="Rename or delete">{p.name}</button></h1><More label="Rename or delete" menu={personMenu} /></>}
          </div>
          <div className="gbar">
            <div className="vsw" role="group" aria-label="Show">
              {seg.map(([k, label, n]) => <button key={k} className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}<em>{n}</em></button>)}
            </div>
            <AddField placeholder="Paste a link or type a gift idea" onAdd={v => X.addGift(v, p.id)} />
          </div>
          <div className="glist">
            {shown.map(i => <Row key={i.id} i={i} right={right(i)} menu={(el, e) => rowMenu(el, e, i, p.id)} />)}
            {!shown.length && <p className="gnone">{filter === 'all' ? 'No ideas yet' : 'Nothing here'}</p>}
          </div>
        </section>
        {Tray}
        <Pop pop={pop} close={close} />
      </div>
    )
  }

  /* ---------- everyone ---------- */
  const forP = S.giftFor && X.person(S.giftFor)
  const ideasText = n => n === 1 ? '1 idea' : n + ' ideas'
  const sections = {}, waiting = [], over = []
  X.occasions().forEach(o => {
    const who = X.person(o.person_id); if (!who) return
    if (X.isPast(o)) { over.push(o); return }
    (sections[o.month || ''] = sections[o.month || ''] || []).push(o)
  })
  X.people().forEach(q => { if (!X.upcomingOf(q.id).length) waiting.push(q) })
  const byName = (a, b) => X.person(a.person_id).name.localeCompare(X.person(b.person_id).name)
  const Tile = ({ o, q, done }) => {
    const who = q || X.person(o.person_id), its = o ? X.chosenFor(o.id) : [], n = X.ideasOf(who.id).length
    const empty = o ? (n ? 'Nothing chosen, ' + ideasText(n) : 'Nothing chosen yet') : (n ? ideasText(n) : 'No ideas yet')
    return (
      <div className="gtile" data-gdrop={'person:' + who.id} role="button" tabIndex={0} aria-label={who.name + (o ? ', ' + X.occName(o) : '')}
        onClick={() => X.goGift(who.id)} onKeyDown={e => { if (e.key === 'Enter') X.goGift(who.id) }}
        onContextMenu={o ? e => { e.preventDefault(); tileMenu(e.currentTarget, e, o) } : undefined}>
        <div className="gtth"><Av p={who} /><b>{who.name}</b>{o && o.name && <span className="gpill">{done && <Ic n="check" px={14} />}{done ? X.occDone(o) : o.name}</span>}{o && !o.name && done && <span className="gpill"><Ic n="check" px={14} />{X.occDone(o)}</span>}{o && <More label="Complete, change or delete" menu={el => tileMenu(el, null, o)} />}</div>
        {its.length
          ? <div className="gtil">{its.map(i => <div key={i.id} className="gti"><Thumb i={i} /><Text i={i} /></div>)}</div>
          : <div className="gempty"><span className="gslot"><Ic n="gift" px={16} /></span><span>{empty}</span></div>}
      </div>
    )
  }
  const months = Object.keys(sections).sort((a, b) => (a || '9999').localeCompare(b || '9999'))
  const addingPerson = S.giftNewPerson === 'page'
  return (
    <div className={'gf' + (S.giftTray ? ' trayon' : '')}>
      <section className="gpg" aria-label="Gifts">
        <div className="ghd"><h1>Gifts</h1>{trayBtn}</div>
        <div className="gchips gph">
          {X.people().map(q => <button key={q.id} className="gchip" data-gdrop={'person:' + q.id} onClick={() => X.goGift(q.id)}><Av p={q} />{q.name}</button>)}
          {addingPerson
            ? <input className="gchip gnew" autoFocus placeholder="Name" aria-label="New person" onBlur={e => { const v = e.target.value.trim(); S.giftNewPerson = null; if (v) X.addPerson(v); else again(n => n + 1) }} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = ''; e.target.blur() } }} />
            : <button className="gchip gplus" aria-label="Add a person" onClick={() => { S.giftNewPerson = 'page'; again(n => n + 1) }}><Ic n="plus" px={16} /></button>}
        </div>
        <div className="gbar">
          <AddField placeholder={phone() ? 'Paste a link or idea' : 'Paste a link or type a gift idea'} onAdd={v => X.addGift(v, S.giftFor || null)} />
          <button className="btn b-plain" onClick={e => setPop({ ...at(e.currentTarget), label: 'For', items: [...peopleItems(id => { S.giftFor = id; again(n => n + 1) }, S.giftFor), { label: 'Nobody yet', icon: 'inbox', on: !S.giftFor, act: () => { S.giftFor = null; again(n => n + 1) } }] })}>
            {forP ? <><Av p={forP} />{forP.name}</> : 'For…'}<Ic n="chevron-down" px={16} />
          </button>
        </div>
        {months.map(k => (
          <section key={k} className="gsec"><h2>{X.monthTitle(k)}</h2>
            <div className="gtiles">{sections[k].sort(byName).map(o => <Tile key={o.id} o={o} />)}</div>
          </section>
        ))}
        {waiting.length > 0 && <section className="gsec"><h2>No occasion yet</h2><div className="gtiles">{waiting.map(q => <Tile key={q.id} q={q} />)}</div></section>}
        {over.length > 0 && <section className="gsec">
          <button className="gover" aria-expanded={!!S.giftOver} onClick={() => { S.giftOver = !S.giftOver; again(n => n + 1) }}>{S.giftOver ? 'Hide completed' : 'Show completed'}<em>{over.length}</em></button>
          {S.giftOver && <div className="gtiles">{over.sort((a, b) => (b.month || '').localeCompare(a.month || '') || byName(a, b)).map(o => <Tile key={o.id} o={o} done />)}</div>}
        </section>}
        {!X.people().length && <p className="gnone">Nothing here</p>}
      </section>
      {Tray}
      <Pop pop={pop} close={close} />
    </div>
  )
}
