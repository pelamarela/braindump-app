import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { L } from '../core/start.js'
import { allLists, keyOf, listByKey, setList } from '../lists/data.js'
import { moveToList } from '../common/ItemMenu.jsx'
import { subCall } from './subs.js'
import { rem, useRem } from '../rem/data.js'
import Artifact from '../art/Art.jsx'
import { Ic, AreaMark } from '../common/bits.jsx'
import { Button } from '../ui/ui.jsx'
import { Thumb } from '../library/Library.jsx'
import TagInput from '../common/TagInput.jsx'
import When, { euDate } from '../cal/When.jsx'
import { tok, fam } from '../design/tokens.js'

// The item panel: head (kind, Send to Claude, Turn into task list, Pin, Full size, Delete, Close), picture,
// title, the note with its formatting toolbar, a task's subtasks or a list's tasks, Details (due, date,
// Areas, Horizon, Tasks, Tags), Related, Open board. Same as the old openPanel, renderSubs and renderPlist.
// The panel is drawn fresh each time it is opened (as before); the note editor itself is the old one
// (setupRTE), started on the freshly drawn note.

const RTE_COLORS = [tok('ink'), tok('muted'), ...['pink','red','orange','yellow','green','teal','blue','purple'].map(f => fam(f, 'dark'))]
const RTE_HILITES = [tok('sticky'), ...['pink', 'green', 'blue', 'purple', 'orange', 'grey'].map(f => fam(f, 'light'))]
const Sep = () => <span className="sep"></span>
const Ico = ({ n, px }) => <span className="ico" style={px ? { '--i': `url(/icons/${n}.svg)`, width: px, height: px } : { '--i': `url(/icons/${n}.svg)` }}></span>

