import { subCall } from '../panel/subs.js'
import { L } from '../core/start.js'
import { dropped } from '../brand/data.js'
import { importFiles } from '../pregled/data.js'

// Everything that listens across the page: the item panel's lists, pick-several, Settings, little menus,
// the phone tab bar, dialogs, date fields, and files pasted or dropped anywhere.
const $ = s => document.querySelector(s)

export function closePop() { const p = $('#pop'); if (p) { window.__extras.undraw(p); p.remove() } }
export function showPop(anchor, opts, cur, cb) {
  closePop()
  const r = anchor.getBoundingClientRect(), m = $('.main').getBoundingClientRect()
  const p = document.createElement('div'); p.className = 'pop'; p.id = 'pop'
  p.style.left = Math.max(8, Math.min(r.left - m.left, m.width - 210)) + 'px'; p.style.top = (r.bottom - m.top + 6) + 'px'
  window.__extras.pop(p, opts, cur)
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; cb(b.dataset.val); closePop() }
  $('.main').appendChild(p)
}

function links() {
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[target="_blank"]')
    if (!a || a.isContentEditable || a.hasAttribute('download') || !/^https?:/i.test(a.href)) return
    e.preventDefault(); window.openOut(a.href)
  }, true)
}

function panelLists() {
  const panel = $('#panel')
  panel.addEventListener('click', async e => {
    const X = L(), S = X.S, t = e.target.closest('[data-ltick]'), o = e.target.closest('[data-lopen]')
    if (t) { const x = X.item(+t.dataset.ltick); if (!x) return; await X.patch(x.id, { done: !x.done }); X.renderPlist(S.sel); X.refreshLists() }
    else if (o) X.openPanel(+o.dataset.lopen, S.pfull)
  })
  panel.addEventListener('keydown', async e => {
    if (e.target.id !== 'plistin' || e.key !== 'Enter' || !e.target.value.trim()) return
    const X = L(), S = X.S, l = X.item(S.sel); if (!l) return
    const text = e.target.value.trim(); e.target.value = ''
    const it = await X.api('POST', '/api/items', { kind: 'todo', text, list_id: l.id, areas: X.areasOf(l) })
    if (it && it.id) { S.items.unshift(it); X.renderPlist(l.id); X.refreshLists(); X.startPoll(); const n = $('#plistin'); if (n) n.focus() }
  })
  document.addEventListener('click', async e => {
    const X = L(), S = X.S
    const root = e.target.closest && e.target.closest('#subs'); if (!root || S.sel == null) return
    const id = S.sel, b = e.target.closest('button'); if (!b) return; const d = b.dataset
    if (d.stick) { const x = (X.item(id).subs || []).find(z => z.id === +d.stick); if (x) { x.done = !x.done; X.renderSubs(id); X.syncSubs(id, await subCall(id, 'PATCH', +d.stick, { done: x.done })) } }
    else if (d.sexp) { S.subOpen = S.subOpen === +d.sexp ? null : +d.sexp; X.renderSubs(id) }
    else if (d.srm) { if (S.subOpen === +d.srm) S.subOpen = null; X.syncSubs(id, await subCall(id, 'DELETE', +d.srm)) }
  })
  document.addEventListener('change', async e => {
    const X = L(), S = X.S
    if (!e.target.dataset || !e.target.dataset.stitle || S.sel == null) return
    const v = e.target.value.trim(), id = S.sel, x = (X.item(id).subs || []).find(z => z.id === +e.target.dataset.stitle)
    if (!x) return; if (!v) { e.target.value = x.title; return }
    x.title = v; subCall(id, 'PATCH', x.id, { title: v })
  })
  document.addEventListener('keydown', async e => {
    const X = L(), S = X.S, t = e.target; if (!t || S.sel == null) return
    if (t.dataset && t.dataset.stitle && e.key === 'Enter') { e.preventDefault(); t.blur(); return }
    if (t.id !== 'subin' || e.key !== 'Enter' || !t.value.trim()) return
    e.preventDefault(); const id = S.sel, title = t.value.trim(); t.value = ''
    X.syncSubs(id, await subCall(id, 'POST', null, { title }))
    const n = $('#subin'); if (n) n.focus()
  })
}

