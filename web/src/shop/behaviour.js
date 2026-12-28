import { __late, share } from '../core/late.js'
import { S, api, closePanel, esc, leaveBoard, loadState, render, safeName, startPoll, thumbSrc } from '../core/app.js'
import { LS, STICKY, clearFilters, ic, renderBody, renderSide, tagClass } from '../core/layout.js'
share({ hideSug: () => hideSug, isGift: () => isGift, isShop: () => isShop, onBoard: () => onBoard })

/* Shopping and Gifts: the same page. A column on the left (months on Shopping, a block per person or
   occasion on Gifts), a free board of pasted links on the right.
   Shopping: three month buckets on top, a free board of things to buy under them.
   Paste a link anywhere on the page and it lands on the board with its picture, title and price.
   Drag a card around the board, into a bucket to plan it for that month, or out again.
   A bucket fills up as things go in and shows what is left of that month's money.
   Each month starts at a suggested amount (what shopping usually is, from Pregled) and can be changed
   on its own (a month with new tyres gets less). */

// Shopping is its own list (S.shop), kept apart from the library (S.items)
const sitem = id => (S.shop || []).find(i => i.id === id);
async function spatch(id, fields) {
  const i = sitem(id); if (!i) return;
  Object.assign(i, fields);
  const r = await api('PATCH', '/api/items/' + id, fields);
  if (r && r.id === id) { const k = S.shop.findIndex(x => x.id === id); if (k >= 0) S.shop[k] = r; }
}
const isShop = () => S.mode === 'shop' && !S.f.q.trim() && !S.ask;
const isGift = () => S.mode === 'gift' && !S.f.q.trim() && !S.ask;
const onBoard = () => isShop(); // Gifts has its own page since 10 Dec 2026 (web/src/gifts)
const imgFiles = list => [...list].filter(f => /^image\//.test(f.type));
const clearDrop = () => document.querySelectorAll('.dropon').forEach(x => x.classList.remove('dropon'));
const src = () => isGift() ? 'gift' : 'shop';
const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
// short month names on the month tiles (Nov, Dec, Jan); the full name stays in the tile's label
const shopMonth = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' }).replace('Sept', 'Sep'); };
// the months panel at the bottom can fold into one line; kept per browser
const shopFold = () => { if (S.shopFold == null) S.shopFold = LS.get('shopFold', false); return S.shopFold; };
const monthName = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', y !== new Date().getFullYear() ? { month: 'short', year: 'numeric' } : { month: 'short' }).replace('Sept', 'Sep'); };
// "€59,95", "1.234,56 €", "$1,234.56" → number: a , or . followed by one or two digits at the end is the decimal mark
function parsePrice(t) {
  const s = String(t == null ? '' : t).replace(/[^\d.,]/g, ''); if (!/\d/.test(s)) return null;
  const m = /[.,](\d{1,2})$/.exec(s);
  const n = parseFloat((m ? s.slice(0, m.index) : s).replace(/[.,]/g, '') + (m ? '.' + m[1] : ''));
  return Number.isFinite(n) ? n : null;
}
// a price in another currency (ASOS gives pounds) is shown as it is, but never counted in the euro months
const fxPrice = i => i.cost == null && i.price && /[£$]|GBP|USD/.test(i.price) && !/€|EUR/.test(i.price) ? i.price : null;
const costOf = i => i.cost != null ? i.cost : fxPrice(i) ? null : parsePrice(i.price);
const num = n => n.toLocaleString('de-DE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const eur = n => (n < 0 ? '−' : '') + num(Math.abs(n)) + ' €'; // Slovenian style: 1.234,56 €
// what shopping (Pregled's "Nakupi") usually is: whole months with both banks imported, the last six at most
function usualShop() {
  const now = monthKey(new Date());
  const ms = (S.spending || []).filter(r => r.month < now && r.banks.split(',').length >= 2).slice(-6);
  if (!ms.length) return null;
  const avg = ms.reduce((a, r) => a + r.shopping, 0) / ms.length, spend = ms.reduce((a, r) => a + r.spend, 0) / ms.length;
  return { months: ms, avg, share: spend ? avg / spend : null, suggest: Math.round(avg / 10) * 10 };
}
const ownBudget = key => { const o = (S.budgets || []).find(b => b.month === key); return o ? o.amount : null; };
const suggested = () => { const u = usualShop(); return u ? u.suggest : null; };
const budgetFor = key => ownBudget(key) ?? suggested();
const boardItems = () => S.shop.filter(i => i.source === src() && !(isGift() ? i.gift_for : i.month)).sort((x, y) => y.created_at - x.created_at);
const byBought = (x, y) => (x.bought - y.bought) || x.created_at - y.created_at;
const monthItems = key => S.shop.filter(i => i.source === 'shop' && i.month === key).sort(byBought);
const giftItems = id => S.shop.filter(i => i.source === 'gift' && i.gift_for === id).sort(byBought);

function goShop() { leaveBoard(); closePanel(); S.keepNew.clear(); clearFilters(); S.mode = 'shop'; S.view = 'grid'; render(); }
function goGift() { leaveBoard(); closePanel(); S.keepNew.clear(); clearFilters(); S.mode = 'gift'; S.view = 'grid'; render(); }

/* ---------- the board: cards keep the place you put them; new ones take the first free spot ---------- */
const CW = 168, CH = 256, GAP = 16, TOP = 0, CHC = 96;
// each card can be full (with its picture) or compact (title, tags, price)
// a card with no picture (the shop gave none) shows compact; a new one gets a minute for its picture to arrive
const noPic = i => !thumbSrc(i) && Date.now() - i.created_at > 60000;
const small = i => i.shop_small || noPic(i);
const heightOf = i => small(i) ? CHC : CH;
// zoom: the board is drawn at a scale; card spots are kept unscaled, so zooming never moves anything
const ZOOMS = [0.4, 0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
const zoom = () => { if (S.shopZoom == null) S.shopZoom = LS.get('shopZoom', 1); return S.shopZoom; };
function setZoom(z) {
  const old = zoom(); S.shopZoom = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], z)); LS.set('shopZoom', S.shopZoom);
  const v = document.querySelector('#content .shcards');
  if (v) { const k = S.shopZoom / old, cx = v.scrollLeft + v.clientWidth / 2, cy = v.scrollTop + v.clientHeight / 2; S.shopScroll = { x: Math.max(0, cx * k - v.clientWidth / 2), y: Math.max(0, cy * k - v.clientHeight / 2) }; }
  renderBody();
}
const unscaledW = b => Math.round(b.clientWidth / zoom());
function boardWidth() { const b = document.querySelector('#content .shcards'); return S.shopW = b ? unscaledW(b) : Math.max(320, Math.round((document.getElementById('content').clientWidth - (S.shopCol || 300) - 60) / zoom())); }
// the board's width is only known once it is on the page: lay the cards out again if it differs
// then every card keeps the spot it got, so nothing jumps when another card leaves the board
// a price box is exactly as wide as its number, so the € sits right after it
const measure = document.createElement('canvas').getContext('2d');
function fitPrice(el) { const cs = getComputedStyle(el); measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; el.style.width = Math.ceil(measure.measureText(el.value || el.placeholder).width + 1) + 'px'; }
document.getElementById('content').addEventListener('input', e => { if (e.target.dataset && e.target.dataset.cost) fitPrice(e.target); });
function afterShop(c) {
  c.querySelectorAll('[data-cost]').forEach(fitPrice);
  S.shop.filter(i => i.source === src() && i.url && (!i.image || !i.price) && Date.now() - i.created_at > 5000).forEach(browserFill);
  const b = c.querySelector('.shcards'); if (!b) return;
  if (unscaledW(b) !== S.shopW) { c.innerHTML = shopHTML(); c.querySelectorAll('[data-cost]').forEach(fitPrice); } // a redraw makes new price fields: size them too
  const v = c.querySelector('.shcards'), at = S.shopScroll || { x: 0, y: 0 }; v.scrollLeft = at.x; v.scrollTop = at.y;
  v.addEventListener('scroll', () => { S.shopScroll = { x: v.scrollLeft, y: v.scrollTop }; }, { passive: true });
  c.querySelectorAll('.shboard [data-shc]').forEach(el => {
    const i = sitem(+el.dataset.shc); if (!i || i.shop_x != null) return;
    const x = parseInt(el.style.left), y = parseInt(el.style.top); i.shop_x = x; i.shop_y = y; api('PATCH', '/api/items/' + i.id, { shop_x: x, shop_y: y });
  });
}
addEventListener('resize', () => { if (onBoard() && !S.shopDrag) { const b = document.querySelector('#content .shcards'); if (b && unscaledW(b) !== S.shopW) renderBody(); } });
function placeAll(items) {
  const w = boardWidth(), cols = Math.max(1, Math.floor((w - GAP) / (CW + GAP))), taken = [], pos = {};
  const hit = (x, y, h) => taken.some(t => x < t.x + CW + GAP / 2 && x + CW + GAP / 2 > t.x && y < t.y + t.h + GAP / 2 && y + h + GAP / 2 > t.y);
  // a card you placed stays exactly where you put it (the board scrolls if it is narrower now)
  items.filter(i => i.shop_x != null).forEach(i => { pos[i.id] = { x: Math.max(0, i.shop_x), y: Math.max(TOP, i.shop_y), h: heightOf(i) }; taken.push(pos[i.id]); });
  // a new card takes the first free spot
  items.filter(i => i.shop_x == null).forEach(i => {
    for (let k = 0; ; k++) { const x = GAP + (k % cols) * (CW + GAP), y = TOP + Math.floor(k / cols) * (CH + GAP); if (!hit(x, y, heightOf(i))) { pos[i.id] = { x, y, h: heightOf(i) }; taken.push(pos[i.id]); break; } }
  });
  return pos;
}
// a card dropped on top of another moves to the nearest free spot; nothing else moves
function nearFree(id, x, y) {
  const others = boardItems().filter(i => i.id !== id), pos = placeAll(others), h = heightOf(sitem(id));
  const hit = (a, b) => others.some(o => { const t = pos[o.id]; return a < t.x + CW + GAP / 2 && a + CW + GAP / 2 > t.x && b < t.y + t.h + GAP / 2 && b + h + GAP / 2 > t.y; });
  if (!hit(x, y)) return { x, y };
  for (let r = 8; r < 4000; r += 8) {
    let best = null;
    for (let d = -r; d <= r; d += 8) for (const [a, b] of [[x + d, y - r], [x + d, y + r], [x - r, y + d], [x + r, y + d]]) {
      if (a < 0 || b < TOP || hit(a, b)) continue; const dist = Math.hypot(a - x, b - y); if (!best || dist < best.dist) best = { x: a, y: b, dist };
    }
    if (best) return { x: best.x, y: best.y };
  }
  return { x, y };
}
const thumbOf = (i, cls) => { const t = thumbSrc(i); return t ? `<img class="${cls}" src="${esc(t)}" alt="" draggable="false">` : `<span class="${cls} shno">${ic(i.source === 'gift' ? 'gift' : 'shopping-bag', cls === 'shci' ? 28 : 16)}</span>`; };
const shopTags = i => i.tags.filter(t => !/^shop(ping)?$/i.test(t));
function cardTags(i) {
  const edit = S.tagEdit === i.id;
  return `<span class="shct">${shopTags(i).map(t => `<span class="pill ${tagClass(t)}"><button class="shtg" data-shtag="${esc(t)}">${esc(t)}</button><button class="shtx" data-tagrm="${i.id}" data-t="${esc(t)}" aria-label="Remove tag ${esc(t)}">${ic('x', 11)}</button></span>`).join('')}${edit
    ? `<input class="shtin" data-tagin="${i.id}" placeholder="Tag" aria-label="New tag" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="shTagSug">`
    : `<button class="shtadd" data-tagadd="${i.id}" aria-label="Add a tag">${ic('plus', 12)}${shopTags(i).length ? '' : 'Tag'}</button>`}</span>`;
}
function card(i, p) {
  const c = costOf(i); let shop = i.brand || ''; if (!shop && i.url) { try { shop = new URL(i.url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ } }
  return `<div class="shc${small(i) ? ' compact' : ''}" data-shc="${i.id}" style="left:${p.x}px;top:${p.y}px" title="${esc(i.title)}">${small(i) ? '' : thumbOf(i, 'shci')}
    <span class="shacts">${i.url ? `<a class="shsz" href="${esc(i.url)}" target="_blank" rel="noopener" aria-label="Open the shop's page" title="Open the shop's page">${ic('external-link', 14)}</a>` : ''}${noPic(i) ? '' : `<button class="shsz" data-shsize="${i.id}" aria-label="${i.shop_small ? 'Show picture' : 'Make compact'}" title="${i.shop_small ? 'Show picture' : 'Make compact'}">${ic(i.shop_small ? 'maximize-2' : 'minimize-2', 14)}</button>`}<button class="shsz shdel${S.shopSure === i.id ? ' sure' : ''}" data-shdel="${i.id}" aria-label="${S.shopSure === i.id ? 'Click again to delete' : 'Delete'}" title="${S.shopSure === i.id ? 'Click again to delete' : 'Delete'}">${ic(S.shopSure === i.id ? 'check' : 'trash-2', 14)}</button></span>
    ${S.shopRename === i.id ? `<input class="shren" data-rename="${i.id}" value="${esc(i.title)}" aria-label="Name" autocomplete="off">` : `<b>${esc(i.title)}</b>`}${cardTags(i)}<span class="shcm"><label class="shprice${fxPrice(i) ? ' fx' : ''}"><input data-cost="${i.id}" value="${c != null ? num(c) : ''}" placeholder="${esc(fxPrice(i) || 'Price')}" inputmode="decimal" autocomplete="off" aria-label="Price of ${esc(i.title)}"><span>€</span></label>${shop ? `<span>${esc(shop)}</span>` : ''}</span></div>`;
}

/* ---------- the buckets ---------- */
function bucketRow(i) {
  const c = costOf(i);
  return `<div class="shr${i.bought ? ' bought' : ''}" data-shr="${i.id}">${thumbOf(i, 'shrt')}
    <span class="shrm"><span class="shtt">${esc(i.title)}</span>
    <label class="shprice${fxPrice(i) ? ' fx' : ''}"><input data-cost="${i.id}" value="${c != null ? num(c) : ''}" placeholder="${esc(fxPrice(i) || (i.bought ? 'Paid' : 'Price'))}" inputmode="decimal" autocomplete="off" aria-label="Price of ${esc(i.title)}"><span>€</span></label></span>
    <button class="tcheck${i.bought ? ' done' : ''}" data-buy="${i.id}" aria-label="Bought: ${esc(i.title)}" aria-pressed="${i.bought}" title="Bought"></button></div>`;
}
function bucket(key) {
  const its = monthItems(key), b = budgetFor(key), own = ownBudget(key), u = suggested();
  const plan = its.reduce((s, i) => s + (costOf(i) || 0), 0);
  const left = b != null ? b - plan : null, lvl = b ? Math.min(100, 100 * plan / b) : 0;
  // each month wears one of the sticker colours from When bored, the same one every year
  const [yy, mm] = key.split('-').map(Number), col = STICKY[(yy * 12 + mm) % STICKY.length]; // neighbours always differ
  return `<section class="shb${left != null && left < 0 ? ' over' : ''}${S.shopLanded === 'month:' + key ? ' landed' : ''}" data-drop="month:${key}" aria-label="${esc(monthName(key))}" style="--mc:${col}">
    <div class="shbh"><h2>${esc(monthName(key))}</h2><label class="shbud${own == null && u != null ? ' sug' : ''}" title="${own == null && u != null ? 'Suggested from Pregled' : ''}"><input data-budget="${key}" value="${b != null ? num(b) : ''}" placeholder="${u != null ? num(u) : '0'}" maxlength="3" inputmode="decimal" autocomplete="off" aria-label="Money for ${esc(monthName(key))}"><span>€</span></label></div>
    <div class="shpail"><div class="shin">${its.length ? its.map(bucketRow).join('') : `<div class="shempty">${ic('shopping-bag', 18)}<span>Drop things here</span></div>`}</div></div>
    ${left != null ? `<div class="shsum"><div class="shbar"><i style="width:${lvl}%"></i></div><b>${left < 0 ? eur(-left) + ' over' : eur(left) + ' left'}</b></div>` : ''}</section>`;
}
/* ---------- Gifts: a block per person or occasion, with a due month; no money ---------- */
const giftMonths = cur => { const now = monthKey(new Date()), ks = Array.from({ length: 18 }, (_, n) => addMonths(now, n)); if (cur && !ks.includes(cur)) ks.unshift(cur); return ks; };
const giftOrder = (a, b) => (a.month || '9999') < (b.month || '9999') ? -1 : (a.month || '9999') > (b.month || '9999') ? 1 : a.id - b.id;
function giftBlock(g) {
  const its = giftItems(g.id), col = STICKY[g.id % STICKY.length], sure = S.giftSure === g.id;
  return `<section class="shb gb${S.shopLanded === 'gift:' + g.id ? ' landed' : ''}" data-drop="gift:${g.id}" aria-label="${esc(g.name || 'Gift block')}" style="--mc:${col}">
    <div class="shbh"><input class="gname" data-gname="${g.id}" value="${esc(g.name)}" placeholder="Person or occasion" aria-label="Person or occasion" autocomplete="off">
      <label class="gduew"><span>${esc(g.month ? monthName(g.month) : 'No date')}</span>${ic('chevrons-up-down', 13)}<select class="gdue" data-gdue="${g.id}" aria-label="Due month"><option value="">No date</option>${giftMonths(g.month).map(k => `<option value="${k}"${g.month === k ? ' selected' : ''}>${esc(monthName(k))}</option>`).join('')}</select></label></div>
    <div class="shpail"><div class="shin">${its.map(bucketRow).join('')}${S.giftWrite === g.id
      ? `<div class="gaddi${its.length ? '' : ' first'}"><input data-gidea="${g.id}" placeholder="Write a gift idea" aria-label="Write a gift idea for ${esc(g.name || 'this block')}" autocomplete="off"></div>`
      : its.length ? '' : `<div class="shempty">${ic('gift', 18)}<span>Drop gift ideas here</span></div>`}</div></div>
    <div class="gft"><button class="shsz gdel${sure ? ' shdel sure' : ''}" data-gdel="${g.id}" aria-label="${sure ? 'Click again to delete this block' : 'Delete this block'}" title="${sure ? 'Click again to delete' : 'Delete'}">${ic(sure ? 'check' : 'trash-2', 14)}</button></div></section>`;
}
function leftColumn() {
  if (isGift()) return `<div class="shnav"><h1 class="shh1">Gifts</h1></div>${(S.giftBlocks || []).slice().sort(giftOrder).map(giftBlock).join('')}<button class="gadd" data-gadd>${ic('plus', 15)}Person or occasion</button>`;
  const from = S.shopFrom || (S.shopFrom = monthKey(new Date()));
  return `<div class="shnav"><h1 class="shh1">Shopping</h1><button class="ib" data-shmove="-1" aria-label="Earlier months">${ic('chevron-left', 18)}</button><button class="ib" data-shmove="1" aria-label="Later months">${ic('chevron-right', 18)}</button></div>${[0, 1, 2, 3, 4, 5].map(n => bucket(addMonths(from, n))).join('')}`;
}
// Board (free canvas) or List (a plain table), kept per browser
const shopView = () => { if (S.shopView == null) S.shopView = LS.get('shopView', 'board'); return S.shopView; };
// tags are filters: pick any number; an item shows when it has every picked tag
const picked = () => S.shopTags || (S.shopTags = []);
const shopOf = i => { if (i.brand) return i.brand; try { return i.url ? new URL(i.url).hostname.replace(/^www\./, '') : ''; } catch (e) { return ''; } };
function listRow(i) {
  const c = costOf(i), shop = shopOf(i);
  return `<div class="shlr" data-shc="${i.id}">${thumbOf(i, 'shlt')}
    <span class="shlm">${S.shopRename === i.id ? `<input class="shren" data-rename="${i.id}" value="${esc(i.title)}" aria-label="Name" autocomplete="off">` : `<b class="shln">${esc(i.title)}</b>`}</span>
    ${cardTags(i)}
    <label class="shprice${fxPrice(i) ? ' fx' : ''}"><input data-cost="${i.id}" value="${c != null ? num(c) : ''}" placeholder="${esc(fxPrice(i) || 'Price')}" inputmode="decimal" autocomplete="off" aria-label="Price of ${esc(i.title)}"><span>€</span></label>
    <span class="shls">${esc(shop)}</span>
    ${i.url ? `<a class="shsz" href="${esc(i.url)}" target="_blank" rel="noopener" aria-label="Open the shop's page" title="Open the shop's page">${ic('external-link', 14)}</a>` : '<span></span>'}</div>`;
}
// click a column title to sort by it; click again to flip. Items with no euro price go last either way
const SORTS = { added: i => -i.created_at, name: i => i.title.toLowerCase(), price: i => costOf(i), shop: i => shopOf(i).toLowerCase() || null };
const listSort = () => { if (S.shopSort == null || !SORTS[S.shopSort.by]) S.shopSort = (s => SORTS[s.by] ? s : { by: 'added', dir: 1 })(LS.get('shopSort', { by: 'added', dir: 1 })); return S.shopSort; };
function sortRows(rows) {
  const { by, dir } = listSort(), key = SORTS[by];
  return rows.slice().sort((a, b) => { const x = key(a), y = key(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * dir; });
}
function listHTML(items) {
  const so = listSort(), col = (k, label) => `<button class="shlc${so.by === k ? ' on' : ''}" data-shsort="${k}" aria-label="Sort by ${label}">${label}${so.by === k ? ic(so.dir > 0 ? 'arrow-up' : 'arrow-down', 13) : ''}</button>`;
  return `<div class="shlist"><div class="shlhead"><span></span>${col('name', 'Name')}<span>Tags</span>${col('price', 'Price')}${col('shop', 'Shop')}<span></span></div>
    ${sortRows(items).map(listRow).join('') || `<p class="shlno">${picked().length ? 'Nothing has all these tags' : 'Nothing here yet'}</p>`}</div>`;
}
function shopHTML() {
  const all = boardItems(), list = shopView() === 'list';
  if (S.shopCol == null) S.shopCol = LS.get('shopCol', 300);
  const used = {}; all.forEach(i => shopTags(i).forEach(t => used[t] = (used[t] || 0) + 1));
  S.shopTags = picked().filter(t => used[t]);
  const items = all.filter(i => picked().every(t => i.tags.includes(t))), pos = placeAll(items);
  const filter = Object.keys(used).length ? `<div class="shfilter"><span class="shfl">Filter</span>${Object.keys(used).sort().map(t => { const on = picked().includes(t); return `<button class="pill ${tagClass(t)}${on ? ' on' : ''}" data-shtag="${esc(t)}" aria-pressed="${on}">${esc(t)}<em class="pn">${used[t]}</em></button>`; }).join('')}${picked().length ? `<button class="shclr" data-shclear>${ic('x', 13)}Clear</button>` : ''}</div>` : '';
  const views = `<span class="shview" role="group" aria-label="View"><button data-shview="board" aria-pressed="${!list}">${ic('layout-grid', 15)}Board</button><button data-shview="list" aria-pressed="${list}">${ic('list', 15)}List</button></span>`;
  const zoomer = list ? '' : `<span class="shzoom" role="group" aria-label="Zoom"><button class="ib" data-shzoom="-1" aria-label="Zoom out">${ic('minus', 15)}</button><button class="shzv" data-shzoom="0" title="Back to 100%">${Math.round(zoom() * 100)}%</button><button class="ib" data-shzoom="1" aria-label="Zoom in">${ic('plus', 15)}</button></span>`;
  // the board is a canvas you can drag around: it reaches one screen past the furthest card
  const vw = boardWidth(), vh = Math.round(((document.getElementById('content').clientHeight || 700) - 70) / zoom());
  const h = Math.max(380, ...items.map(i => pos[i.id].y + heightOf(i) + GAP * 2)) + vh, w = Math.max(vw, ...items.map(i => pos[i.id].x + CW + GAP)) + vw;
  return `<div class="shlay" style="--shw:${S.shopCol}px"><div class="shbuckets">${leftColumn()}</div>
  <div class="shgrip" role="separator" aria-orientation="vertical"  aria-label="Resize the left column" tabindex="0"></div>
  <div class="shboard${list ? ' aslist' : ''}" data-drop="board"><div class="shtop"><div class="shtbar">${zoomer}${views}</div>${filter}</div>
    ${list ? listHTML(items) : `<div class="shcards"><div class="shsize" style="width:${Math.round(w * zoom())}px;height:${Math.round(h * zoom())}px"><div class="shz" style="width:${w}px;height:${h}px;transform:scale(${zoom()})">${items.map(i => card(i, pos[i.id])).join('')}</div></div></div>`}
    <div class="shfloat"><div class="fsrch shaddf">${ic('link', 18)}<input id="shopin" placeholder="${isGift() ? 'Paste a link, or type a gift idea' : 'Paste a link, or type a thing to buy'}" aria-label="Add to the board" autocomplete="off"></div></div></div></div>`;
}

const content = document.getElementById('content');

/* ---------- adding ---------- */
// a new thing shows on top: back to newest first, and no tag filter that would hide it
function showNewest() { S.shopSort = { by: 'added', dir: 1 }; LS.set('shopSort', S.shopSort); S.shopTags = []; }
async function shopAdd(text, at) {
  const it = await api('POST', '/api/items', { text, source: src() });
  if (!it || !it.id) return;
  if (at) { it.shop_x = at.x; it.shop_y = at.y; spatch(it.id, { shop_x: at.x, shop_y: at.y }); }
  showNewest(); S.shop.unshift(it); renderSide(); renderBody(); startPoll();
  if (it.url && (!it.image || !it.price)) setTimeout(() => browserFill(sitem(it.id) || it), 1500);
}
// A paste or drop on Shopping or Gifts lands on that board, never in the library.
// Text (a link) wins when the clipboard holds both; otherwise a picture becomes a card of its own.
async function boardUpload(file, at) {
  const it = await fetch('/api/upload', { method: 'POST', headers: { 'x-filename': safeName(file.name), 'x-source': src() }, body: file }).then(r => r.json()).catch(() => null);
  if (!it || !it.id) return;
  if (at) { it.shop_x = at.x; it.shop_y = at.y; spatch(it.id, { shop_x: at.x, shop_y: at.y }); }
  showNewest(); S.shop.unshift(it); renderBody();
}
// a picture dropped or pasted onto a thing becomes its picture
async function setPicture(id, pic) {
  const url = '/api/items/' + id + '/image';
  const r = typeof pic === 'string' ? await api('POST', url, { image_url: pic })
    : await fetch(url, { method: 'POST', headers: { 'content-type': pic.type }, body: pic }).then(x => x.json()).catch(() => null);
  const k = r && r.id === id ? S.shop.findIndex(x => x.id === id) : -1;
  if (k >= 0) { S.shop[k] = r; renderBody(); }
}
const thingAt = el => { const c = el && el.closest && el.closest('#content [data-shc], #content [data-shr]'); return c ? { el: c, id: +(c.dataset.shc || c.dataset.shr) } : null; };
const isPicUrl = t => /^https:\/\/\S+\.(jpe?g|png|gif|webp|avif)(\?\S*)?$/i.test(t || '');
// a picture dragged out of a web page brings its address inside a bit of HTML (the plain link may be the page around it)
const draggedPic = (dt, text) => { const m = dt && /<img\b[^>]*?\ssrc="(https:[^"]+)"/i.exec(dt.getData('text/html') || ''); return m ? m[1].replace(/&amp;/g, '&') : isPicUrl(text) ? text : null; };
content.addEventListener('dragover', e => { if (!onBoard()) return; clearDrop(); const t = thingAt(e.target); if (t) t.el.classList.add('dropon'); });
content.addEventListener('dragleave', e => { if (!content.contains(e.relatedTarget)) clearDrop(); });
function boardTake(files, text, e) {
  clearDrop();
  const on = e && thingAt(e.target), pic = on && (files[0] || draggedPic(e.dataTransfer, text));
  if (pic) { setPicture(on.id, pic); return; }
  let at = null; const cards = e && e.clientX != null && document.querySelector('#content .shcards'), canvas = cards && cards.querySelector('.shz');
  if (cards) { const v = cards.getBoundingClientRect(), r = canvas.getBoundingClientRect(), z = zoom(); if (e.clientX >= v.left && e.clientY >= v.top) at = { x: Math.round(Math.max(0, (e.clientX - r.left) / z - CW / 2)), y: Math.round(Math.max(0, (e.clientY - r.top) / z - 40)) }; }
  if (text) { shopAdd(text, at); return; }
  files.forEach((f, k) => boardUpload(f, at && { x: at.x + k * 24, y: at.y + k * 24 }));
}
document.addEventListener('paste', e => {
  if (!onBoard()) return;
  const cd = e.clipboardData || window.clipboardData, t = (cd.getData('text/plain') || '').trim(), files = imgFiles(cd.files || []);
  // with the pointer on a thing, a pasted picture is its picture (even while the add field has the cursor)
  const on = thingAt(content.querySelector('[data-shc]:hover, [data-shr]:hover')), pic = on && (files[0] || (isPicUrl(t) ? t : null));
  if (pic) { e.preventDefault(); setPicture(on.id, pic); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
  if (!t && !files.length) return;
  e.preventDefault(); boardTake(files, t);
});

// Some shops block the server but answer a browser. Shopify shops give the product at /products/<handle>.js,
// so the page asks from here and the server keeps what was still missing (picture, price, title).
const filled = new Set();
async function browserFill(i) {
  if (filled.has(i.id) || !i.url || (i.image && i.price)) return; filled.add(i.id);
  let u; try { u = new URL(i.url); } catch (e) { return; }
  const m = /^(.*\/products\/[^/?#]+)/.exec(u.pathname); if (!m) return;
  try {
    const p = await (await fetch(u.origin + m[1] + '.js')).json(); if (!p || !p.title) return;
    const v = (p.variants || []).find(x => String(x.id) === u.searchParams.get('variant'));
    const cents = v ? v.price : p.price, img = (v && v.featured_image && v.featured_image.src) || p.featured_image;
    const euro = /(^|\.)eu\.|\.(si|de|at|fr|it|es|nl|be|ie|pt|fi|gr|sk|lt|lv|ee|hr|lu|mt|cy|eu)$/i.test(u.hostname);
    const r = await api('POST', `/api/items/${i.id}/fill`, { title: p.title, brand: p.vendor, price: cents != null ? (cents / 100).toFixed(2).replace('.', ',') + (euro ? ' €' : '') : null, image_url: img ? new URL(img, u.origin).href : null });
    if (r && r.id) { const k = S.shop.findIndex(x => x.id === r.id); if (k >= 0) S.shop[k] = r; if ((onBoard() && !S.shopDrag) || (isGift() && !S.giftDrag)) renderBody(); }
  } catch (e) { /* the shop said no too: the card keeps what it has */ }
}

/* ---------- clicks, prices and money ---------- */
const focusCost = id => { const f = content.querySelector(`[data-cost="${id}"]`); if (f) { f.focus(); f.select(); } };
const saveBudget = async (key, amount) => { const r = await api('PUT', '/api/budgets/' + key, { amount }); if (r && r.budgets) S.budgets = r.budgets; renderBody(); };
content.addEventListener('click', async e => {
  if (!onBoard()) return;
  const area = isGift() && !e.target.closest('.shr,button,input,select,label') && e.target.closest('.gb .shpail');
  if (area) { const id = +area.closest('.gb').dataset.drop.split(':')[1]; if (S.giftWrite !== id) { S.giftWrite = id; renderBody(); } const f = content.querySelector(`[data-gidea="${id}"]`); if (f) f.focus(); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.shmove) { S.shopFrom = addMonths(S.shopFrom, +d.shmove); renderBody(); return; }
  if ('shfold' in d) { S.shopFold = !shopFold(); LS.set('shopFold', S.shopFold); renderBody(); return; }
  // a click on a month's money turns it into the month's budget field
  if (d.budgetedit) { S.shopBudget = d.budgetedit; renderBody(); const f = content.querySelector(`[data-budget="${d.budgetedit}"]`); if (f) { f.focus(); f.select(); } return; }
  // delete: the first click arms the button for 3 seconds, the second deletes
  if (d.shdel) {
    const id = +d.shdel; clearTimeout(S.shopSureT);
    if (S.shopSure !== id) { S.shopSure = id; renderBody(); S.shopSureT = setTimeout(() => { S.shopSure = null; if (onBoard()) renderBody(); }, 3000); return; }
    S.shopSure = null; await api('DELETE', '/api/items/' + id); S.shop = S.shop.filter(x => x.id !== id); renderSide(); renderBody(); return;
  }
  // gift blocks: add one (the cursor goes to its name), delete with two clicks
  if ('gadd' in d) { const r = await api('POST', '/api/giftblocks', {}); if (r && r.giftBlocks) { S.giftBlocks = r.giftBlocks; renderBody(); const n = r.giftBlocks[r.giftBlocks.length - 1], f = n && content.querySelector(`[data-gname="${n.id}"]`); if (f) f.focus(); } return; }
  if (d.gdel) {
    const id = +d.gdel; clearTimeout(S.giftSureT);
    if (S.giftSure !== id) { S.giftSure = id; renderBody(); S.giftSureT = setTimeout(() => { S.giftSure = null; if (isGift()) renderBody(); }, 3000); return; }
    S.giftSure = null; const r = await api('DELETE', '/api/giftblocks/' + id); if (r && r.giftBlocks) S.giftBlocks = r.giftBlocks;
    S.shop.forEach(i => { if (i.gift_for === id) { i.gift_for = null; i.bought = false; } }); renderBody(); return;
  }
  if (d.shzoom) { const z = zoom(), k = +d.shzoom; setZoom(k === 0 ? 1 : k > 0 ? (ZOOMS.find(v => v > z + 0.001) || z) : ([...ZOOMS].reverse().find(v => v < z - 0.001) || z)); return; }
  if (d.shsize) { const i = sitem(+d.shsize); if (i) { await spatch(i.id, { shop_small: !i.shop_small }); renderBody(); } return; }
  if (d.shsort) { const so = listSort(); S.shopSort = so.by === d.shsort ? { by: so.by, dir: -so.dir } : { by: d.shsort, dir: 1 }; LS.set('shopSort', S.shopSort); renderBody(); return; }
  if (d.shview) { S.shopView = d.shview; LS.set('shopView', d.shview); renderBody(); return; }
  if (d.shtag) { const p = picked(); S.shopTags = p.includes(d.shtag) ? p.filter(t => t !== d.shtag) : [...p, d.shtag]; renderBody(); return; }
  if ('shclear' in d) { S.shopTags = []; renderBody(); return; }
  if (d.tagadd) { S.tagEdit = +d.tagadd; renderBody(); const f = content.querySelector('[data-tagin]'); if (f) f.focus(); return; }
  if (d.tagrm) { const i = sitem(+d.tagrm); if (i) { await spatch(i.id, { tags: i.tags.filter(t => t !== d.t) }); renderSide(); renderBody(); } return; }
  if (d.buy) { const i = sitem(+d.buy); if (!i) return; await spatch(i.id, { bought: !i.bought }); renderBody(); if (i.bought) focusCost(i.id); }
});
content.addEventListener('change', async e => {
  if (!onBoard()) return; const t = e.target;
  if (t.dataset.gname || t.dataset.gdue) {
    const id = +(t.dataset.gname || t.dataset.gdue), r = await api('PATCH', '/api/giftblocks/' + id, t.dataset.gname ? { name: t.value } : { month: t.value || null });
    if (r && r.giftBlocks) S.giftBlocks = r.giftBlocks; if (t.dataset.gdue) renderBody(); return;
  }
  if (t.dataset.cost) { await spatch(+t.dataset.cost, { cost: parsePrice(t.value) }); renderBody(); }
});
// the budget field saves when you leave it (Enter leaves it too); Escape drops the change
content.addEventListener('focusout', e => {
  const t = e.target; if (!onBoard() || !t.dataset || !t.dataset.budget || S.shopBudget !== t.dataset.budget) return;
  S.shopBudget = null;
  if (t.value.trim() !== t.defaultValue.trim()) saveBudget(t.dataset.budget, parsePrice(t.value)); else renderBody();
});
content.addEventListener('keydown', e => { if (onBoard() && e.key === 'Escape' && e.target.dataset && e.target.dataset.budget) { S.shopBudget = null; renderBody(); } });
content.addEventListener('keydown', e => {
  if (!onBoard() || e.key !== 'Enter') return; const t = e.target;
  if (t.dataset.cost || t.dataset.budget || t.dataset.gname) { e.preventDefault(); t.blur(); return; }
  if (t.dataset.tagin) { e.preventDefault(); saveTag(t); return; }
  if (t.dataset.gidea && t.value.trim()) {
    const id = +t.dataset.gidea, v = t.value.trim(); t.value = '';
    api('POST', '/api/items', { text: v, source: 'gift' }).then(async it => {
      if (!it || !it.id) return; S.shop.unshift(it); await spatch(it.id, { gift_for: id }); renderBody();
      const n = content.querySelector(`[data-gidea="${id}"]`); if (n) n.focus();
      if (it.url && (!it.image || !it.price)) setTimeout(() => browserFill(sitem(it.id) || it), 1500);
    }); return;
  }
  if (t.id === 'shopin' && t.value.trim()) { const v = t.value.trim(); t.value = ''; shopAdd(v).then(() => { const n = document.getElementById('shopin'); if (n) n.focus(); }); }
});

// tag suggestions: your tags as pills in a small list under the field; arrows move, Enter or a click picks
const sug = Object.assign(document.createElement('div'), { id: 'shTagSug', className: 'shtsug', role: 'listbox' }); sug.hidden = true; document.body.appendChild(sug);
let sugAt = -1;
function showSug(inp) {
  const i = sitem(+inp.dataset.tagin), v = inp.value.trim().toLowerCase();
  const names = (S.allTags || S.tags).map(t => t.name).filter(n => !/^shop(ping)?$/i.test(n) && !(i && i.tags.includes(n)));
  const hits = names.filter(n => !v || n.toLowerCase().includes(v)).sort((a, b) => (a.toLowerCase().startsWith(v) ? 0 : 1) - (b.toLowerCase().startsWith(v) ? 0 : 1) || a.localeCompare(b)).slice(0, 8);
  if (!hits.length) { sug.hidden = true; sugAt = -1; return; }
  sugAt = Math.min(sugAt, hits.length - 1);
  sug.innerHTML = hits.map((n, k) => `<button type="button" role="option" class="pill ${tagClass(n)}${k === sugAt ? ' on' : ''}" data-sug="${esc(n)}" aria-selected="${k === sugAt}">${esc(n)}</button>`).join('');
  const r = inp.getBoundingClientRect(); sug.style.left = r.left + 'px'; sug.style.top = (r.bottom + 6) + 'px'; sug.hidden = false;
}
const hideSug = () => { sug.hidden = true; sugAt = -1; };
sug.addEventListener('mousedown', e => e.preventDefault()); // keep the field focused while picking
document.addEventListener('scroll', e => { if (!sug.hidden && !sug.contains(e.target)) hideSug(); }, true);
sug.addEventListener('click', e => { const b = e.target.closest('[data-sug]'), inp = content.querySelector('[data-tagin]'); if (!b || !inp) return; inp.value = b.dataset.sug; saveTag(inp); });
content.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.tagin) { sugAt = -1; showSug(e.target); } });
content.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.tagin) showSug(e.target); });
content.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.tagin) hideSug(); });
content.addEventListener('focusout', e => {
  const id = e.target.dataset && +e.target.dataset.gidea; if (!id || e.target.value.trim()) return;
  setTimeout(() => { const a = document.activeElement; if (S.giftWrite === id && !(a && a.dataset && +a.dataset.gidea === id)) { S.giftWrite = null; renderBody(); } }, 120);
});
content.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.dataset && e.target.dataset.gidea) { S.giftWrite = null; renderBody(); } });
document.addEventListener('pointerdown', e => { if (!sug.hidden && !sug.contains(e.target) && !(e.target.dataset && e.target.dataset.tagin)) hideSug(); }, true);
content.addEventListener('keydown', e => {
  const t = e.target; if (!t.dataset || !t.dataset.tagin || sug.hidden) return;
  const n = sug.children.length;
  if (e.key === 'ArrowDown') { e.preventDefault(); sugAt = sugAt + 1 >= n ? 0 : sugAt + 1; showSug(t); return; }
  if (e.key === 'ArrowUp') { e.preventDefault(); sugAt = sugAt - 1 < 0 ? n - 1 : sugAt - 1; showSug(t); return; }
  if (e.key === 'Enter' && sugAt >= 0) { e.preventDefault(); e.stopImmediatePropagation(); t.value = sug.children[sugAt].dataset.sug; saveTag(t); }
}, true);

