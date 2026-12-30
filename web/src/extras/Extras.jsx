import TagInput from '../common/TagInput.jsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import { Button, Chip, DeleteButton, FieldBox, Input, Labelled, Seg, Select, Switch } from '../ui/ui.jsx'
import { BrandTabs } from '../brand/Brand.jsx'
import FolderDesigner from './FolderDesigner.jsx'

// The last small parts: filters and view switch, their little menus, pick-several, Area settings,
// and the lists inside Add. Same as the old renderChips, showPop, renderBulk, renderAreaSet
// and fillAddMeta.

// a word in the bar that becomes an icon when the filters need its room (styles.css, .fword)
const Word = ({ icon, children }) => <><span className="fword">{children}</span><span className="fpic"><Ic n={icon} px={16} /></span></>
const FChip = ({ k, label, val, txt, off }) => <Chip menu on={!!val} data-chip={k} disabled={off} title={val ? `${label}: ${txt}` : undefined}>{val ? txt : label}</Chip>

export function Chips() {
  const X = L(), S = X.S, f = S.f
  if (X.isBrand()) return <BrandTabs />
  // the page's own Area, Horizon or tag is not a filter on it, and an opened Area has its Horizons and tags as pills under the title;
  // a filter with nothing to choose is grey but keeps its place
  const page = X.pageIs(), find = S.f.q.trim() || S.ask
  const list = [['area', 'Area', f.area && X.areaName(f.area)], ['kind', 'Type', f.kind && X.TYPE_NAME[f.kind]], ['horizon', 'When', f.horizon && X.hName(f.horizon)], ['tag', 'Tag', f.tag], ['added', 'Added', f.added && X.addedName(f.added)]]
    .filter(([k]) => k !== page && !(page === 'area' && (k === 'horizon' || k === 'tag')))
  const nAct = list.filter(x => x[2]).length
  return (
    <>
      <span className="fslot"><Button kind="plain" icon="sliders-horizontal" n={nAct} className="ftog" data-ftoggle="" aria-label={nAct ? `Filters, ${nAct} on` : 'Filters'} aria-expanded={!!S.fOpen}><span className="fl">Filters</span></Button></span>
      <span className={'fchips' + (S.fOpen ? ' open' : '')}>
        <span className="flab"><Ic n="sliders-horizontal" />Filters</span>
        {list.map(([k, label, v]) => <FChip key={k} k={k} label={label} val={v} txt={v} off={!v && !!S.fOpen && !X.filterOpts(k).length} />)}
        <Button kind="text" className="fclr" data-chip="clear" disabled={!nAct}>Clear</Button>
      </span>
      {/* sorting, picking and the view sit at the right end; the filters open between, all on one line */}
      <span className="fview">
        <Seg className="seg" label="View" attr="data-v" at={S.view} list={[['grid', 'Grid', 'layout-grid'], ['list', 'List', 'list']]} />
        {!find && <Button kind="plain" menu hold={<Word icon="arrow-down-wide-narrow">Newest</Word>} data-chip="sort" title={S.sort === 'oldest' ? 'Oldest first' : 'Newest first'} aria-label={S.sort === 'oldest' ? 'Sorted by oldest first' : 'Sorted by newest first'}><Word icon={S.sort === 'oldest' ? 'arrow-up-narrow-wide' : 'arrow-down-wide-narrow'}>{S.sort === 'oldest' ? 'Oldest' : 'Newest'}</Word></Button>}
        <Button kind={S.selMode ? undefined : 'plain'} aria-pressed={!!S.selMode} aria-label={S.selMode ? 'Done' : 'Select'} title={S.selMode ? 'Done' : 'Select'} hold={<Word icon="list-checks">Select</Word>} data-chip="select"><Word icon={S.selMode ? 'check' : 'list-checks'}>{S.selMode ? 'Done' : 'Select'}</Word></Button>
      </span>
    </>
  )
}

export const Pop = ({ opts, cur }) => opts.map(([v, t]) => <button key={v} data-val={v}>{t}{cur === v && <span className="tick"><Ic n="check" px={16} /></span>}</button>)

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
        <Labelled label="Inside"><Select data-find="Area" id="asParent" defaultValue={a.parent_id != null ? String(a.parent_id) : ''} onChange={async e => { X.setTaxonomy(await X.api('PATCH', '/api/areas/' + id, { parent_id: e.target.value ? +e.target.value : null })); X.render(); again() }}>
          <option value="">Top level</option>
          {opts.map(({ a: x, d }) => <option key={x.id} value={x.id}>{'— '.repeat(d) + x.name}</option>)}
        </Select></Labelled>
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
        <DeleteButton sure={sure} icon="trash-2" id="asDel" onClick={del} ask={a.kind === 'brand' ? 'Delete with all its files?' : a.kind ? 'Delete this page?' : 'Delete? Items move up'} />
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
        <FieldBox><TagInput id="btag" has={Object.keys(cnt).filter(t => cnt[t] === n)} add={t => document.getElementById('bpop').dispatchEvent(new CustomEvent('addtag', { detail: t }))} /></FieldBox>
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
