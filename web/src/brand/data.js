import { L } from '../core/start.js'

// A brand guidebook's data: loading it, adding files to it, changing it and downloading from it.
// A guidebook is an Area of kind 'brand'; what it holds comes from /api/brand/<area> (lib/brand.js).

export const CHAPTERS = [['', 'Overview'], ['logo', 'Logo'], ['colours', 'Colours'], ['fonts', 'Fonts'], ['images', 'Images'], ['components', 'Components'], ['files', 'Files']]
export const HOLDS = { logo: ['logo', 'icon', 'signature'], fonts: ['font'], images: ['image'], components: ['component'], icons: ['icon'], signature: ['signature'] }

const store = new Map()
export const book = id => store.get(id)
const redraw = () => { const X = L(); if (X.isBrand()) { X.renderChips(); X.renderBody() } }
const take = (id, r) => { if (r && r.things) { store.set(id, { things: r.things, text: r.text || {} }); redraw() } return r }
export async function load(id) { return take(id, await L().api('GET', '/api/brand/' + id)) }
export const change = (id, thing, f) => L().api('PATCH', '/api/brand/things/' + thing, f).then(r => take(id, r))
export const setText = (id, text) => L().api('PATCH', '/api/brand/' + id, { text }).then(r => take(id, r))
export async function removeThings(id, ids) { let r; for (const t of ids) r = await L().api('DELETE', '/api/brand/things/' + t); picked.clear(); return take(id, r) }
export const addComponent = (id, name, code) => L().api('POST', `/api/brand/${id}/things`, { section: 'component', name, code }).then(r => take(id, r))
export const addTokens = (id, text) => L().api('POST', `/api/brand/${id}/tokens`, { text }).then(r => take(id, r))

/* ---------- small page state that outlives a redraw ---------- */
export const picked = new Set() // ticked files and images
export const pick = k => { picked.has(k) ? picked.delete(k) : picked.add(k); redraw() }
export const unpick = () => { picked.clear(); redraw() }
export const go = chap => { const X = L(); picked.clear(); X.S.f.chap = chap || null; X.render(); document.getElementById('content').scrollTop = 0 }
export const busy = { left: 0, total: 0, failed: [] }

/* ---------- a word at the bottom: copied, saved, could not add ---------- */
let sayT = null
export function say(text) {
  let el = document.getElementById('gbsay')
  if (!el) { el = document.createElement('div'); el.id = 'gbsay'; el.setAttribute('role', 'status'); document.body.appendChild(el) }
  el.textContent = text; el.classList.add('on')
  clearTimeout(sayT); sayT = setTimeout(() => el.classList.remove('on'), 2600)
}
export async function copy(text, what) {
  try { await navigator.clipboard.writeText(text) } catch {
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove()
  }
  say('Copied ' + (what || text))
}

/* ---------- downloads ---------- */
// the braindump app's own window has no download bar, so there the server puts the file in Downloads
const inApp = /Macintosh.*AppleWebKit/.test(navigator.userAgent) && !/Safari\/|Chrome\//.test(navigator.userAgent)
export async function download(id, query = '') {
  const q = query ? '?' + query : ''
  if (inApp) { const r = await L().api('POST', `/api/brand/${id}/save${q}`); say(r && r.saved ? `${r.saved} is in Downloads` : 'Could not save the file'); return }
  const a = document.createElement('a'); a.href = `/api/brand/${id}/download${q}`; a.download = ''; document.body.appendChild(a); a.click(); a.remove()
}

