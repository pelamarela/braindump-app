import { setupPics } from './pics.js'
import { __late, share } from './late.js'
import { areaDesign, brickHTML, brickPin, closeAreaSet, folderSVG, ic, initLayout, renderBody, renderChips, renderSide, tagPill } from './layout.js'
import { tok, fam } from '../design/tokens.js'
import { addDays, keyOf as dayKey, weekStart } from '../cal/data.js'
import { deleteRem, isRem, patchRem, remById, remsIn } from '../rem/data.js'
share({ S: () => S, areaById: () => areaById, areaColor: () => areaColor, areaMark: () => areaMark, areaName: () => areaName, areasOf: () => areasOf, bodyPlain: () => bodyPlain, closePanel: () => closePanel, descendants: () => descendants, shownIn: () => shownIn, dueInfo: () => dueInfo, esc: () => esc, filtered: () => filtered, fmtDate: () => fmtDate, inAreas: () => inAreas, item: () => item, kids: () => kids, leaveBoard: () => leaveBoard, listName: () => listName, listTasks: () => listTasks, render: () => render, taskRow: () => taskRow, thumbSrc: () => thumbSrc, todayStr: () => todayStr })

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const AREA_COLORS = ['orange', 'blue', 'green', 'yellow', 'purple', 'teal', 'grey'].map(f => fam(f, 'base'));
const KINDS = ['bookmark', 'note', 'image', 'board', 'todo', 'list', 'artifact'];
const KIND_NAME = { bookmark: 'Bookmark', note: 'Note', image: 'Image', board: 'Board', todo: 'To-do', list: 'Task list', artifact: 'Artifact' };
const NO_KEY = 'Add your Anthropic key in .env to use this';

const S = {
  areas: [], horizons: [], tags: [], items: [], has_key: false,
  view: 'grid', selMode: false, multi: new Set(), lastPick: null, sel: null, mapMode: 'all', board: null,
  f: { q: '', area: null, horizon: null, tag: null, kind: null, date: null, added: null, isNew: false, imported: false, label: 'All' },
  sort: 'newest',
  searchIds: null, ask: null, notice: null, keepNew: new Set()
};

initLayout();

/* ---------- links ----------
   braindump runs as a Safari Dock app, where window.open and plain links behave differently.
   Every outside link goes through the server, which hands it to the Mac's default browser. */
window.openOut = url => {
  const href = new URL(url, location.href).href;
  fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: href }) })
    .then(r => { if (!r.ok) throw new Error('open failed'); })
    .catch(() => window.open(href, '_blank', 'noopener'));
};
/* ---------- api ---------- */
async function api(method, url, body) {
  const o = { method, headers: {} };
  if (body !== undefined) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
  try { const r = await fetch(url, o); return await r.json(); } catch (e) { return {}; }
}
function setTaxonomy(t) {
  if (!t) return;
  if (t.areas) S.areas = t.areas.slice().sort((a, b) => a.position - b.position || a.id - b.id);
  if (t.horizons) S.horizons = t.horizons.slice().sort((a, b) => a.position - b.position || a.id - b.id);
  if (t.tags) { S.allTags = t.tags.slice().sort((a, b) => (a.position == null) - (b.position == null) || a.position - b.position || a.name.localeCompare(b.name)); S.tags = S.allTags.filter(x => !(S.shopOnlyTags || new Set()).has(x.name)); }
}
async function loadState() {
  const st = await api('GET', '/api/state');
  if (!st || !st.items) return false;
  // Shopping things come separately and never mix into the library; tags used only there stay out of it too
  S.shop = st.shop || []; S.giftBlocks = st.giftBlocks || []; S.giftPeople = st.giftPeople || [];
  const libTags = new Set([...st.items.flatMap(i => i.tags), ...Object.values(st.remPrefs || {}).flatMap(p => (p.extra && p.extra.tags) || [])]); S.shopOnlyTags = new Set(S.shop.flatMap(i => i.tags).filter(t => !libTags.has(t)));
  setTaxonomy(st); S.items = st.items; S.budgets = st.budgets || []; S.spending = st.spending || []; S.listPrefs = st.listPrefs || {}; S.remPrefs = st.remPrefs || {}; S.has_key = !!st.has_key;
  return true;
}

/* ---------- helpers ---------- */
const item = id => isRem(id) ? remById(id) : S.items.find(i => i.id === id); // an Apple reminder works like any task
const areaById = id => S.areas.find(a => a.id === id);
const areaName = id => (areaById(id) || {}).name || '';
// an item can sit in several Areas; the first one is its main Area (colour, mark)
const areasOf = i => i.areas && i.areas.length ? i.areas : i.area_id != null ? [i.area_id] : [];
const inAreas = (i, set) => areasOf(i).some(a => set.has(a));
const areaNames = i => areasOf(i).map(areaName).filter(Boolean).join(', ');
// a task list's own tasks, open ones first
const listTasks = id => S.items.filter(t => t.kind === 'todo' && t.list_id === id);
const listName = i => i.list_id ? (item(i.list_id) || {}).title || '' : '';
const hName = id => (S.horizons.find(h => h.id === id) || {}).name || '';
const roots = () => S.areas.filter(a => a.parent_id == null || !areaById(a.parent_id));
const kids = id => S.areas.filter(a => a.parent_id === id);
// brand guidebooks and Pregled hold no items, so they are left out unless asked for
function areaRows(brands) { const out = []; const walk = (a, d) => { if (a.kind && !brands) return; out.push({ a, d }); kids(a.id).forEach(c => walk(c, d + 1)); }; roots().forEach(a => walk(a, 0)); return out; }
function topAreaOf(id) { let a = areaById(id); let n = 0; while (a && a.parent_id != null && areaById(a.parent_id) && n++ < 20) a = areaById(a.parent_id); return a; }
// An Area's mark: its icon if it has one, otherwise a dot. Both take the Area's colour.
function areaMark(id, px) {
  const a = areaById(id), w = px || 14;
  if (a) return `<span class="amark" style="width:${w}px">${folderSVG(a)}</span>`;
  const z = Math.round(w / 2); return `<span class="dot" style="display:inline-block;width:${z}px;height:${z}px;border-radius:50%;background:${areaColor(id)}"></span>`;
}
function areaColor(id) {
  for (let a = areaById(id), n = 0; a && n++ < 20; a = areaById(a.parent_id)) if (a.color) return a.color;
  const dz = areaById(id); if (dz && dz.design && window.FOLDER) { const d = areaDesign(dz); if (d) return FOLDER.repColor(d); }
  const t = topAreaOf(id); const i = t ? roots().indexOf(t) : -1; return i < 0 ? fam('grey', 'base') : AREA_COLORS[i % AREA_COLORS.length]; }