// the toolbar's pieces live out here, so a redraw of the panel never rebuilds the buttons the editor set up
const B = ({ cmd, icon, tip }) => <button type="button" data-cmd={cmd} title={tip} aria-label={tip.replace(/ \(.*/, '')}><Ic n={icon} px={16} /></button>
const Pal = ({ cmd, list, none }) => (
  <div className="rpal" data-pal={cmd} hidden>
    {list.map(c => <button key={c} type="button" className="sw" data-sw={c} data-for={cmd} style={{ background: c }} aria-label={c}></button>)}
    <button type="button" className="sw none" data-sw="" data-for={cmd} title={none} aria-label={none}>×</button>
  </div>
)
const mac = /Mac|iPhone|iPad/.test(navigator.platform), K = mac ? '⌘' : 'Ctrl+'
export function RteBar() {
  return (
    <div className="rtb" role="toolbar" aria-label="Text formatting">
      <div className="rrow">
        <B cmd="undo" icon="undo-2" tip={'Undo (' + K + 'Z)'} /><B cmd="redo" icon="redo-2" tip={'Redo (' + K + (mac ? '⇧Z' : 'Y') + ')'} /><Sep />
        <select className="rteblock" title="Text style" aria-label="Text style"><option value="div">Normal</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option></select><Sep />
        <B cmd="bold" icon="bold" tip={'Bold (' + K + 'B)'} /><B cmd="italic" icon="italic" tip={'Italic (' + K + 'I)'} /><B cmd="underline" icon="underline" tip={'Underline (' + K + 'U)'} /><B cmd="strikeThrough" icon="strikethrough" tip={'Strikethrough (' + K + '⇧X)'} /><Sep />
        <B cmd="color" icon="baseline" tip="Text colour" /><B cmd="hilite" icon="highlighter" tip="Highlight" /><Sep />
        <B cmd="clear" icon="remove-formatting" tip="Clear formatting" />
      </div>
      <div className="rrow">
        <B cmd="ul" icon="list" tip={'Bulleted list (' + K + '⇧8)'} /><B cmd="ol" icon="list-ordered" tip={'Numbered list (' + K + '⇧7)'} /><B cmd="cl" icon="list-checks" tip={'Checklist (' + K + '⇧9)'} /><Sep />
        <B cmd="outdent" icon="list-indent-decrease" tip="Decrease indent (⇧Tab)" /><B cmd="indent" icon="list-indent-increase" tip="Increase indent (Tab)" /><Sep />
        <B cmd="justifyLeft" icon="align-left" tip="Align left" /><B cmd="justifyCenter" icon="align-center" tip="Align centre" /><B cmd="justifyRight" icon="align-right" tip="Align right" /><B cmd="justifyFull" icon="align-justify" tip="Justify" /><Sep />
        <B cmd="link" icon="link" tip={'Link (' + K + 'K)'} /><B cmd="unlink" icon="unlink" tip="Remove link" /><Sep />
        <B cmd="quote" icon="quote" tip="Quote" /><B cmd="hr" icon="minus" tip="Divider line" /><B cmd="acc" icon="list-collapse" tip="Collapsible section" /><B cmd="file" icon="paperclip" tip="Add image or file" />
      </div>
      <Pal cmd="color" list={RTE_COLORS} none="Default colour" /><Pal cmd="hilite" list={RTE_HILITES} none="No highlight" />
      <input type="file" className="rtefile" aria-label="Add image or file" multiple hidden />
    </div>
  )
}

// the line on the closed Details: due, Areas, Horizon, how many tags
function MetaLine({ i }) {
  const X = L(), S = X.S
  const du = i.due ? X.dueInfo(i.due) : null, hz = S.horizons.find(h => h.id === i.horizon_id)
  const bits = [du && <span className={i.kind === 'todo' && !i.done ? du.cls : ''}>{du.txt}</span>, <span>{X.areaNames(i)}</span>, hz && <span>{hz.name}</span>, i.tags.length > 0 && <span>{`${i.tags.length} ${i.tags.length === 1 ? 'tag' : 'tags'}`}</span>].filter(Boolean)
  return <><span className="mlab">Details</span>{bits.map((b, k) => <Fragment key={k}>{k > 0 && <i>·</i>}{b}</Fragment>)}</>
}

// a task's subtasks; one at a time can show its own note, with its own toolbar
function Subs({ id }) {
  const X = L(), S = X.S, i = X.item(id)
  const [v, redraw] = useReducer(x => x + 1, 0)
  const box = useRef(null)
  useEffect(() => { window.__panelSubs = () => flushSync(redraw); return () => { delete window.__panelSubs } }, [])
  const subs = (i && i.subs) || [], dn = subs.filter(x => x.done).length
  const open = subs.find(x => x.id === S.subOpen)
  useLayoutEffect(() => {
    const ed = box.current && box.current.querySelector('#sed'); if (!ed || !open) return
    X.setupRTE(ed, null, { body: open.body }, ed.closest('.sbody'), body => {
      open.body = body; subCall(id, 'PATCH', open.id, { body })
      const b = box.current && box.current.querySelector(`[data-sexp="${open.id}"]`); if (b) b.classList.toggle('hasn', !!X.bodyPlain(body).trim())
    })
  }, [v, open && open.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!i) return null
  return (
    <div className="subs" id="subs" ref={box}>
      <div className="h2">Subtasks{subs.length > 0 && <>{' '}<em>{`${dn}/${subs.length}`}</em></>}</div>
      {subs.map(x => (
        <div key={x.id} className={'srow' + (x.done ? ' isdone' : '') + (S.subOpen === x.id ? ' open' : '')}>
          <div className="shead">
            <button className={'tcheck ' + (x.done ? 'done' : '')} data-stick={x.id} aria-label={'Done: ' + x.title} aria-pressed={x.done ? 'true' : 'false'}></button>
            <input key={v + ':' + x.title} className="stitle" data-stitle={x.id} aria-label="Subtask title" defaultValue={x.title} />
            <button className={'sexp' + (X.bodyPlain(x.body).trim() ? ' hasn' : '')} data-sexp={x.id} aria-label={'Note for ' + x.title} aria-expanded={S.subOpen === x.id ? 'true' : 'false'} title="Note"><Ico n="chevron-down" /></button>
            <button className="x" data-srm={x.id} aria-label={'Remove subtask ' + x.title}><Ic n="x" px={14} /></button>
          </div>
          {S.subOpen === x.id && <div className="sbody" key={v}><RteBar /><div className="ptext rte" contentEditable suppressContentEditableWarning id="sed" dangerouslySetInnerHTML={{ __html: X.bodyHTML(x.body) }}></div></div>}
        </div>
      ))}
      <div className="addsub"><span className="tcheck ghost"></span><input id="subin" placeholder="Add a subtask" aria-label="Add a subtask" autoComplete="off" /></div>
    </div>
  )
}

// a task list's own tasks, open first, with an add row
function Plist({ id }) {
  const X = L()
  const [, redraw] = useReducer(x => x + 1, 0)
  useEffect(() => { window.__panelPlist = () => flushSync(redraw); return () => { delete window.__panelPlist } }, [])
  useRem()
  const ts = [...X.listTasks(id), ...rem.items.filter(i => keyOf(i) === 'i:' + id)], open = ts.filter(t => !t.done).sort(X.taskOrder), done = ts.filter(t => t.done)
  return (
    <div className="plist" id="plist">
      <div className="h2">Tasks{ts.length > 0 && <>{' '}<em>{`${done.length}/${ts.length}`}</em></>}</div>
      {[...open, ...done].map(t => t.rem ? (
        <div key={t.id} data-rem={t.id} className={'srow' + (t.done ? ' isdone' : '')}>
          <div className="shead"><button className={'tcheck ' + (t.done ? 'done' : '')} data-remtick={t.id} aria-label={'Done: ' + t.title} aria-pressed={!!t.done}></button><button className="lopen">{t.title}</button></div>
        </div>
      ) : (
        <div key={t.id} data-task={t.id} className={'srow' + (t.done ? ' isdone' : '')}>
          <div className="shead"><button className={'tcheck ' + (t.done ? 'done' : '')} data-ltick={t.id} aria-label={'Done: ' + t.title} aria-pressed={t.done ? 'true' : 'false'}></button><button className="lopen" data-lopen={t.id}>{t.title}</button></div>
        </div>
      ))}
      <div className="addsub"><span className="tcheck ghost"></span><input id="plistin" placeholder="Add a task" aria-label="Add a task" autoComplete="off" /></div>
    </div>
  )
}

function Body({ id, i }) {
  const X = L(), ref = useRef(null)
  const [html] = useState(() => X.bodyHTML(i.body))
  useLayoutEffect(() => {
    if (ref.current && ref.current.classList.contains('rte')) X.setupRTE(ref.current, id, i, document.getElementById('panel'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (i.kind === 'note' || i.kind === 'todo') return (
    <>
      <RteBar />
      <div className="ptext rte" contentEditable suppressContentEditableWarning id="pbody" role="textbox" aria-multiline="true" aria-label="Note" data-ph="Add a note" ref={ref} dangerouslySetInnerHTML={{ __html: html }}></div>
    </>
  )
  const save = e => { const t = e.target.innerText.replace(/\n$/, ''); if (t !== i.body) { X.patch(id, { body: t }); X.refreshLists() } }
  return <div className="ptext" contentEditable="plaintext-only" suppressContentEditableWarning id="pbody" role="textbox" aria-multiline="true" aria-label="Note" ref={ref} onBlur={save}>{i.body}</div>
}

// the calendar opens under the field, on its right edge
const calAt = el => { const b = el.getBoundingClientRect(); return { left: b.right - 336, right: b.right - 344, top: b.bottom + 8, bottom: b.bottom } }

function PanelBody({ id }) {
  const X = L(), S = X.S, i = X.item(id)
  const [sure, setSure] = useState(false)
  const timer = useRef(null)
  const [when, setWhen] = useState(null), [, redraw] = useReducer(x => x + 1, 0)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!i) return null
  const open = () => X.openPanel(id)
  const areaOpts = X.areaRows().filter(({ a }) => !X.areasOf(i).includes(a.id))
  const rel = i.links.map(X.item).filter(Boolean)
  const showBody = i.kind === 'note' || i.kind === 'todo' || i.body
  const art = i.kind === 'artifact'
  const kicker = (i.brand ? i.brand + ' · ' : '') + X.KIND_NAME[i.kind] + (i.price ? ' · ' + i.price : '')

  const send = () => {
    const text = (i.title + '\n\n' + X.bodyPlain(i.body)).trim()
    const url = 'https://claude.ai/new?q=' + encodeURIComponent(text.slice(0, 5000))
    if (text.length > 5000 && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {})
    window.openOut(url)
  }
  const toList = async () => {
    const pb = document.getElementById('pbody'); if (pb && pb.isContentEditable) pb.blur() // the editor saves on blur, so the note text here is the latest
    const r = await X.api('POST', '/api/items/' + id + '/to-list', { body: X.item(id).body }); if (!r || !r.ok) return
    const st = await X.api('GET', '/api/state'); if (st && st.items) S.items = st.items
    open(); X.refreshLists()
  }
  // delete: the first click arms the button for 3 seconds, the second deletes
  const del = () => {
    if (sure) { clearTimeout(timer.current); X.delItem(id); return }
    setSure(true); timer.current = setTimeout(() => { if (S.sel === id) open() }, 3000)
  }
  const title = {
    onBlur: e => { const t = e.target.textContent.trim(); if (t && t !== i.title) { X.patch(id, { title: t }); X.refreshLists() } else e.target.textContent = i.title },
    onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } },
  }
  const titleEl = <h2 className="ptitle" contentEditable="plaintext-only" suppressContentEditableWarning id="ptitle" role="textbox" aria-label="Title" {...title}>{i.title}</h2>
  const addTag = t => {
    if (!S.tags.some(x => x.name === t)) S.tags.push({ id: null, name: t })
    if (!i.tags.includes(t)) X.patch(id, { tags: [...i.tags, t] })
    open(); X.refreshLists(); setTimeout(() => { const f = document.getElementById('ptagin'); if (f) f.focus() }, 0)
  }

  return (
    <>
      <div className="phead">
        {art ? <h2 className="arttitle" contentEditable="plaintext-only" suppressContentEditableWarning id="ptitle" role="textbox" aria-label="Title" {...title}>{i.title}</h2>
          : <span className="kicker" style={{ justifyContent: 'flex-start' }}>{kicker}</span>}
        <span className="acts">
          {i.kind !== 'todo' && i.kind !== 'list' && <Button kind={i.done ? undefined : 'plain'} icon="check" id="pdone" aria-pressed={i.done ? 'true' : 'false'} title={i.done ? 'Mark as not done' : undefined} onClick={async () => { await X.patch(id, { done: !i.done }); X.renderSide(); X.refreshLists(); open() }}>{i.done ? 'Done' : 'Mark as done'}</Button>}
          {(i.kind === 'note' || i.kind === 'todo') && <button className="ib" id="psend" aria-label="Send to Claude" title="Send to Claude" onClick={send}><Ico n="sparkles" px={16} /></button>}
          {i.kind === 'note' && <button className="ib" id="ptolist" aria-label="Turn into task list" title="Turn into task list" onClick={toList}><Ic n="list-todo" px={16} /></button>}
          {art && <button className="ib" id="pout" aria-label="Open in browser" title="Open in browser" onClick={() => window.openOut(i.url)}><Ic n="external-link" px={16} /></button>}
          {art && <button className="ib" id="pinfo" aria-label="Details" title={S.artInfo ? 'Hide details' : 'Show details'} aria-pressed={S.artInfo ? 'true' : 'false'} onClick={() => { S.artInfo = !S.artInfo; open() }}><Ic n="panel-right" px={16} /></button>}
          <button className={'ib' + (i.pinned ? ' pinned' : '')} id="ppin" aria-label="Pin" title={i.pinned ? 'Unpin' : 'Pin'} onClick={async () => { await X.patch(id, { pinned: !i.pinned }); X.renderSide(); X.renderBody(); open() }}><Ic n="pin" px={16} /></button>
          {!art && <button className="ib" id="pfull" aria-expanded={S.pfull ? 'true' : 'false'} aria-label={S.pfull ? 'Shrink to side panel' : 'Open full size'} title={S.pfull ? 'Shrink to side panel' : 'Open full size'} onClick={() => { S.pfull = !S.pfull; open() }}><Ic n={S.pfull ? 'minimize-2' : 'maximize-2'} px={16} /></button>}
          <button className={'ib' + (sure ? ' sure' : '')} id="pdel" aria-label="Delete" onClick={del}>
            {sure
              ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
              : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>}
          </button>
          <button id="pclose" aria-label="Close" onClick={() => X.closePanel()}><Ic n="x" px={16} /></button>
        </span>
      </div>
      <div className={'pbody' + (art ? ' artbody' : '')}>
        {art && <Artifact i={i} />}
        {!art && i.image && <img className="ph" src={i.image} alt="" />}
        {i.kind === 'todo'
          ? <div className="ptask"><button className={'tcheck ' + (i.done ? 'done' : '')} id="ptick" aria-label="Mark done" aria-pressed={i.done ? 'true' : 'false'} onClick={() => { X.patch(id, { done: !i.done }); X.refreshLists(); open() }}></button>{titleEl}</div>
          : !art && titleEl}
        {(i.kind === 'bookmark' || i.kind === 'image') && i.url && !X.ownFile(i.url) && <a className="olink" href={i.url} target="_blank" rel="noopener">Open link</a>}
        {showBody && <Body id={id} i={i} />}
        {i.kind === 'todo' && <Subs id={id} />}
        {i.kind === 'list' && <Plist id={id} />}
        {(!art || S.artInfo) && <details className="meta" id="pmeta" open={!!(S.metaOpen || S.pfull)} onToggle={e => { S.metaOpen = e.target.open }}>
          <summary><MetaLine i={i} /></summary>
          <div className="field"><label htmlFor="pwhen">When</label>
            {/* a dropdown with the Horizons; "Pick a date" opens the calendar, and once there is a date the field is that calendar */}
            {i.due
              ? <button className="fld" id="pwhen" aria-haspopup="dialog" aria-expanded={!!when} onClick={e => setWhen(calAt(e.currentTarget))}><span>{euDate(i.due)}</span><Ic n="calendar" px={16} /></button>
              : <select id="pwhen" aria-label="When" className={'fld' + (i.horizon_id != null ? '' : ' none')} value={i.horizon_id ?? ''} onChange={e => {
                  const v = e.target.value; if (v === 'date') { setWhen(calAt(e.currentTarget)); redraw(); return }
                  X.patch(id, { horizon_id: v ? +v : null }); X.refreshLists(); redraw()
                }}>
                  <option value="">No date</option>
                  {S.horizons.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
                  <option value="date">Pick a date</option>
                </select>}
            {when && <When dateOnly id={id} rect={when} close={() => setWhen(null)} changed={redraw} />}
          </div>
          {i.rem && i.due && <div className="field"><label>Hour</label><input type="time" id="phour" aria-label="Hour" defaultValue={i.time || ''} className={'fld' + (i.time ? '' : ' empty')} onBlur={e => { const t = e.target.value || null; if (t !== (X.item(id).time || null)) X.patch(id, { due: X.item(id).due, time: t }) }} /></div>}
          {i.rem && i.repeats && <div className="field"><label>Repeats</label><span>Set in Reminders</span></div>}
          {i.kind === 'todo' && <div className="field"><label>List</label>
            <select className="fld" id="plist-of" aria-label="List" value={keyOf(i)} onChange={async e => { const l = listByKey(e.target.value); if (l) { await moveToList(i, l, e.target.getBoundingClientRect()); if (S.sel === id && X.item(id)) open() } }}>
              {allLists().filter(l => l.writable || l.key === keyOf(i)).map(l => <option key={l.key} value={l.key}>{l.name}</option>)}
            </select>
          </div>}
          <div className="field"><label>Date</label><input type="date" id="pdate" aria-label="Date" defaultValue={X.dateInput(i.created_at)} className="fld" onChange={e => { const t = e.target.value && new Date(e.target.value + 'T12:00:00').getTime(); if (t) { X.patch(id, { created_at: t }); X.refreshLists() } }} /></div>
          <div className="field" style={{ alignItems: 'start' }}><label style={{ paddingTop: 5 }}>Area</label>
            <div className="fbox f-tags tagedit areaedit" id="pareas" onClick={async e => { const b = e.target.closest('[data-arm]'); if (!b) return; await X.patch(id, { areas: X.areasOf(i).filter(a => a !== +b.dataset.arm) }); open(); X.refreshLists() }}>
              {X.areasOf(i).map(a => <span key={a} className="tag pill"><AreaMark id={a} px={12} />{X.areaName(a)}<button data-arm={a} aria-label={'Remove from ' + X.areaName(a)}><Ic n="x" px={14} /></button></span>)}
              <select data-find="Area" id="parea" aria-label="Add to an Area" defaultValue="" onChange={async e => { if (!e.target.value) return; await X.patch(id, { areas: [...X.areasOf(i), +e.target.value], in_import: false }); open(); X.refreshLists() }}>
                <option value="">Add area</option>
                {areaOpts.map(({ a, d }) => <option key={a.id} value={a.id}>{'— '.repeat(d) + a.name}</option>)}
              </select>
            </div>
          </div>
          {i.kind === 'list' && (
            [['Home', 'off_home', 'Show on Home', 'Hide from Home'], ['Tasks', 'hide_tasks', 'Show in Tasks', 'Hide from Tasks']].map(([n, k, yes, no]) => (
              <div key={k} className="field"><label>{n}</label>
                <select className="fld" id={'p' + k} aria-label={yes} value={i[k] ? '1' : ''} onChange={async e => { await setList({ kind: 'item', id }, { [k]: !!e.target.value }); redraw() }}>
                  <option value="">{yes}</option><option value="1">{no}</option>
                </select>
              </div>
            ))
          )}
          <div className="field" style={{ alignItems: 'start' }}><label style={{ paddingTop: 5 }}>Tags</label>
            <div className="fbox f-tags tagedit" id="ptags" onClick={e => { const b = e.target.closest('[data-rm]'); if (b) { X.patch(id, { tags: i.tags.filter(t => t !== b.dataset.rm) }); open(); X.refreshLists() } }}>
              {i.tags.map(t => <span key={t} className={'tag pill ' + X.tagClass(t)}>{t}<button data-rm={t} aria-label={'Remove tag ' + t}><Ic n="x" px={14} /></button></span>)}
              <TagInput id="ptagin" has={i.tags} add={addTag} />
            </div>
          </div>
        </details>}
        {!art && rel.length > 0 && <><div className="h2">Related</div>{rel.map(r => <div key={r.id} className="rel" data-id={r.id} onClick={() => X.openPanel(r.id)}><Thumb i={r} cls="th" /><div>{r.title}</div></div>)}</>}
        {i.kind === 'board' && <div style={{ marginTop: 20 }}><Button id="openboard" onClick={() => X.openBoard(id)}>Open board</Button></div>}
      </div>
    </>
  )
}

// drawn fresh on every open (the key changes), as the old panel was rebuilt each time
export default function Panel({ id, v }) {
  return <PanelBody key={v} id={id} />
}