function pickSeveral() {
  document.addEventListener('click', async e => {
    const X = L(), S = X.S
    const b = e.target.closest('#bulk [data-b]')
    if (!b) { if (!e.target.closest('#bpop,.tagsug')) X.closeBulkPop(); return }
    e.stopPropagation(); const k = b.dataset.b, list = X.pickedItems()
    if (k === 'done') { X.exitSelect(); return }
    if (k === 'all') { X.filtered().forEach(i => S.multi.add(i.id)); X.syncPicks(); return }
    if (b.disabled) return
    const had = $('#bpop') && $('#bpop').dataset.k === k; X.closeBulkPop(); if (had) return
    const pop = document.createElement('div'); pop.id = 'bpop'; pop.dataset.k = k
    document.body.appendChild(pop); window.__extras.bulkPop(pop, k, list)
    const r = b.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left + r.width / 2 - pop.offsetWidth / 2)) + 'px'; pop.style.bottom = (innerHeight - r.top + 10) + 'px'
    if (k === 'tags') $('#btag').focus(); if (k === 'rename') $('#rfind').focus()
    const ren = (t, v) => { if (v.f) t = t.split(v.f).join(v.rp); return v.pre + t + v.post }
    const fields = () => ({ f: $('#rfind').value, rp: $('#rrep').value, pre: $('#rpre').value, post: $('#rpost').value })
    if (k === 'rename') pop.oninput = () => { const f = list[0]; $('#rprev').textContent = f ? '“' + f.title + '” → “' + ren(f.title, fields()) + '”' : '' }
    pop.onclick = async ev => {
      const t = ev.target.closest('button'); if (!t) return; const d = t.dataset
      if (d.area) { X.closeBulkPop(); await X.runBulk(list, i => X.patch(i.id, { area_id: +d.area, in_import: false })); X.afterBulk() }
      else if (d.hor !== undefined) { X.closeBulkPop(); await X.runBulk(list, i => X.patch(i.id, { horizon_id: d.hor ? +d.hor : null })); X.afterBulk() }
      else if (d.rmtag !== undefined) { X.closeBulkPop(); await X.runBulk(list, i => i.tags.includes(d.rmtag) ? X.patch(i.id, { tags: i.tags.filter(x => x !== d.rmtag) }) : null); await X.loadState(); X.afterBulk() }
      else if (d.go === 'rename') { const v = fields(); X.closeBulkPop(); await X.runBulk(list, i => { const nt = ren(i.title, v).trim(); return nt && nt !== i.title ? X.patch(i.id, { title: nt }) : null }); X.afterBulk() }
      else if (d.go === 'delete') {
        X.closeBulkPop(); const ids = list.map(i => i.id)
        await X.runBulk(list, i => X.api('DELETE', '/api/items/' + i.id))
        S.items = S.items.filter(x => !ids.includes(x.id)); S.items.forEach(x => { x.links = x.links.filter(l => !ids.includes(l)) })
        S.multi.clear(); X.afterBulk()
      }
    }
    pop.addEventListener('addtag', async ev => {
      const name = ev.detail; X.closeBulkPop()
      await X.runBulk(list, i => i.tags.includes(name) ? null : X.patch(i.id, { tags: [...i.tags, name] })); await X.loadState(); X.afterBulk()
    })
  }, true)
}

