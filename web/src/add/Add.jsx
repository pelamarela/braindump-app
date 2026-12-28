import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { L } from '../core/start.js'
import { RteBar } from '../panel/Panel.jsx'
import TagInput, { clean } from '../common/TagInput.jsx'
import { Ic } from '../common/bits.jsx'
import { isArtifact } from '../art/Art.jsx'
import { AddPills, AddAreaOptions, HorizonOptions } from '../extras/Extras.jsx'

// Add: a note, a to-do, a board or a Claude artifact (its link; it opens right away, which gives it its name and picture). The note box still uses the shared note editor engine.
const ic = (name, size) => ({ '--i': `url(/icons/${name}.svg)`, width: size, height: size })
const X_ = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
const PH = 'Type, paste, or drop here'
const SR = window.SpeechRecognition || window.webkitSpeechRecognition
const isUrl = v => /^https?:\/\/\S+$/.test(v)

export default function Add({ api }) {
  const [open, setOpen] = useState(false)
  const [kind, setKindS] = useState('note')
  const [areas, setAreas] = useState([])
  const [bad, setBad] = useState(false)
  const [tags, setTags] = useState([]), [round, setRound] = useState(0)
  const kindNow = useRef('note'), areasNow = useRef([]), full = useRef(false), keep = useRef({ html: '', text: '' }), rteState = useRef({ body: '' }), wired = useRef(false), rec = useRef(null)
  const title = useRef(null), ed = useRef(null), text = useRef(null), wrap = useRef(null), area = useRef(null), hor = useRef(null), due = useRef(null), mic = useRef(null)

  const rich = () => kindNow.current === 'note'
  const setKind = k => { kindNow.current = k; flushSync(() => setKindS(k)) }
  const setA = a => { areasNow.current = a; flushSync(() => setAreas(a)) }
  const focusBox = () => (rich() ? ed.current : text.current).focus()
  const close = () => { setBad(false); setOpen(false) }

  const save = async () => {
    const X = L(), r = rich(), el = ed.current
    const wantFull = full.current; full.current = false
    const k = kindNow.current
    const ownTitle = k === 'note' ? title.current.value.trim() : ''
    const v = (r ? el.innerText : text.current.value).trim() || (wantFull && !ownTitle ? 'Untitled' : '')
    if (!v && !ownTitle && k !== 'board') return
    if (k === 'artifact' && !isArtifact(v)) { setBad(true); text.current.focus(); return }
    // a note keeps its formatting: the first line is the title, the rest is the body
    let richBody = ''
    if (r && ownTitle) {
      // the title has its own row, so everything written below it is the body
      const h = X.cleanHTML(el.innerHTML)
      if (h.replace(/<[^>]*>/g, '').trim() || /<li|<img/.test(h)) richBody = X.RTE + h
    } else if (r) {
      const h = X.cleanHTML(el.innerHTML), tmp = document.createElement('div'); tmp.innerHTML = h
      const first = tmp.firstElementChild
      if (first && /^(DIV|P|H[1-6])$/.test(first.tagName) && first.textContent.trim() && !isUrl(v) && (tmp.children.length > 1 || tmp.querySelector('a,b,i,u,s,strong,em,img'))) {
        first.remove(); const rest = tmp.innerHTML
        if (rest.replace(/<[^>]*>/g, '').trim() || /<li|<img/.test(rest)) richBody = X.RTE + rest
      }
    }
    const body = k === 'artifact' ? { kind: k, url: v } : k === 'board' ? { kind: k, text: v || X.KIND_NAME.board } : k === 'todo' ? { kind: k, text: v } : ownTitle ? { kind: k, title: ownTitle, text: v } : isUrl(v) ? { url: v } : { text: v }
    if (areasNow.current.length) body.areas = areasNow.current.slice()
    if (hor.current.value) body.horizon_id = +hor.current.value
    // a word still in the field counts too
    const left = document.getElementById('addTags').value.trim(), tagList = [...new Set([...tags, ...(left ? [clean(left)] : [])])]; if (tagList.length) body.tags = tagList
    const dueV = k === 'todo' ? due.current.value : ''
    text.current.value = ''; title.current.value = ''; el.innerHTML = ''; rteState.current.body = ''; keep.current = { html: '', text: '' }
    close(); setKind('note')
    const it = await X.api('POST', '/api/items', body)
    if (richBody && it && it.id) { it.body = richBody; X.api('PATCH', '/api/items/' + it.id, { body: richBody }) }
    if (dueV && it && it.id) { it.due = dueV; X.api('PATCH', '/api/items/' + it.id, { due: dueV }) }
    if (k === 'board' && it && it.id) { X.S.items.unshift(it); X.renderSide(); X.openBoard(it.id); X.startPoll(); return }
    if ((wantFull || (it && it.kind === 'artifact')) && it && it.id) { X.S.items.unshift(it); X.render(); X.openPanel(it.id, true); X.startPoll(); return }
    X.addedItem(it)
  }
  const saveNow = useRef(save); saveNow.current = save

  const show = () => {
    const X = L(), S = X.S
    if (!wired.current) {
      wired.current = true
      X.setupRTE(ed.current, null, rteState.current, wrap.current)
      ed.current.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNow.current() })
    }
    areasNow.current = S.f.area && X.areaById(S.f.area) ? [S.f.area] : []
    flushSync(() => { setAreas(areasNow.current); setOpen(true) })
    hor.current.value = S.f.horizon ? String(S.f.horizon) : ''
    setTags(S.f.tag && !S.f.imported ? [S.f.tag] : []); setRound(r => r + 1) // a new round empties the field
    due.current.value = ''
    focusBox()
  }

  useEffect(() => {
    api.current = show
    window.__addClose = () => setOpen(false)
  })

  const pickKind = k => {
    // switching kind keeps what is written: a note's formatting comes back if the text wasn't changed in between
    const was = rich(), next = k === 'note'
    if (was && !next) { keep.current = { html: ed.current.innerHTML, text: ed.current.innerText.replace(/\n+$/, '') }; text.current.value = keep.current.text }
    else if (!was && next) { const t = text.current.value; ed.current.innerHTML = t === keep.current.text && keep.current.html ? keep.current.html : t ? t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/\n/g, '<br>') : '' }
    setBad(false); setKind(k); focusBox()
  }

  const dictate = () => {
    if (rec.current) { rec.current.stop(); return }
    const r = rec.current = new SR(); r.interimResults = false; r.lang = 'en-US' // not the app's language: that one is Slovenian, for the date fields
    r.onresult = e => {
      const t = [...e.results].map(x => x[0].transcript).join(' ').trim()
      if (rich()) { ed.current.focus(); document.execCommand('insertText', false, t) } else { const a = text.current; a.value = (a.value ? a.value + ' ' : '') + t }
    }
    r.onend = () => { rec.current = null; mic.current.classList.remove('on'); mic.current.style.background = '' }
    r.onerror = () => {}
    mic.current.style.background = 'var(--soft)'
    try { r.start() } catch { rec.current = null }
  }

  const ready = !!L()
  return (
    <div className={'scrim' + (open ? ' open' : '')} id="addScrim" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className="modal qf" role="dialog" aria-modal="true" aria-label="Add">
        <div className="qhead">
          <div className="kindrow" id="addKind">{[['note', 'Note'], ['todo', 'To-do'], ['board', 'Board'], ['artifact', 'Artifact']].map(([k, t]) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} data-k={k} onClick={() => pickKind(k)}>{t}</button>)}</div>
          <button className="ghost qfull" id="addFull" type="button" onClick={() => { full.current = true; save() }}><span className="ic" style={ic('maximize-2', 14)}></span>Open full</button>
          <button className="qx" id="addCancel" type="button" aria-label="Close" onClick={close}><X_ /></button>
        </div>
        <input id="addTitle" ref={title} className="addtitle" placeholder="Title" aria-label="Title" autoComplete="off" hidden={kind !== 'note'} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (e.metaKey || e.ctrlKey) save(); else ed.current.focus() } }} />
        <div id="addRteWrap" ref={wrap} hidden={kind !== 'note'}>
          <RteBar />
          <div className="ptext rte addrte" ref={ed} contentEditable suppressContentEditableWarning id="addRte" role="textbox" aria-multiline="true" aria-label="Note" data-ph={PH}></div>
        </div>
        <textarea id="addText" ref={text} placeholder={kind === 'board' ? 'Name the board' : kind === 'artifact' ? 'Paste the link' : PH} aria-invalid={bad} onInput={() => bad && setBad(false)} aria-label="Text" hidden={kind === 'note'} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || kind === 'artifact')) { e.preventDefault(); save() } }}></textarea>
        {bad && <p className="addbad" role="alert">This is not a Claude artifact link</p>}
        <div className="qfoot">
          <div className="addmeta" id="addMeta">
            <div className="addareas" role="group" aria-label="Areas">
              <span className="alab">Area</span>
              <span id="addAreaPills" onClick={e => { const b = e.target.closest('[data-arm]'); if (b) { setA(areasNow.current.filter(a => a !== +b.dataset.arm)); area.current.focus() } }}>{ready && <AddPills areas={areas} />}</span>
              <label className="asel"><select id="addArea" ref={area} aria-label="Add an Area" value="" onChange={e => { if (e.target.value) setA([...areasNow.current, +e.target.value]); area.current.focus() }}>{ready && <AddAreaOptions areas={areas} />}</select></label>
            </div>
            <label>Horizon<select id="addHor" ref={hor}>{ready && <HorizonOptions />}</select></label>
            <label id="addDueWrap" hidden={kind !== 'todo'}>Due<input type="date" id="addDue" ref={due} /></label>
            <div className="addareas addtags" role="group" aria-label="Tags">
              <span className="alab">Tags</span>
              {ready && tags.map(t => <span key={t} className={'tag pill ' + L().tagClass(t)}>{t}<button type="button" aria-label={'Remove tag ' + t} onClick={() => setTags(tags.filter(x => x !== t))}><Ic n="x" px={14} /></button></span>)}
              {ready && <TagInput key={round} id="addTags" has={tags} add={t => setTags(l => l.includes(t) ? l : [...l, t])} />}
            </div>
          </div>
          <button className="ghost" id="mic" ref={mic} aria-label="Dictate" type="button" style={SR ? undefined : { display: 'none' }} onClick={dictate}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></button>
          <button className="btn" id="addSave" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  )
}
