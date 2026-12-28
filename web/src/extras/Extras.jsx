import TagInput from '../common/TagInput.jsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { Button, Chip, Input, Labelled, Switch } from '../ui/ui.jsx'
import { BrandTabs } from '../brand/Brand.jsx'
import FolderDesigner from './FolderDesigner.jsx'

// The last small parts: filters and view switch, their little menus, pick-several, Manage, Area settings,
// and the lists inside Add. Same as the old renderChips, showPop, renderBulk, renderManage, renderAreaSet
// and fillAddMeta.

const Pin = () => <span className="ico" style={{ '--i': 'url(/icons/pin.svg)' }}></span>
const FChip = ({ k, label, val, txt }) => <Chip on={!!val} data-chip={k}>{val ? txt : label}<Ic n="chevron-down" px={16} /></Chip>

export function Chips() {
  const X = L(), S = X.S, f = S.f
  if (X.isBrand()) return <BrandTabs />
  const nAct = [f.area, f.kind, f.horizon, f.tag, f.date].filter(Boolean).length
  const vi = { grid: 'layout-grid', list: 'list' }
  return (
    <>
      <button className={'chip ftog' + (S.fOpen ? ' on' : '')} data-ftoggle="" aria-label="Filters" aria-expanded={String(!!S.fOpen)}><Ic n="sliders-horizontal" px={14} /><span className="fl">Filters</span>{nAct > 0 && <b>{nAct}</b>}</button>
      <span className={'fchips' + (S.fOpen ? ' open' : '')}>
        <span className="flab"><Ic n="sliders-horizontal" />Filters</span>
        <FChip k="area" label="Area" val={f.area} txt={X.areaName(f.area)} />
        <FChip k="kind" label="Kind" val={f.kind} txt={X.KIND_NAME[f.kind] || ''} />
        <FChip k="horizon" label="Horizon" val={f.horizon} txt={X.hName(f.horizon)} />
        <FChip k="tag" label="Tag" val={f.tag} txt={f.tag || ''} />
        <FChip k="date" label="Date" val={f.date} txt={X.dateLabel(f.date)} />
        <span className="spacer"></span>
        <button className="chip" data-chip="sort">{S.sort === 'oldest' ? 'Oldest' : 'Newest'}</button>
        <Chip on={!!S.selMode} data-chip="select">{S.selMode ? 'Done' : 'Select'}</Chip>
      </span>
      <span className="seg vsw">{['grid', 'list'].map(v => <button key={v} className={S.view === v ? 'on' : ''} data-v={v} aria-label={v}><Ic n={vi[v]} px={16} /></button>)}</span>
    </>
  )
}

export const Pop = ({ opts, cur }) => opts.map(([v, t]) => <button key={v} data-val={v}>{t}{cur === v && <span className="tick"><Ic n="check" px={16} /></span>}</button>)

// a name you can type in: it follows the data, but never while you are in the field
function Name({ v, ...rest }) {
  const el = useRef(null)
  useLayoutEffect(() => { if (el.current !== document.activeElement) el.current.value = v }, [v])
  return <input ref={el} defaultValue={v} {...rest} />
}

// The Manage page (opens like Notifications). Its clicks and dragging are in content/pageHandlers.js.
export function Manage() {
  const X = L(), S = X.S
  return (
    <div className="npage mpage">
      <header><h1>Manage</h1></header>
      <h2>Areas</h2>
      {X.areaRows(true).map(({ a, d }) => (
        <div key={a.id} className={'ed ' + (d ? 'sub' : '')} data-row={a.id} style={d > 1 ? { paddingLeft: 22 * d } : undefined}>
          <span className="grip" data-grip={a.id} title="Drag to move">⋮⋮</span>
          <button className="cmark" data-mfold={a.id} title="Folder" aria-label={'Folder for ' + a.name}><AreaMark id={a.id} px={24} /></button>
          <Name v={a.name} data-an={a.id} aria-label="Area name" />
          <button className={'pinb ' + (a.pinned ? 'on' : '')} data-pin={'area:' + a.id} title="Pin to top of sidebar" aria-label={'Pin ' + a.name} aria-pressed={a.pinned ? 'true' : 'false'}><Pin /></button>
          {!a.kind && <button className="x" data-sub={a.id} title="Add sub-area" aria-label={'Add sub-area to ' + a.name}><Ic n="plus" px={15} /></button>}
          <button className="x" data-rma={a.id} aria-label={'Remove area ' + a.name}><Ic n="x" px={14} /></button>
        </div>
      ))}
      <Button kind="text" className="madd" data-addarea="">Add area</Button><Button kind="text" className="madd" data-sortareas="">Sort A–Z</Button>
      <h2>Horizons</h2>
      {S.horizons.map(x => (
        <div key={x.id} className="ed" data-hrow={x.id}>
          <span className="grip" data-hgrip={x.id} title="Drag to move">⋮⋮</span>
          <Name v={x.name} data-hn={x.id} aria-label="Horizon name" />
          <button className={'pinb ' + (x.pinned ? 'on' : '')} data-pin={'hor:' + x.id} title="Pin to top of sidebar"><Pin /></button>
          <button className="x" data-rmh={x.id} aria-label={'Remove horizon ' + x.name}><Ic n="x" px={14} /></button>
        </div>
      ))}
      <Button kind="text" className="madd" data-addhor="">Add horizon</Button>
      <h2>Tags</h2>
      {S.tags.map(t => (
        <div key={t.id} className="ed" data-trow={t.id}>
          <span className="grip" data-tgrip={t.id} title="Drag to move">⋮⋮</span>
          <span className={'tdot pill ' + X.tagClass(t.name)}></span>
          <Name v={t.name} data-tn={t.id} aria-label="Tag name" />
          <button className={'pinb ' + (t.pinned ? 'on' : '')} data-pin={'tag:' + t.id} title="Pin to top of sidebar"><Pin /></button>
          <button className="x" data-rmt={t.id} aria-label={'Remove tag ' + t.name}><Ic n="x" px={14} /></button>
        </div>
      ))}
      <Button kind="text" className="madd" data-addtag="">Add tag</Button>
      <h2>Settings</h2>
      <div className="imp"><Button kind="plain" data-imp="notes">Import Apple Notes</Button><Button kind="plain" data-impfile="">Import Safari bookmarks…</Button><input type="file" id="impfile" accept=".html,.htm,.plist" hidden /></div>
      <p className="res">In Safari: File, Export, Bookmarks. Then pick the file here.</p>
      <p className="res" id="impres" role="status" aria-live="polite"></p>
    </div>
  )
}