function descendants(id) { const s = new Set([id]); const walk = x => kids(x).forEach(c => { if (!s.has(c.id)) { s.add(c.id); walk(c.id); } }); walk(id); return s; }
// the Areas whose items show in an opened Area: itself and its sub-areas, without those hidden from it (off_parent)
function shownIn(id) { const s = new Set([id]); const walk = x => kids(x).forEach(c => { if (!c.off_parent && !s.has(c.id)) { s.add(c.id); walk(c.id); } }); walk(id); return s; }
function hueOf(id) { const h = (Number(id) * 137) % 360; return [h, (h + 40) % 360]; }
const grad = h => `linear-gradient(135deg,hsl(${h[0]} 38% 80%),hsl(${h[1]} 34% 68%))`;
function ago(ms) {
  const d = Math.floor((Date.now() - ms) / 864e5);
  if (d <= 0) return 'Today'; if (d === 1) return '1 day ago'; if (d < 60) return d + ' days ago';
  if (d < 730) return Math.floor(d / 30) + ' months ago'; return Math.floor(d / 365) + ' years ago';
}
const days = i => Math.floor((Date.now() - i.created_at) / 864e5);
const fmtDate = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dateInput = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
// The filters. When = the item's own date or Horizon, the same idea as the When field; Added = the day it was put in braindump.
const TYPE_NAME = { ...KIND_NAME, todo: 'Task' };
const DATES = { late: 'Late', week: 'This week', dated: 'Has a date', none: 'No date' };
const ADDED = { week: 'Last 7 days', month: 'Last 31 days' };
const addedName = v => ADDED[v] || String(v).replace('y:', '');
const onDate = (i, v) => {
  if (v === 'none') return !i.due && !i.horizon_id;
  if (v === 'late') return !!i.due && i.due < todayStr() && !i.done;
  if (v === 'week') { const m = weekStart(new Date()); return !!i.due && i.due >= dayKey(m) && i.due <= dayKey(addDays(m, 6)); }
  return !!i.due;
};
const addedIn = (i, v) => v === 'week' ? days(i) <= 7 : v === 'month' ? days(i) <= 31 : new Date(i.created_at).getFullYear() === +v.slice(2);
// what the opened page already is (an Area, a Horizon or a tag from the side column): not a filter there
const pageIs = () => {
  const f = S.f;
  if (__late.inArea()) return 'area';
  if (f.q.trim() || S.ask) return null;
  if (f.horizon && f.label === hName(f.horizon)) return 'horizon';
  if (f.tag && (f.label === f.tag || f.imported)) return 'tag';
  return null;
};
// the choices of one filter that would find something here, with the other filters as they are
function filterOpts(k) {
  const f = S.f, was = { ...f };
  let list;
  Object.assign(f, k === 'when' ? { horizon: null, date: null } : { [k]: null });
  try { list = filtered(false, true); } finally { Object.assign(f, was); }
  const some = (v, test) => list.some(test);
  if (k === 'area') return areaRows().filter(({ a }) => { const s = shownIn(a.id); return f.area === a.id || some(a, i => inAreas(i, s)); }).map(({ a, d }) => [String(a.id), '\u2003'.repeat(d) + a.name]);
  if (k === 'kind') return KINDS.filter(x => f.kind === x || some(x, i => i.kind === x)).map(x => [x, TYPE_NAME[x]]);
  if (k === 'tag') return S.tags.filter(t => f.tag === t.name || some(t, i => i.tags.includes(t.name))).map(t => [t.name, t.name]);
  if (k === 'when') return [
    ...S.horizons.filter(h => f.horizon === h.id || some(h, i => i.horizon_id === h.id)).map(h => ['h:' + h.id, h.name]),
    ...Object.keys(DATES).filter(v => f.date === v || some(v, i => onDate(i, v))).map(v => [v, DATES[v]])];
  const years = [...new Set(list.map(i => new Date(i.created_at).getFullYear()))].sort((a, b) => b - a).map(y => 'y:' + y);
  return ['week', 'month', ...years].filter(v => f.added === v || some(v, i => addedIn(i, v))).map(v => [v, addedName(v)]);
}
// A picture for the item: its own image, else the first image inside the note.
function thumbSrc(i) {
  if (i.image) return i.image;
  const m = i.kind === 'note' && (i.body || '').startsWith(RTE) && /<img[^>]+src="(\/files\/[\w.-]+)"/.exec(i.body);
  return m ? m[1] : null;
}
function thumb(i, cls) {
  const src = thumbSrc(i);
  if (src) return `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">`;
  if (i.kind === 'note' || i.kind === 'todo' || i.kind === 'list') return `<div class="${cls}" style="background:var(--soft)"></div>`;
  let word = i.brand || ''; if (!word && i.url) { try { word = new URL(i.url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ } }
  const ch = (word || i.title || '?').trim().charAt(0).toUpperCase();
  return `<div class="${cls} ph0" style="background:${grad(hueOf(i.id))}"><span>${esc(ch)}</span></div>`;
}

function filtered(skipKind, allRems) {
  const f = S.f;
  if (S.ask) return S.ask.ids.map(item).filter(Boolean);
  let list = S.items;
  if (f.q.trim()) {
    if (S.searchIds) list = S.searchIds.map(item).filter(Boolean);
    else {
      const q = norm(f.q).split(/\s+/).filter(Boolean);
      list = list.filter(i => { const hay = norm([i.title, i.brand, bodyPlain(i.body), i.summary, i.tags.join(' '), areaNames(i)].join(' ')); return q.every(t => hay.includes(t)); });
    }
  }
  // Apple reminders: found by their words, and under a tag or Horizon like any task
  if (f.q.trim()) {
    const q = norm(f.q).split(/\s+/).filter(Boolean), hit = (t, all) => { const h = norm(t); return all.every(x => h.includes(x)); };
    const inName = remsIn(i => hit(i.title, q)), rest = remsIn(i => !inName.includes(i) && hit([i.title, i.notes, i.tags.join(' '), i.subs.map(x => x.title).join(' '), areaNames(i)].join(' '), q));
    list = [...inName, ...list, ...rest];
  } else if ((allRems || f.tag || f.horizon || f.date || f.added || (f.kind === 'todo' && !f.area)) && !f.imported) list = [...list, ...remsIn(() => true)];
  const ad = f.area ? (f.q.trim() || S.ask ? descendants : shownIn)(f.area) : null;
  const out = list.filter(i => {
    if (f.imported ? !i.in_import : (i.in_import && !(f.q.trim() || S.ask))) return false;
    if (ad && !inAreas(i, ad)) return false;
    if (f.horizon && i.horizon_id !== f.horizon) return false;
    if (f.tag && !i.tags.includes(f.tag)) return false;
    if (!skipKind && f.kind && i.kind !== f.kind) return false;
    if (f.date && !onDate(i, f.date)) return false;
    if (f.added && !addedIn(i, f.added)) return false;
    return true;
  });
  // search results keep their relevance order; everything else follows the chosen date order
  if (!(f.q.trim() || S.ask)) out.sort((a, b) => S.sort === 'oldest' ? a.created_at - b.created_at : b.created_at - a.created_at);
  return out;
}

async function patch(id, fields) {
  if (isRem(id)) return patchRem(id, fields);
  const i = item(id); if (!i) return;
  Object.assign(i, fields);
  const r = await api('PATCH', '/api/items/' + id, fields);
  if (r && r.id === id) { const idx = S.items.findIndex(x => x.id === id); if (idx >= 0) { S.items[idx] = r; } }
}

/* ---------- rich note text ---------- */
const RTE = '<!--rte-->';
const OKTAG = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'UL', 'OL', 'LI', 'DIV', 'P', 'BR', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'A', 'IMG', 'HR', 'SPAN']);
function cleanHTML(html) {
  const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
  (function walk(n) {
    [...n.childNodes].forEach(c => {
      if (c.nodeType === 8) c.remove();
      else if (c.nodeType === 1) {
        if (!OKTAG.has(c.tagName)) { walk(c); c.replaceWith(...c.childNodes); return; }
        const t = c.tagName, keepCl = t === 'UL' && c.classList.contains('cl'), done = t === 'LI' && c.hasAttribute('data-done');
        const href = c.getAttribute('href') || '', src = c.getAttribute('src') || '', att = c.classList.contains('att'), dl = c.getAttribute('download');
        const stc = c.style.color, stb = c.style.backgroundColor, sta = c.style.textAlign, wid = c.style.getPropertyValue('--w').trim() || (/^[\d.]+%$/.test(c.style.width) && c.parentNode.dataset && c.parentNode.dataset.cols === '1' ? c.style.width.slice(0, -1) : '');
        const pics = t === 'DIV' && c.classList.contains('pics') && (/^[1-4]$/.test(c.dataset.cols) ? c.dataset.cols : '1');
        const full = c.dataset.full || '', crop = c.dataset.crop || '';
        const alt = c.getAttribute('alt'), acc = t === 'DIV' && ['acc', 'acc-h', 'acc-b'].find(k => c.classList.contains(k)), accOpen = acc === 'acc' && c.hasAttribute('data-open');
        [...c.attributes].forEach(x => c.removeAttribute(x.name));
        if (keepCl) c.className = 'cl';
        if (done) c.setAttribute('data-done', '1');
        if (acc) c.className = acc;
        if (pics) { c.className = 'pics'; c.setAttribute('data-cols', pics); c.setAttribute('contenteditable', 'false'); }
        if (t === 'IMG' && /^\d{1,3}(\.\d+)?$/.test(wid)) c.style.setProperty('--w', wid);
        if (/^(rgb\(|#)/i.test(stc)) c.style.color = stc;
        if (/^(rgb\(|#)/i.test(stb) && !/^rgba\(0, 0, 0, 0\)/.test(stb)) c.style.backgroundColor = stb;
        if (/^(center|right|justify)$/.test(sta) && /^(DIV|P|H1|H2|H3|LI|BLOCKQUOTE)$/.test(t)) c.style.textAlign = sta;
        if (t === 'SPAN') { if (!c.getAttribute('style')) { walk(c); c.replaceWith(...c.childNodes); return; } }
        if (accOpen) c.setAttribute('data-open', '1');
        if (t === 'A') {
          if (!/^(https?:\/\/|mailto:|\/files\/)/i.test(href)) { c.replaceWith(...c.childNodes); return; }
          c.setAttribute('href', href); c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener');
          if (att) { c.className = 'att'; if (dl) c.setAttribute('download', dl); }
        }
        if (t === 'IMG') { if (!/^\/files\/[\w.-]+$/.test(src)) { c.remove(); return; } c.setAttribute('src', src); if (alt) c.setAttribute('alt', alt); if (/^\/files\/[\w.-]+$/.test(full) && /^[\d.]+( [\d.]+){3}$/.test(crop)) { c.setAttribute('data-full', full); c.setAttribute('data-crop', crop); } }
        walk(c);
      }
    });
  })(doc.body);
  return doc.body.innerHTML;
}
function bodyHTML(b) {
  b = b || '';
  if (b.startsWith(RTE)) return cleanHTML(b.slice(RTE.length));
  return b ? b.split('\n').map(l => `<div>${l ? esc(l) : '<br>'}</div>`).join('') : '';
}
function bodyPlain(b) {
  b = b || '';
  // ￼ marks where an Apple Notes attachment sat; it shows as a broken box
  if (!b.startsWith(RTE)) return b.replace(/￼/g, '');
  const doc = new DOMParser().parseFromString('<body>' + cleanHTML(b.slice(RTE.length)) + '</body>', 'text/html');
  let out = '';
  const nl = () => { if (out && !out.endsWith('\n')) out += '\n'; }; // headings and lists always start on their own line
  (function walk(n, ctx) {
    n.childNodes.forEach(c => {
      if (c.nodeType === 3) out += c.textContent;
      else if (c.tagName === 'BR') out += '\n';
      else if (c.tagName === 'IMG') out += '';
      else if (c.tagName === 'UL' || c.tagName === 'OL') { nl(); let k = 0; c.childNodes.forEach(li => { if (li.tagName === 'UL' || li.tagName === 'OL') { walk({ childNodes: [li] }, c); return; } k++; out += (c.classList.contains('cl') ? (li.hasAttribute && li.hasAttribute('data-done') ? '☑ ' : '☐ ') : c.tagName === 'OL' ? k + '. ' : '• '); walk(li, c); nl(); }); }
      else { const block = /^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(c.tagName); if (block) nl(); walk(c, ctx); if (block) out += '\n'; }
    });
  })(doc.body);
  return out.replace(/￼/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- cards, list ---------- */
function cardHTML(i) {
  const sel = S.sel === i.id ? ' sel' : '';
  const place = S.f.imported && i.in_import ? `<button class="place" data-place="${i.id}" aria-label="Place">✓</button>` : '';
  return `<div class="card brick${sel}${S.multi.has(i.id) ? ' picked' : ''}" data-id="${i.id}"><span class="pick">${S.multi.has(i.id) ? '✓' : ''}</span>${place}${brickPin(i)}${brickHTML(i)}</div>`;
}
// Masonry: cards go across the columns left to right, each column stacks its own cards.
let gridCols = 0;
function colCount() { const c = $('#content'); let w = innerWidth; if (c && c.clientWidth) { const st = getComputedStyle(c); w = c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight); } return Math.max(1, Math.floor((w + 16) / (230 + 16))); }
function renderGrid(items) {
  const n = gridCols = colCount(), cols = Array.from({ length: n }, () => []);
  items.forEach((it, k) => cols[k % n].push(cardHTML(it)));
  return `<div class="grid">${cols.map(c => `<div class="gcol">${c.join('')}</div>`).join('')}</div>`;
}
function renderList(items) {
  return `<div class="list">${items.map(i => `<div class="row${S.multi.has(i.id) ? ' picked' : ''}" data-id="${i.id}"><span class="pick">${S.multi.has(i.id) ? '✓' : ''}</span>
   ${thumb(i, 'th')}
   <div><div style="font-weight:500">${esc(i.title)}</div><div class="m">${esc(i.brand || KIND_NAME[i.kind])}</div></div>
   <div class="m"><span style="margin-right:7px;display:inline-flex;vertical-align:middle">${areaMark(i.area_id, 14)}</span>${esc(areaNames(i))}</div>
   <div class="m">${esc(hName(i.horizon_id))}</div>
   <div class="m" title="${esc(ago(i.created_at))}">${fmtDate(i.created_at)}</div>
   <button class="dots rowdots" data-details="${i.id}" aria-label="Details">…</button></div>`).join('')}</div>`;
}

/* ---------- map: removed 6 Nov 2026 (Grid and List stay) ---------- */
let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (S.view === 'grid' && colCount() !== gridCols && $('#content .grid')) renderBody(); }, 120); });

/* ---------- canvas (boards) ---------- */
let B = null; // open board {id, els, timer}
let renderSeq = 0;
function leaveBoard() { flushBoard(); B = null; S.board = null; }
function saveBoardSoon() { if (!B) return; clearTimeout(B.timer); B.timer = setTimeout(flushBoard, 600); }
function flushBoard() {
  if (!B || (!B.dirty && !B.timer)) return;
  clearTimeout(B.timer); B.timer = null;
  if (!B.loaded) return;
  B.dirty = false;
  fetch('/api/boards/' + B.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ elements: B.els }), keepalive: true }).catch(() => {});
}
addEventListener('pagehide', flushBoard);
const eid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function renderCanvas() {
  const c = $('#content');
  if (S.board) { renderBoard(S.board); return; }
  c.style.padding = ''; S.view = 'grid'; render();
}
function openBoard(id) { S.board = id; S.view = 'canvas'; closePanel(); render(); }