/* ---------- adding files ---------- */
const FONT = /\.(otf|ttf|woff2?)$/i, PIC = /\.(png|jpe?g|webp|gif|svg|avif|heic|bmp)$/i, HTML = /\.html?$/i, TOKENS = /\.(json|css)$/i
// where a file belongs: its type decides, then the names of the file and its folders
export function placeFor(path, target) {
  const name = path.split('/').pop()
  if (target === 'other') return 'other'
  if (FONT.test(name)) return 'font'
  if (HTML.test(name)) return 'component'
  if (TOKENS.test(name)) return 'tokens'
  if (!PIC.test(name)) return 'other'
  if (['icon', 'signature', 'image'].includes(target)) return target
  const by = t => /signature|autograph/i.test(t) ? 'signature' : /favicon|(^|[^a-z])icons?([^a-z]|$)/i.test(t) ? 'icon' : /logo|wordmark|brandmark/i.test(t) ? 'logo' : null
  return by(name) || (target === 'logo' ? 'logo' : by(path)) || (/\.svg$/i.test(name) ? 'icon' : 'image')
}

// a picture's size, if its ground is see-through, and if it is drawn in light ink
async function look(file) {
  const url = URL.createObjectURL(file)
  try {
    const im = new Image(); im.src = url; await im.decode()
    const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'), k = 64 / Math.max(w, h, 1)
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height).data; let see = 0, lum = 0, n = 0
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) see++; if (d[i + 3] > 40) { lum += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; n++ } }
    const clear = see > d.length / 4 * .02
    return { w, h, clear, light: clear && n > 0 && lum / n > 190 }
  } catch { return {} } finally { URL.revokeObjectURL(url) }
}

