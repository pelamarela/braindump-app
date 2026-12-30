// Images inside a note: they sit together in a .pics block, one per row or 2 to 4 in a row.
// Each image can have its own width (--w, in % of the note); a row takes as many as fit.
// Click an image for its controls, drag its corner to resize, drag an image to move it.
// Crop opens the picture large (common/Crop.jsx). The cropped copy takes its place; data-full and data-crop remember
// the original and the frame, so it can be cropped again, wider too.
// The controls live next to the note, never in it, so they are never saved.
import { cropFrame, cutOut } from '../common/Crop.jsx'

const COLS = [['1', 'square', 'One per row'], ['2', 'columns-2', '2 columns'], ['3', 'columns-3', '3 columns'], ['4', 'columns-4', '4 columns']]
const between = (v, a, b) => Math.max(a, Math.min(v, b))
const blank = n => n.nodeType === 3 ? !n.textContent.trim() : n.nodeType === 1 && !n.textContent.trim() && !n.matches('img,hr,.pics,.acc,ul,ol') && !n.querySelector('img,hr,li')
const inline = n => n && (n.nodeType === 3 || /^(A|B|STRONG|I|EM|U|S|STRIKE|SPAN)$/.test(n.nodeName))
const newBlock = () => { const p = document.createElement('div'); p.className = 'pics'; p.dataset.cols = '1'; p.contentEditable = 'false'; return p }

// the part of a picture that is not empty edge, or null when there is little to trim
const inked = new Map()
const findInk = src => {
  if (!inked.has(src)) inked.set(src, (async () => {
    const im = new Image(); im.src = src; await im.decode()
    const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H || W * H > 4e7) return null
    const c = document.createElement('canvas'), k = Math.min(1, 1600 / Math.max(W, H)), w = c.width = Math.max(1, Math.round(W * k)), h = c.height = Math.max(1, Math.round(H * k))
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h)
    const d = g.getImageData(0, 0, w, h).data, q = w * 4 - 4 // the top right corner is the ground
    const ink = i => d[i + 3] < 12 ? d[q + 3] >= 12 : d[q + 3] < 12 || Math.abs(d[i] - d[q]) + Math.abs(d[i + 1] - d[q + 1]) + Math.abs(d[i + 2] - d[q + 2]) > 40
    let l = w, t = h, r = -1, b = -1
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink((y * w + x) * 4)) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y }
    if (r < 0) return null
    const pad = Math.max(2, Math.round((b - t) * .08)); l = Math.max(0, l - pad); t = Math.max(0, t - pad); r = Math.min(w, r + 1 + pad); b = Math.min(h, b + 1 + pad)
    return (r - l) * (b - t) > w * h * .8 ? null : { im, x: l / k, y: t / k, w: (r - l) / k, h: (b - t) / k }
  })().catch(() => null))
  return inked.get(src)
}