function settings() {
  // the page comes and goes inside #content, so these listen there and only act on Settings; its bar (.setbar) sits above it
  const box = $('#content'), timers = {}, here = e => !!e.target.closest('.mpage')
  box.addEventListener('input', e => {
    if (!here(e)) return
    const X = L(), S = X.S, d = e.target.dataset, v = e.target.value.trim(); if (!v) return
    const key = e.target.getAttribute('data-an') || e.target.getAttribute('data-hn'); if (!key || (!d.an && !d.hn)) return
    clearTimeout(timers[key])
    timers[key] = setTimeout(async () => {
      if (d.an) { const a = X.areaById(+d.an); if (a) a.name = v; X.setTaxonomy(await X.api('PATCH', '/api/areas/' + d.an, { name: v })) }
      else { const h = S.horizons.find(x => x.id === +d.hn); if (h) h.name = v; X.setTaxonomy(await X.api('PATCH', '/api/horizons/' + d.hn, { name: v })) }
      X.afterTaxonomy()
    }, 350)
  })
  box.addEventListener('change', async e => {
    if (!here(e)) return
    const X = L(), d = e.target.dataset, v = e.target.value.trim(); if (!v || d.tn === undefined) return
    X.setTaxonomy(await X.api('PATCH', '/api/tags/' + d.tn, { name: v }))
    await X.loadState(); X.renderSettings(); X.afterTaxonomy()
  })
  box.addEventListener('change', async e => {
    if (e.target.id !== 'impfile' || !e.target.files[0]) return
    const X = L(), out = $('#impres'), f = e.target.files[0]; out.textContent = '…'
    let r = {}
    try { r = await (await fetch('/api/import/safari-file', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: await f.arrayBuffer() })).json() } catch { /* shows Failed */ }
    e.target.value = ''
    out.textContent = r.error ? r.error : (r.imported != null ? `${r.imported} imported, ${r.skipped || 0} skipped` : 'Failed')
    await X.loadState(); X.afterTaxonomy(); X.startPoll()
  })
  document.addEventListener('click', async e => {
    if (!here(e) && !e.target.closest('.setbar')) return
    const X = L(), S = X.S
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset
    if (d.impfile !== undefined) { $('#impfile').click(); return }
    if (d.imp) {
      const out = $('#impres'); b.disabled = true; out.textContent = '…'
      const r = await X.api('POST', '/api/import/' + d.imp)
      b.disabled = false
      out.textContent = r.error ? r.error : (r.imported != null ? `${r.imported} imported, ${r.skipped || 0} skipped` : 'Failed')
      await X.loadState(); X.afterTaxonomy(); X.startPoll(); return
    }
    let focus = null
    if (d.pin !== undefined) {
      const [kind, sid] = d.pin.split(':'), id = +sid, path = { area: 'areas', hor: 'horizons', tag: 'tags' }[kind]
      const cur = kind === 'area' ? X.areaById(id) : kind === 'hor' ? S.horizons.find(x => x.id === id) : S.tags.find(x => x.id === id)
      X.setTaxonomy(await X.api('PATCH', '/api/' + path + '/' + id, { pinned: cur && cur.pinned ? 0 : 1 }))
      X.renderSettings(); X.renderSide(); return
    }
    if (d.mfold !== undefined) { X.openAreaSet(+d.mfold); return }
    if ('sortareas' in d) {
      // A to Z at every level, parents keep their children
      let res
      const sortLevel = async list => { const ord = list.slice().sort((x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' })); for (let i = 0; i < ord.length; i++) res = await X.api('PATCH', '/api/areas/' + ord[i].id, { position: i }); for (const a of ord) await sortLevel(X.kids(a.id)) }
      await sortLevel(X.roots()); X.setTaxonomy(res); await X.loadState(); X.renderSettings(); X.afterTaxonomy(); return
    }
    if (d.sub !== undefined) { X.setTaxonomy(await X.api('POST', '/api/areas', { name: 'New sub-area', parent_id: +d.sub })); const n = S.areas.filter(a => a.parent_id === +d.sub).pop(); if (n) focus = `[data-an="${n.id}"]` }
    else if (d.rma) {
      const a = X.areaById(+d.rma)
      X.setTaxonomy(await X.api('DELETE', '/api/areas/' + d.rma, a && a.parent_id != null ? { move_to: a.parent_id } : {}))
      if (S.f.area === +d.rma) { S.f.area = null; S.f.label = 'All' }
      await X.loadState()
    }
    else if (d.rmh) { X.setTaxonomy(await X.api('DELETE', '/api/horizons/' + d.rmh, {})); if (S.f.horizon === +d.rmh) { S.f.horizon = null; S.f.label = 'All' } await X.loadState() }
    else if (d.rmt) { const t = S.tags.find(x => x.id === +d.rmt); X.setTaxonomy(await X.api('DELETE', '/api/tags/' + d.rmt)); if (t && S.f.tag === t.name) { S.f.tag = null; S.f.label = 'All' } await X.loadState() }
    else if ('addarea' in d) { X.setTaxonomy(await X.api('POST', '/api/areas', { name: 'New area' })); const n = S.areas[S.areas.length - 1]; if (n) focus = `[data-an="${n.id}"]` }
    else if ('addhor' in d) { X.setTaxonomy(await X.api('POST', '/api/horizons', { name: 'New horizon' })); const n = S.horizons[S.horizons.length - 1]; if (n) focus = `[data-hn="${n.id}"]` }
    else if ('addtag' in d) { X.setTaxonomy(await X.api('POST', '/api/tags', { name: 'new tag' })); const n = S.tags.find(t => t.name === 'new tag'); if (n) focus = `[data-tn="${n.id}"]` }
    else return
    X.renderSettings(focus); X.renderSide(); X.renderChips()
  })
  // drag Horizons and Tags: reorder only
  box.addEventListener('pointerdown', e => {
    const g = e.target.closest('.mpage :is([data-hgrip],[data-tgrip])'); if (!g) return; e.preventDefault()
    const X = L(), S = X.S, isH = g.dataset.hgrip !== undefined, id = +(isH ? g.dataset.hgrip : g.dataset.tgrip), attr = isH ? 'data-hrow' : 'data-trow'
    const src = box.querySelector(`[${attr}="${id}"]`); src.classList.add('dragging'); let tgt = null, after = false
    const clear = () => box.querySelectorAll('.drop-before,.drop-after').forEach(n => n.classList.remove('drop-before', 'drop-after'))
    const move = ev => {
      clear(); tgt = null
      const el = document.elementFromPoint(ev.clientX, ev.clientY), row = el && el.closest && el.closest(`[${attr}]`)
      if (!row || +row.getAttribute(attr) === id) return
      const r = row.getBoundingClientRect(); after = ev.clientY > r.top + r.height / 2; tgt = +row.getAttribute(attr); row.classList.add(after ? 'drop-after' : 'drop-before')
    }
    const up = async () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); clear(); src.classList.remove('dragging')
      if (tgt == null) return
      const list = (isH ? S.horizons : S.tags).filter(x => x.id !== id), me = (isH ? S.horizons : S.tags).find(x => x.id === id)
      list.splice(list.findIndex(x => x.id === tgt) + (after ? 1 : 0), 0, me)
      let res; for (let i = 0; i < list.length; i++) res = await X.api('PATCH', '/api/' + (isH ? 'horizons' : 'tags') + '/' + list[i].id, { position: i })
      X.setTaxonomy(res); X.renderSettings(); X.renderSide()
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up)
  })
  // drag an Area: onto the middle of a row = inside it, top or bottom edge = before or after it
  box.addEventListener('pointerdown', e => {
    const g = e.target.closest('.mpage [data-grip]'); if (!g) return; e.preventDefault()
    const X = L(), id = +g.dataset.grip, bad = X.descendants(id)
    const src = box.querySelector(`[data-row="${id}"]`); src.classList.add('dragging')
    let tgt = null, zone = null
    const clear = () => box.querySelectorAll('.drop-before,.drop-after,.drop-into').forEach(n => n.classList.remove('drop-before', 'drop-after', 'drop-into'))
    const move = ev => {
      clear(); tgt = null
      const el = document.elementFromPoint(ev.clientX, ev.clientY), row = el && el.closest && el.closest('[data-row]')
      if (!row || bad.has(+row.dataset.row)) return
      const r = row.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height
      tgt = +row.dataset.row
      zone = y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into'; if (zone === 'into' && (X.areaById(tgt) || {}).kind) zone = 'after' // a guidebook or Pregled holds no Areas
      row.classList.add('drop-' + zone)
    }
    const up = async () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up)
      clear(); src.classList.remove('dragging')
      if (tgt == null) return
      const t = X.areaById(tgt); let parent, sibs
      if (zone === 'into') { parent = tgt; sibs = X.kids(tgt).filter(a => a.id !== id); sibs.push(X.areaById(id)) }
      else {
        parent = t.parent_id != null && X.areaById(t.parent_id) ? t.parent_id : null
        sibs = (parent == null ? X.roots() : X.kids(parent)).filter(a => a.id !== id)
        sibs.splice(sibs.findIndex(a => a.id === tgt) + (zone === 'after' ? 1 : 0), 0, X.areaById(id))
      }
      let res = await X.api('PATCH', '/api/areas/' + id, { parent_id: parent })
      for (let i = 0; i < sibs.length; i++) res = await X.api('PATCH', '/api/areas/' + sibs[i].id, { position: i })
      X.setTaxonomy(res); await X.loadState(); X.renderSettings(); X.afterTaxonomy()
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up)
  })
}

