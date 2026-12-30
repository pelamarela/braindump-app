// braindump: HTTP server. No packages. Routes are described in CONTRACT.md.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Load .env (never printed).
try {
  const raw = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  }
} catch { /* no .env: fine */ }

const store = require('./lib/db');
const capture = require('./lib/capture');
const brand = require('./lib/brand');
const pregled = require('./lib/pregled');
const month = require('./lib/month');
const work = require('./lib/work');
const { db, FILES_DIR } = store;
// The screens are the React build (web/dist, made by `npm --prefix web run build`). The old screens are retired (archive/old-screens).
const WEB_DIST = path.join(__dirname, 'web', 'dist');
const PUBLIC_DIR = WEB_DIST;
const PORT = Number(process.env.PORT) || 4173;

// Claude parts load late and never break the server.
const lazy = name => { try { return require('./lib/' + name); } catch { return null; } };
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.heic': 'image/heic', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf', '.map': 'application/json'
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => {
      n += c.length;
      if (n > limit) { reject(new HttpError(413, 'Too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req, 20 * 1024 * 1024);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

// ---------- helpers ----------

// The lines of a note, each with its done mark: rich notes by block and list item, plain notes by line.
function noteLines(body) {
  body = String(body || '');
  const ent = t => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  let raw;
  if (body.startsWith('<!--rte-->')) {
    raw = ent(body.slice(10).replace(/<li\b[^>]*data-done[^>]*>/gi, '\n\u0001').replace(/<li\b[^>]*>/gi, '\n')
      .replace(/<\/(li|div|p|h[1-6]|ul|ol)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).split('\n');
  } else raw = body.split('\n');
  return raw.map(l => {
    let done = l.startsWith('\u0001'); l = l.replace(/^\u0001/, '');
    if (/^\s*(\[[xX]\]|☑)/.test(l)) done = true;
    return { title: l.replace(/^\s*(\[[ xX]?\]|[☐☑]|[-*•–]|\d+[.)])\s*/, '').trim(), done };
  }).filter(l => l.title);
}

const URL_ONLY = /^(https?:\/\/\S+)$/i;
const EDITABLE = ['kind', 'title', 'body', 'url', 'brand', 'price', 'area_id', 'horizon_id', 'summary', 'keywords', 'image_desc', 'done', 'is_new', 'in_import', 'pinned', 'tags', 'created_at', 'due', 'areas', 'list_id', 'hide_tasks', 'off_home', 'month', 'cost', 'bought', 'shop_x', 'shop_y', 'shop_small', 'gift_for', 'gift_person'];
// a picture that is already in braindump (dragged out of a note, for example): its file, or null
function ownPicture(link) {
  let u; try { u = new URL(link); } catch { return null; }
  if (!/^([a-z0-9-]+\.)?localhost$|^127\.0\.0\.1$/i.test(u.hostname) || Number(u.port || 80) !== Number(PORT)) return null;
  const n = /^\/files\/([\w-]+\.(?:png|jpe?g|webp|gif|avif|heic|svg))$/i.exec(u.pathname), full = n && path.join(FILES_DIR, n[1]);
  return full && fs.existsSync(full) ? full : null;
}
const KINDS = ['bookmark', 'note', 'image', 'board', 'todo', 'list', 'artifact'];
// a shared Claude artifact; the same pattern is in web/src/art/Art.jsx
const ARTIFACT = /^https:\/\/claude\.(ai|site)\/(public\/|code\/)?artifacts?\/[\w-]+/;

const idOrNull = v => (v === null || v === undefined || v === '' ? null : Number.isInteger(Number(v)) ? Number(v) : null);
const areaExists = id => id != null && !!db.prepare('SELECT 1 FROM areas WHERE id = ?').get(id);
// a brand guidebook holds files and Pregled holds money, never items
const itemArea = id => areaExists(id) && !brand.isBrand(id) && !pregled.isPregled(id);
const horizonExists = id => id != null && !!db.prepare('SELECT 1 FROM horizons WHERE id = ?').get(id);
const areaList = t => [...new Set((Array.isArray(t) ? t : []).map(idOrNull).filter(itemArea))];
const listExists = id => id != null && !!db.prepare("SELECT 1 FROM items WHERE id = ? AND kind = 'list'").get(id);
const nameList = t => (Array.isArray(t) ? t : []).map(x => String(x).trim()).filter(Boolean);
const taxonomy = () => store.taxonomy();
const filingTaxonomy = () => { const t = taxonomy(); return { ...t, areas: t.areas.filter(a => !a.kind) }; };

// Plain typed lists ("- a", "1. a", "[] a") become real lists in the note.
const escHtml = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function richBody(text) {
  const lines = String(text || '').split('\n');
  const kind = l => /^\s*(\[[ xX]?\])\s+/.test(l) ? 'cl' : /^\s*[-*•–]\s+/.test(l) ? 'ul' : /^\s*\d+[.)]\s+/.test(l) ? 'ol' : null;
  if (!lines.some(kind)) return text;
  let html = '', cur = null;
  const close = () => { if (cur) { html += cur === 'ol' ? '</ol>' : '</ul>'; cur = null; } };
  for (const l of lines) {
    const k = kind(l);
    if (!k) { close(); html += `<div>${l.trim() ? escHtml(l) : '<br>'}</div>`; continue; }
    if (cur !== k) { close(); html += k === 'ol' ? '<ol>' : k === 'cl' ? '<ul class="cl">' : '<ul>'; cur = k; }
    const done = k === 'cl' && /^\s*\[[xX]\]/.test(l);
    html += `<li${done ? ' data-done="1"' : ''}>${escHtml(l.replace(/^\s*(\[[ xX]?\]|[-*•–]|\d+[.)])\s+/, ''))}</li>`;
  }
  close();
  return '<!--rte-->' + html;
}

// an amount of money as a plain number (null when empty or not a number)
const money = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };

function splitNote(text) {
  const t = String(text || '').replace(/\r\n/g, '\n').trim();
  const i = t.indexOf('\n');
  if (i === -1) return { title: t.slice(0, 300), body: '' };
  return { title: t.slice(0, i).trim().slice(0, 300), body: t.slice(i + 1).trim() };
}

// Ask Claude to file an item, then apply the answer. Runs in the background and never throws.
let filingQueue = Promise.resolve();
function fileInBackground(id, extra = {}) {
  filingQueue = filingQueue.then(async () => {
    try {
      const ai = lazy('ai');
      if (!ai || typeof ai.fileItem !== 'function') return;
      if (ai.hasKey && !ai.hasKey()) return;
      const item = store.getItem(id);
      if (!item) return;
      // Shopping and Gifts items stay off the library: they only get one tag, picked from the tags on their own board
      const apart = store.APART.has(item.source);
      if (apart && item.tags.some(t => !/^shop(ping)?$/i.test(t))) return;
      const boardTags = apart ? db.prepare("SELECT DISTINCT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.id JOIN items i ON i.id = it.item_id WHERE i.source = ? AND i.id <> ?").all(item.source, id).map(r => r.name).filter(t => !/^shop(ping)?$/i.test(t)) : null;
      let img = {};
      if (item.image && !extra.skipImage) {
        const f = capture.describeFile(item.image.replace('/files/', ''));
        if (f) img = { imageBase64: f.base64, mediaType: f.media_type };
      }
      const r = await ai.fileItem(item, { taxonomy: apart ? { ...filingTaxonomy(), tags: boardTags } : filingTaxonomy(), ...img });
      if (!r || typeof r !== 'object' || r.ok !== true) return;
      const cur = store.getItem(id);
      if (!cur) return; // deleted meanwhile
      if (apart) {
        if (cur.tags.some(t => !/^shop(ping)?$/i.test(t))) return; // tagged by hand meanwhile
        const got = nameList(r.tags), lower = new Set(boardTags.map(t => t.toLowerCase()));
        const one = got.find(t => lower.has(t.toLowerCase())) || got[0];
        if (one) store.updateItem(id, { tags: [...cur.tags, boardTags.find(t => t.toLowerCase() === one.toLowerCase()) || one] });
        return;
      }
      const patch = {};
      const unsorted = store.unsortedId();
      // Do not override an Area the user chose or changed meanwhile.
      if (r.area_id != null && itemArea(Number(r.area_id)) && (cur.area_id == null || cur.area_id === unsorted) && !extra.keepArea) patch.area_id = Number(r.area_id);
      if (r.horizon_id != null && horizonExists(Number(r.horizon_id)) && cur.horizon_id == null && !extra.keepHorizon) patch.horizon_id = Number(r.horizon_id);
      const tags = nameList(r.tags);
      if (tags.length) patch.tags = [...new Set([...cur.tags, ...tags])];
      if (typeof r.summary === 'string' && r.summary.trim()) patch.summary = r.summary.trim();
      if (typeof r.keywords === 'string' && r.keywords.trim()) patch.keywords = r.keywords.trim();
      if (Array.isArray(r.keywords) && r.keywords.length) patch.keywords = r.keywords.join(', ');
      if (typeof r.image_desc === 'string' && r.image_desc.trim()) patch.image_desc = r.image_desc.trim();
      if (Object.keys(patch).length) store.updateItem(id, patch); // is_new untouched
    } catch (e) { console.error('Filing failed:', e && e.message); }
  });
  return filingQueue;
}

// Create a bookmark: item first, then page details (we wait a few seconds, no more).
async function createBookmark(url, f) {
  const item = store.createItem({
    kind: 'bookmark', title: url, url, area_id: f.area_id, horizon_id: f.horizon_id, tags: f.tags, source: f.source || 'typed'
  });
  const id = item.id;
  if (f.gift_person) store.updateItem(id, { gift_person: f.gift_person }); // before the page fetch, so it never waits in Unassigned
  const job = (async () => {
    try {
      const meta = await capture.fetchLinkMeta(url);
      if (!store.getItem(id)) return;
      let image_file = null;
      if (meta.image_url) image_file = await capture.saveRemoteImage(meta.image_url);
      if (!store.getItem(id)) { if (image_file) fs.rm(path.join(FILES_DIR, image_file), () => {}); return; }
      const patch = {};
      if (meta.title) patch.title = meta.title;
      if (meta.brand) patch.brand = meta.brand;
      if (meta.price) patch.price = meta.price;
      if (image_file) patch.image_file = image_file;
      if (meta.description && !store.getItem(id).body) patch.body = meta.description;
      if (Object.keys(patch).length) store.updateItem(id, patch);
    } catch (e) { console.error('Capture failed:', e && e.message); }
    await fileInBackground(id, { keepArea: f.area_id != null, keepHorizon: f.horizon_id != null });
  })();
  await Promise.race([job, new Promise(r => setTimeout(r, 4000))]);
  return store.getItem(id);
}

function searchSmart(q) {
  return (async () => {
    const ai = lazy('ai');
    let terms = [];
    try {
      if (ai && typeof ai.expandQuery === 'function') {
        const r = await ai.expandQuery(q);
        terms = nameList(r && r.terms);
      }
    } catch { terms = []; }
    return terms;
  })();
}
function mergeSearch(q, terms) {
  const seen = new Set(); const out = [];
  const add = ids => ids.forEach(id => { if (!seen.has(id)) { seen.add(id); out.push(id); } });
  add(store.fuzzySearch(q));
  for (const t of terms) add(store.fuzzySearch(t));
  return out;
}
const candidateOf = (i, withBody) => ({ id: i.id, title: i.title, brand: i.brand, summary: i.summary, keywords: i.keywords, ...(withBody ? { body: store.plainBody(i.body).slice(0, 400) } : {}) });

// ---------- routes ----------

async function handleApi(req, res, url) {
  const p = url.pathname; const m = req.method;
  let g;

  if (await brand.handle(req, res, url, { send, readBody, readJson, HttpError })) return;
  if (await month.handle(req, res, url, { send, readBody, readJson, HttpError })) return;
  if (await work.handle(req, res, url, { send })) return;
  if (await pregled.handle(req, res, url, { send, readJson, HttpError })) return;

  if (p === '/api/state' && m === 'GET') {
    const all = store.allItems();
    return send(res, 200, { ...taxonomy(), items: all.filter(i => !store.APART.has(i.source)), shop: all.filter(i => store.APART.has(i.source)), giftBlocks: store.giftBlocks(), giftPeople: store.giftPeople(), budgets: store.budgets(), spending: store.spending(), listPrefs: store.listPrefs(), remPrefs: store.remPrefs(), has_key: hasKey() });
  }

  // ----- settings of a task list that is not an item (Apple Reminders lists, tasks without a list) -----
  if (p === '/api/list-prefs' && m === 'PATCH') {
    const b = await readJson(req), f = {};
    if (typeof b.id !== 'string' || !b.id || b.id.length > 200) throw new HttpError(400, 'Unknown list');
    for (const k of ['off_home', 'hide_tasks']) if (k in b) f[k] = !!b[k];
    if (Array.isArray(b.areas)) f.areas = [...new Set(b.areas.map(Number))].filter(areaExists);
    return send(res, 200, { listPrefs: store.setListPrefs(b.id, f) });
  }

  // ----- what braindump adds to one Apple reminder: a braindump list and Areas -----
  if (p === '/api/rem-prefs' && m === 'PATCH') {
    const b = await readJson(req), f = {};
    if (typeof b.id !== 'string' || !b.id || b.id.length > 200) throw new HttpError(400, 'Unknown reminder');
    if ('list_id' in b) {
      const l = b.list_id == null ? null : Number(b.list_id);
      if (l && (store.getItem(l) || {}).kind !== 'list') throw new HttpError(400, 'Unknown list');
      f.list_id = l;
    }
    if ('areas' in b) f.areas = Array.isArray(b.areas) ? [...new Set(b.areas.map(Number))].filter(areaExists) : null;
    if (b.extra && typeof b.extra === 'object' && !Array.isArray(b.extra)) {
      const x = b.extra, o = f.extra = {};
      const tags = [...new Set(nameList(x.tags))]; if (tags.length) o.tags = tags;
      if (x.pinned) o.pinned = true;
      if (x.horizon_id != null && horizonExists(Number(x.horizon_id))) o.horizon_id = Number(x.horizon_id);
      for (const k of ['created_at', 'made']) if (Number.isFinite(x[k])) o[k] = x[k];
      if (typeof x.body === 'string' && x.body) { o.body = x.body; o.plain = String(x.plain || ''); }
      if (Array.isArray(x.subs) && x.subs.length) o.subs = x.subs.filter(s => s && Number.isInteger(s.id)).map(s => ({ id: s.id, title: String(s.title || ''), body: String(s.body || ''), done: !!s.done }));
    }
    return send(res, 200, { remPrefs: store.setRemPrefs(b.id, f), tags: taxonomy().tags });
  }

  // ----- Outside links: always the Mac's default browser -----
  if (p === '/api/open' && m === 'POST') {
    const origin = req.headers.origin;
    if (origin && !/^http:\/\/([a-z0-9.-]+\.)?(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return send(res, 403, { error: 'Not allowed' });
    const b = await readJson(req);
    let link; try { link = new URL(String(b.url || '')); } catch { return send(res, 400, { error: 'Bad link' }); }
    if (!/^https?:$/.test(link.protocol)) return send(res, 400, { error: 'Bad link' });
    require('node:child_process').execFile('/usr/bin/open', [link.href], err => { if (err) console.error('Could not open link:', err.message); });
    return send(res, 200, { ok: true });
  }

  // ----- Gifts: the people you give to, and their occasions (gift_blocks) -----
  const giftMonth = v => /^\d{4}-\d{2}$/.test(String(v || '')) ? String(v) : null;
  const giftName = v => typeof v === 'string' ? v.trim().slice(0, 120) : '';
  const personOk = v => { const n = idOrNull(v); return n != null && store.giftPeople().some(x => x.id === n) ? n : null; };
  if (p === '/api/giftpeople' && m === 'POST') {
    const b = await readJson(req);
    return send(res, 200, { giftPeople: store.addGiftPerson(giftName(b.name) || 'New person') });
  }
  if ((g = /^\/api\/giftpeople\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (m === 'PATCH') { const b = await readJson(req); return send(res, 200, { giftPeople: store.updateGiftPerson(id, 'name' in b && giftName(b.name) ? { name: giftName(b.name) } : {}) }); }
    if (m === 'DELETE') { store.deleteGiftPerson(id); return send(res, 200, { giftPeople: store.giftPeople(), giftBlocks: store.giftBlocks(), shop: store.allItems().filter(i => store.APART.has(i.source)) }); }
  }
  if (p === '/api/giftblocks' && m === 'POST') {
    const b = await readJson(req);
    return send(res, 200, { giftBlocks: store.addGiftBlock(giftName(b.name), giftMonth(b.month), personOk(b.person_id)) });
  }
  if ((g = /^\/api\/giftblocks\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (m === 'PATCH') {
      const b = await readJson(req), f = {};
      if ('name' in b) f.name = giftName(b.name);
      if ('month' in b) f.month = giftMonth(b.month);
      if ('done' in b) f.done = !!b.done;
      return send(res, 200, { giftBlocks: store.updateGiftBlock(id, f) });
    }
    if (m === 'DELETE') return send(res, 200, { giftBlocks: store.deleteGiftBlock(id) });
  }

  // ----- Shopping: spending per month from Pregled (sent by the weekly sync) -----
  if (p === '/api/spending' && m === 'PUT') {
    if (pregled.inUse()) return send(res, 200, { spending: store.spending() }); // Pregled lives here now and keeps this itself; an old copy must not replace it
    const b = await readJson(req), num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const rows = (Array.isArray(b.months) ? b.months : []).filter(r => r && /^\d{4}-\d{2}$/.test(String(r.month)) && num(r.spend) != null && num(r.nakupi) != null)
      .map(r => ({ month: String(r.month), spend: num(r.spend), shopping: num(r.nakupi), income: num(r.inc), banks: (Array.isArray(r.banks) ? r.banks : []).map(String).join(',') }));
    if (!rows.length) throw new HttpError(400, 'No months');
    return send(res, 200, { spending: store.setSpending(rows) });
  }

  // ----- Shopping: the money for one month -----
  if ((g = /^\/api\/budgets\/(\d{4}-\d{2}|usual)$/.exec(p)) && m === 'PUT') {
    const b = await readJson(req);
    return send(res, 200, { budgets: store.setBudget(g[1], money(b.amount)) });
  }

  if (p === '/api/items' && m === 'POST') {
    const b = await readJson(req);
    let kind = KINDS.includes(b.kind) ? b.kind : null;
    const text = typeof b.text === 'string' ? b.text.trim() : '';
    let link = typeof b.url === 'string' && URL_ONLY.test(b.url.trim()) ? b.url.trim() : null;
    if (!link && typeof b.url === 'string' && b.url.trim()) link = /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(b.url.trim()) ? 'https://' + b.url.trim() : null;
    if (!link && !kind && URL_ONLY.test(text)) link = text;
    const shop = store.APART.has(b.source) ? b.source : null; // added on the Shopping or Gifts board: lives there only
    const areas = shop ? [] : areaList(b.areas);
    const area_id = shop ? null : areas.length ? areas[0] : itemArea(idOrNull(b.area_id)) ? idOrNull(b.area_id) : null;
    const list_id = listExists(idOrNull(b.list_id)) ? idOrNull(b.list_id) : null;
    const ownTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 300) : '';
    const horizon_id = horizonExists(idOrNull(b.horizon_id)) ? idOrNull(b.horizon_id) : null;
    const tags = nameList(b.tags);
    // braindump's own picture becomes a picture, never a link to itself (links open in the browser)
    const own = !shop && link && (!kind || kind === 'bookmark' || kind === 'image') && ownPicture(link);
    if (own) {
      const item = store.createItem({ kind: 'image', title: ownTitle || 'Image', image_file: capture.saveBuffer(fs.readFileSync(own), path.basename(own), ''), area_id, horizon_id, tags, source: 'upload' });
      fileInBackground(item.id, { keepArea: area_id != null, keepHorizon: horizon_id != null });
      return send(res, 200, item);
    }
    if (!shop && link && (!kind || kind === 'bookmark' || kind === 'image') && capture.isPinLink(link)) {
      const pin = await capture.imageFromPin(link);
      if (pin) {
        const file = capture.saveBuffer(pin.buf, 'pin.jpg', '');
        const item = store.createItem({ kind: 'image', title: pin.title.slice(0, 200) || 'Pinterest pin', url: link, image_file: file, area_id, horizon_id, tags, source: 'pinterest' });
        fileInBackground(item.id, { keepArea: area_id != null, keepHorizon: horizon_id != null });
        return send(res, 200, item);
      }
    }
    // an artifact gets its name and picture when it is first opened in the Mac app (/api/items/:id/picture)
    if (!shop && link && ARTIFACT.test(link) && (!kind || kind === 'bookmark' || kind === 'artifact')) {
      return send(res, 200, store.createItem({ kind: 'artifact', title: ownTitle || 'Artifact', url: link, area_id, areas, horizon_id, tags }));
    }
    if (kind === 'artifact') throw new HttpError(400, 'Not an artifact link');
    const gift_person = shop === 'gift' ? personOk(b.gift_person) : null;
    if (link && (!kind || kind === 'bookmark')) {
      return send(res, 200, await createBookmark(link, { area_id, horizon_id, tags, source: shop || undefined, gift_person }));
    }
    if (!text && !ownTitle) throw new HttpError(400, 'Nothing to save');
    if (!kind) kind = 'note';
    // a title typed in its own row keeps the whole text as the body
    const { title, body: rawBody } = ownTitle ? { title: ownTitle, body: text } : splitNote(text);
    const body = kind === 'note' ? richBody(rawBody) : rawBody;
    const item = store.createItem({ kind, title, body, area_id, areas, list_id: kind === 'todo' ? list_id : null, horizon_id, tags, url: kind === 'bookmark' ? link : null, source: shop || undefined });
    if (gift_person) store.updateItem(item.id, { gift_person });
    fileInBackground(item.id, { keepArea: area_id != null, keepHorizon: horizon_id != null });
    return send(res, 200, gift_person ? store.getItem(item.id) : item);
  }

  if (p === '/api/upload' && m === 'POST') {
    const buf = await readBody(req);
    if (!buf.length) throw new HttpError(400, 'Empty file');
    let hint = 'image';
    try { hint = decodeURIComponent(String(req.headers['x-filename'] || 'image')); } catch { hint = String(req.headers['x-filename'] || 'image'); }
    hint = path.basename(hint);
    const file = capture.saveBuffer(buf, hint, req.headers['content-type']);
    const title = hint.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 200) || 'Image';
    const apart = store.APART.has(String(req.headers['x-source'] || '')) ? String(req.headers['x-source']) : null; // a picture dropped on Shopping or Gifts
    const item = store.createItem({ kind: 'image', title, image_file: file, source: apart || 'upload' });
    const forWho = apart === 'gift' ? personOk(req.headers['x-gift-person']) : null;
    if (forWho) store.updateItem(item.id, { gift_person: forWho });
    fileInBackground(item.id);
    return send(res, 200, forWho ? store.getItem(item.id) : item);
  }

  if (p === '/api/pin' && m === 'POST') {
    const b = await readJson(req);
    const link = typeof b.url === 'string' ? b.url.trim() : '';
    if (!capture.isPinLink(link)) return send(res, 200, { error: 'That is not a Pinterest link.' });
    const pin = await capture.imageFromPin(link);
    if (!pin) return send(res, 200, { error: 'Pinterest did not give the image. Save the image and add it by hand.' });
    return send(res, 200, { file: '/files/' + capture.saveBuffer(pin.buf, 'pin.jpg', ''), title: pin.title });
  }

  if (p === '/api/attach' && m === 'POST') {
    const buf = await readBody(req);
    if (!buf.length) throw new HttpError(400, 'Empty file');
    let hint = 'file';
    try { hint = decodeURIComponent(String(req.headers['x-filename'] || 'file')); } catch { /* keep */ }
    hint = path.basename(hint);
    const r = capture.saveAttachment(buf, hint, req.headers['content-type']);
    return send(res, 200, { file: '/files/' + r.file, name: hint, image: r.image });
  }

  // ----- subtasks (a to-do's own steps, each with a title, a done mark and a note) -----
  if (p === '/api/subtasks' && m === 'POST') {
    const b = await readJson(req);
    const parent = idOrNull(b.parent_id), title = typeof b.title === 'string' ? b.title.trim().slice(0, 300) : '';
    const it = parent && store.getItem(parent);
    if (!it || it.kind !== 'todo') throw new HttpError(400, 'Unknown task');
    if (!title) throw new HttpError(400, 'Nothing to save');
    store.addSub(parent, title);
    return send(res, 200, store.getItem(parent));
  }
  if ((g = /^\/api\/subtasks\/(\d+)$/.exec(p))) {
    const id = Number(g[1]), parent = store.subParent(id);
    if (!parent) throw new HttpError(404, 'Not found');
    if (m === 'PATCH') {
      const b = await readJson(req), f = {};
      for (const k of ['title', 'body', 'done']) if (k in b) f[k] = b[k];
      store.updateSub(id, f);
      return send(res, 200, store.getItem(parent));
    }
    if (m === 'DELETE') { store.deleteSub(id); return send(res, 200, store.getItem(parent)); }
  }

  // a note becomes a task list: its title names the list, each line or bullet becomes a task
  if ((g = /^\/api\/items\/(\d+)\/to-list$/.exec(p)) && m === 'POST') {
    const id = Number(g[1]), note = store.getItem(id);
    if (!note) throw new HttpError(404, 'Not found');
    if (note.kind !== 'note') throw new HttpError(400, 'Only a note can become a task list');
    const b = await readJson(req);
    const lines = noteLines(typeof b.body === 'string' ? b.body : note.body), t0 = Date.now();
    // each task goes to Claude for its own tags, like a task typed into the list; its Areas stay the list's
    lines.forEach((l, k) => fileInBackground(store.createItem({ kind: 'todo', title: l.title.slice(0, 300), done: l.done, is_new: false, list_id: id, areas: note.areas, created_at: t0 - k }).id, { keepArea: true }));
    store.updateItem(id, { kind: 'list', body: '' });
    return send(res, 200, { ok: true });
  }

  // A picture dropped or pasted onto a thing you already have: a file, or the address of one
  if ((g = /^\/api\/items\/(\d+)\/image$/.exec(p)) && m === 'POST') {
    const id = Number(g[1]); if (!store.getItem(id)) throw new HttpError(404, 'Not found');
    const type = String(req.headers['content-type'] || '');
    let file = null;
    if (/^image\//.test(type)) {
      const buf = await readBody(req); if (buf.length) file = capture.saveAttachment(buf, 'picture', type).file;
    } else {
      const b = await readJson(req); if (/^https:\/\//.test(b.image_url || '')) file = await capture.saveRemoteImage(b.image_url);
    }
    if (!file) throw new HttpError(400, 'That is not a picture');
    return send(res, 200, store.updateItem(id, { image_file: file }));
  }

  // Details a browser read from a shop that blocks this server; fills only what the item is still missing
  if ((g = /^\/api\/items\/(\d+)\/fill$/.exec(p)) && m === 'POST') {
    const id = Number(g[1]), cur = store.getItem(id); if (!cur) throw new HttpError(404, 'Not found');
    const b = await readJson(req), str = (v, n) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null, patch = {};
    if (str(b.title, 300) && (!cur.title || cur.title === cur.url || /^https?:\/\//.test(cur.title) || cur.title === capture.titleFromUrl(cur.url || ''))) patch.title = str(b.title, 300);
    if (str(b.price, 40) && !cur.price) patch.price = str(b.price, 40);
    if (str(b.brand, 120) && (!cur.brand || /\./.test(cur.brand))) patch.brand = str(b.brand, 120);
    if (!cur.image && /^https:\/\//.test(b.image_url || '')) { const f = await capture.saveRemoteImage(b.image_url); if (f) patch.image_file = f; }
    return send(res, 200, Object.keys(patch).length ? store.updateItem(id, patch) : cur);
  }

  // the Mac app's picture of an opened artifact replaces the last one; its name only the first time, so a rename stays
  if ((g = /^\/api\/items\/(\d+)\/picture$/.exec(p)) && m === 'POST') {
    const id = Number(g[1]), cur = store.getItem(id);
    if (!cur || cur.kind !== 'artifact') throw new HttpError(404, 'Not found');
    const buf = await readBody(req);
    if (!(buf[0] === 0xff && buf[1] === 0xd8)) throw new HttpError(400, 'Not a picture');
    const f = { image_file: capture.saveBuffer(buf, 'artifact.jpg', 'image/jpeg') };
    let name = ''; try { name = decodeURIComponent(String(req.headers['x-title'] || '')).trim().slice(0, 300); } catch { /* keep the old name */ }
    const first = !cur.image;
    if (cur.title === 'Artifact' && name) f.title = name;
    const next = store.updateItem(id, f);
    if (cur.image) fs.rm(path.join(FILES_DIR, path.basename(cur.image)), () => {});
    if (first) fileInBackground(id, { keepArea: cur.area_id != null, keepHorizon: cur.horizon_id != null, skipImage: true });
    return send(res, 200, next);
  }

  if ((g = /^\/api\/items\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (!store.getItem(id)) throw new HttpError(404, 'Not found');
    if (m === 'PATCH') {
      const b = await readJson(req);
      const f = {};
      for (const k of EDITABLE) if (k in b) f[k] = b[k];
      if ('kind' in f && !KINDS.includes(f.kind)) delete f.kind;
      for (const k of ['area_id', 'horizon_id']) if (k in f) {
        const v = idOrNull(f[k]);
        if (v !== null && !(k === 'area_id' ? itemArea(v) : horizonExists(v))) throw new HttpError(400, 'Unknown ' + k);
        f[k] = v;
      }
      if ('areas' in f) f.areas = areaList(f.areas);
      if ('list_id' in f) { const v = idOrNull(f.list_id); if (v !== null && !listExists(v)) throw new HttpError(400, 'Unknown list'); f.list_id = v; }
      if ('month' in f) f.month = /^\d{4}-\d{2}$/.test(String(f.month || '')) ? String(f.month) : null;
      if ('cost' in f) f.cost = money(f.cost);
      if ('gift_for' in f) { const v = idOrNull(f.gift_for), occ = v != null && store.giftBlocks().find(g => g.id === v); f.gift_for = occ ? v : null; if (occ && occ.person_id != null) f.gift_person = occ.person_id; }
      if ('gift_person' in f && !(f.gift_for && f.gift_person != null)) f.gift_person = personOk(f.gift_person);
      for (const k of ['shop_x', 'shop_y']) if (k in f) f[k] = Number.isFinite(Number(f[k])) && f[k] !== null ? Math.round(Number(f[k])) : null;
      if ('due' in f) f.due = /^\d{4}-\d{2}-\d{2}$/.test(String(f.due || '')) ? String(f.due) : null;
      if ('tags' in f) f.tags = nameList(f.tags);
      for (const k of ['title', 'body', 'summary', 'keywords', 'image_desc']) if (k in f) f[k] = f[k] == null ? '' : String(f[k]);
      return send(res, 200, store.updateItem(id, f));
    }
    if (m === 'DELETE') { store.deleteItem(id); return send(res, 200, { ok: true }); }
  }

  if (p === '/api/links' && (m === 'POST' || m === 'DELETE')) {
    const b = await readJson(req);
    const a = Number(b.a), c = Number(b.b);
    if (!Number.isInteger(a) || !Number.isInteger(c) || a === c) throw new HttpError(400, 'Need two different items');
    if (!store.getItem(a) || !store.getItem(c)) throw new HttpError(404, 'Not found');
    if (m === 'POST') db.prepare('INSERT OR IGNORE INTO links (a_id, b_id) VALUES (?, ?)').run(Math.min(a, c), Math.max(a, c));
    else db.prepare('DELETE FROM links WHERE (a_id = ? AND b_id = ?) OR (a_id = ? AND b_id = ?)').run(a, c, c, a);
    return send(res, 200, { ok: true });
  }

  // ----- areas -----
  if (p === '/api/areas' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.name || '').trim();
    if (!name) throw new HttpError(400, 'Name needed');
    const parent = idOrNull(b.parent_id);
    if (parent !== null && !itemArea(parent)) throw new HttpError(400, 'Unknown parent');
    const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 n FROM areas').get().n;
    const made = Number(db.prepare('INSERT INTO areas (name, parent_id, position) VALUES (?, ?, ?)').run(name, parent, pos).lastInsertRowid);
    if (b.kind === 'brand') db.prepare("UPDATE areas SET kind = 'brand', design = ? WHERE id = ?").run('{"p":"pre:Brand sheet"}', made);
    return send(res, 200, { ...taxonomy(), made });
  }
  if ((g = /^\/api\/areas\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (!areaExists(id)) throw new HttpError(404, 'Not found');
    if (m === 'PATCH') {
      const b = await readJson(req);
      if ('name' in b) {
        const name = String(b.name || '').trim();
        if (!name) throw new HttpError(400, 'Name needed');
        db.prepare('UPDATE areas SET name = ? WHERE id = ?').run(name, id);
      }
      if ('parent_id' in b) {
        const parent = idOrNull(b.parent_id);
        if (parent !== null) {
          if (!itemArea(parent)) throw new HttpError(400, 'Unknown parent');
          // no loops: the new parent may not be this area or sit below it
          for (let cur = parent, n = 0; cur != null && n < 100; n++) {
            if (cur === id) throw new HttpError(400, 'An Area cannot sit inside itself');
            const r = db.prepare('SELECT parent_id FROM areas WHERE id = ?').get(cur);
            cur = r ? r.parent_id : null;
          }
        }
        db.prepare('UPDATE areas SET parent_id = ? WHERE id = ?').run(parent, id);
      }
      if ('off_home' in b) db.prepare('UPDATE areas SET off_home = ? WHERE id = ?').run(b.off_home ? 1 : 0, id);
      if ('off_parent' in b) db.prepare('UPDATE areas SET off_parent = ? WHERE id = ?').run(b.off_parent ? 1 : 0, id);
      if ('pinned' in b) db.prepare('UPDATE areas SET pinned = ? WHERE id = ?').run(b.pinned ? 1 : 0, id);
      if ('design' in b) {
        let v = null;
        if (b.design && typeof b.design === 'object') { try { const j = JSON.stringify(b.design); if (j.length < 3000) v = j; } catch { /* ignore */ } }
        db.prepare('UPDATE areas SET design = ? WHERE id = ?').run(v, id);
      }
      if ('icon' in b) { const ic = String(b.icon || ''); db.prepare('UPDATE areas SET icon = ? WHERE id = ?').run(/^[a-z0-9-]{1,60}$/.test(ic) && fs.existsSync(path.join(__dirname, 'public', 'icons', ic + '.svg')) ? ic : null, id); }
      if ('color' in b) db.prepare('UPDATE areas SET color = ? WHERE id = ?').run(/^#[0-9a-f]{6}$/i.test(String(b.color || '')) ? String(b.color) : null, id);
      if ('position' in b && Number.isFinite(Number(b.position))) db.prepare('UPDATE areas SET position = ? WHERE id = ?').run(Number(b.position), id);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
    if (m === 'DELETE') {
      const b = await readJson(req);
      const row = db.prepare('SELECT parent_id FROM areas WHERE id = ?').get(id);
      let target = idOrNull(b.move_to);
      if (target === id || (target !== null && !itemArea(target))) target = null;
      if (target === null) { target = store.unsortedId(); if (target === id) target = null; }
      db.prepare('UPDATE items SET area_id = ? WHERE area_id = ?').run(target, id);
      db.prepare('UPDATE areas SET parent_id = ? WHERE parent_id = ?').run(row.parent_id, id);
      if (brand.isBrand(id)) brand.removeAll(id);
      db.prepare('DELETE FROM areas WHERE id = ?').run(id);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
  }

  // ----- horizons -----
  if (p === '/api/horizons' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.name || '').trim();
    if (!name) throw new HttpError(400, 'Name needed');
    const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 n FROM horizons').get().n;
    db.prepare('INSERT INTO horizons (name, position) VALUES (?, ?)').run(name, pos);
    return send(res, 200, taxonomy());
  }
  if ((g = /^\/api\/horizons\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (!horizonExists(id)) throw new HttpError(404, 'Not found');
    if (m === 'PATCH') {
      const b = await readJson(req);
      if ('name' in b) {
        const name = String(b.name || '').trim();
        if (!name) throw new HttpError(400, 'Name needed');
        db.prepare('UPDATE horizons SET name = ? WHERE id = ?').run(name, id);
      }
      if ('pinned' in b) db.prepare('UPDATE horizons SET pinned = ? WHERE id = ?').run(b.pinned ? 1 : 0, id);
      if ('position' in b && Number.isFinite(Number(b.position))) db.prepare('UPDATE horizons SET position = ? WHERE id = ?').run(Number(b.position), id);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
    if (m === 'DELETE') {
      const b = await readJson(req);
      let target = idOrNull(b.move_to);
      if (target === id || (target !== null && !horizonExists(target))) target = null;
      db.prepare('UPDATE items SET horizon_id = ? WHERE horizon_id = ?').run(target, id);
      db.prepare('DELETE FROM horizons WHERE id = ?').run(id);
      store.remHorizon(id, target);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
  }

  // ----- tags -----
  if (p === '/api/tags' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.name || '').trim();
    if (!name) throw new HttpError(400, 'Name needed');
    db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name);
    return send(res, 200, taxonomy());
  }
  if ((g = /^\/api\/tags\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    if (!db.prepare('SELECT 1 FROM tags WHERE id = ?').get(id)) throw new HttpError(404, 'Not found');
    if (m === 'PATCH') {
      const b = await readJson(req);
      if (!('name' in b)) {
        if ('pinned' in b) db.prepare('UPDATE tags SET pinned = ? WHERE id = ?').run(b.pinned ? 1 : 0, id);
        if ('position' in b && (b.position === null || Number.isFinite(Number(b.position)))) db.prepare('UPDATE tags SET position = ? WHERE id = ?').run(b.position === null ? null : Number(b.position), id);
        return send(res, 200, taxonomy());
      }
      const name = String(b.name || '').trim();
      if (!name) throw new HttpError(400, 'Name needed');
      const other = db.prepare('SELECT id FROM tags WHERE name = ? AND id <> ?').get(name, id);
      store.remTag(db.prepare('SELECT name FROM tags WHERE id = ?').get(id).name, name);
      if (other) {
        db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) SELECT item_id, ? FROM item_tags WHERE tag_id = ?').run(other.id, id);
        db.prepare('DELETE FROM tags WHERE id = ?').run(id);
      } else db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(name, id);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
    if (m === 'DELETE') {
      store.remTag(db.prepare('SELECT name FROM tags WHERE id = ?').get(id).name, null);
      db.prepare('DELETE FROM tags WHERE id = ?').run(id);
      store.reindexAll();
      return send(res, 200, taxonomy());
    }
  }

  // ----- search, ask, graph -----
  if (p === '/api/search' && m === 'GET') {
    const q = (url.searchParams.get('q') || '').trim();
    const smart = url.searchParams.get('smart') === '1';
    if (!q) return send(res, 200, { ids: [], expanded: [] });
    if (!smart) return send(res, 200, { ids: store.fuzzySearch(q), expanded: [] });
    const terms = await searchSmart(q);
    let ids = mergeSearch(q, terms);
    if (ids.length > 12) {
      try {
        const ai = lazy('ai');
        if (ai && typeof ai.rank === 'function') {
          const cands = ids.slice(0, 40).map(id => candidateOf(store.getItem(id)));
          const r = await ai.rank(q, cands);
          const ranked = (r && r.ok !== false && Array.isArray(r.ids) ? r.ids : []).map(Number).filter(x => ids.includes(x));
          if (ranked.length) ids = [...new Set(ranked)];
        }
      } catch { /* keep merged order */ }
    }
    return send(res, 200, { ids, expanded: terms });
  }

  if (p === '/api/ask' && m === 'POST') {
    const b = await readJson(req);
    const q = String(b.q || '').trim();
    if (!q) throw new HttpError(400, 'Question needed');
    const ai = lazy('ai');
    const terms = await searchSmart(q);
    const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 3);
    let ids = mergeSearch(q, [...terms, ...words]).slice(0, 30);
    const cands = ids.map(id => candidateOf(store.getItem(id), true));
    let out = { answer: '', ids: [] };
    try {
      if (ai && typeof ai.ask === 'function') {
        const r = await ai.ask(q, cands);
        if (r) out = { answer: typeof r.answer === 'string' ? r.answer : '', ids: (Array.isArray(r.ids) ? r.ids : []).map(Number).filter(x => ids.includes(x)) };
      }
    } catch { /* empty answer */ }
    return send(res, 200, out);
  }

  if (p === '/api/graph' && m === 'GET') return send(res, 200, store.graph());

  // ----- boards -----
  if ((g = /^\/api\/boards\/(\d+)$/.exec(p))) {
    const id = Number(g[1]);
    const it = store.getItem(id);
    if (!it || it.kind !== 'board') throw new HttpError(404, 'Not found');
    if (m === 'GET') {
      const r = db.prepare('SELECT data FROM boards WHERE item_id = ?').get(id);
      let elements = [];
      try { elements = JSON.parse(r ? r.data : '[]'); } catch { elements = []; }
      return send(res, 200, { elements });
    }
    if (m === 'PUT') {
      const b = await readJson(req);
      if (!Array.isArray(b.elements)) throw new HttpError(400, 'elements must be a list');
      db.prepare('INSERT INTO boards (item_id, data) VALUES (?, ?) ON CONFLICT(item_id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(b.elements));
      return send(res, 200, { ok: true });
    }
  }
  if ((g = /^\/api\/boards\/(\d+)\/image$/.exec(p)) && m === 'POST') {
    const it = store.getItem(Number(g[1]));
    if (!it || it.kind !== 'board') throw new HttpError(404, 'Not found');
    const buf = await readBody(req);
    if (!buf.length) throw new HttpError(400, 'Empty file');
    let hint = 'image';
    try { hint = decodeURIComponent(String(req.headers['x-filename'] || 'image')); } catch { /* keep */ }
    const file = capture.saveBuffer(buf, path.basename(hint), req.headers['content-type']);
    return send(res, 200, { file: '/files/' + file });
  }

  // ----- imports -----
  if ((p === '/api/import/notes' || p === '/api/import/safari' || p === '/api/import/safari-file') && m === 'POST') {
    const imp = lazy('imports');
    let fn = imp && (p.endsWith('notes') ? imp.importNotes : imp.importSafari);
    if (p.endsWith('safari-file') && imp && imp.importSafariFile) {
      const fileBuf = await readBody(req);
      fn = cb => imp.importSafariFile(fileBuf, cb);
    }
    if (typeof fn !== 'function') return send(res, 200, { imported: 0, skipped: 0, error: 'Import is not available yet.' });
    const createdIds = [];
    const createItem = f => {
      const item = store.createItem({ ...f, is_new: false, in_import: true });
      createdIds.push(item.id);
      return item;
    };
    let result;
    try { result = await fn(createItem); } catch (e) { result = { imported: 0, skipped: 0, error: 'Import failed: ' + (e && e.message ? e.message : 'unknown error') }; }
    // File the imported items afterwards, one by one, in the background.
    for (const id of createdIds) fileInBackground(id, { keepArea: false });
    backfillThumbs();
    return send(res, 200, result || { imported: 0, skipped: 0 });
  }

  throw new HttpError(404, 'Not found');
}

function serveFile(res, root, rel, cache) {
  let decoded;
  try { decoded = decodeURIComponent(rel); } catch { return send(res, 400, { error: 'Bad path' }); }
  if (decoded.includes('\0')) return send(res, 400, { error: 'Bad path' });
  const full = path.resolve(root, '.' + path.sep + decoded);
  if (full !== root && !full.startsWith(root + path.sep)) return send(res, 403, { error: 'Forbidden' });
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size, 'Cache-Control': cache
    });
    fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    if (url.pathname.startsWith('/files/')) return serveFile(res, FILES_DIR, url.pathname.slice(7), 'public, max-age=31536000, immutable');
    return serveFile(res, PUBLIC_DIR, url.pathname === '/' ? 'index.html' : url.pathname.slice(1), 'no-cache');
  } catch (e) {
    if (res.headersSent) return res.destroy();
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error('Request failed:', e && e.message);
    send(res, 500, { error: 'Something went wrong' });
  }
});

// Bookmarks saved without a picture (for example from the Safari import) get one from their page, one try each.
let thumbRunning = false;
async function backfillThumbs() {
  if (thumbRunning) return; thumbRunning = true;
  const triedFile = path.join(store.DATA_DIR, 'thumbs-tried.json');
  let tried = new Set(); try { tried = new Set(JSON.parse(fs.readFileSync(triedFile, 'utf8'))); } catch { /* first run */ }
  try {
    const rows = db.prepare("SELECT id, url FROM items WHERE kind = 'bookmark' AND image_file IS NULL AND url IS NOT NULL ORDER BY id").all().filter(r => !tried.has(r.id));
    let n = 0;
    const worker = async () => {
      while (rows.length) {
        const r = rows.shift(); tried.add(r.id);
        try {
          const meta = await capture.fetchLinkMeta(r.url);
          const f = meta.image_url && await capture.saveRemoteImage(meta.image_url);
          if (f) { if (store.getItem(r.id)) store.updateItem(r.id, { image_file: f }); else fs.rm(path.join(FILES_DIR, f), () => {}); }
        } catch { /* leave it without */ }
        if (++n % 20 === 0) fs.writeFileSync(triedFile, JSON.stringify([...tried]));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  } catch (e) { console.error('Thumbnails failed:', e && e.message); }
  try { fs.writeFileSync(triedFile, JSON.stringify([...tried])); } catch { /* ignore */ }
  thumbRunning = false;
}
setTimeout(backfillThumbs, 4000);

// After a restart, carry on filing imported items that Claude had not reached yet.
setTimeout(() => {
  try {
    db.prepare("SELECT id FROM items WHERE in_import = 1 AND summary = '' ORDER BY id").all().forEach(r => fileInBackground(r.id));
    // tasks in a list that Claude has not tagged yet (made from a note before this was added)
    db.prepare("SELECT id FROM items WHERE kind = 'todo' AND list_id IS NOT NULL AND summary = '' ORDER BY id").all().forEach(r => fileInBackground(r.id, { keepArea: true }));
  } catch (e) { console.error('Resume failed:', e && e.message); }
}, 1500);

server.listen(PORT, '127.0.0.1', () => console.log(`braindump running at http://braindump.localhost:${PORT}`));