export function AreaSet({ id }) {
  const X = L(), S = X.S, a = X.areaById(id)
  const name = useRef(null), timer = useRef(null), saveT = useRef(null)
  const [sure, setSure] = useState(false)
  const again = () => X.renderAreaSet(id)
  useLayoutEffect(() => {
    // a name saves when you leave the field, not on every letter
    const el = name.current
    const onChange = async e => { const v = e.target.value.trim(); if (!v) { e.target.value = a.name; return } X.setTaxonomy(await X.api('PATCH', '/api/areas/' + id, { name: v })); S.f.label = S.f.area === id ? v : S.f.label; X.render(); again() }
    el.addEventListener('change', onChange)
    return () => { el.removeEventListener('change', onChange); clearTimeout(timer.current) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const del = async () => {
    if (!sure) { setSure(true); timer.current = setTimeout(again, 3000); return }
    clearTimeout(timer.current); X.setTaxonomy(await X.api('DELETE', '/api/areas/' + id, a.parent_id != null ? { move_to: a.parent_id } : {})); await X.loadState(); X.closeAreaSet(); X.goHome()
  }
  // kept off Home by an Area it sits in
  let up = a.parent_id != null ? X.areaById(a.parent_id) : null; while (up && !up.off_home) up = up.parent_id != null ? X.areaById(up.parent_id) : null
  const main = a.parent_id != null ? X.areaById(a.parent_id) : null // the Area it sits in
  const save = async f => { X.setTaxonomy(await X.api('PATCH', '/api/areas/' + id, f)); X.render(); again() }
  const row = (name, on, at, flip, off) => <label className="asw"><span>{name}</span><Switch label={name} on={on} id={at} disabled={off} flip={flip} /></label>
  const opts = X.areaRows().filter(({ a: x }) => !X.descendants(id).has(x.id))
  return (
    <>
      <div className="ahead"><strong>{a.kind === 'brand' ? 'Guidebook settings' : 'Area settings'}</strong><Button kind="plain" id="asDone" onClick={() => X.closeAreaSet()}>Done</Button></div>
      <div className="arow">
        <Labelled label="Name"><Input id="asName" ref={name} defaultValue={a.name} /></Labelled>
        <Labelled label="Inside"><select className="fld" data-find="Area" id="asParent" defaultValue={a.parent_id != null ? String(a.parent_id) : ''} onChange={async e => { X.setTaxonomy(await X.api('PATCH', '/api/areas/' + id, { parent_id: e.target.value ? +e.target.value : null })); X.render(); again() }}>
          <option value="">Top level</option>
          {opts.map(({ a: x, d }) => <option key={x.id} value={x.id}>{'— '.repeat(d) + x.name}</option>)}
        </select></Labelled>
      </div>
      <div id="asFolder"><FolderDesigner design={X.areaDesign(a)} name={a.name} count={a.kind ? null : X.areaCounts()[id] || 0} onChange={design => {
        a.design = JSON.stringify(design); a.color = window.FOLDER.repColor(design)
        X.renderSide(); X.renderBody()
        clearTimeout(saveT.current); saveT.current = setTimeout(async () => { X.setTaxonomy(await X.api('PATCH', '/api/areas/' + id, { design, color: a.color })) }, 250)
      }}>
        <div className="aswl">
          {row('Pinned to the top', !!a.pinned, 'asPin', () => save({ pinned: a.pinned ? 0 : 1 }))}
          {!a.kind && row(up ? `Hidden from Home with ${up.name}` : 'Show on Home', !up && !a.off_home, 'asHome', () => save({ off_home: a.off_home ? 0 : 1 }), !!up)}
          {!a.kind && main && row('Show in ' + main.name, !a.off_parent, 'asMain', () => save({ off_parent: a.off_parent ? 0 : 1 }))}
        </div>
      </FolderDesigner></div>
      <div className="abtns">
        {!a.kind && <Button kind="plain" icon="folder-plus" id="asSub" onClick={async () => { X.setTaxonomy(await X.api('POST', '/api/areas', { name: 'New sub-area', parent_id: id })); await X.loadState(); X.render(); again() }}>Add sub-area</Button>}
        <Button kind={sure ? 'sure' : 'del'} icon="trash-2" id="asDel" onClick={del}>{!sure ? 'Delete' : a.kind === 'brand' ? 'Delete with all its files?' : a.kind ? 'Delete this page?' : 'Delete? Items move up'}</Button>
      </div>
    </>
  )
}

export function BulkBar() {
  const X = L(), S = X.S, n = S.multi.size, off = !n
  return (
    <>
      <span className="bn">{n ? n + ' selected' : 'Pick items'}</span><Button kind="text" size="sm" data-b="all">All</Button><span className="bsep"></span>
      <Button kind="text" size="sm" data-b="area" disabled={off}>Area</Button><Button kind="text" size="sm" data-b="horizon" disabled={off}>Horizon</Button><Button kind="text" size="sm" data-b="tags" disabled={off}>Tags</Button><Button kind="text" size="sm" data-b="rename" disabled={off}>Rename</Button><Button kind="text" size="sm" className="danger" data-b="delete" disabled={off}>Delete</Button><span className="bsep"></span><Button kind="text" size="sm" data-b="done">Close</Button>
    </>
  )
}

export function BulkPop({ k, list }) {
  const X = L(), S = X.S, n = list.length
  if (k === 'area') return <><h6>{`Move ${n} to`}</h6><div className="bl">{X.areaRows().map(({ a, d }) => <button key={a.id} data-area={a.id} style={{ paddingLeft: 10 + d * 14 }}><AreaMark id={a.id} px={14} />{' ' + a.name}</button>)}</div></>
  if (k === 'horizon') return <><h6>Set horizon</h6><div className="bl"><button data-hor="">None</button>{S.horizons.map(h => <button key={h.id} data-hor={h.id}>{h.name}</button>)}</div></>
  if (k === 'tags') {
    const cnt = {}; list.forEach(i => i.tags.forEach(t => { cnt[t] = (cnt[t] || 0) + 1 }))
    return (
      <>
        <h6>{`Add a tag to ${n}`}</h6>
        <div className="fbox"><TagInput id="btag" has={Object.keys(cnt).filter(t => cnt[t] === n)} add={t => document.getElementById('bpop').dispatchEvent(new CustomEvent('addtag', { detail: t }))} /></div>
        {Object.keys(cnt).length > 0 && <><h6>Remove</h6><div className="bt">{Object.keys(cnt).sort().map(t => <span key={t} className={'tag pill ' + X.tagClass(t)}>{t + ' '}<small>{cnt[t]}</small><button data-rmtag={t}><Ic n="x" px={14} /></button></span>)}</div></>}
      </>
    )
  }
  if (k === 'rename') return <><h6>{`Rename ${n}`}</h6><Labelled label="Find"><Input id="rfind" /></Labelled><Labelled label="Replace with"><Input id="rrep" /></Labelled><Labelled label="Add before"><Input id="rpre" /></Labelled><Labelled label="Add after"><Input id="rpost" /></Labelled><div className="rprev" id="rprev"></div><Button className="wide" data-go="rename">Rename</Button></>
  return <><h6>{`Delete ${n} item${n > 1 ? 's' : ''}?`}</h6><p>This cannot be undone.</p><Button kind="sure" className="wide" data-go="delete">Delete</Button></>
}

export const AddPills = ({ areas }) => { const X = L(); return areas.map(a => <span key={a} className="tag pill"><AreaMark id={a} px={12} />{X.areaName(a)}<button type="button" data-arm={a} aria-label={'Remove ' + X.areaName(a)}><Ic n="x" px={14} /></button></span>) }
export const AddAreaOptions = ({ areas }) => {
  const X = L()
  return <><option value="">{areas.length ? 'Add area' : 'Claude chooses'}</option>{X.areaRows().filter(({ a }) => !areas.includes(a.id)).map(({ a, d }) => <option key={a.id} value={a.id}>{'— '.repeat(d) + a.name}</option>)}</>
}
export const HorizonOptions = () => <><option value="">None</option>{L().S.horizons.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</>