function frame() {
  const side = $('#side')
  $('#menu').addEventListener('click', () => side.classList.toggle('open'))
  document.addEventListener('mousedown', e => { if (!e.target.closest('.pop') && !e.target.closest('[data-chip]')) closePop() })
  $('#boardFile').addEventListener('change', e => { [...e.target.files].forEach(f => L().boardImage(f)); e.target.value = '' })
  $('#tabbar').addEventListener('click', e => {
    const X = L(), b = e.target.closest('[data-tab]'); if (!b) return
    if (b.dataset.tab === 'lib') { X.closePanel(); side.classList.add('open'); X.syncTabs(); return }
    side.classList.remove('open')
    if (b.dataset.tab === 'home') X.goHome(); else X.goTasks()
  })
  const area = $('#areaScrim')
  area.addEventListener('mousedown', e => { if (e.target === area) L().closeAreaSet() })
  // the narrow-screen menu closes when you tap outside it (the tap only closes, it doesn't also hit what is underneath)
  document.addEventListener('click', e => {
    if (!side.classList.contains('open') || side.contains(e.target) || e.target.closest('#menu,#tabbar')) return
    side.classList.remove('open'); L().syncTabs(); e.stopPropagation(); e.preventDefault()
  }, true)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    const X = L(), S = X.S
    side.classList.remove('open'); X.syncTabs()
    if (S.selMode) { if ($('#bpop')) X.closeBulkPop(); else X.exitSelect(); return }
    X.closePanel(); closePop(); window.__addClose(); X.closeAreaSet()
  })
  // date fields: grey while empty, and the calendar opens from anywhere in the field
  const markDates = () => document.querySelectorAll('input[type=date]').forEach(el => el.classList.toggle('empty', !el.value))
  document.addEventListener('input', e => { if (e.target.type === 'date') markDates() })
  document.addEventListener('click', e => {
    const el = e.target
    if (el.type === 'date' && el.showPicker) { try { el.showPicker() } catch { /* the browser keeps its own picker */ } }
    setTimeout(markDates)
  })
  new MutationObserver(markDates).observe($('#panel'), { childList: true })
}