// a tag typed on a card: Enter or leaving the field saves it, Escape drops it
async function saveTag(t) {
  hideSug();
  const i = sitem(+t.dataset.tagin), v = t.value.trim().toLowerCase(); S.tagEdit = null;
  if (i && v && !i.tags.includes(v)) { await spatch(i.id, { tags: [...i.tags, v] }); await loadState(); renderSide(); }
  renderBody();
}
content.addEventListener('focusout', e => { if (onBoard() && e.target.dataset && e.target.dataset.tagin && S.tagEdit != null) saveTag(e.target); });
content.addEventListener('keydown', e => { if (onBoard() && e.key === 'Escape' && e.target.dataset && e.target.dataset.tagin) { hideSug(); S.tagEdit = null; renderBody(); } });

/* ---------- the month column is as wide as you drag it (kept per browser) ---------- */
let grip = null;
const setCol = w => { S.shopCol = Math.round(Math.max(220, Math.min(560, w))); const l = content.querySelector('.shlay'); if (l) l.style.setProperty('--shw', S.shopCol + 'px'); };
const doneCol = () => { LS.set('shopCol', S.shopCol); renderBody(); };
content.addEventListener('pointerdown', e => {
  const g = onBoard() && e.target.closest('.shgrip'); if (!g) return;
  e.preventDefault(); grip = { x: e.clientX, w: S.shopCol }; g.setPointerCapture(e.pointerId); g.classList.add('on');
});
content.addEventListener('pointermove', e => { if (grip) setCol(grip.w + e.clientX - grip.x); });
content.addEventListener('pointerup', e => { if (!grip) return; grip = null; const g = content.querySelector('.shgrip'); if (g) g.classList.remove('on'); doneCol(); });
content.addEventListener('keydown', e => { if (onBoard() && e.target.matches('.shgrip') && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); setCol(S.shopCol + (e.key === 'ArrowRight' ? 20 : -20)); doneCol(); content.querySelector('.shgrip').focus(); } });

