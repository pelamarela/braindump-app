import { offTasks, openInTasks } from '../lists/data.js'
import { goNotify, isNotify } from '../notify/data.js'
import { rem } from '../rem/data.js'
import { __late } from './late.js'
import { tok, fam } from '../design/tokens.js'

/* The layout: left column (pages, pins, Areas, Horizons, Tags), the middle (home with Tasks
   and Recently added, the Tasks page, an opened Area, mosaic of items), the floating bar
   (Search, Add, Save), the phone tab bar, Area settings. Plain functions that read the
   shared state `S` from app.js at call time. */

const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };
const ic = (n, px = 15) => `<span class="ic" style="--i:url(/icons/${n}.svg);width:${px}px;height:${px}px"></span>`;
// Each tag gets its own colour from ten tints, spread so neighbours rarely match; stable between visits.
const TAGN = 10;
// A tag's colour (11 Dec 2026): worked out once for every tag, Shopping's own included, so a tag has the
// same colour everywhere. Tags go in two queues by id: the ones on Shopping's wishlist (its filter row),
// then all the others.
// Each tag takes the first colour, in an order shuffled from its id, that none of the 8 tags before it in
// its queue has. So any 9 tags in a row differ, and Shopping's filter row never repeats a colour until it
// has more than 9 tags. A new tag comes last in its queue and never changes an older tag's colour.
// p2 is left out: it is the same pink as p1.
const TAG_COLS = [1, 3, 4, 5, 6, 7, 8, 9, 10];
function tagOrder(id) {
  let a = (id + 1) * 0x9E3779B1 >>> 0; const rnd = () => { a = a + 0x6D2B79F5 >>> 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const p = TAG_COLS.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  return p;
}
let tagMemo = { key: '', cols: {} };
function tagColours() {
  const S = __late.S, all = S.allTags || S.tags || [], shop = (S.shop || []).filter(i => i.source === 'shop' && !i.month);
  const onShop = new Set(); shop.forEach(i => (i.tags || []).forEach(t => { if (!/^shop(ping)?$/i.test(t)) onShop.add(t); }));
  const key = all.map(t => t.id + ':' + t.name).join(',') + '|' + [...onShop].sort().join(',');
  if (key === tagMemo.key) return tagMemo.cols;
  const cols = {}, W = TAG_COLS.length - 1;
  for (const queue of [all.filter(t => onShop.has(t.name)), all.filter(t => !onShop.has(t.name))]) {
    const recent = [];
    queue.slice().sort((a, b) => a.id - b.id).forEach(t => {
      const c = tagOrder(t.id).find(x => !recent.includes(x)); cols[t.name] = c;
      recent.push(c); if (recent.length > W) recent.shift();
    });
  }
  tagMemo = { key, cols }; return cols;
}
function tagClass(t) {
  const c = tagColours()[t]; if (c) return 'p' + c;
  let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) >>> 0; // a name with no tag yet
  return 'p' + TAG_COLS[h % TAG_COLS.length];
}
const tagPill = t => `<span class="pill ${tagClass(t)}">${__late.esc(t)}</span>`;
const tagBtn = (t, on, n) => `<button class="pill ${tagClass(t)}${on ? ' on' : ''}" data-tag="${__late.esc(t)}">${__late.esc(t)}${n != null ? `<em class="pn">${n}</em>` : ''}</button>`;

/* ---------- Area folders ---------- */
function areaDesign(a) {
  if (a && a.design) { try { const d = typeof a.design === 'string' ? JSON.parse(a.design) : a.design; if (d && typeof d === 'object') return d; } catch (e) { /* fall through */ } }
  return window.FOLDER ? FOLDER.defaultDesign(Math.max(0, __late.S.areas.findIndex(x => x.id === (a && a.id)))) : null;
}
function folderSVG(a) { return window.FOLDER ? FOLDER.svg(areaDesign(a)) : ''; }
function areaCounts() {
  // an item in several Areas counts once in each of them, and once in a parent
  const live = __late.S.items.filter(i => !i.in_import), tot = {};
  __late.S.areas.forEach(a => { const d = __late.shownIn(a.id); tot[a.id] = live.filter(i => __late.inAreas(i, d)).length; });
  return tot;
}