function files() {
  const imgFiles = list => [...list].filter(f => /^image\//.test(f.type))
  // the note an event belongs to: the open item's, a subtask's, or the one being written in the Add window
  const noteAt = el => {
    const box = el && el.closest && (el.closest('.sbody') || el.closest('#panel.open') || el.closest('#addScrim.open'))
    const ed = box && [...box.querySelectorAll('.rte')].find(x => x.takeDrop && x.offsetParent)
    return ed || null
  }
  document.addEventListener('paste', e => {
    if (e.defaultPrevented) return // the note's own editor took it
    const inNote = e.clipboardData && e.clipboardData.files.length && noteAt(document.activeElement)
    if (inNote) { e.preventDefault(); inNote.takeFiles([...e.clipboardData.files]); return }
    const X = L(); if (X.isBrand()) { if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) window.__brandPaste(e); return } // a guidebook takes files and colours
    if (X.isPregled()) return // nothing to paste there
    if (X.onBoard()) return // Shopping takes its own pastes, onto its board
    if (X.isGift()) { if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; const t = (e.clipboardData.getData('text/plain') || '').trim(), fl = imgFiles(e.clipboardData.files || []); if (!t && !fl.length) return; e.preventDefault(); X.giftTake(fl, t); return } // Gifts too
    const list = imgFiles(e.clipboardData ? e.clipboardData.files : [])
    if (!list.length) return
    e.preventDefault(); window.__addClose()
    if (X.S.view === 'canvas' && X.hasBoard()) list.forEach(f => X.boardImage(f)); else list.forEach(X.upload)
  })
  document.addEventListener('dragover', e => { e.preventDefault() })
  document.addEventListener('drop', e => {
    e.preventDefault()
    const dt = e.dataTransfer; if (!dt) return
    const note = dt.files.length && noteAt(e.target)
    if (note) { note.takeDrop(e, dropped(dt).then(l => l.filter(f => !/(^|\/)\./.test(f.path)).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })).map(f => f.file))); return }
    const X = L(), list = imgFiles(dt.files), text = (dt.getData('text/uri-list') || dt.getData('text/plain') || '').trim(), canvas = X.S.view === 'canvas' && X.hasBoard()
    if (X.isBrand()) { if (dt.files.length) window.__brandDrop(e); return }
    if (X.isPregled()) { importFiles(dt.files); return } // a bank statement
    if (X.onBoard()) { X.boardTake(list, text, e); return }
    if (X.isGift()) { X.giftTake(list, text); return }
    window.__addClose()
    if (list.length) {
      if (canvas) list.forEach((f, k) => X.boardImage(f, e.clientX + k * 24, e.clientY + k * 24))
      else list.forEach(X.upload)
      return
    }
    if (/^https?:\/\/\S+$/.test(text) && !canvas) X.api('POST', '/api/items', { url: text }).then(X.addedItem)
  })
}