export function setupPics(ed, save) {
  let img = null, ui = null, watch = null, snaps = []
  const host = ed.parentNode

  // older notes have loose images: gather neighbours into one block
  const gather = () => [ed, ...ed.querySelectorAll('.acc-b')].forEach(cell => {
    let into = null
    ;[...cell.childNodes].forEach(n => {
      const loose = n.nodeType === 1 && !n.matches('.pics,.acc,ul,ol,a,blockquote') && !n.textContent.trim() && !n.querySelector('li,.pics,.acc,hr') && (n.tagName === 'IMG' ? [n] : [...n.querySelectorAll('img')])
      if (!loose || !loose.length) { if (n.nodeType !== 3 || n.textContent.trim()) into = null; return }
      if (!into) { into = newBlock(); n.before(into) }
      into.append(...loose); if (n.isConnected && n.tagName !== 'IMG') n.remove()
    })
  })

  // the browser's own undo does not know about these changes, so each one keeps the note as it was
  const change = fn => { const was = ed.innerHTML; fn(); snaps.push({ was, now: ed.innerHTML }); save() }
  const canUndo = () => snaps.length > 0 && snaps[snaps.length - 1].now === ed.innerHTML
  const undo = () => { if (!canUndo()) return false; hide(); ed.innerHTML = snaps.pop().was; save(); return true }

  // the image's block and the ones next to it, with only empty lines between
  const near = () => {
    const mid = img.closest('.pics'), list = [mid], gaps = []
    for (const dir of ['previousSibling', 'nextSibling']) {
      let held = []
      for (let n = mid[dir]; n; n = n[dir]) {
        if (n.nodeType === 1 && n.matches('.pics')) { if (dir === 'nextSibling') list.push(n); else list.unshift(n); gaps.push(...held); held = [] } else if (blank(n)) held.push(n); else break
      }
    }
    return { list, gaps, count: list.reduce((s, p) => s + p.children.length, 0) }
  }
  const setCols = c => change(() => {
    const { list, gaps } = near(), first = list[0]
    list.slice(1).forEach(p => { first.append(...p.children); p.remove() }); gaps.forEach(g => g.remove())
    first.dataset.cols = c; [...first.children].forEach(x => x.style.removeProperty('--w'))
    first.querySelectorAll('[style=""]').forEach(x => x.removeAttribute('style'))
  })
  const remove = () => { const p = img.closest('.pics'), gone = img; hide(); change(() => { gone.remove(); if (!p.children.length) p.remove() }); ed.focus({ preventScroll: true }) }

  // widths catch at a quarter, third, half, two thirds, three quarters and full, so images line up in rows
  const width = (pct, snap) => {
    let w = Math.max(5, Math.min(100, pct)); const near = snap && [25, 33.3, 50, 66.6, 75, 100].find(x => Math.abs(x - w) < 2)
    img.style.setProperty('--w', near || Math.round(w)); place()
  }
  const now = () => (img.getBoundingClientRect().width + 8) / (ed.clientWidth + 8) * 100

  const keep = async (file, name) => {
    const r = file && await fetch('/api/attach', { method: 'POST', headers: { 'x-filename': name }, body: file }).then(x => x.json()).catch(() => null)
    return r && r.file
  }
  const crop = async () => {
    const el = img, src = el.getAttribute('src'), full = el.dataset.full || src, was = el.dataset.crop ? el.dataset.crop.split(' ').map(Number) : [0, 0, 1, 1]
    hide()
    const f = await cropFrame(full, was)
    if (f && f.some((v, k) => Math.abs(v - was[k]) > .001) && el.isConnected) {
      const all = f[2] > .999 && f[3] > .999, file = all ? full : await keep(await cutOut(full, f).catch(() => null), /\.jpe?g$/i.test(full) ? 'cropped.jpg' : 'cropped.png')
      if (file && el.isConnected) change(() => {
        el.setAttribute('src', file)
        if (all) { el.removeAttribute('data-full'); el.removeAttribute('data-crop') } else { el.dataset.full = full; el.dataset.crop = f.map(v => +v.toFixed(4)).join(' ') }
        // a width of its own follows the frame, so what is left keeps its size
        const w = parseFloat(el.style.getPropertyValue('--w')); if (w) el.style.setProperty('--w', Math.round(between(w * f[2] / was[2], 5, 100)))
      })
      await el.decode().catch(() => {})
    }
    if (el.isConnected && ed.isConnected) show(el)
  }

  // a trimmed copy takes the image's place; the original file stays, and undo brings it back
  const trim = async () => {
    const el = img, k = await findInk(el.getAttribute('src')); if (!k) return
    const c = document.createElement('canvas'); c.width = Math.round(k.w); c.height = Math.round(k.h)
    c.getContext('2d').drawImage(k.im, k.x, k.y, k.w, k.h, 0, 0, c.width, c.height)
    const r = await keep(await new Promise(ok => c.toBlob(ok, 'image/png')), 'trimmed.png')
    if (!r || !el.isConnected) return
    change(() => { el.setAttribute('src', r); el.removeAttribute('data-full'); el.removeAttribute('data-crop') }); await el.decode().catch(() => {}); if (img === el) draw()
  }

  function place() {
    if (!ui) return
    if (!img || !img.isConnected || !ed.isConnected) { hide(); return }
    const o = ui.getBoundingClientRect(), r = img.getBoundingClientRect(), bar = ui.querySelector('.picbar')
    const put = (el, x, y) => { el.style.left = x - o.left + 'px'; el.style.top = y - o.top + 'px' }
    const box = ui.querySelector('.picbox'); put(box, r.left - 4, r.top - 4); box.style.width = r.width + 8 + 'px'; box.style.height = r.height + 8 + 'px'
    box.style.borderRadius = Math.min(16, r.height / 5) + 'px'
    put(ui.querySelector('.picsize'), r.right + 3, r.bottom + 3)
    const tools = host.querySelector(':scope > .rtb'), floor = tools && tools.offsetHeight ? tools.getBoundingClientRect().bottom + 8 : host.getBoundingClientRect().top
    const e = ed.getBoundingClientRect()
    // outside the whole group when that is in view, so it covers no image; otherwise next to the image
    const g = img.closest('.pics').getBoundingClientRect(), tall = bar.offsetHeight + 12, low = innerHeight - 96
    const y = g.top - tall >= floor ? g.top - tall : g.bottom + tall <= low ? g.bottom + 12 : r.top - tall >= floor ? r.top - tall : Math.max(floor, Math.min(r.bottom + 12, low - tall))
    put(bar, Math.max(e.left, Math.min(r.left + (r.width - bar.offsetWidth) / 2, e.right - bar.offsetWidth)), y)
  }
  function draw() {
    const { count } = near(), one = img, cols = img.closest('.pics').dataset.cols, bar = ui.querySelector('.picbar')
    const btn = (attr, icon, tip, on) => `<button type="button" ${attr} title="${tip}" aria-label="${tip}"${on == null ? '' : ` aria-pressed="${on}"`}><span class="ic" style="--i:url(/icons/${icon}.svg);width:16px;height:16px"></span></button>`
    bar.innerHTML = (count > 1 ? COLS.filter(c => +c[0] <= count || c[0] === cols).map(([c, i, t]) => btn(`data-cols="${c}"`, i, t, c === cols)).join('') : '') + btn('data-crop', 'crop', 'Crop') + btn('data-trim hidden', 'scissors', 'Trim empty edges') + btn('data-del', 'trash-2', 'Remove image')
    place()
    findInk(img.getAttribute('src')).then(k => { const b = k && img === one && ui.querySelector('[data-trim]'); if (b) { b.hidden = false; place() } })
  }
  const away = e => { if (!ui.contains(e.target) && e.target !== img) hide() }
  function hide() {
    if (!ui) return
    ui.remove(); ui = null; img = null; watch.disconnect()
    document.removeEventListener('pointerdown', away, true); document.removeEventListener('scroll', place, true)
  }
  function show(el) {
    hide(); if (!el.closest('.pics')) gather(); if (!el.closest('.pics')) return
    img = el
    ui = document.createElement('div'); ui.className = 'picui'; ui.tabIndex = -1
    ui.innerHTML = '<div class="picbox"></div><div class="picbar" role="toolbar" aria-label="Image layout"></div><button type="button" class="picsize" title="Drag to resize" aria-label="Resize, use the left and right arrow keys"></button>'
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
    host.append(ui); draw()
    ui.querySelector('.picbar').onclick = e => {
      const b = e.target.closest('button'); if (!b) return
      if ('del' in b.dataset) { remove(); return }
      if ('crop' in b.dataset) { crop(); return }
      if ('trim' in b.dataset) { b.disabled = true; trim(); return }
      const c = b.dataset.cols; setCols(c); draw(); const again = ui.querySelector(`[data-cols="${c}"]`); if (again) again.focus({ preventScroll: true })
    }
    const grip = ui.querySelector('.picsize')
    grip.onpointerdown = e => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId)
      const was = ed.innerHTML, x = e.clientX, w = now()
      grip.onpointermove = m => width(w + (m.clientX - x) / (ed.clientWidth + 8) * 100, true)
      grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; if (was !== ed.innerHTML) { snaps.push({ was, now: ed.innerHTML }); save() } }
    }
    ui.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); ed.focus({ preventScroll: true }) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); remove() }
      else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo() }
      else if (e.target === grip && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); change(() => width(now() + (e.key === 'ArrowRight' ? 5 : -5))) }
    }
    document.addEventListener('pointerdown', away, true); document.addEventListener('scroll', place, true)
    watch = new ResizeObserver(place); watch.observe(ed); watch.observe(img)
    getSelection().removeAllRanges(); ui.focus({ preventScroll: true })
  }
  ed.addEventListener('click', e => { if (e.target.tagName === 'IMG' && !dragged) show(e.target) })

  // drag an image next to another one, or between lines of text (mouse and pen; a finger scrolls)
  let dragged = false
  ed.addEventListener('dragstart', e => { if (e.target.tagName === 'IMG') e.preventDefault() })
  ed.addEventListener('mousedown', e => { if (e.target.tagName === 'IMG') e.preventDefault() })
  ed.addEventListener('pointerdown', e => {
    dragged = false
    if (e.target.tagName !== 'IMG' || e.button || e.pointerType === 'touch') return
    const moving = e.target; let line = null, last = null
    const spot = ev => {
      const under = document.elementFromPoint(ev.clientX, ev.clientY)
      if (!under || !ed.contains(under)) return null
      const p = under.closest('.pics')
      if (p) {
        const side = p.dataset.cols !== '1', on = under.tagName === 'IMG' ? under : p.lastElementChild
        const r = on.getBoundingClientRect(), after = side ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2
        return { on, after, side, r }
      }
      let on = under; while (on !== ed && on.parentNode !== ed) on = on.parentNode
      if (on === ed) on = ed.lastElementChild
      return on ? { on, after: true, side: false, r: on.getBoundingClientRect(), text: true } : null
    }
    const over = ev => {
      if (!line) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return
        hide(); gather(); dragged = true
        if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
        line = document.createElement('div'); line.className = 'picui'; line.innerHTML = '<div class="picline"></div>'; host.append(line); document.body.classList.add('picdrag')
      }
      last = spot(ev); if (last && last.on === moving) last = null
      line.hidden = !last; if (!last) return
      const o = line.getBoundingClientRect(), mark = line.firstChild, { r, side, after } = last
      mark.style.left = (side ? (after ? r.right + 3 : r.left - 5) : r.left) - o.left + 'px'
      mark.style.top = (side ? r.top : (after ? r.bottom + 3 : r.top - 5)) - o.top + 'px'
      mark.style.width = side ? '2px' : r.width + 'px'; mark.style.height = side ? r.height + 'px' : '2px'
    }
    const end = ev => {
      document.removeEventListener('pointermove', over); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end)
      document.body.classList.remove('picdrag'); if (!line) return
      line.remove(); if (ev.type === 'pointercancel' || !last || !ed.isConnected) return
      change(() => {
        const from = moving.closest('.pics')
        if (last.text) { const p = newBlock(); last.on.after(p); p.append(moving) } else last.on[last.after ? 'after' : 'before'](moving)
        if (from && !from.children.length) from.remove()
      })
    }
    document.addEventListener('pointermove', over); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end)
  })

  // new images: into the block they were dropped on, else on their own line at the caret
  const insert = (urls, range, beside) => {
    const list = urls.map(u => { const x = document.createElement('img'); x.setAttribute('src', u); return x })
    change(() => {
      if (beside && ed.contains(beside)) { beside.after(...list); return }
      const p = newBlock(); p.append(...list)
      let at = range && ed.contains(range.startContainer) ? range.startContainer : null
      if (at === ed) at = ed.childNodes[Math.max(0, range.startOffset - 1)] || null
      const cell = at && at !== ed && (at.nodeType === 1 ? at : at.parentNode).closest('.acc-b'), root = cell && ed.contains(cell) && cell !== at ? cell : ed
      while (at && at.parentNode !== root) at = at.parentNode
      if (!at) ed.append(p)
      else if (blank(at)) at.before(p)
      else { while (inline(at) && inline(at.nextSibling)) at = at.nextSibling; at.after(p) }
      let next = p.nextElementSibling
      if (!next) { next = document.createElement('div'); next.innerHTML = '<br>'; p.after(next) }
      if (ed.isConnected) { const r = document.createRange(); r.setStart(next, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }
    })
  }
  gather()
  return { insert, undo, canUndo }
}
