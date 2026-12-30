import { L } from '../core/start.js'
import { idFrom, isRem, prefRem, remById, saveRem } from '../rem/data.js'
import { listByKey, moveTask, OWN } from '../lists/data.js'
import { moveToList } from '../common/ItemMenu.jsx'
import { showPop } from './pageHandlers.js'

// Clicks, typing and dragging in the middle area and the filter row. These listen on the two shared
// boxes because each page inside them is its own React root and the buttons only carry data-attributes.
export function attachHandlers() {
  const c = document.getElementById('content'), chips = document.getElementById('chips')

  /* tasks dragged into a list, between lists, or back out */
  let dragTask = null
  const dragged = () => (isRem(dragTask) ? remById(dragTask) : L().item(dragTask)) || {}
  const dropZone = e => {
    const z = e.target.closest && e.target.closest(isRem(dragTask) ? '[data-dropday],[data-dropremlist],[data-droplist]' : dragged().kind === 'todo' ? '[data-droplist],[data-dropday],[data-dropremlist]' : '[data-droplist],[data-dropday]')
    // Home's Inbox takes back only what has a day
    if (z && z.dataset.dropday === '' && !dragged().due) return null
    return z
  }
  // what follows the cursor on Home: a small card with the title, not the whole tile
  const dragCard = (e, i) => {
    const d = document.createElement('div'); d.className = 'dragcard'
    if (i.kind === 'todo') { const t = document.createElement('span'); t.className = 'tcheck'; d.append(t) }
    d.append(i.title); document.body.append(d)
    e.dataTransfer.setDragImage(d, 24, d.offsetHeight / 2); setTimeout(() => d.remove())
  }
  const clearDrop = () => document.querySelectorAll('.dropon').forEach(x => x.classList.remove('dropon'))
  c.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-id][draggable="true"],[data-rem][draggable="true"]'); if (!el) return
    dragTask = el.dataset.rem || +el.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragTask))
    if (el.closest('.foc,.tkb')) dragCard(e, dragged())
    setTimeout(() => el.classList.add('dragging'))
  })
  c.addEventListener('dragover', e => {
    const z = dropZone(e); if (dragTask == null || !z) return
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'
    if (!z.classList.contains('dropon')) { clearDrop(); z.classList.add('dropon') }
  })
  c.addEventListener('dragleave', e => { const z = dropZone(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('dropon') })
  c.addEventListener('drop', async e => {
    const X = L(), z = dropZone(e), id = dragTask; dragTask = null; clearDrop(); if (!z || id == null) return
    e.preventDefault()
    if (isRem(id) && z.dataset.dropremlist) { const r = remById(id), l = listByKey(z.dataset.dropremlist); if (r && l) moveTask(r, l); return }
    // a reminder into a braindump list; dropped beside the lists in an Area it goes back to its own list
    if (isRem(id) && z.dataset.droplist !== undefined) {
      const r = remById(id), l = z.dataset.droplist ? listByKey('i:' + z.dataset.droplist) : z.closest('.tkb') && listByKey(OWN)
      if (r && l) moveTask(r, l); else if (r) prefRem(id, { list_id: null })
      return
    }
    if (isRem(id)) { const r = remById(id), day = z.dataset.dropday || null; if (r && (r.due || null) !== day) saveRem(id, { due: day }); return }
    const t = X.item(id)
    if (z.dataset.dropremlist) { const l = listByKey(z.dataset.dropremlist); if (t && l) moveToList(t, l, { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }); return }
    // a day in the Home week: give the item that date (the Tasks box, with an empty day, clears it)
    if (z.dataset.dropday !== undefined) {
      const day = z.dataset.dropday || null
      if (t && (t.due || null) !== day) { await X.patch(id, { due: day }); X.renderSide() }
      X.renderBody(); return
    }
    const to = z.dataset.droplist ? +z.dataset.droplist : null
    if (!t || (t.list_id || null) === to) { X.renderBody(); return }
    await X.patch(id, { list_id: to }); X.renderSide(); X.renderBody()
  })
  c.addEventListener('dragend', () => { dragTask = null; clearDrop(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')) })

  /* filters */
  chips.addEventListener('click', e => {
    const X = L(), S = X.S
    const v = e.target.closest('[data-v]')
    if (v) { X.leaveBoard(); S.view = v.dataset.v; X.render(); return }
    if (e.target.closest('[data-ftoggle]')) { S.fOpen = !S.fOpen; X.renderChips(); return }
    const b = e.target.closest('[data-chip]'); if (!b) return
    const k = b.dataset.chip, f = S.f
    if (k === 'select') { S.selMode ? X.exitSelect() : X.enterSelect(); return }
    if (k === 'sort') { showPop(b, [['newest', 'Newest first'], ['oldest', 'Oldest first']], S.sort, val => { S.sort = val; X.render() }); return }
    // the page keeps its name while you filter it; otherwise this is All
    const page = X.pageIs(), done = () => { S.keepNew.clear(); f.isNew = false; if (!page && !f.imported) f.label = 'All'; S.mode = 'all'; if (f.area && X.inArea()) f.label = X.areaName(f.area); X.render() }
    if (k === 'clear') {
      const own = page && { [page]: f[page] }
      Object.assign(f, { area: null, kind: null, horizon: null, date: null, tag: null, added: null }, own); done(); return
    }
    const cur = k === 'when' ? (f.horizon ? 'h:' + f.horizon : f.date) : f[k]
    showPop(b, [['', 'Any'], ...X.filterOpts(k)], cur == null ? '' : String(cur), val => {
      if (k === 'when') { const h = val.startsWith('h:'); f.horizon = h ? +val.slice(2) : null; f.date = h || !val ? null : val }
      else f[k] = val ? (k === 'area' ? +val : val) : null
      done()
    })
  })

  /* buttons on the page; these run first so the item underneath doesn't also open */
  c.addEventListener('click', async e => {
    if (e.target.closest('.mpage')) return // Manage has its own (pageHandlers.js)
    const X = L(), S = X.S
    const pb = e.target.closest('[data-pin]')
    if (pb) { e.stopPropagation(); const id = idFrom(pb.dataset.pin), i = X.item(id); if (i) { await X.patch(id, { pinned: !i.pinned }); X.renderSide(); X.renderBody() } return }
    if (e.target.closest('[data-restall]')) { S.restAll = true; X.renderBody(); return }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset
    const stop = () => { e.stopPropagation(); e.preventDefault() }
    if (d.go === 'tasks') { stop(); X.goTasks(); return }
    if (d.go === 'all') { stop(); X.goAll(); return }
    if (d.aback !== undefined) { stop(); if (d.aback) { X.clearFilters(); S.mode = 'all'; S.f.area = +d.aback; S.f.label = X.areaName(+d.aback); X.render() } else X.goHome(); return }
    if (d.areaset) { stop(); X.openAreaSet(+d.areaset); return }
    if (d.lexp) { stop(); const id = +d.lexp; S.lexp.has(id) ? S.lexp.delete(id) : S.lexp.add(id); X.renderBody(); return }
    if (d.newlist) { stop(); S.newList = +d.newlist; X.renderBody(); const n = document.getElementById('newlistin'); if (n) n.focus(); return }
    if ('savelist' in d) { stop(); saveNewList(); return }
    if (d.asub) { stop(); S.f.area = +d.asub; S.f.label = X.areaName(+d.asub); S.f.horizon = null; S.f.tag = null; S.f.chap = null; X.render(); return }
    // horizons and tags inside an opened Area narrow that Area
    if (d.ahor) { stop(); S.f.horizon = S.f.horizon === +d.ahor ? null : +d.ahor; S.f.date = null; X.render(); return }
    if (d.atag) { stop(); S.f.tag = S.f.tag === d.atag ? null : d.atag; X.render(); return }
    if ('showdone' in d) { stop(); S.showDone = !S.showDone; X.renderBody(); return }
    if ('roll' in d) { stop(); X.rollDice(); return }
    if ('putback' in d) { stop(); if (window.__boredBack) window.__boredBack(); return }
    if (d.open && X.isBored()) { S.boredPick = null; X.renderBody() }
    if (d.open) { stop(); X.openItem(idFrom(d.open)); return }
    const bt = d.tick || d.remtick
    if (bt && X.isBored()) {
      stop(); const i = X.item(idFrom(bt)); if (!i) return
      if (S.boredPick) { S.boredPick = null; X.renderBody() }
      const t = c.querySelector(`.wst[data-key="${i.id}"]`); if (t) t.classList.add('pop')
      setTimeout(() => { X.patch(i.id, { done: true }); X.renderSide(); X.renderBody() }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380)
    }
  }, true)
  // the tick in a task row only ticks; the side counts follow
  c.addEventListener('click', e => { if (e.target.closest('[data-tick]')) setTimeout(() => L().renderSide()) })

  // new task list in an opened Area (Enter or Save list)
  async function saveNewList() {
    const X = L(), S = X.S, n = document.getElementById('newlistin'), name = n && n.value.trim()
    if (!name) { if (n) n.focus(); return }
    if (n.readOnly) return; n.readOnly = true
    const it = await X.api('POST', '/api/items', { kind: 'list', text: name, areas: [S.newList] })
    if (!it || it.kind !== 'list') { n.readOnly = false; n.focus(); return }
    S.newList = null; S.items.unshift(it); X.renderSide(); X.renderBody()
    const f = document.querySelector(`[data-listin="${it.id}"]`); if (f) f.focus()
  }
  // pressing Save list keeps the cursor in the name field, so it can move on into the new list
  c.addEventListener('mousedown', e => { if (e.target.closest('[data-savelist]')) e.preventDefault() })
  c.addEventListener('keydown', async e => {
    const X = L(), S = X.S, t = e.target
    if (t.id === 'newlistin' && e.key === 'Escape') { S.newList = null; X.renderBody(); return }
    if (t.id === 'newlistin' && e.key === 'Enter') { e.preventDefault(); saveNewList(); return }
    if (e.key !== 'Enter' || !t.value || !t.value.trim()) return
    if (!t.dataset.listin) return
    const l = X.item(+t.dataset.listin); if (!l) return
    const text = t.value.trim(); t.value = ''
    const it = await X.api('POST', '/api/items', { kind: 'todo', text, list_id: l.id, areas: X.areasOf(l) })
    if (it && it.id) { S.items.unshift(it); X.renderSide(); X.renderBody(); X.startPoll(); const n = document.querySelector(`[data-listin="${l.id}"]`); if (n) n.focus() }
  })
  c.addEventListener('keydown', async e => {
    if (e.target.id !== 'taskin' || e.key !== 'Enter' || !e.target.value.trim()) return
    const X = L(), S = X.S, text = e.target.value.trim(); e.target.value = ''
    const body = { kind: 'todo', text }; if (S.f.area) body.area_id = S.f.area; if (S.f.horizon) body.horizon_id = S.f.horizon; if (X.isBored() && X.boredH()) body.horizon_id = X.boredH().id
    const it = await X.api('POST', '/api/items', body)
    if (it && it.id) { S.items.unshift(it); X.renderSide(); X.renderBody(); X.startPoll(); const ti = document.getElementById('taskin'); if (ti) ti.focus() }
  })

  /* the card itself: place an import, tick, details, pick several, or open */
  c.addEventListener('click', e => {
    const X = L(), S = X.S
    const pl = e.target.closest('[data-place]')
    if (pl) { X.patch(+pl.dataset.place, { in_import: false }); X.refreshLists(); return }
    const t = e.target.closest('[data-tick]')
    if (t) { const i = X.item(+t.dataset.tick); X.patch(i.id, { done: !i.done }); X.renderBody(); return }
    const dt = e.target.closest('[data-details]')
    if (dt) { X.openPanel(idFrom(dt.dataset.details)); return }
    if (e.target.closest('.iwhen,.ined')) return // the little calendar on a task, a name you edit in its row
    if (e.target.closest('.addt')) return // typing a task into a list tile
    const card = e.target.closest('[data-id]')
    if (!card) return
    if (S.selMode || e.metaKey || e.ctrlKey || e.shiftKey) { e.preventDefault(); if (!S.selMode) X.enterSelect(); X.pickItem(+card.dataset.id, e.shiftKey); return }
    X.openItem(+card.dataset.id)
  })
}