async function renderBoard(id) {
  flushBoard();
  const c = $('#content'); c.style.padding = '0';
  // the frame is drawn by React (web/src/board/BoardFrame.jsx); the drawing engine below is board.js
  window.__reactContent.board(id);
  B = { id, els: [], timer: null, loaded: false, dirty: false };
  const r = await api('GET', '/api/boards/' + id);
  if (!B || B.id !== id || !$('#board')) return;
  B.els = Array.isArray(r.elements) ? r.elements : []; B.loaded = true;
  BoardApp.mount(B); // the canvas itself lives in board.js
}
// Upload an image for the open board; x, y are screen coordinates (optional).
async function boardImage(file, x, y) {
  if (!B || !B.loaded) return;
  const r = await fetch('/api/boards/' + B.id + '/image', { method: 'POST', headers: { 'x-filename': safeName(file.name) }, body: file }).then(r => r.json()).catch(() => ({}));
  if (!r.file || !B) return;
  BoardApp.addImage(r.file, x, y);
}
/* ---------- panel ---------- */

// Plain typed lines ("- a", "1. a", "[] a") to real lists, for pasting.
function listsFromText(text) {
  const kind = l => /^\s*(\[[ xX]?\])\s+/.test(l) ? 'cl' : /^\s*[-*•–]\s+/.test(l) ? 'ul' : /^\s*\d+[.)]\s+/.test(l) ? 'ol' : null;
  let html = '', cur = null; const close = () => { if (cur) { html += cur === 'ol' ? '</ol>' : '</ul>'; cur = null; } };
  text.split('\n').forEach(l => {
    const k = kind(l);
    if (!k) { close(); html += `<div>${l.trim() ? esc(l) : '<br>'}</div>`; return; }
    if (cur !== k) { close(); html += k === 'ol' ? '<ol>' : k === 'cl' ? '<ul class="cl">' : '<ul>'; cur = k; }
    html += `<li${k === 'cl' && /^\s*\[[xX]\]/.test(l) ? ' data-done="1"' : ''}>${esc(l.replace(/^\s*(\[[ xX]?\]|[-*•–]|\d+[.)])\s+/, ''))}</li>`;
  });
  close(); return html;
}
function setupRTE(ed, id, i, root = document, onSave = null) {
  const Q = sel => root.querySelector(sel);
  const save = () => {
    const h = cleanHTML(ed.innerHTML), t = h.replace(/<[^>]*>/g, '').trim();
    const v = t || /<(li|img|hr)\b/.test(h) ? RTE + h : '';
    if (v !== i.body) { i.body = v; if (onSave) onSave(v); else if (id != null) { patch(id, { body: v }); refreshLists(); } }
  };
  const block = () => { let n = getSelection().anchorNode; while (n && n !== ed && !(n.nodeType === 1 && (n.tagName === 'DIV' || n.tagName === 'LI' || n.tagName === 'P'))) n = n.parentNode; return n === ed ? null : n; };
  const list = () => { let n = getSelection().anchorNode; while (n && n !== ed) { if (n.tagName === 'UL' || n.tagName === 'OL') return n; n = n.parentNode; } return null; };
  const toList = kind => {
    ed.focus();
    const cur = list(), tag = kind === 'ol' ? 'OL' : 'UL';
    const same = cur && cur.tagName === tag && cur.classList.contains('cl') === (kind === 'cl');
    if (same) { document.execCommand(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList'); return; }
    if (cur) {
      const sel = getSelection(), an = sel.anchorNode, ao = sel.anchorOffset;
      let now = cur;
      if (cur.tagName !== tag) { now = document.createElement(tag.toLowerCase()); while (cur.firstChild) now.appendChild(cur.firstChild); cur.replaceWith(now); }
      now.classList.toggle('cl', kind === 'cl');
      if (kind !== 'cl') now.querySelectorAll('li').forEach(li => li.removeAttribute('data-done'));
      if (an) { const r = document.createRange(); try { r.setStart(an, ao); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); } catch (e) {} }
      return;
    }
    document.execCommand(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
    const now = list(); if (now) now.classList.toggle('cl', kind === 'cl');
  };
  const accOf = n => { while (n && n !== ed) { if (n.nodeType === 1 && n.classList.contains('acc')) return n; n = n.parentNode; } return null; };
  const topBlock = n => { while (n && n.parentNode !== ed) n = n.parentNode; return n && n.parentNode === ed ? n : null; };
  const caretTo = (el, end) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!end); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); };
  // turn the current line (or the selected lines) into a collapsible section, or unwrap the one the caret is in
  const toAccordion = () => {
    ed.focus();
    const sel = getSelection(); if (!sel.rangeCount) return;
    const cur = accOf(sel.anchorNode);
    if (cur) {
      const h = cur.querySelector(':scope > .acc-h'), b = cur.querySelector(':scope > .acc-b'), frag = document.createDocumentFragment();
      const head = document.createElement('div'); head.textContent = h ? h.textContent : ''; if (!head.textContent) head.innerHTML = '<br>';
      frag.appendChild(head); if (b) [...b.childNodes].forEach(x => frag.appendChild(x));
      cur.replaceWith(frag); caretTo(head, true); return;
    }
    const r = sel.getRangeAt(0), a = topBlock(r.startContainer), z = topBlock(r.endContainer);
    if (!a || !z) { document.execCommand('formatBlock', false, 'div'); return; }
    const blocks = []; for (let n = a; n; n = n.nextSibling) { blocks.push(n); if (n === z) break; }
    const acc = document.createElement('div'); acc.className = 'acc'; acc.setAttribute('data-open', '1');
    const head = document.createElement('div'); head.className = 'acc-h';
    const body = document.createElement('div'); body.className = 'acc-b';
    if (blocks.length === 1 && blocks[0].textContent.trim() && !/^(UL|OL)$/.test(blocks[0].tagName)) {
      head.textContent = blocks[0].textContent.trim(); body.innerHTML = '<div><br></div>';
    } else {
      head.textContent = 'Section'; blocks.forEach(x => body.appendChild(x));
      if (!body.firstChild) body.innerHTML = '<div><br></div>';
    }
    acc.append(head, body);
    if (blocks[0].parentNode === ed) blocks[0].before(acc); else ed.appendChild(acc);
    blocks.forEach(x => { if (x.parentNode === ed) x.remove(); });
    if (head.textContent === 'Section') { const rr = document.createRange(); rr.selectNodeContents(head); sel.removeAllRanges(); sel.addRange(rr); }
    else caretTo(body.firstChild, false);
  };
  let savedRange = null;
  const keepRange = () => { const sel = getSelection(); if (sel.rangeCount && ed.contains(sel.anchorNode)) savedRange = sel.getRangeAt(0).cloneRange(); };
  const restore = () => { ed.focus(); if (savedRange) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(savedRange); } };
  const pics = setupPics(ed, () => { save(); state(); });
  const insertFiles = async (files, beside) => {
    if (!beside) keepRange();
    const imgs = []; let html = '';
    for (const f of files) {
      const r = await fetch('/api/attach', { method: 'POST', headers: { 'x-filename': encodeURIComponent(f.name || 'file') }, body: f }).then(r => r.json()).catch(() => null);
      if (!r || !r.file) continue;
      if (r.image) imgs.push(r.file); else html += `<a class="att" href="${esc(r.file)}" download="${esc(r.name)}" target="_blank">${esc(r.name)}</a>&nbsp;`;
    }
    if (!html && !imgs.length) return;
    // the note may have been closed or redrawn while the files were saving: then they go at its end
    const gone = !ed.isConnected;
    if (html && gone) ed.insertAdjacentHTML('beforeend', html);
    else if (html) { restore(); document.execCommand('insertHTML', false, html); keepRange(); }
    if (imgs.length) { if (!gone) ed.focus({ preventScroll: true }); pics.insert(imgs, gone ? null : savedRange, beside); if (!gone) keepRange(); }
    save();
    if (gone && id != null && S.sel === id) openPanel(id);
  };
  // files dropped anywhere on the open note (content/pageHandlers.js): where they were let go, or at the end
  ed.takeDrop = (e, files) => {
    const on = ed.contains(e.target) && e.target.closest('.pics'), beside = on && (e.target.tagName === 'IMG' ? e.target : on.lastElementChild);
    if (beside) return files.then(l => insertFiles(l, beside));
    let r = ed.contains(e.target) && document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    if (!r || !ed.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); }
    savedRange = r; ed.focus({ preventScroll: true }); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    return files.then(l => insertFiles(l));
  };
  ed.takeFiles = l => insertFiles(l);
  const state = () => {
    const bar = Q('.rtb'); if (!bar || !document.body.contains(bar)) return;
    ['bold', 'italic', 'underline', 'strikeThrough'].forEach(c => { const b = bar.querySelector(`[data-cmd=${c}]`); if (b) b.classList.toggle('on', document.queryCommandState(c)); });
    const l = list();
    bar.querySelector('[data-cmd=ul]').classList.toggle('on', !!l && l.tagName === 'UL' && !l.classList.contains('cl'));
    bar.querySelector('[data-cmd=ol]').classList.toggle('on', !!l && l.tagName === 'OL');
    bar.querySelector('[data-cmd=cl]').classList.toggle('on', !!l && l.classList.contains('cl'));
    const sl = getSelection(), an = sl.rangeCount ? sl.anchorNode : null;
    bar.querySelector('[data-cmd=link]').classList.toggle('on', !!an && !!inLink(an));
    bar.querySelector('[data-cmd=acc]').classList.toggle('on', !!an && !!accOf(an));
    ['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull'].forEach(c => { const b = bar.querySelector(`[data-cmd=${c}]`); if (b) b.classList.toggle('on', !!an && ed.contains(an) && document.queryCommandState(c)); });
    ['undo', 'redo'].forEach(c => { const b = bar.querySelector(`[data-cmd=${c}]`); if (b) b.disabled = !document.queryCommandEnabled(c) && !(c === 'undo' && pics.canUndo()); });
    let n = getSelection().anchorNode, v = 'div', q = false;
    while (n && n !== ed) { if (n.tagName === 'BLOCKQUOTE') q = true; if (/^H[1-3]$/.test(n.tagName)) { v = n.tagName.toLowerCase(); break; } n = n.parentNode; }
    Q('.rteblock').value = v; bar.querySelector('[data-cmd=quote]').classList.toggle('on', q);
  };
  document.addEventListener('selectionchange', () => { if (document.activeElement === ed) { keepRange(); state(); } });
  Q('.rtb').onmousedown = e => { if (e.target.tagName !== 'SELECT') e.preventDefault(); };
  Q('.rteblock').onchange = e => { restore(); document.execCommand('formatBlock', false, e.target.value); save(); state(); };
  Q('.rtb').onclick = e => {
    const b = e.target.closest('[data-cmd]'); if (!b) return; const c = b.dataset.cmd;
    ed.focus();
    if (c === 'undo' && pics.undo()) { state(); return; }
    if (['bold', 'italic', 'underline', 'strikeThrough', 'undo', 'redo'].includes(c)) document.execCommand(c);
    else if (c === 'color' || c === 'hilite') { keepRange(); const p = Q(`.rpal[data-pal=${c}]`), was = p.hidden; Q('.rtb').querySelectorAll('.rpal').forEach(x => x.hidden = true); p.hidden = !was; return; }
    else if (/^justify/.test(c)) document.execCommand(c);
    else if (c === 'unlink') document.execCommand('unlink');
    else if (c === 'indent' || c === 'outdent') document.execCommand(c);
    else if (c === 'hr') document.execCommand('insertHorizontalRule');
    else if (c === 'quote') { let n = getSelection().anchorNode, q = false; while (n && n !== ed) { if (n.tagName === 'BLOCKQUOTE') q = true; n = n.parentNode; } document.execCommand('formatBlock', false, q ? 'div' : 'blockquote'); }
    else if (c === 'clear') { document.execCommand('removeFormat'); document.execCommand('formatBlock', false, 'div'); const l = list(); if (l) document.execCommand(l.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList'); }
    else if (c === 'acc') toAccordion();
    else if (c === 'link') toggleLink();
    else if (c === 'file') { keepRange(); Q('.rtefile').click(); return; }
    else toList(c);
    save(); state();
  };
  // links: typed or pasted web addresses turn into links; the toolbar button adds or removes one
  const URLRE = /(?:https?:\/\/|www\.)[^\s <>"]+$/i;
  const hrefOf = t => (/^www\./i.test(t) ? 'https://' + t : t);
  const inLink = n => { while (n && n !== ed) { if (n.tagName === 'A') return n; n = n.parentNode; } return null; };
  const wrapUrl = (node, end) => {
    let m = URLRE.exec(node.data.slice(0, end)); if (!m) return null;
    let t = m[0].replace(/[.,;:!?)\]]+$/, ''); if (!/\.[a-z]{2,}|^https?:\/\/\S+/i.test(t) || t.length < 6) return null;
    const start = m.index, r = document.createRange(); r.setStart(node, start); r.setEnd(node, start + t.length);
    const a = document.createElement('a'); a.href = hrefOf(t); a.target = '_blank'; a.rel = 'noopener'; r.surroundContents(a);
    return a;
  };
  const autolink = () => {
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
    const n = sel.anchorNode; if (!n || n.nodeType !== 3 || inLink(n)) return false;
    const a = wrapUrl(n, sel.anchorOffset); if (!a) return false;
    let nx = a.nextSibling; if (!nx || nx.nodeType !== 3) { nx = document.createTextNode(''); a.after(nx); }
    const r = document.createRange(); r.setStart(nx, 0); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
    return true;
  };
  const linkifyAll = () => {
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    let changed = false;
    nodes.forEach(n => {
      if (inLink(n) || n.parentNode.closest && n.parentNode.closest('.acc-h')) return;
      let cur = n, guard = 0;
      for (;;) {
        const re = /(?:https?:\/\/|www\.)[^\s <>"]+/ig; re.lastIndex = 0;
        const m = re.exec(cur.data); if (!m || guard++ > 20) break;
        const t = m[0].replace(/[.,;:!?)\]]+$/, ''); if (t.length < 6) break;
        const tail = cur.splitText(m.index + t.length); wrapUrl(cur, m.index + t.length); changed = true; cur = tail;
      }
    });
    return changed;
  };
  const toggleLink = () => {
    const sel = getSelection(), cur = sel.rangeCount ? inLink(sel.anchorNode) : null;
    if (cur) { document.execCommand('unlink'); return; }
    keepRange();
    let u = prompt('Link address', 'https://'); if (!u || !u.trim() || u.trim() === 'https://') { restore(); return; }
    u = u.trim(); if (!/^(https?:\/\/|mailto:)/i.test(u)) u = 'https://' + u;
    restore();
    if (getSelection().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a>&nbsp;`); else document.execCommand('createLink', false, u);
  };
  Q('.rtb').addEventListener('click', e => {
    const w = e.target.closest('.sw'); if (!w) return;
    restore(); document.execCommand('styleWithCSS', false, true);
    if (w.dataset.for === 'color') document.execCommand('foreColor', false, w.dataset.sw || tok('ink'));
    else document.execCommand('hiliteColor', false, w.dataset.sw || 'transparent');
    document.execCommand('styleWithCSS', false, false);
    Q('.rtb').querySelectorAll('.rpal').forEach(x => x.hidden = true); save(); state();
  });
  Q('.rtefile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; insertFiles(fs); };
  // typing "- ", "1. " or "[] " at the start of a line starts a list
  ed.addEventListener('input', e => {
    if (e.inputType === 'insertText' && (e.data === ' ' || e.data === '\u00a0')) {
      const sel = getSelection(), n = sel.anchorNode;
      if (n && n.nodeType === 3 && sel.anchorOffset > 0 && !inLink(n)) {
        const off = sel.anchorOffset, a = wrapUrl(n, off - 1);
        if (a) { const nx = a.nextSibling; const r = document.createRange(); r.setStart(nx, nx.data.length); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); save(); }
      }
    }
    if (e.inputType === 'insertParagraph') { const li = block(); if (li && li.tagName === 'LI') li.removeAttribute('data-done'); }
    if (e.inputType === 'insertText' && e.data) {
      let b = block();
      if (!b) { document.execCommand('formatBlock', false, 'div'); b = block(); }
      if (!b || b.tagName === 'LI' || b.classList.contains('acc-h')) return;
      const m = /^(-|\*|1\.|\[\]|\[ \])[ \u00a0]/.exec(b.textContent); if (!m) return;
      const tn = (function f(n) { for (const c of n.childNodes) { if (c.nodeType === 3) return c; const r = c.nodeType === 1 && f(c); if (r) return r; } return null; })(b);
      if (!tn) return;
      const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, m[0].length);
      r.deleteContents();
      const sel = getSelection(), r2 = document.createRange(); r2.selectNodeContents(b); r2.collapse(false); sel.removeAllRanges(); sel.addRange(r2);
      toList(m[1] === '1.' ? 'ol' : m[1][0] === '[' ? 'cl' : 'ul');
      const li = block();
      if (li) { const r3 = document.createRange(); r3.selectNodeContents(li); r3.collapse(false); sel.removeAllRanges(); sel.addRange(r3); }
    }
  });
  ed.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a');
    if (a && ed.contains(a)) { e.preventDefault(); if (a.classList.contains('att') || e.metaKey || e.ctrlKey) window.openOut(a.href); return; }
    const ah = e.target.closest && e.target.closest('.acc-h');
    if (ah && ed.contains(ah)) { if (e.clientX - ah.getBoundingClientRect().left < 26) { ah.parentNode.toggleAttribute('data-open'); save(); } return; }
    const li = e.target.closest && e.target.closest('li');
    if (!li || !ed.contains(li) || !li.parentNode.classList.contains('cl')) return;
    if (e.clientX - li.getBoundingClientRect().left < 26) { li.toggleAttribute('data-done'); save(); }
  });
  ed.addEventListener('paste', e => {
    e.preventDefault();
    const files = [...((e.clipboardData && e.clipboardData.files) || [])];
    if (files.length) { insertFiles(files); return; }
    const t = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (/^https?:\/\/\S+$/.test(t.trim()) && !getSelection().isCollapsed) document.execCommand('createLink', false, t.trim());
    else if (/^(https?:\/\/|www\.)\S+$/i.test(t.trim())) document.execCommand('insertHTML', false, `<a href="${esc(hrefOf(t.trim()))}">${esc(t.trim())}</a>&nbsp;`);
    else if (/^\s*(\[[ xX]?\]|[-*•–]|\d+[.)])\s+/m.test(t) && t.includes('\n')) document.execCommand('insertHTML', false, cleanHTML(listsFromText(t)));
    else document.execCommand('insertText', false, t);
  });
  ed.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey) {
      const run = f => { e.preventDefault(); f(); save(); state(); };
      if (k === 'z' && !e.shiftKey && pics.undo()) { e.preventDefault(); state(); return; }
      if (k === 'k' && !e.shiftKey) { run(toggleLink); return; }
      if (e.shiftKey && k === 'x') { run(() => document.execCommand('strikeThrough')); return; }
      if (e.shiftKey && e.code === 'Digit7') { run(() => toList('ol')); return; }
      if (e.shiftKey && e.code === 'Digit8') { run(() => toList('ul')); return; }
      if (e.shiftKey && e.code === 'Digit9') { run(() => toList('cl')); return; }
      if (e.altKey && /^Digit[1-3]$/.test(e.code)) { run(() => document.execCommand('formatBlock', false, 'h' + e.code.slice(-1))); return; }
    }
    if ((e.metaKey || e.ctrlKey) && 'biu'.includes(k) && k.length === 1) { e.preventDefault(); document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[k]); save(); }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      const b = block(), sl = getSelection(), acc = sl.rangeCount ? accOf(sl.anchorNode) : null;
      if (acc && b && b.classList.contains('acc-h')) { e.preventDefault(); acc.toggleAttribute('data-open'); save(); return; }
      if (b && b.tagName === 'LI' && b.parentNode.classList.contains('cl')) { e.preventDefault(); b.toggleAttribute('data-done'); save(); return; }
    }
    if (e.key === 'Enter' && !e.isComposing && autolink()) save();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      const b = block(), acc = accOf(getSelection().anchorNode);
      if (acc && b && b.classList.contains('acc-h')) {
        e.preventDefault(); acc.setAttribute('data-open', '1');
        let first = acc.querySelector(':scope > .acc-b > *'); if (!first) { const bd = acc.querySelector(':scope > .acc-b'); bd.innerHTML = '<div><br></div>'; first = bd.firstChild; }
        caretTo(first, false); save(); return;
      }
      // Enter on an empty last line inside a section steps out below it
      if (acc && b && b.parentNode.classList && b.parentNode.classList.contains('acc-b') && !b.textContent && b === b.parentNode.lastElementChild && b.parentNode.children.length > 1) {
        e.preventDefault(); b.remove();
        const nx = document.createElement('div'); nx.innerHTML = '<br>'; acc.after(nx); caretTo(nx, false); save(); return;
      }
    }
    if (e.key === 'Backspace' && getSelection().isCollapsed) {
      const b = block(), acc = accOf(getSelection().anchorNode);
      if (acc && b && b.classList.contains('acc-h') && !b.textContent) { e.preventDefault(); toAccordion(); save(); return; }
    }
    if (e.key === 'Tab' && list()) { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); }
  });
  // toolbar: one tab stop, arrow keys move between the buttons
  {
    const bar = Q('.rtb'), items = () => [...bar.querySelectorAll('button:not(:disabled),select')];
    const rove = cur => items().forEach(x => { x.tabIndex = x === cur ? 0 : -1; });
    rove(items()[0]);
    bar.addEventListener('focusin', e => { if (e.target.matches('button,select')) rove(e.target); });
    bar.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const it = items(); let k = it.indexOf(document.activeElement); if (k < 0) return;
      e.preventDefault();
      k = e.key === 'ArrowRight' ? (k + 1) % it.length : e.key === 'ArrowLeft' ? (k - 1 + it.length) % it.length : e.key === 'Home' ? 0 : it.length - 1;
      it[k].focus();
    });
  }
  if (linkifyAll()) save();
  ed.onblur = save;
}

const RTE_COLORS = [tok('ink'), tok('muted'), ...['pink','red','orange','yellow','green','teal','blue','purple'].map(f => fam(f, 'dark'))];
const RTE_HILITES = [tok('sticky'), ...['pink', 'green', 'blue', 'purple', 'orange', 'grey'].map(f => fam(f, 'light'))];
const rteBarHTML = () => {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform), K = mac ? '⌘' : 'Ctrl+';
  const btn = (cmd, icon, tip) => `<button type="button" data-cmd="${cmd}" title="${tip}" aria-label="${tip.replace(/ \(.*/, '')}">${ic(icon, 16)}</button>`;
  const sep = '<span class="sep"></span>';
  const pal = (cmd, list, none) => `<div class="rpal" data-pal="${cmd}" hidden>${list.map(c => `<button type="button" class="sw" data-sw="${c}" data-for="${cmd}" style="background:${c}" aria-label="${c}"></button>`).join('')}<button type="button" class="sw none" data-sw="" data-for="${cmd}" title="${none}" aria-label="${none}">×</button></div>`;
  return `<div class="rtb" role="toolbar" aria-label="Text formatting" >
    <div class="rrow">
      ${btn('undo', 'undo-2', 'Undo (' + K + 'Z)')}${btn('redo', 'redo-2', 'Redo (' + K + (mac ? '⇧Z' : 'Y') + ')')}${sep}
      <select class="rteblock" title="Text style" aria-label="Text style"><option value="div">Normal</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option></select>${sep}
      ${btn('bold', 'bold', 'Bold (' + K + 'B)')}${btn('italic', 'italic', 'Italic (' + K + 'I)')}${btn('underline', 'underline', 'Underline (' + K + 'U)')}${btn('strikeThrough', 'strikethrough', 'Strikethrough (' + K + '⇧X)')}${sep}
      ${btn('color', 'baseline', 'Text colour')}${btn('hilite', 'highlighter', 'Highlight')}${sep}
      ${btn('clear', 'remove-formatting', 'Clear formatting')}
    </div>
    <div class="rrow">
      ${btn('ul', 'list', 'Bulleted list (' + K + '⇧8)')}${btn('ol', 'list-ordered', 'Numbered list (' + K + '⇧7)')}${btn('cl', 'list-checks', 'Checklist (' + K + '⇧9)')}${sep}
      ${btn('outdent', 'list-indent-decrease', 'Decrease indent (⇧Tab)')}${btn('indent', 'list-indent-increase', 'Increase indent (Tab)')}${sep}
      ${btn('justifyLeft', 'align-left', 'Align left')}${btn('justifyCenter', 'align-center', 'Align centre')}${btn('justifyRight', 'align-right', 'Align right')}${btn('justifyFull', 'align-justify', 'Justify')}${sep}
      ${btn('link', 'link', 'Link (' + K + 'K)')}${btn('unlink', 'unlink', 'Remove link')}${sep}
      ${btn('quote', 'quote', 'Quote')}${btn('hr', 'minus', 'Divider line')}${btn('acc', 'list-collapse', 'Collapsible section')}${btn('file', 'paperclip', 'Add image or file')}
    </div>
    ${pal('color', RTE_COLORS, 'Default colour')}${pal('hilite', RTE_HILITES, 'No highlight')}
    <input type="file" class="rtefile" aria-label="Add image or file" multiple hidden>
  </div>`;
};
const metaLine = i => {
  const du = i.kind === 'todo' && i.due ? dueInfo(i.due) : null, hz = S.horizons.find(h => h.id === i.horizon_id);
  const bits = [du && `<span class="${du.cls}">${esc(du.txt)}</span>`, `<span>${esc(areaNames(i))}</span>`, hz && `<span>${esc(hz.name)}</span>`, i.tags.length && `<span>${i.tags.length} ${i.tags.length === 1 ? 'tag' : 'tags'}</span>`].filter(Boolean);
  return `<span class="mlab">Details</span>${bits.join('<i>·</i>')}`;
};
function openPanel(id, full) {
  const changed = S.sel !== id || !$('#panel').classList.contains('open');
  if (changed && !$('#panel').contains(document.activeElement)) S.panelOpener = document.activeElement;
  if (full !== undefined) S.pfull = full;
  if (S.sel !== id) S.subOpen = null;
  S.sel = id; const i = item(id); if (!i) return;
  if (i.kind === 'artifact') S.pfull = true; // a live page needs the room
  // the panel itself is drawn by React (web/src/panel/Panel.jsx), fresh on every open as before
  window.__panelShow(id);
  $('#panel').setAttribute('role', 'region'); $('#panel').setAttribute('aria-label', 'Item details');
  $('#panel').classList.add('open'); syncPanelMode();
  $('#panel').tabIndex = -1; if (changed) $('#panel').focus({ preventScroll: true });
  const seen = () => { if (i.is_new) { S.keepNew.add(id); i.is_new = false; patch(id, { is_new: false }); } };
  seen();
  refreshLists();
  if (window.__reactContent.on()) window.__reactContent.redraw(); else document.querySelectorAll('.card,.row').forEach(c => c.classList.toggle('sel', +c.dataset.id === id));

}

/* ---------- a task list's tasks in the panel ---------- */
function renderPlist(id) { if (window.__panelPlist) window.__panelPlist(); }
/* ---------- subtasks ---------- */
function renderSubs(id) { if (window.__panelSubs) window.__panelSubs(); }
const syncSubs = (id, r) => { const i = item(id); if (i && r && r.subs) { i.subs = r.subs; renderSubs(id); refreshLists(); } };
async function delItem(id) {
  if (isRem(id)) { if (await deleteRem(id)) { if (S.sel === id) closePanel(); render(); } return; }
  await api('DELETE', '/api/items/' + id);
  S.items = S.items.filter(x => x.id !== id); S.items.forEach(x => x.links = x.links.filter(l => l !== id));
  if (S.board === id) leaveBoard();
  closePanel(); render();
}
function syncPanelMode() {
  const p = $('#panel'), full = !!S.pfull && p.classList.contains('open');
  p.classList.toggle('full', full); document.body.classList.toggle('pfull', full);
  document.body.classList.toggle('pside', !full && p.classList.contains('open'));
  navRecord();
  if (!full) { p.style.left = p.style.right = p.style.top = ''; return; }
  // full size covers the filters and view switch too: they do nothing for one item
  const m = document.querySelector('.main').getBoundingClientRect();
  p.style.left = m.left + 'px'; p.style.right = (innerWidth - m.right) + 'px'; p.style.top = Math.max(0, m.top) + 'px';
}
new ResizeObserver(() => syncPanelMode()).observe(document.querySelector('.main'));
addEventListener('resize', syncPanelMode);
function closePanel() { const was = $('#panel').classList.contains('open'); S.sel = null; $('#panel').classList.remove('open'); syncPanelMode(); if (was && S.panelOpener && S.panelOpener.isConnected && S.panelOpener.focus) { S.panelOpener.focus({ preventScroll: true }); } S.panelOpener = null; if (window.__reactContent.on()) window.__reactContent.redraw(); else document.querySelectorAll('#content .card.sel, #content .tile.sel, #content .mini.sel, #content .row.sel, #content .trow.sel').forEach(c => c.classList.remove('sel')); }
function refreshLists() {
  const id = S.sel; renderSide(); renderChips();
  if (S.view === 'grid' || S.view === 'list') renderBody();
  else if (S.view === 'canvas' && !S.board) renderCanvas();
  if (window.__reactContent.on()) window.__reactContent.redraw(); else document.querySelectorAll('.card,.row').forEach(c => c.classList.toggle('sel', +c.dataset.id === id));
}

/* ---------- render ---------- */
function render() {
  { const h = document.getElementById('pageh'); if (h) h.textContent = S.mode === 'home' || !S.f.label ? 'Library' : S.f.label; }
  document.body.classList.toggle('inboard', S.view === 'canvas' && !!S.board);
  renderSide(); renderChips();
  if (S.view !== 'canvas') { if (B) leaveBoard(); }
  if (S.view === 'map') S.view = 'grid'; // a saved page from before the map was removed
  if (S.view === 'canvas') renderCanvas();
  else renderBody();
  navRecord();
}
// a picture once saved as a link to braindump's own file: it opens here, never in the browser
const ownFile = url => { try { const u = new URL(url); return u.host === location.host && u.pathname.startsWith('/files/'); } catch { return false; } };
// One click opens the thing itself: a board opens its canvas, a link opens its page, the rest open in the panel.
function openItem(id) {
  const i = item(id); if (!i) return;
  if (i.kind === 'board') { openBoard(id); return; }
  if (i.kind === 'bookmark' && i.url && !ownFile(i.url)) {
    if (i.is_new) { S.keepNew.add(id); i.is_new = false; patch(id, { is_new: false }); }
    window.openOut(i.url); return;
  }
  openPanel(id, true);
}



/* ---------- tasks ---------- */
const todayStr = () => dateInput(Date.now());
function dueInfo(due) {
  if (!due) return null;
  const t = todayStr(), tm = dateInput(Date.now() + 864e5);
  if (due < t) return { txt: due === dateInput(Date.now() - 864e5) ? 'Yesterday' : fmtDate(new Date(due + 'T12:00').getTime()), cls: 'late' };
  if (due === t) return { txt: 'Today', cls: 'today' };
  if (due === tm) return { txt: 'Tomorrow', cls: '' };
  return { txt: fmtDate(new Date(due + 'T12:00').getTime()), cls: '' };
}
function steps(i) {
  const b = i.body || '', subs = i.subs || [];
  let tot = subs.length, dn = subs.filter(x => x.done).length; if (b.startsWith(RTE)) (b.match(/<ul class="cl">[\s\S]*?<\/ul>/g) || []).forEach(u => { tot += (u.match(/<li/g) || []).length; dn += (u.match(/<li data-done/g) || []).length; });
  return tot ? { tot, dn } : null;
}
function taskRow(i) {
  const du = dueInfo(i.due), st = steps(i);
  const meta = [`<span class="tarea">${areaMark(i.area_id, 12)}${esc(areaNames(i))}</span>`, listName(i) ? `<span class="tlist">${ic('list-todo', 12)}${esc(listName(i))}</span>` : '', du && !i.done ? `<span class="tdue ${du.cls}">${esc(du.txt)}</span>` : '', st ? `<span class="tsteps"><u><b style="width:${Math.round(100 * st.dn / st.tot)}%"></b></u>${st.dn}/${st.tot}</span>` : '', ...i.tags.slice(0, 2).map(tagPill)].filter(Boolean).join('');
  return `<div class="trow${i.done ? ' isdone' : ''}${S.sel === i.id && $('#panel').classList.contains('open') ? ' sel' : ''}${S.multi.has(i.id) ? ' picked' : ''}" data-id="${i.id}"><span class="pick">${S.multi.has(i.id) ? '✓' : ''}</span><button class="tcheck ${i.done ? 'done' : ''}" data-tick="${i.id}" aria-label="Done"></button><div class="tmain"><div class="tt">${esc(i.title)}</div><div class="tm">${meta}</div></div></div>`;
}

/* ---------- select several ---------- */
function enterSelect() { S.selMode = true; closePanel(); document.body.classList.add('selecting'); renderChips(); renderBulk(); }
function exitSelect() { S.selMode = false; S.multi.clear(); S.lastPick = null; document.body.classList.remove('selecting'); closeBulkPop(); renderChips(); renderBulk(); if (S.view === 'grid' || S.view === 'list') renderBody(); }
function pickItem(id, range) {
  if (range && S.lastPick != null) {
    const ids = filtered().map(i => i.id), a = ids.indexOf(S.lastPick), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => S.multi.add(x));
  } else if (S.multi.has(id)) S.multi.delete(id); else S.multi.add(id);
  S.lastPick = id; syncPicks();
}
function syncPicks() {
  // a page drawn by React redraws itself instead of being changed in place
  if (window.__reactContent.on()) { window.__reactContent.redraw(); renderBulk(); return; }
  document.querySelectorAll('#content [data-id]').forEach(c => { const on = S.multi.has(+c.dataset.id); c.classList.toggle('picked', on); const p = c.querySelector('.pick'); if (p) p.textContent = on ? '✓' : ''; });
  renderBulk();
}
function pickedItems() { return [...S.multi].map(item).filter(Boolean); }
function closeBulkPop() { const p = $('#bpop'); if (p) { window.__extras.undraw(p); p.remove(); } }
function renderBulk() {
  let bar = $('#bulk');
  if (!S.selMode) { if (bar) { window.__extras.undraw(bar); bar.remove(); } return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'bulk'; document.body.appendChild(bar); }
  window.__extras.bulk(bar);
}
async function runBulk(list, fn) {
  const q = list.slice(); const w = async () => { while (q.length) await fn(q.shift()); };
  await Promise.all([w(), w(), w(), w(), w(), w()]);
}
function afterBulk() { S.multi = new Set([...S.multi].filter(id => item(id) && filtered().some(i => i.id === id))); renderSide(); renderChips(); if (S.view === 'grid' || S.view === 'list') renderBody(); renderBulk(); }
/* ---------- add ---------- */
const safeName = n => String(n || 'image').replace(/[^\w.\-]/g, '_').slice(0, 80);
// a saved item stays where you are: the page you're on just shows it
function addedItem(it) {
  if (!it || !it.id) return;
  S.items.unshift(it); refreshLists(); startPoll();
}
async function upload(file) {
  const it = await fetch('/api/upload', { method: 'POST', headers: { 'x-filename': safeName(file.name) }, body: file }).then(r => r.json()).catch(() => null);
  addedItem(it);
}
/* ---------- poll (so the AI's filing appears) ---------- */
let pollUntil = 0, pollTimer = null;
function startPoll() {
  pollUntil = Date.now() + 40000;
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (Date.now() > pollUntil) { clearInterval(pollTimer); pollTimer = null; }
    const before = JSON.stringify(S.items) + JSON.stringify(S.tags) + JSON.stringify(S.areas) + JSON.stringify(S.shop);
    const ok = await loadState(); if (!ok) return;
    if (before === JSON.stringify(S.items) + JSON.stringify(S.tags) + JSON.stringify(S.areas) + JSON.stringify(S.shop)) return;
    if (S.view === 'map' || (S.view === 'canvas' && S.board)) { renderSide(); renderChips(); return; }
    const ae = document.activeElement;
    const editing = ae && ($('#panel').contains(ae) || ae === $('#q'));
    renderSide(); renderChips();
    if (S.view === 'canvas') renderCanvas(); else renderBody();
    if (S.sel && !editing && item(S.sel)) {
      const keepScroll = $('#panel .pbody') ? $('#panel .pbody').scrollTop : 0;
      openPanel(S.sel); if ($('#panel .pbody')) $('#panel .pbody').scrollTop = keepScroll;
    }
  }, 4000);
}

/* ---------- manage ---------- */
// a page of its own, like Notifications (web/src/extras/Extras.jsx)
function openManage() {
  leaveBoard(); closePanel(); S.keepNew.clear(); __late.clearFilters(); S.mode = 'manage'; S.view = 'grid'; render();
  $('#content').scrollTop = 0;
}
function renderManage(focusSel) {
  if (!__late.isManage()) return;
  renderBody();
  if (focusSel) { const el = $('#content').querySelector(focusSel); if (el) { el.focus(); el.select(); } }
}
function afterTaxonomy() { renderSide(); renderChips(); if (S.view === 'grid' || S.view === 'list') renderBody(); }
/* ---------- start ---------- */
(async function init() {
  await loadState();
  // a reload comes back to the page and item you were on
  if (history.state && history.state.f) applyNav(history.state); else render();
  navReady = true; navRecord();
  if (S.items.some(i => i.is_new && Date.now() - i.created_at < 60000)) startPoll();
})();

/* ---------- browser Back and Forward: every page, open item and board is a step ---------- */
let navReady = false, navApplying = false;
const navSnap = () => ({ mode: S.mode, view: S.view, f: { ...S.f }, mapMode: S.mapMode, board: S.board,
  sel: $('#panel').classList.contains('open') ? S.sel : null, pfull: !!S.pfull });
// typing in search changes one step instead of adding one per letter
const navKey = (s, noItem) => JSON.stringify({ mode: s.mode, view: s.view, mapMode: s.mapMode, board: s.board, sel: noItem ? null : s.sel, f: { ...s.f, q: s.f.q.trim() ? '?' : '' } });
function navRecord() {
  if (!navReady || navApplying) return;
  const s = navSnap(), cur = history.state;
  if (!cur || !cur.f) { history.replaceState(s, ''); return; }
  if (navKey(cur) === navKey(s)) { if (JSON.stringify(cur) !== JSON.stringify({ ...s, opened: cur.opened })) history.replaceState({ ...s, opened: cur.opened }, ''); return; }
  const sameUnder = navKey(cur, true) === navKey(s, true);
  // closing an item that was opened from this page is the same as Back
  if (cur.sel && !s.sel && cur.opened && sameUnder) { navApplying = true; history.back(); setTimeout(() => { navApplying = false; }, 300); return; }
  history.pushState({ ...s, opened: !cur.sel && !!s.sel && sameUnder }, '');
}
function applyNav(s) {
  navApplying = true;
  try {
    window.__addClose(); closeAreaSet();
    if (S.selMode) exitSelect();
    leaveBoard(); closePanel(); S.keepNew.clear(); S.ask = null; S.searchIds = null; S.notice = null;
    S.mode = s.mode; S.view = s.view; S.mapMode = s.mapMode || 'all'; Object.assign(S.f, s.f);
    if (S.f.area && !areaById(S.f.area)) { S.f.area = null; S.f.label = 'All items'; }
    $('#q').value = S.f.q; $('#float').classList.toggle('open', !!S.f.q.trim());
    if (s.board && item(s.board)) openBoard(s.board);
    else { if (S.view === 'canvas') S.view = 'grid'; if (S.f.q.trim()) window.__search.changed(); else render(); }
    if (s.sel && item(s.sel)) openPanel(s.sel, s.pfull);
  } finally { navApplying = false; }
}
addEventListener('popstate', e => {
  navApplying = false;
  if (!e.state || !e.state.f) return;
  if (navKey(e.state) === navKey(navSnap())) return; // already showing it (an item was just closed)
  applyNav(e.state);
});

// shared with React
Object.assign(__late, { TYPE_NAME, DATES, addedName, pageIs, filterOpts, ownFile, hasBoard: () => !!B, boardImage, upload, renderPlist, renderSubs, syncSubs, closeBulkPop, pickedItems, syncPicks, runBulk, afterBulk, afterTaxonomy, NO_KEY, RTE, KINDS, cleanHTML, startPoll, addedItem, enterSelect, exitSelect, pickItem, loadState, setupRTE, bodyHTML, patch, delItem, openBoard, refreshLists, openPanel, dateInput, renderBody, renderSide, todayStr, steps, filtered, KIND_NAME, kids, descendants, inAreas, hueOf, grad, ago, areaNames, item, thumbSrc, bodyPlain, areasOf, areaById, areaColor, fmtDate, dueInfo, listTasks, listName, S, api, setTaxonomy, areaName, hName, roots, areaRows, topAreaOf, openItem, openManage, renderManage, renderChips, leaveBoard, closePanel, render });

export { $, AREA_COLORS, B, KINDS, KIND_NAME, NO_KEY, OKTAG, RTE, RTE_COLORS, RTE_HILITES, S, addedItem, afterBulk, afterTaxonomy, ago, api, applyNav, areaById, areaColor, areaMark, areaName, areaNames, areaRows, areasOf, boardImage, bodyHTML, bodyPlain, cardHTML, cleanHTML, closeBulkPop, closePanel, colCount, dateInput, days, delItem, descendants, shownIn, dueInfo, eid, enterSelect, esc, exitSelect, filtered, flushBoard, fmtDate, grad, gridCols, hName, hueOf, inAreas, item, kids, leaveBoard, listName, listTasks, listsFromText, loadState, metaLine, navApplying, navKey, navReady, navRecord, navSnap, norm, openBoard, openItem, openManage, openPanel, patch, pickItem, pickedItems, pollTimer, pollUntil, refreshLists, render, renderBoard, renderBulk, renderCanvas, renderGrid, renderList, renderManage, renderPlist, renderSeq, renderSubs, roots, rteBarHTML, runBulk, rzT, safeName, saveBoardSoon, setTaxonomy, setupRTE, startPoll, steps, syncPanelMode, syncPicks, syncSubs, taskRow, thumb, thumbSrc, todayStr, topAreaOf, upload }
