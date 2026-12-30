import { rem } from '../rem/data.js'
import { say } from '../brand/data.js'
import { useCallback, useEffect, useReducer, useState } from 'react'
import { flushSync } from 'react-dom'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { Av, Pop } from '../gifts/Pop.jsx'
import { allLists, openInTasks } from '../lists/data.js'
import { IconButton } from '../ui/ui.jsx'
import { art, pinIcons } from './pinIcon.js'
import Tip from './Tip.jsx'

// The left column: pages, pinned items, Areas, Horizons, Tags, Imported, Settings.
// Same look and behaviour as the old one (layout.js sideRoot); the data still lives in the old scripts' state.


const Nv = ({ on, act, icon, label, n, onGo }) => (
  <button className={'nv ' + (on ? 'on' : '')} data-act={act} {...tip(label)} onClick={() => onGo({ act })}>
    <Ic n={icon} />{label}{n != null && <b>{n}</b>}
  </button>
)

const More = ({ k, all, rest, onClick }) => (
  <button className="pin more" data-more={k} onClick={onClick}>
    <Ic n={all ? 'chevron-up' : 'chevron-down'} px={14} />{all ? 'Show less' : `Show ${rest} more`}
  </button>
)

const horIcon = name => /today/i.test(name) ? 'sun' : /some/i.test(name) ? 'calendar-days' : 'clock'

// collapsed to icons (remembered); styles/home.css does the rest
const RAIL = 'bd-side-rail'
const setRail = v => { document.body.classList.toggle('rail', v); try { localStorage.setItem(RAIL, v ? '1' : '0') } catch { /* ignore */ } }
try { document.body.classList.toggle('rail', localStorage.getItem(RAIL) === '1') } catch { /* ignore */ }
// a narrow window always has the full column
const wide = matchMedia('(min-width:861px)'), railOn = () => wide.matches && document.body.classList.contains('rail')
// collapsed: the name shows beside the icon at once (Tip.jsx); open: the usual title
const tip = name => railOn() ? { 'data-tip': name, 'aria-label': name } : { title: name }