/* ---------- state helpers ---------- */
const filtersOff = () => { const f = __late.S.f; return !f.area && !f.horizon && !f.tag && !f.kind && !f.date && !f.added && !f.isNew && !f.imported && !f.q.trim() && !__late.S.ask; };
const isHome = () => __late.S.mode === 'home' && filtersOff() && __late.S.view === 'grid';
const isTasks = () => __late.S.mode === 'tasks' && !__late.S.f.q.trim() && !__late.S.ask;
const isCal = () => __late.S.mode === 'calendar' && !__late.S.f.q.trim() && !__late.S.ask;
const isManage = () => __late.S.mode === 'manage' && !__late.S.f.q.trim() && !__late.S.ask;
const isBored = () => __late.S.mode === 'bored' && !__late.S.f.q.trim() && !__late.S.ask;
// All: every item, on Home; choosing a filter keeps it (an Area opens as its own page)
const isAll = () => { const { S } = __late, f = S.f; return S.mode === 'all' && !f.area && !f.isNew && !f.imported && !f.q.trim() && !S.ask && S.view !== 'canvas' && (f.label === 'All items' || f.label === 'All'); };
const homeView = () => isHome() ? 'focused' : isAll() ? 'all' : isBored() ? 'bored' : null;
const boredH = () => __late.S.horizons.find(h => /bored/i.test(h.name));
const boredItems = () => { const h = boredH(); return h ? [...__late.S.items, ...rem.items].filter(i => !i.in_import && i.horizon_id === h.id && !i.done) : []; };
const inArea = () => __late.S.f.area && !__late.S.f.q.trim() && !__late.S.ask ? __late.areaById(__late.S.f.area) : null;
// an opened brand guidebook (web/src/brand)
const isBrand = () => { const a = inArea(); return !!a && a.kind === 'brand' && __late.S.view !== 'canvas'; };
// her money, moved in from the Pregled artifact (web/src/pregled)
const isPregled = () => { const a = inArea(); return !!a && a.kind === 'pregled' && __late.S.view !== 'canvas'; };
// tasks in a list that is kept out of Tasks (lists/data.js) only show in that list
const inMainTasks = i => !offTasks(i);
const openTodos = () => __late.S.items.filter(i => i.kind === 'todo' && !i.done && !i.in_import && inMainTasks(i));
function initLayout() { __late.S.lexp = new Set(); __late.S.mode = 'home'; __late.S.pinsAll = false; __late.S.areasAll = false; __late.S.restAll = false; }

/* ---------- left column ---------- */
// The left column itself is drawn by React (web/src/side/Side.jsx); this asks it to redraw.
function renderSide() {
  if (window.__renderSide) window.__renderSide();
  const n = openInTasks().length, tb = document.getElementById('tabn'); if (tb) tb.textContent = n || '';
  syncTabs();
}
// An opened Area: its folder, name and count on top of the items; its horizons, tags and sub-areas narrow it
function areaHead(a) {
  const f = __late.S.f, cnt = areaCounts();
  const kidsList = __late.kids(a.id);
  const scope = __late.S.items.filter(i => !i.in_import && __late.inAreas(i, __late.shownIn(a.id)));
  const hz = __late.S.horizons.map(h => [h, scope.filter(i => i.horizon_id === h.id).length]).filter(([h, n]) => n || f.horizon === h.id);
  const tg = {}; scope.forEach(i => i.tags.forEach(t => tg[t] = (tg[t] || 0) + 1));
  const tagList = Object.keys(tg).sort((x, y) => tg[y] - tg[x]).slice(0, 14);
  const parent = a.parent_id != null ? __late.areaById(a.parent_id) : null;
  return `<div class="crumbs"><button data-aback="">Home</button>${parent ? `${ic('chevron-right', 13)}<button data-aback="${parent.id}">${__late.esc(parent.name)}</button>` : ''}${ic('chevron-right', 13)}<b>${__late.esc(a.name)}</b></div>
  <div class="ahead2"><span class="afh">${folderSVG(a)}</span><div class="aht"><h1>${__late.esc(a.name)}</h1><p>${cnt[a.id] || 0} items</p>
    <div class="achips">${hz.map(([h, n]) => `<button class="ach2 ${f.horizon === h.id ? 'on' : ''}" data-ahor="${h.id}">${ic(/today/i.test(h.name) ? 'sun' : /some/i.test(h.name) ? 'calendar-days' : 'clock', 13)}${__late.esc(h.name)} <em>${n}</em></button>`).join('')}${tagList.map(t => `<button class="pill ${tagClass(t)}${f.tag === t ? ' on' : ''}" data-atag="${__late.esc(t)}">${__late.esc(t)}</button>`).join('')}</div>
    ${kidsList.length ? `<div class="asubs">${kidsList.map(k => `<button data-asub="${k.id}">${ic('folder', 14)}${__late.esc(k.name)}<span>${cnt[k.id] || 0}</span></button>`).join('')}</div>` : ''}</div>
    <div class="aacts"><button class="btn b-plain b-sm aset2" data-newlist="${a.id}" aria-label="New list">${ic('plus', 14)}New list</button><button class="btn b-plain b-sm aset2" data-areaset="${a.id}" aria-label="Area settings">${ic('settings', 14)}Area settings</button></div></div>`;
}
const clearFilters = () => { Object.assign(__late.S.f, { q: '', area: null, horizon: null, tag: null, kind: null, date: null, added: null, isNew: false, imported: false, label: 'All', chap: null }); __late.S.ask = null; __late.S.searchIds = null; document.getElementById('q').value = ''; window.__search.close(); };
function goHome() { __late.leaveBoard(); __late.closePanel(); __late.S.keepNew.clear(); clearFilters(); __late.S.mode = 'home'; __late.S.view = 'grid'; __late.render(); }
function goAll() { __late.leaveBoard(); __late.closePanel(); __late.S.keepNew.clear(); clearFilters(); __late.S.mode = 'all'; __late.S.f.label = 'All items'; if (__late.S.view !== 'list') __late.S.view = 'grid'; __late.render(); }
function goBored() { __late.leaveBoard(); __late.closePanel(); __late.S.keepNew.clear(); clearFilters(); __late.S.mode = 'bored'; __late.S.view = 'grid'; __late.S.boredPick = null; __late.render(); }
function goCal() { __late.leaveBoard(); __late.closePanel(); __late.S.keepNew.clear(); clearFilters(); __late.S.mode = 'calendar'; __late.S.view = 'grid'; __late.render(); }
function goTasks() { __late.leaveBoard(); __late.closePanel(); __late.S.keepNew.clear(); clearFilters(); __late.S.mode = 'tasks'; __late.S.view = 'grid'; __late.render(); }
// clicks in the left column are handled in React (web/src/side/Side.jsx)