document.getElementById('content').addEventListener('wheel', e => {
  if (!onBoard() || !(e.ctrlKey || e.metaKey) || !e.target.closest('.shboard')) return;
  e.preventDefault(); clearTimeout(S.shopWheelT);
  S.shopWheel = (S.shopWheel || 0) + e.deltaY;
  S.shopWheelT = setTimeout(() => { const steps = Math.round(-S.shopWheel / 40); S.shopWheel = 0; if (steps) setZoom(Math.round(zoom() * Math.pow(1.1, steps) * 100) / 100); }, 60);
}, { passive: false });

/* ---------- dragging (mouse and touch): a card or a bucket row follows the pointer;
   let go over a bucket to plan it for that month, over the board to put it there ---------- */
let drag = null;
content.addEventListener('pointerdown', e => {
  if (!onBoard() || e.button !== 0 || e.target.closest('input,button,label,select,a')) return;
  const el = e.target.closest('[data-shc],[data-shr]'); if (!el) return;
  const r = el.getBoundingClientRect();
  drag = { el, onName: !!e.target.closest('.shc > b, .shln'), id: +(el.dataset.shc || el.dataset.shr), sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, moved: false };
  el.setPointerCapture(e.pointerId);
});
// while something is picked up the mouse must not select text (preventDefault also keeps focus, so leave the field by hand)
content.addEventListener('mousedown', e => { if (!drag) return; e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
content.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    drag.moved = true; S.shopDrag = true;
    const i = sitem(drag.id);
    drag.ghost = document.createElement('div'); drag.ghost.className = 'shghost';
    drag.ghost.innerHTML = card(i, { x: 0, y: 0 }); drag.ghost.style.setProperty('--gz', 1); document.body.appendChild(drag.ghost);
    drag.el.classList.add('dragging');
    if (drag.el.dataset.shr) { drag.dx = CW / 2; drag.dy = 40; }
  }
  drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px,${e.clientY - drag.dy}px)`;
  const z = document.elementFromPoint(e.clientX, e.clientY), zone = z && z.closest('[data-drop]');
  if (zone !== drag.zone) { clearDrop(); if (zone) zone.classList.add('dropon'); drag.zone = zone; }
});
const endDrag = async e => {
  if (!drag) return; const d = drag; drag = null; S.shopDrag = false;
  if (d.ghost) d.ghost.remove(); clearDrop(); d.el.classList.remove('dragging');
  if (!d.moved) {
    const i = sitem(d.id); if (e.type !== 'pointerup' || !i) return;
    // a card: a click on its name renames it; the shop's page opens only from the link button
    if (d.el.dataset.shc) { if (d.onName) { S.shopRename = i.id; renderBody(); const f = content.querySelector(`[data-rename="${i.id}"]`); if (f) { f.focus(); f.select(); } } return; }
    if (i.url) window.openOut(i.url); return; // a row in a month still opens the shop's page
  }
  const i = sitem(d.id); if (!i || !d.zone || e.type !== 'pointerup') { renderBody(); return; }
  const [kind, key] = d.zone.dataset.drop.split(':');
  if (kind === 'month') { await spatch(i.id, { month: key }); S.shopLanded = d.zone.dataset.drop; renderBody(); S.shopLanded = null; if (costOf(i) == null) focusCost(i.id); return; }
  if (kind === 'gift') { await spatch(i.id, { gift_for: +key }); S.shopLanded = d.zone.dataset.drop; renderBody(); S.shopLanded = null; return; }
  if (shopView() === 'list' || !d.zone.querySelector('.shz')) { if (i.month || i.gift_for) await spatch(i.id, { ...(i.source === 'gift' ? { gift_for: null } : { month: null }), bought: false }); renderBody(); return; }
  const br = (d.zone.querySelector('.shz') || d.zone).getBoundingClientRect();
  const z = zoom(), x = Math.round(Math.max(0, (e.clientX - d.dx - br.left) / z)), y = Math.round(Math.max(TOP, (e.clientY - d.dy - br.top) / z));
  const at = nearFree(i.id, x, y);
  await spatch(i.id, { ...(i.source === 'gift' ? { gift_for: null } : { month: null }), bought: false, shop_x: at.x, shop_y: at.y }); renderBody();
};
content.addEventListener('pointerup', endDrag);
content.addEventListener('pointercancel', endDrag);

/* ---------- moving the board: drag the empty space with the mouse (like FigJam); cards still drag as before ---------- */
let pan = null;
content.addEventListener('pointerdown', e => {
  if (!onBoard() || e.pointerType !== 'mouse' || (e.button !== 0 && e.button !== 1)) return;
  const v = e.target.closest('.shcards'); if (!v || e.target.closest('[data-shc],input,button,label,select,a')) return;
  e.preventDefault(); pan = { v, x: e.clientX, y: e.clientY, l: v.scrollLeft, t: v.scrollTop }; v.classList.add('panning'); v.setPointerCapture(e.pointerId);
});
content.addEventListener('pointermove', e => { if (pan) { pan.v.scrollLeft = pan.l - (e.clientX - pan.x); pan.v.scrollTop = pan.t - (e.clientY - pan.y); } });
const endPan = () => { if (pan) { pan.v.classList.remove('panning'); pan = null; } };
content.addEventListener('pointerup', endPan); content.addEventListener('pointercancel', endPan);

/* ---------- renaming a card: a click on its name turns it into a field; Enter or clicking away saves, Esc cancels ---------- */
async function saveRename(f) {
  if (S.shopRename == null) return; S.shopRename = null;
  const i = sitem(+f.dataset.rename), v = f.value.trim();
  if (i && v && v !== i.title) await spatch(i.id, { title: v.slice(0, 300) });
  renderBody();
}
content.addEventListener('keydown', e => {
  if (!onBoard() || !e.target.dataset || !e.target.dataset.rename) return;
  if (e.key === 'Enter') { e.preventDefault(); saveRename(e.target); }
  if (e.key === 'Escape') { e.preventDefault(); S.shopRename = null; renderBody(); }
});
content.addEventListener('focusout', e => { if (onBoard() && e.target.dataset && e.target.dataset.rename) saveRename(e.target); });

// shared with React
Object.assign(__late, { onBoard, boardTake, isShop, isGift, goShop, sitem, shopMonth, shopFold, costOf, fxPrice, num, eur, monthName, monthKey, addMonths, budgetFor, ownBudget, suggested, boardItems, monthItems, giftItems, giftMonths, giftOrder, placeAll, heightOf, small, noPic, zoom, shopTags, src, CW, GAP, fitPrice, browserFill, unscaledW, boardWidth, shopView, picked, shopOf, listSort, sortRows });

export { shopMonth, shopFold, CH, CHC, CW, GAP, SORTS, TOP, ZOOMS, addMonths, afterShop, boardItems, boardTake, boardUpload, boardWidth, browserFill, bucket, bucketRow, budgetFor, byBought, card, cardTags, clearDrop, content, costOf, doneCol, drag, endDrag, endPan, eur, filled, fitPrice, focusCost, fxPrice, giftBlock, giftItems, giftMonths, giftOrder, goGift, goShop, grip, heightOf, hideSug, imgFiles, isGift, isShop, leftColumn, listHTML, listRow, listSort, measure, monthItems, monthKey, monthName, nearFree, noPic, num, onBoard, ownBudget, pan, parsePrice, picked, placeAll, saveBudget, saveRename, saveTag, setCol, setZoom, shopAdd, shopHTML, shopOf, shopTags, shopView, showSug, sitem, small, sortRows, spatch, src, sug, sugAt, suggested, thumbOf, unscaledW, usualShop, zoom }