export default function Side() {
  const [, redraw] = useReducer(x => x + 1, 0)
  const [pop, setPop] = useState(null)
  const rail = railOn()
  const closePop = useCallback(() => setPop(null), [])

  // the old scripts call renderSide(); it redraws this at once, as before
  useEffect(() => {
    window.__renderSide = () => flushSync(redraw)
    wide.addEventListener('change', redraw)
    return () => { delete window.__renderSide; wide.removeEventListener('change', redraw) }
  }, [])

  const X = L()
  if (!X || !X.S || !X.isShop || !X.people) return null
  const { S } = X
  const f = S.f
  const live = S.items.filter(i => !i.in_import), imp = S.items.filter(i => i.in_import)
  const cnt = X.areaCounts()
  const folders = {}; imp.forEach(i => i.tags.forEach(t => { folders[t] = (folders[t] || 0) + 1 }))
  const folderRows = Object.entries(folders).sort((x, y) => y[1] - x[1]).slice(0, 8)
  const pins = [...S.items, ...rem.items].filter(i => i.pinned && !i.in_import).sort((x, y) => y.created_at - x.created_at)
  const pinIc = pinIcons(pins, allLists().map(l => l.icon))
  const pinShow = S.pinsAll || rail ? pins : pins.slice(0, 5)
  const tops = X.roots().slice().sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0))
  const arShow = S.areasAll || rail ? tops : tops.slice(0, 6)
  // a tag opens your own items only (imported ones stay under Imported), so its count is those too
  const ownTags = {}; [...live, ...rem.items].forEach(i => i.tags.forEach(t => { ownTags[t] = (ownTags[t] || 0) + 1 }))
  // tags nobody uses are left out of this list (they stay in Settings), and the rest go by number of items
  const tagList = S.tags.map(t => t.name).filter(t => ownTags[t] || f.tag === t).sort((x, y) => (ownTags[y] || 0) - (ownTags[x] || 0))
  const tagShow = S.tagsAll ? tagList : tagList.slice(0, 10)
  // Areas are rows with a small folder; sub-areas sit indented under their parent
  const openA = X.inArea(), shown = new Set(arShow.map(x => x.id))
  const allRows = X.areaRows(true).filter(({ a }) => shown.has(X.topAreaOf(a.id).id))
  // sub-areas can be folded away under their parent (remembered); the open Area's parents stay open
  if (!S.areaFold) { try { S.areaFold = new Set(JSON.parse(localStorage.getItem('bd-area-fold') || '[]')) } catch (e) { S.areaFold = new Set() } }
  const kidsOf = {}, openPath = new Set()
  allRows.forEach(({ a, d }, ix) => { if (allRows[ix + 1] && allRows[ix + 1].d > d) kidsOf[a.id] = true })
  for (let ix = allRows.length - 1, need = null; ix >= 0; ix--) {
    const { a, d } = allRows[ix]
    if (openA && a.id === openA.id) need = d
    else if (need != null && d < need) { openPath.add(a.id); need = d }
  }
  const arRows = []
  for (let ix = 0, skip = null; ix < allRows.length; ix++) {
    const { a, d } = allRows[ix]
    if (rail ? d > 0 : skip != null && d > skip) continue
    skip = null
    arRows.push({ a, d })
    if (kidsOf[a.id] && S.areaFold.has(a.id) && !openPath.has(a.id)) skip = d
  }
  const fold = (e, id) => {
    e.stopPropagation()
    if (S.areaFold.has(id)) S.areaFold.delete(id); else S.areaFold.add(id)
    try { localStorage.setItem('bd-area-fold', JSON.stringify([...S.areaFold])) } catch (er) { /* ignore */ }
    redraw()
  }

  // the people under Gifts fold away too (remembered)
  if (S.giftFold == null) { try { S.giftFold = localStorage.getItem('bd-gift-fold') === '1' } catch (e) { S.giftFold = false } }
  const foldGifts = (e, v = !S.giftFold) => { e.stopPropagation(); S.giftFold = v; try { localStorage.setItem('bd-gift-fold', v ? '1' : '0') } catch (er) { /* ignore */ } redraw() }

  const toggle = k => { S[k] = !S[k]; redraw() }

  // a click on a page, Area, Horizon, Tag or Imported folder
  const go = d => {
    document.getElementById('side').classList.remove('open')
    if (d.item) { X.openItem(d.item); return }
    if (d.act === 'home') { X.goHome(); return }
    if (d.act === 'tasks') { X.goTasks(); return }
    if (d.act === 'calendar') { X.goCal(); return }
    if (d.act === 'settings') { X.goSettings(); return }
    if (d.act === 'shop') { X.goShop(); return }
    if (d.act === 'gift') { X.goGift(); return }
    X.leaveBoard(); X.closePanel(); S.keepNew.clear(); X.clearFilters()
    S.mode = 'all'
    if (d.act === 'imported') { f.imported = true; f.label = 'Imported' }
    else if (d.impfolder) { f.imported = true; f.tag = d.impfolder; f.label = 'Imported' }
    else if (d.area) { f.area = d.area; f.label = X.areaName(d.area) }
    else if (d.hor) { f.horizon = d.hor; f.label = X.hName(d.hor) }
    else if (d.tag) { f.tag = d.tag; f.label = d.tag }
    if (S.view === 'canvas' || S.view === 'map') S.view = 'grid'
    X.render()
  }

  const addArea = () => {
    X.api('POST', '/api/areas', { name: 'New area' }).then(t => {
      X.setTaxonomy(t); const n = S.areas[S.areas.length - 1]
      S.areasAll = true // show the whole list, so the new Area is never hidden behind "Show more"
      X.renderSide(); X.renderChips()
      requestAnimationFrame(() => n && document.querySelector(`.side [data-area="${n.id}"]`)?.scrollIntoView({ block: 'nearest' }))
      X.goSettings('areas')
      X.renderSettings(n ? `[data-an="${n.id}"]` : null)
    })
  }

  // a guidebook goes inside the Area you are in, and opens at once
  const addBrand = async () => {
    if (!S.areas.some(x => 'kind' in x)) { say('Quit and reopen braindump first'); return } // the server from before guidebooks is still running
    const at = X.inArea(), inside = at && at.kind ? at.parent_id : at && at.id
    const t = await X.api('POST', '/api/areas', { name: 'brand guidebook', kind: 'brand', parent_id: inside })
    if (!t || !t.made || !t.areas.some(a => a.id === t.made && a.kind === 'brand')) return
    X.setTaxonomy(t); S.areasAll = true
    if (inside && S.areaFold) S.areaFold.delete(inside)
    go({ area: t.made })
    requestAnimationFrame(() => document.querySelector(`.side [data-area="${t.made}"]`)?.scrollIntoView({ block: 'nearest' }))
  }
  const newMenu = e => setPop({ rect: e.currentTarget.getBoundingClientRect(), align: 'left', label: 'New', items: [
    { label: 'Area', svg: window.FOLDER.svg(window.FOLDER.defaultDesign(1)), act: addArea },
    { label: 'Brand guidebook', svg: window.FOLDER.svg({ p: 'pre:Brand sheet' }), act: addBrand },
  ] })

  // collapsed: the same things as icons, but Gifts' people and the sub-areas stay folded (she asked, 30 Dec 2026)
  const plus = <IconButton icon="plus" className="labadd" data-addarea="" {...tip('New')} label="New Area or brand guidebook" aria-haspopup="menu" onClick={newMenu} />
  const plusPerson = <IconButton icon="plus" className="labadd" {...tip('Add a person')} label="Add a person" onClick={e => { S.giftNewPerson = 'side'; foldGifts(e, false) }} />
  const showTags = () => { setRail(false); redraw(); requestAnimationFrame(() => document.getElementById('sidetags')?.scrollIntoView({ block: 'center' })) }

  return (
    <>
      <div className="ltop">
        <button className="brand" data-act="home" onClick={() => go({ act: 'home' })}>braindump</button>
        <IconButton icon={rail ? 'chevron-right' : 'chevron-left'} className="sbt" {...tip(rail ? 'Show sidebar' : 'Collapse sidebar')} label={rail ? 'Show sidebar' : 'Collapse sidebar'} aria-expanded={!rail} onClick={() => { setRail(!rail); redraw() }} />
        <Nv on={!!X.homeView()} act="home" icon="house" label="Home" onGo={go} />
        <Nv on={X.isTasks()} act="tasks" icon="list-checks" label="Tasks" n={openInTasks().length} onGo={go} />
        <Nv on={X.isCal()} act="calendar" icon="calendar" label="Calendar" onGo={go} />
      </div>
      {pins.length > 0 && (
        <div className="blk" aria-label="Pinned">
          <div className="ppills">
            {pinShow.map(i => (
              <button key={i.id} className="ppill" data-item={i.id} {...tip(i.title)} onClick={() => go({ item: i.id })}>
                {pinIc.has(i.id) ? <svg className="pstar" viewBox="0 0 24 24" aria-hidden="true" style={{ fill: `var(--${pinIc.get(i.id).colour}-base)` }} dangerouslySetInnerHTML={{ __html: art(pinIc.get(i.id).icon) }} />
                  : <svg className="pstar" viewBox="0 0 24 24" aria-hidden="true"><path d={X.STAR_PATH} /></svg>}<span>{i.title}</span>
              </button>
            ))}
          </div>
          {!rail && pins.length > 5 && <More k="pins" all={S.pinsAll} rest={pins.length - 5} onClick={() => toggle('pinsAll')} />}
        </div>
      )}
      <div className="blk areas">
        <div className="lab"><Ic n="folder" />Areas{!rail && plus}</div>
        <button className={'nv ar ' + (X.isShop() ? 'on' : '')} data-act="shop" {...tip('Shopping')} onClick={() => go({ act: 'shop' })}>
          <span className="afm"><Ic n="shopping-bag" /></span><span className="an">Shopping</span>
        </button>
        <div className="gside">
          <button className={'nv ar ' + (X.isGift() && (rail || !S.giftPerson) ? 'on' : '')} data-act="gift" {...tip('Gifts')} onClick={() => go({ act: 'gift' })}>
            <span className="afm"><Ic n="gift" /></span><span className="an">Gifts</span>
            {X.people().length > 0 && <span className="afold" role="button" tabIndex={0} aria-label={S.giftFold ? 'Show people' : 'Hide people'} aria-expanded={!S.giftFold} onClick={foldGifts} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); foldGifts(e) } }}><Ic n={S.giftFold ? 'chevron-right' : 'chevron-down'} px={14} /></span>}
          </button>
          {!rail && plusPerson}
        </div>
        {!rail && !S.giftFold && (X.people().length > 0 || S.giftNewPerson === 'side') && (
          <div className="ppills gpeople" aria-label="People">
            {X.people().map(q => S.giftRenameSide === q.id
              ? <input key={q.id} className="ppill gpin" defaultValue={q.name} aria-label="Name" autoFocus onBlur={e => { const v = e.target.value.trim(); S.giftRenameSide = null; if (v && v !== q.name) X.renamePerson(q.id, v); else redraw() }} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = q.name; e.target.blur() } }} />
              : <button key={q.id} className={'ppill' + (X.isGift() && S.giftPerson === q.id ? ' on' : '')} data-gdrop={'person:' + q.id} {...tip(q.name)} onClick={() => X.goGift(q.id)}
                  onContextMenu={e => { e.preventDefault(); setPop({ rect: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }, align: 'left', label: q.name, items: [
                    { label: 'Rename', icon: 'pencil', act: () => { S.giftRenameSide = q.id; redraw() } },
                    { label: 'Delete ' + q.name, icon: 'trash-2', danger: true, act: () => X.deletePerson(q.id) },
                  ] }) }}>
                  <Av p={q} size="xs" /><span>{q.name}</span>
                </button>)}
            {S.giftNewPerson === 'side' && <input className="ppill gpin" placeholder="Name" aria-label="New person" autoFocus onBlur={e => { const v = e.target.value.trim(); S.giftNewPerson = null; if (v) X.addPerson(v).then(id => id && X.goGift(id)); else redraw() }} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = ''; e.target.blur() } }} />}
          </div>
        )}
        {arRows.map(({ a, d }) => (
          <button key={a.id} className={'nv ar ' + (d ? 'kid ' : '') + (openA && (rail ? X.topAreaOf(openA.id) : openA).id === a.id ? 'on' : '')} data-area={a.id} style={{ paddingLeft: 8 + d * 20 }} {...tip(a.name)} onClick={() => go({ area: a.id })}>
            <span className="afm" dangerouslySetInnerHTML={{ __html: X.folderSVG(a) }}></span><span className="an">{a.name}</span>
            {kidsOf[a.id] && <span className="afold" role="button" tabIndex={0} aria-label={S.areaFold.has(a.id) ? 'Show sub-areas' : 'Hide sub-areas'} aria-expanded={!S.areaFold.has(a.id)} onClick={e => fold(e, a.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fold(e, a.id) } }}><Ic n={S.areaFold.has(a.id) ? 'chevron-right' : 'chevron-down'} px={14} /></span>}
            {!a.kind && <b>{cnt[a.id] || 0}</b>}
          </button>
        ))}
        {rail && plus}
        {!rail && tops.length > 6 && <More k="areas" all={S.areasAll} rest={tops.length - 6} onClick={() => toggle('areasAll')} />}
      </div>
      <div className="blk">
        <div className="lab"><Ic n="clock" />Horizons</div>
        {S.horizons.map(h => (
          <button key={h.id} {...tip(h.name)} className={'nv ' + (f.horizon === h.id && !f.area ? 'on' : '')} data-hor={h.id} onClick={() => go({ hor: h.id })}>
            <Ic n={horIcon(h.name)} />{h.name}
          </button>
        ))}
      </div>
      <div className="blk">
        <div className="lab" id="sidetags"><Ic n="tag" />Tags</div>
        {rail && <button className="nv" {...tip('Tags')} onClick={showTags}><Ic n="tag" />Tags</button>}
        <div className="pills">
          {tagShow.map(t => (
            <button key={t} className={`pill ${X.tagClass(t)}${f.tag === t ? ' on' : ''}`} data-tag={t} onClick={() => go({ tag: t })}>
              {t}<em className="pn">{ownTags[t] || 0}</em>
            </button>
          ))}
        </div>
        {!rail && tagList.length > 10 && <More k="tags" all={S.tagsAll} rest={tagList.length - 10} onClick={() => toggle('tagsAll')} />}
      </div>
      {imp.length > 0 && (
        <div className="blk">
          <Nv on={f.imported && !f.tag} act="imported" icon="inbox" label="Imported" n={imp.length} onGo={go} />
          {f.imported && folderRows.map(([t, n]) => (
            <button key={t} className={'nv sub ' + (f.tag === t ? 'on' : '')} data-impfolder={t} onClick={() => go({ impfolder: t })}>{t}<b>{n}</b></button>
          ))}
        </div>
      )}
      <button className={'mng' + (X.isSettings() ? ' on' : '')} {...tip('Settings')} data-act="settings" onClick={() => go({ act: 'settings' })}><Ic n="settings" />Settings</button>
      <Pop pop={pop} close={closePop} />
      {rail && <Tip />}
    </>
  )
}