/* ---------- middle: home and mosaic ---------- */
const STICKY = [fam('yellow', 'light'), fam('pink', 'base'), fam('green', 'base'), fam('blue', 'base'), fam('yellow', 'base')];
const hashN = id => (Number(id) * 2654435761) >>> 0;
const ts = i => { const d = new Date(i.created_at), y = d.getFullYear() !== new Date().getFullYear(); return `<time class="ts" title="${__late.esc(__late.fmtDate(i.created_at))}">${d.toLocaleDateString('en-GB', y ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })}</time>`; };
const kic = (n, px = 14) => `<span class="kic">${ic(n, px)}</span>`;
// A board is a free canvas: a few differently shaped pieces on a dotted ground.
const boardArt = '<div class="mbc"><svg viewBox="0 0 100 50" preserveAspectRatio="none"><path d="M30 24 C 40 8, 46 10, 52 14" vector-effect="non-scaling-stroke"/><path d="M44 36 C 62 44, 70 40, 80 44" vector-effect="non-scaling-stroke"/></svg><i class="c1"><u></u><u></u></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><i class="c5"></i></div>';
const boardHTML = (t, col, d = '') => `<div class="mtb" style="--c:${col}"><div class="mbh">${ic('shapes', 16)}<b>${t}</b>${d}</div>${boardArt}</div>`;
function tileKind(i) {
  if (i.kind === 'board') return 'board';
  if (i.kind === 'list') return 'list';
  if (i.kind === 'image') return 'img';
  if (i.kind === 'bookmark' || i.kind === 'artifact') return __late.thumbSrc(i) ? 'imgw' : 'link';
  const plain = __late.bodyPlain(i.body || '');
  if (__late.thumbSrc(i)) return 'img';
  if (i.kind === 'note' && !plain.trim()) return 'slim';
  if (i.kind === 'todo' || (plain.length < 70 && !/\n/.test(plain))) return 'sticky';
  return 'note';
}
// Home shows each item's Areas as small pills on the same row as the tile's kind icon
function tileAreas(i, k, inline) {
  const as = __late.areasOf(i).filter(a => __late.areaById(a)); if (!as.length) return '';
  const at = inline ? ' inl' : k === 'img' || k === 'imgw' || k === 'link' || k === 'board' ? ' onkic' : k === 'slim' ? ' onslim' : '';
  return `<span class="tareas${at}">${as.map(a => `<span class="tarea" style="--ac:${__late.areaColor(a)}">${__late.areaMark(a, 13)}<span class="tn">${__late.esc(__late.areaName(a))}</span></span>`).join('')}</span>`;
}
function tile(i, withAreas) {
  const k = tileKind(i), sel = __late.S.sel === i.id ? ' sel' : '', pk = __late.S.multi.has(i.id) ? ' picked' : '', col = __late.areaColor(i.area_id);
  const pin = `<button class="tpin${i.pinned ? ' on' : ''}" data-pin="${i.id}" title="${i.pinned ? 'Unpin' : 'Pin'}">${ic('pin', 13)}</button><span class="pick">${__late.S.multi.has(i.id) ? '✓' : ''}</span>`;
  const nm = '';
  let inner = '';
  const stk = i.kind === 'todo' ? 'square-check' : 'sticky-note';
  const headAreas = withAreas && k === 'board' && !__late.thumbSrc(i);
  if (k === 'board') inner = __late.thumbSrc(i) ? `<div class="tcol" style="background:var(--line)"><img src="${__late.esc(__late.thumbSrc(i))}" alt="" loading="lazy"></div>${kic('shapes')}<div class="tcap">${__late.esc(i.title)}${nm}${ts(i)}</div>` : boardHTML(__late.esc(i.title), col, (headAreas ? tileAreas(i, k, true) : '') + ts(i));
  else if (k === 'img' || k === 'imgw') inner = `<img src="${__late.esc(__late.thumbSrc(i))}" alt="" loading="lazy">${kic(i.kind === 'bookmark' ? 'link' : 'image')}<div class="tcap">${__late.esc(i.title)}${nm}${ts(i)}</div>`;
  else if (k === 'link') { let w = i.brand || ''; if (!w && i.url) { try { w = new URL(i.url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ } } inner = `<div class="tcol" style="background:${col}"><span>${__late.esc((w || i.title || '?').trim().charAt(0).toUpperCase())}</span></div>${kic('link')}<div class="tcap">${__late.esc(i.title)}${nm}${ts(i)}</div>`; }
  else if (k === 'sticky') inner = `<div class="tstk" style="background-color:${STICKY[hashN(i.id) % STICKY.length]}">${ic(stk, 18)}<span>${__late.esc(i.kind === 'todo' ? i.title : (i.title + (__late.bodyPlain(i.body) ? ' — ' + __late.bodyPlain(i.body) : '')))}${nm}</span>${ts(i)}</div>`;
  else if (k === 'list') inner = listTileHTML(i, nm);
  else if (k === 'slim') inner = `<div class="tslim">${ic('notebook-pen', 16)}<b>${__late.esc(i.title)}${nm}</b>${ts(i)}</div>`;
  else inner = `<div class="tnote">${ic('notebook-pen', 18)}<b>${__late.esc(i.title)}${nm}</b><small>${__late.esc(__late.bodyPlain(i.body))}</small>${ts(i)}</div>`;
  return `<div class="tile t-${k}${sel}${pk}${withAreas ? ' hasareas' : ''}${__late.S.lexp.has(i.id) ? ' lexp' : ''}" data-id="${i.id}" style="${lexpRows(i)}">${pin}${inner}${withAreas && !headAreas ? tileAreas(i, k) : ''}</div>`;
}
/* ---------- the item brick: one structure for every kind ----------
   media (picture or board drawing) on top, then title, then the content preview, then a bottom row:
   Area pill + date pill on the left, type icon on the right. The star pins (shows on hover, gold when pinned). */
const BRICK_ICON = { bookmark: 'link', note: 'notebook-pen', image: 'image', board: 'shapes', todo: 'square-check', list: 'list-todo', artifact: 'app-window' };
const STAR_PATH = 'M12.00 3.00 L15.29 8.07 L21.13 9.63 L17.33 14.33 L17.64 20.37 L12.00 18.20 L6.36 20.37 L6.67 14.33 L2.87 9.63 L8.71 8.07Z';
const hexLum = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const areaInk = c => /^#[0-9a-f]{6}$/i.test(c || '') && hexLum(c) <= .3 ? tok('card') : tok('ink');
const shortDate = ms => { const d = new Date(ms), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString('en-GB', y ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }); };
function brickHTML(i) {
  const k = tileKind(i), src = __late.thumbSrc(i), t = __late.esc(i.title), nm = '';
  const body = __late.bodyPlain(i.body || '').trim();
  const icon = i.kind === 'note' && k === 'sticky' ? 'sticky-note' : BRICK_ICON[i.kind] || 'notebook-pen';
  let media = '', content = '', lead = '', cls = '';
  if (src) media = `<img class="bmedia" src="${__late.esc(src)}" alt="" loading="lazy">`;
  else if (k === 'board') media = `<div class="bmedia bboard"><div class="mtb" style="--c:${__late.areaColor(i.area_id)}">${boardArt}</div></div>`;
  if (i.kind === 'todo') {
    lead = `<button class="tcheck${i.done ? ' done' : ''}" data-tick="${i.id}" aria-label="Done: ${t}"></button>`;
    const du = i.due && !i.done ? __late.dueInfo(i.due) : null;
    if (du) content = `<div class="bcnt ind">Due ${/^[A-Z][a-z]+$/.test(du.txt) ? du.txt.toLowerCase() : __late.esc(du.txt)}</div>`;
    if (i.done) cls = ' bdone';
  } else if (i.kind === 'list') {
    const open = __late.listTasks(i.id).filter(x => !x.done).sort(taskOrder), big = __late.S.lexp.has(i.id);
    const rows = (big ? open : open.slice(0, 3)).map(x => big
      ? `<div class="btask"><span>${__late.esc(x.title)}</span><button class="tcheck" data-tick="${x.id}" aria-label="Done: ${__late.esc(x.title)}"></button></div>`
      : `<div class="btask"><span class="tcheck ghost"></span><span>${__late.esc(x.title)}</span></div>`).join('');
    const more = open.length > 3 ? `<button class="lmore" data-lexp="${i.id}" aria-expanded="${big}">${big ? 'Show less' : `+ ${open.length - 3} more`}</button>` : '';
    content = `<div class="bcnt bl">${rows || '<div class="bmuted">No open tasks</div>'}${more}</div>`;
  } else if (i.kind === 'bookmark' && !src) {
    let w = i.brand || ''; if (!w && i.url) { try { w = new URL(i.url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ } }
    if (w) content = `<div class="bcnt bmuted">${__late.esc(w)}</div>`;
  } else if (!src && k !== 'board' && body) content = `<div class="bcnt"><p>${__late.esc(body)}</p></div>`;
  const as = __late.areasOf(i).filter(a => __late.areaById(a)), a0 = as[0];
  const pill = a0 ? `<span class="bpl" style="--ac:${__late.areaColor(a0)};--tx:${areaInk(__late.areaColor(a0))}"><span>${__late.esc(__late.areaName(a0))}</span></span>${as.length > 1 ? `<span class="bpl bdt">+${as.length - 1}</span>` : ''}` : '';
  return `${media}<div class="bttl${cls}">${lead}<h3>${t}${nm}</h3></div>${content}<div class="bstrip">${pill}<span class="bpl bdt" title="${__late.esc(__late.fmtDate(i.created_at))}">${shortDate(i.created_at)}</span><span class="bsp"></span>${ic(icon, 18)}</div>`;
}
const brickPin = i => `<button class="bpin${i.pinned ? ' on' : ''}" data-pin="${i.id}" title="${i.pinned ? 'Unpin' : 'Pin'}" aria-label="${i.pinned ? 'Unpin' : 'Pin'}"><svg viewBox="0 0 24 24"><path d="${STAR_PATH}"/></svg></button>`;
const bento = items => `<div class="bento">${items.map(tile).join('')}</div>`;
function miniTile(i) {
  const pk = __late.S.multi.has(i.id) ? ' picked' : '';
  return `<div class="mini brick${pk}" data-id="${i.id}" title="${__late.esc(i.title)}"><span class="pick">${__late.S.multi.has(i.id) ? '✓' : ''}</span>${brickPin(i)}${brickHTML(i)}</div>`;
}
// Pinterest-style: equal columns, each tile as tall as its content, the next tile goes into the shortest column
function mosaicHTML(items) {
  const pins = items.filter(i => i.pinned), rest = items.filter(i => !i.pinned);
  const cut = __late.S.restAll ? rest : rest.slice(0, 120);
  let h = '';
  if (pins.length) h += `<div class="mas">${pins.map(miniTile).join('')}</div>`;
  if (rest.length) h += `${pins.length ? '<div class="divline"></div>' : ''}<div class="mas">${cut.map(miniTile).join('')}</div>${rest.length > cut.length ? `<button class="btn b-plain b-sm showall" data-restall>Show all ${rest.length}</button>` : ''}`;
  return h;
}
const MAS_W = 200, MAS_GAP = 14;
function masCols(el) { return Math.max(2, Math.floor((el.clientWidth + MAS_GAP) / (MAS_W + MAS_GAP))); }
function layoutMas(root) {
  (root || document).querySelectorAll('.mas:not([data-react])').forEach(m => {
    const tiles = m._tiles || (m._tiles = [...m.children].filter(x => x.matches('.mini')));
    const n = masCols(m); m._n = n;
    const cols = Array.from({ length: n }, () => { const c = document.createElement('div'); c.className = 'mcol'; return c; });
    m.replaceChildren(...cols);
    tiles.forEach(t => {
      t.querySelectorAll('img[loading="lazy"]').forEach(im => { im.loading = 'eager'; });
      cols.reduce((a, b) => (b.offsetHeight < a.offsetHeight ? b : a)).appendChild(t);
    });
    // pictures change height when they arrive, so place everything again once they have
    m.querySelectorAll('img').forEach(im => { if (!im.complete) im.addEventListener('load', masLater, { once: true }); });
  });
}
let masT = null;
const masLater = () => { clearTimeout(masT); masT = setTimeout(() => layoutMas(document.getElementById('content')), 120); };
addEventListener('resize', () => { const m = document.querySelector('#content .mas:not([data-react])'); if (m && masCols(m) !== m._n) masLater(); });
// a task list as a tile: its name and the first few open tasks
// folded: the first three open tasks and "Show all"; grown in place: every open task with its tick
function listTileHTML(i, nm) {
  const open = __late.listTasks(i.id).filter(t => !t.done).sort(taskOrder), big = __late.S.lexp.has(i.id);
  const rows = big ? open.map(t => `<span class="lprev"><button class="tcheck" data-tick="${t.id}" aria-label="Done: ${__late.esc(t.title)}"></button>${__late.esc(t.title)}</span>`).join('')
    : open.slice(0, 3).map(t => `<span class="lprev"><span class="tcheck ghost"></span>${__late.esc(t.title)}</span>`).join('');
  const more = open.length > 3 ? `<button class="lmore" data-lexp="${i.id}" aria-expanded="${big}">${big ? 'Show less' : `Show all ${open.length}`}${ic(big ? 'chevron-up' : 'chevron-down', 13)}</button>` : '';
  return `<div class="tlist2">${ic('list-todo', 18)}<b>${__late.esc(i.title)}${nm}</b><small>${open.length} open</small>${rows}${more}${ts(i)}</div>`;
}
// a grown list tile needs more grid rows on the big tiles (rows there are 140px)
const lexpRows = i => __late.S.lexp.has(i.id) ? `grid-row:span ${Math.max(2, Math.ceil((96 + 30 * __late.listTasks(i.id).filter(t => !t.done).length) / 156))}` : '';
// one line per task: tick, title, Area, list, due
function taskLine(i, inList) {
  // context on every line: its list (if any) and its Areas as tinted pills; inside a list only the due date
  const du = __late.dueInfo(i.due), ln = !inList && __late.listName(i);
  const ctx = inList ? '' : `${ln ? `<span class="tlist">${ic('list-todo', 12)}${__late.esc(ln)}</span>` : ''}${__late.areasOf(i).filter(a => __late.areaById(a)).map(a => `<span class="tarea" style="--ac:${__late.areaColor(a)}">${__late.areaMark(a, 12)}<span class="tn">${__late.esc(__late.areaName(a))}</span></span>`).join('')}`;
  return `<div class="tline${i.done ? ' isdone' : ''}" data-id="${i.id}"><button class="tcheck ${i.done ? 'done' : ''}" data-tick="${i.id}" aria-label="Done: ${__late.esc(i.title)}"></button><span class="tt">${__late.esc(i.title)}</span><span class="tm">${ctx}${du && !i.done ? `<span class="tdue ${du.cls}">${__late.esc(du.txt)}</span>` : ''}</span></div>`;
}
const taskOrder = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : b.created_at - a.created_at;
// an opened Area: each of its task lists in full, with its own add row
function areaListsHTML(a) {
  const d = __late.shownIn(a.id), lists = __late.S.items.filter(i => i.kind === 'list' && !i.in_import && __late.inAreas(i, d)).sort((x, y) => x.created_at - y.created_at);
  if (!lists.length && __late.S.newList !== a.id) return '';
  return `<section class="alists" aria-label="Task lists">${lists.map(l => {
    const ts = __late.listTasks(l.id), open = ts.filter(t => !t.done).sort(taskOrder);
    // one box per list: name on top, tasks, then the add row at the bottom
    return `<div class="alist" data-droplist="${l.id}"><div class="hbox"><div class="alh"><h2><button class="alt" data-open="${l.id}">${ic('list-todo', 15)}${__late.esc(l.title)}</button></h2><span>${open.length} open</span></div>
      ${open.length ? open.map(t => taskLine(t, true)).join('') : '<div class="tempty">Nothing to do</div>'}<div class="addt"><span class="tcheck ghost"></span><input data-listin="${l.id}" placeholder="Add a task" aria-label="Add a task to ${__late.esc(l.title)}" autocomplete="off"></div></div></div>`;
  }).join('')}${__late.S.newList === a.id ? `<div class="alist alnew"><div class="addt"><span class="ic" style="--i:url(/icons/list-todo.svg);width:18px;height:18px"></span><input id="newlistin" placeholder="List name" aria-label="New list name" autocomplete="off"><button class="btn b-sm" data-savelist>Save list</button></div></div>` : ''}</section>`;
}
const addTaskRow = () => `<div class="addt"><span class="tcheck ghost"></span><input id="taskin" placeholder="Add a task" aria-label="Add a task" autocomplete="off"></div>`;
// Home: Tasks (narrow, scrolls on its own) next to Recently added (wide)
function homeHTML() {
  const open = openTodos().sort(taskOrder);
  const recent = __late.S.items.filter(i => !i.in_import && i.kind !== 'todo').sort((x, y) => y.created_at - x.created_at).slice(0, 12);
  return `<div class="hcols">
    <section class="hcol" aria-label="Tasks"><div class="hsh"><h2>Tasks</h2><span>${open.length} open</span><button data-go="tasks">See all${ic('chevron-right', 14)}</button></div>
      <div class="hbox">${addTaskRow()}${open.length ? open.map(t => taskLine(t)).join('') : '<div class="tempty">Nothing to do</div>'}</div></section>
    <section class="hcol" aria-label="Recently added"><div class="hsh"><h2>Recently added</h2><button data-go="all">All items${ic('chevron-right', 14)}</button></div>
      ${recent.length ? `<div class="hrec2"><div class="mas">${recent.map(miniTile).join('')}</div></div>` : '<div class="tempty">Nothing saved yet</div>'}</section>
  </div>`;
}
// Tasks page: every task, grouped by when it is due
function tasksHTML() {
  const all = __late.S.items.filter(i => i.kind === 'todo' && !i.in_import && inMainTasks(i)), open = all.filter(i => !i.done), done = all.filter(i => i.done);
  const t = __late.todayStr(), g = { Overdue: open.filter(i => i.due && i.due < t), Today: open.filter(i => i.due === t), Later: open.filter(i => !i.due || i.due > t) };
  return `<div class="crumbs"><button data-aback="">Home</button>${ic('chevron-right', 13)}<b>Tasks</b></div>
  <div class="heading"><h1>Tasks</h1><span>${open.length} open</span></div>
  <div class="tpage">${addTaskRow()}
    ${Object.entries(g).map(([n, l]) => l.length ? `<div class="tg">${n}</div>${l.sort(taskOrder).map(__late.taskRow).join('')}` : '').join('')}
    ${!open.length ? '<div class="tempty">Nothing to do</div>' : ''}
    ${done.length ? `<button class="sd" data-showdone><span>${__late.S.showDone ? 'Hide done' : 'Show done'}</span><span>${done.length}</span></button>${__late.S.showDone ? done.sort((a, b) => b.created_at - a.created_at).map(__late.taskRow).join('') : ''}` : ''}</div>`;
}
/* ---------- When bored: a sticker board. Tasks are round stickers you pop, ideas are chunky stickers, the dice picks one ---------- */
const WB_COL = [fam('yellow', 'base'), fam('pink', 'base'), fam('green', 'base'), fam('blue', 'base'), fam('pink', 'dark'), tok('ink')];
const WB_SH = ['blob', 'circ', 'pill', 'squ', 'blob2'];
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const dieHTML = n => `<span class="wdie" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<i class="${PIPS[n].includes(k) ? 'p' : ''}"></i>`).join('')}</span>`;
function sticker(i, k) {
  const h = hashN(i.id), c = WB_COL[h % WB_COL.length], dark = c === WB_COL[4] || c === WB_COL[5];
  const sh = i.title.length <= 14 && h % 4 === 0 ? 'star' : WB_SH[(h >>> 3) % WB_SH.length], src = __late.thumbSrc(i);
  const delay = `animation-delay:${Math.min(k, 14) * 45}ms`;
  // a little context under the title: its Area
  const ctx = i.area_id && __late.areaById(i.area_id) ? `<span class="pill wctxa">${__late.areaMark(i.area_id, 13)}${__late.esc(__late.areaName(i.area_id))}</span>` : '';
  if (src) return `<button class="wst s-circ img" data-id="${i.id}" style="background-image:url('${__late.esc(src)}');${delay}" title="${__late.esc(i.title)}" aria-label="${__late.esc(i.title)}">${ctx ? `<span class="wctx">${ctx}</span>` : ''}</button>`;
  // the star is drawn, so it can carry the same white edge as the other shapes
  const fill = sh === 'star' ? `background:url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-6 -6 112 112'><polygon points='50,0 61,34 97,35 68,56 79,91 50,70 21,91 32,56 3,35 39,34' fill='${c}' stroke='${tok('card')}' stroke-width='7' stroke-linejoin='round' paint-order='stroke'/></svg>`)}&quot;) center/100% 100% no-repeat` : `background:${c}`;
  return `<button class="wst s-${sh}" data-id="${i.id}" style="${fill};color:${dark ? tok('card') : tok('ink')};${delay}"><span class="wsti"><b>${__late.esc(i.title)}</b>${ctx ? `<span class="wctx">${ctx}</span>` : ''}</span></button>`;
}
function boredHTML() {
  const all = boredItems().sort((x, y) => y.created_at - x.created_at), tasks = all.filter(i => i.kind === 'todo'), ideas = all.filter(i => i.kind !== 'todo');
  const pick = all.find(i => i.id === __late.S.boredPick);
  const cls = id => pick ? (id === pick.id ? ' picked' : ' wdim') : '';
  return `<div class="whead"><h1 class="wsy">When bored</h1>${all.length ? `<button class="wroll" data-roll>${dieHTML(5)}Roll the dice</button>` : ''}</div>
  <div class="wtasks">${tasks.map((i, k) => `<div class="wtk${cls(i.id)}" data-id="${i.id}" style="animation-delay:${k * 45}ms"><button class="tcheck" data-tick="${i.id}" aria-label="Done: ${__late.esc(i.title)}"></button><span>${__late.esc(i.title)}</span></div>`).join('')}<label class="wtk add">${ic('plus', 14)}<input id="taskin" placeholder="Add a task" aria-label="Add a task" autocomplete="off"></label></div>
  ${ideas.length ? `<div class="wboard">${ideas.map(sticker).join('').replace(/class="wst ([^"]*)" data-id="(\d+)"/g, (m, c, id) => `class="wst ${c}${cls(+id)}" data-id="${id}"`)}</div>` : '<div class="empty">Nothing here</div>'}
  ${pick ? pickBar(pick) : ''}`;
}
const pickBar = i => `<div class="wpick"><span>${ic('sparkles', 16)}The dice picked <b>${__late.esc(i.title)}</b></span><button class="btn b-plain wagain" data-roll>Roll again</button><button class="btn wgo" data-open="${i.id}">Open it</button></div>`;
// roll: the die tumbles, a highlight hops between stickers, slows down and lands on one
// the roll itself is in React (web/src/bored/Bored.jsx)
function rollDice() { if (window.__boredRoll) window.__boredRoll(); }
function renderBody() {
  if (typeof __late.hideSug === 'function') __late.hideSug(); // a tag list never outlives the field it belongs to
  let items = __late.filtered(); const c = document.getElementById('content');
  const st = c.scrollTop;
  c.style.padding = '';
  document.body.classList.toggle('home', isHome());
  document.body.classList.toggle('homeview', !!homeView());
  document.body.classList.toggle('taskspage', isTasks());
  document.body.classList.toggle('calpage', isCal());
  document.body.classList.toggle('notifypage', isNotify());
  document.body.classList.toggle('managepage', isManage());
  document.body.classList.toggle('boredpage', isBored());
  document.body.classList.toggle('shoppage', __late.onBoard());
  document.body.classList.toggle('giftpage', __late.isGift());
  document.body.classList.toggle('brandpage', isBrand());
  document.body.classList.toggle('pregledpage', isPregled());
  // Home is drawn by React (web/src/home/Home.jsx); every other page here still writes the HTML itself
  if (isHome()) { window.__reactContent.home(); c.scrollTop = st; return; }
  // Tasks is drawn by React too (web/src/tasks/Tasks.jsx)
  if (isTasks()) { window.__reactContent.tasks(); c.scrollTop = st; return; }
  // Notifications: which banners come and when (web/src/notify/Notify.jsx)
  if (isNotify()) { window.__reactContent.notify(); c.scrollTop = st; return; }
  // Manage: Areas, Horizons, Tags and imports (web/src/extras/Extras.jsx)
  if (isManage()) { window.__reactContent.manage(); c.scrollTop = st; return; }
  // Calendar: Apple Calendar, items with a date and the planner month (web/src/cal/Calendar.jsx)
  if (isCal()) { window.__reactContent.calendar(); c.scrollTop = st; return; }
  // When bored is drawn by React too (web/src/bored/Bored.jsx)
  if (isBored()) { window.__reactContent.bored(); c.scrollTop = st; return; }
  // Shopping and Gifts are drawn by React too (web/src/shop/Shop.jsx); never mid-drag
  if (__late.onBoard()) { if (!__late.S.shopDrag) { window.__reactContent.shop(); c.scrollTop = st; } return; }
  // Gifts: people, occasions and Unassigned (web/src/gifts/Gifts.jsx); never mid-drag
  if (__late.isGift()) { if (!__late.S.giftDrag) window.__reactContent.gifts(); return; }
  if (isBrand()) { window.__reactContent.brand(); c.scrollTop = st; return; }
  if (isPregled()) { window.__reactContent.pregled(); c.scrollTop = st; return; }
  // the Library (All items, Areas, Horizons, Tags, Imported, search) is drawn by React (web/src/library/Library.jsx)
  window.__reactContent.library();
  c.scrollTop = st;
}
/* ---------- middle: header, chips ---------- */
function renderChips() {
  if (window.__renderViews) window.__renderViews(); // Home's switch (web/src/home/Views.jsx)
  window.__extras.chips(document.getElementById('chips')); // drawn by React (web/src/extras/Extras.jsx)
  const t = document.getElementById('ttl'); if (t) t.textContent = isHome() ? 'Home' : isTasks() ? 'Tasks' : isCal() ? 'Calendar' : isNotify() ? 'Notifications' : isManage() ? 'Manage' : isBored() ? 'When bored' : __late.isShop() ? 'Shopping' : __late.isGift() ? 'Gifts' : __late.S.f.q.trim() || __late.S.ask ? 'Search' : __late.S.f.label === 'All' ? 'Library' : __late.S.f.label;
}
/* ---------- phone tab bar: Home, Library (the left column as a page), Tasks ---------- */
function syncTabs() {
  const lib = document.getElementById('side').classList.contains('open');
  const on = lib ? 'lib' : isHome() ? 'home' : isTasks() ? 'tasks' : 'lib';
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === on));
}

/* ---------- Area settings ---------- */
let asTimer = null;
function openAreaSet(id) { document.getElementById('areaScrim').classList.add('open'); renderAreaSet(id); }
function closeAreaSet() { document.getElementById('areaScrim').classList.remove('open'); }
function renderAreaSet(id) {
  const a = __late.areaById(id), box = document.getElementById('areaSet'); if (!a) { closeAreaSet(); return; }
  window.__extras.areaSet(box, id); // drawn by React (web/src/extras/Extras.jsx)
}
// shared with React
Object.assign(__late, { rollDice, openAreaSet, areaDesign, renderAreaSet, closeAreaSet, STICKY, LS, inMainTasks, tileKind, boardArt, BRICK_ICON, areaInk, shortDate, taskOrder, MAS_W, MAS_GAP, filtersOff, isHome, isAll, homeView, goAll, isTasks, isCal, goCal, isNotify, goNotify, isManage, isBored, boredH, boredItems, inArea, isBrand, isPregled, openTodos, clearFilters, STAR_PATH, tagClass, folderSVG, areaCounts, goHome, goTasks, goBored, syncTabs });

export { BRICK_ICON, LS, MAS_GAP, MAS_W, PIPS, STAR_PATH, STICKY, TAGN, WB_COL, WB_SH, addTaskRow, areaCounts, areaDesign, areaHead, areaInk, areaListsHTML, asTimer, bento, boardArt, boardHTML, boredH, boredHTML, boredItems, brickHTML, brickPin, clearFilters, closeAreaSet, dieHTML, filtersOff, folderSVG, goBored, goHome, goTasks, hashN, hexLum, homeHTML, ic, inArea, inMainTasks, initLayout, isBored, isHome, isTasks, kic, layoutMas, lexpRows, listTileHTML, masCols, masLater, masT, miniTile, mosaicHTML, openAreaSet, openTodos, pickBar, renderAreaSet, renderBody, renderChips, renderSide, rollDice, shortDate, sticker, syncTabs, tagBtn, tagClass, tagPill, taskLine, taskOrder, tasksHTML, tile, tileAreas, tileKind, ts }