// dialogs: focus goes in, the page behind is inert, focus returns on close
function dialogs() {
  const opener = new Map(), app = $('.app')
  let lastOutside = null
  document.addEventListener('focusin', e => { if (!e.target.closest('[role=dialog]')) lastOutside = e.target })
  const scrims = ['addScrim', 'areaScrim'].map(id => document.getElementById(id)).filter(Boolean)
  const sync = () => { if (scrims.some(x => x.classList.contains('open'))) app.setAttribute('inert', ''); else app.removeAttribute('inert') }
  scrims.forEach(sc => new MutationObserver(() => {
    const open = sc.classList.contains('open'), dlg = sc.querySelector('[role=dialog]')
    if (open) {
      if (!opener.has(sc)) opener.set(sc, lastOutside)
      requestAnimationFrame(() => {
        if (dlg.contains(document.activeElement)) return
        const f = dlg.querySelector('input:not([type=hidden]):not([hidden]),select,textarea:not([hidden]),[contenteditable=true],button')
        if (f) f.focus()
      })
    }
    sync()
    if (!open && opener.has(sc)) {
      const o = opener.get(sc); opener.delete(sc)
      if (o && o.isConnected && o.focus) o.focus()
    }
  }).observe(sc, { attributes: true, attributeFilter: ['class'] }))
}

export function attachPageHandlers() { links(); panelLists(); pickSeveral(); settings(); frame(); files(); dialogs() }