async function addOne(id, { file, path }, target) {
  const X = L(); let at = placeFor(path, target)
  if (/\.svg$/i.test(file.name) && /<font[\s>]/i.test(await file.slice(0, 4000).text())) at = 'other' // an old font format, nothing to look at
  if (at === 'tokens') {
    const r = await X.api('POST', `/api/brand/${id}/tokens`, { text: await file.text() })
    if (target === 'colour') return !!(r && r.added)
    at = 'other' // the file itself is kept too
  }
  if (at === 'component') { const r = await X.api('POST', `/api/brand/${id}/things`, { section: 'component', name: file.name.replace(/\.html?$/i, '').replace(/[-_]+/g, ' '), code: await file.text() }); return !!(r && r.things) }
  const meta = PIC.test(file.name) ? await look(file) : {}
  const r = await fetch(`/api/brand/${id}/file`, { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream', 'x-filename': encodeURIComponent(file.name), 'x-section': at, 'x-meta': encodeURIComponent(JSON.stringify(meta)) }, body: file })
  return r.ok
}
export async function addFiles(id, list, target) {
  const files = list.map(f => f.file ? f : { file: f, path: f.webkitRelativePath || f.name }).filter(f => !/(^|\/)[._]?\.?(DS_Store|__MACOSX)|(^|\/)\./.test(f.path))
  if (!files.length) return
  busy.total += files.length; busy.left += files.length; redraw()
  // a few at a time; tokens first, so colours keep the order of their file
  const queue = files.sort((a, b) => (TOKENS.test(b.path) ? 1 : 0) - (TOKENS.test(a.path) ? 1 : 0) || a.path.localeCompare(b.path, undefined, { numeric: true }))
  const worker = async () => {
    while (queue.length) {
      const f = queue.shift(); let ok = false
      try { ok = await addOne(id, f, target) } catch { /* counted below */ }
      if (!ok) busy.failed.push(f.file.name)
      busy.left--; redraw()
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (busy.left) return
  const bad = busy.failed; busy.total = 0; busy.failed = []
  await load(id)
  if (bad.length) say(bad.length === 1 ? `Could not add ${bad[0]}` : `Could not add ${bad.length} files`)
}
// everything dropped, folders opened up (the list must be read before the drop event ends)
export function dropped(dt) {
  const roots = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean), plain = [...dt.files]
  if (!roots.length) return Promise.resolve(plain.map(file => ({ file, path: file.name })))
  const out = []
  const walk = async e => {
    if (e.isFile) { const file = await new Promise(ok => e.file(ok, () => ok(null))); if (file) out.push({ file, path: e.fullPath.replace(/^\//, '') }); return }
    const rd = e.createReader()
    for (;;) { const some = await new Promise(ok => rd.readEntries(ok, () => ok([]))); if (!some.length) break; for (const x of some) await walk(x) }
  }
  return (async () => { for (const r of roots) await walk(r); return out })()
}
// a drop or paste anywhere on a guidebook page (content/pageHandlers.js sends them here)
window.__brandDrop = e => {
  const X = L(), id = X.inArea().id, z = e.target.closest && e.target.closest('[data-bdrop]'), chap = X.S.f.chap
  const target = z ? z.dataset.bdrop : { logo: 'logo', colours: 'colour', images: 'image' }[chap]
  dropped(e.dataTransfer).then(list => addFiles(id, list, target))
}
window.__brandPaste = e => {
  const X = L(), id = X.inArea().id, files = [...(e.clipboardData.files || [])], text = e.clipboardData.getData('text/plain') || ''
  if (files.length) { e.preventDefault(); addFiles(id, files, { logo: 'logo', images: 'image' }[X.S.f.chap]) }
  else if (/#[0-9a-f]{3,6}\b/i.test(text) && text.length < 200000 && !/<\w/.test(text)) { e.preventDefault(); addTokens(id, text).then(r => { if (r && r.added) go('colours') }) }
}

/* ---------- colour sums ---------- */
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const lum = h => { const v = rgb(h).map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
export const hsl = h => {
  const [r, g, b] = rgb(h).map(c => c / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  if (!d) return `0, 0%, ${Math.round(l * 100)}%`
  const s = d / (1 - Math.abs(2 * l - 1)), q = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return `${Math.round(q * 60)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`
}
export const slug = n => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
// text and ground pairs worth showing: the best text for each ground, then a few that do not work as text
export function pairs(cols) {
  const good = [], bad = []
  cols.forEach(b => { const f = cols.filter(c => c !== b).sort((x, y) => ratio(y.hex, b.hex) - ratio(x.hex, b.hex))[0]; if (f && ratio(f.hex, b.hex) >= 4.5) good.push([f, b]) })
  const ground = cols[0]
  if (ground) cols.slice(1).forEach(f => { const r = ratio(f.hex, ground.hex); if (r < 4.5 && r > 1.4) bad.push([f, ground]) })
  const low = bad.slice(0, 2)
  return [...good.slice(0, 8 - low.length), ...low]
}

/* ---------- fonts ---------- */
const plain = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
export function families(things) {
  const m = new Map()
  things.filter(t => t.section === 'font').forEach(t => { const n = t.meta.family || t.name, k = plain(n) || n; if (!m.has(k)) m.set(k, { name: n, files: [] }); m.get(k).files.push(t) })
  // fonts that only hold icons come last
  const last = f => /icon|symbol/i.test(f.name) ? 1 : 0
  return [...m.values()].sort((a, b) => last(a) - last(b)).map(({ name, files }) => ({ name, css: `gb ${name.replace(/["\\]/g, '')}`, files: files.sort((a, b) => (a.meta.italic ? 1 : 0) - (b.meta.italic ? 1 : 0) || a.meta.weight - b.meta.weight) }))
}
export const familyOf = (fams, name) => fams.find(f => plain(f.name) === plain(name))
// in the page every family gets a "gb " name, so a brand's font never replaces the app's own; components get the real one
export const fontFaces = (things, real) => families(things).flatMap(f => f.files.map(t => [f, t])).map(([f, t]) => `@font-face{font-family:"${real ? (t.meta.family || t.name).replace(/["\\]/g, '') : f.css}";src:url(${t.file});font-weight:${t.meta.range ? t.meta.range.join(' ') : t.meta.weight || 400};font-style:${t.meta.italic ? 'italic' : 'normal'}}`).join('')

export const kb = b => b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1000)) + ' KB'
export const sum = list => list.reduce((n, t) => n + (t.size || 0), 0)
export const stem = n => n.replace(/\.[^.]+$/, '')
export const ext = n => ((/\.([^.]+)$/.exec(n) || [])[1] || '').toUpperCase()
export const dims = t => t.meta.w ? `${t.meta.w} × ${t.meta.h}` : ''
