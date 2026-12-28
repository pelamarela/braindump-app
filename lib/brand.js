// Brand guidebooks: an Area of kind 'brand' that holds a brand's logos, colours, fonts, images, components and other
// files, all downloadable. No packages: the zip and the font reading are written out here.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const store = require('./db');
const capture = require('./capture');
const { db, FILES_DIR } = store;

db.exec(`
CREATE TABLE IF NOT EXISTS brand_things (
  id INTEGER PRIMARY KEY,
  area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  section TEXT NOT NULL,               -- logo | icon | signature | colour | style | font | image | component | other
  name TEXT NOT NULL DEFAULT '',
  file TEXT,                           -- file name inside data/files
  code TEXT,                           -- a component's HTML
  hex TEXT,                            -- a colour
  note TEXT NOT NULL DEFAULT '',       -- where it is used
  size INTEGER NOT NULL DEFAULT 0,
  meta TEXT NOT NULL DEFAULT '{}',     -- picture size, font family, text style...
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS brand_things_area ON brand_things(area_id);
`);

const SECTIONS = ['logo', 'icon', 'signature', 'colour', 'style', 'font', 'image', 'component', 'other'];
const FOLDER_OF = { logo: 'Logo', icon: 'Logo/Icons', signature: 'Logo/Signature', font: 'Fonts', image: 'Images', component: 'Components', other: 'Other' };
// what a chapter's download holds
const CHAPTER = { logo: ['logo', 'icon', 'signature'], colours: ['colour'], fonts: ['font'], images: ['image'], components: ['component'], icons: ['icon'], signature: ['signature'], other: ['other'] };
const HEX = /^#[0-9a-f]{6}$/i;

const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const isBrand = id => !!db.prepare("SELECT 1 FROM areas WHERE id = ? AND kind = 'brand'").get(id);
const shape = r => r && ({ id: r.id, section: r.section, name: r.name, file: r.file ? '/files/' + r.file : null, code: r.code, hex: r.hex, note: r.note, size: r.size, meta: parse(r.meta, {}) });
const row = id => db.prepare('SELECT * FROM brand_things WHERE id = ?').get(id);
const rows = area => db.prepare('SELECT * FROM brand_things WHERE area_id = ? ORDER BY id').all(area);
const textOf = area => parse((db.prepare('SELECT brand FROM areas WHERE id = ?').get(area) || {}).brand || '{}', {});
const get = area => ({ things: rows(area).map(shape), text: textOf(area) });

function add(area, f) {
  const r = db.prepare('INSERT INTO brand_things (area_id, section, name, file, code, hex, note, size, meta, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(area, f.section, f.name || '', f.file || null, f.code ?? null, f.hex || null, f.note || '', f.size || 0, JSON.stringify(f.meta || {}), Date.now());
  return shape(row(Number(r.lastInsertRowid)));
}
function dropFile(name) {
  if (name && !db.prepare('SELECT 1 FROM brand_things WHERE file = ?').get(name)) fs.rm(path.join(FILES_DIR, name), () => {});
}
function remove(id) { const r = row(id); if (!r) return; db.prepare('DELETE FROM brand_things WHERE id = ?').run(id); dropFile(r.file); }
// called when the guidebook itself is deleted
function removeAll(area) { rows(area).forEach(r => remove(r.id)); }

// ---------- fonts: family, style and weights from the file itself ----------
function fontInfo(buf) {
  try {
    const tag = buf.toString('latin1', 0, 4), T = {};
    if (tag === 'wOFF') {
      for (let k = 0, n = buf.readUInt16BE(12); k < n; k++) {
        const o = 44 + k * 20, at = buf.readUInt32BE(o + 4), comp = buf.readUInt32BE(o + 8), len = buf.readUInt32BE(o + 12), name = buf.toString('latin1', o, o + 4);
        if (!/^(name|OS\/2|fvar)$/.test(name)) continue;
        const raw = buf.subarray(at, at + comp); T[name] = comp < len ? zlib.inflateSync(raw) : raw;
      }
    } else if (tag === 'OTTO' || tag === 'true' || buf.readUInt32BE(0) === 0x00010000) {
      for (let k = 0, n = buf.readUInt16BE(4); k < n; k++) { const o = 12 + k * 16; T[buf.toString('latin1', o, o + 4)] = buf.subarray(buf.readUInt32BE(o + 8), buf.readUInt32BE(o + 8) + buf.readUInt32BE(o + 12)); }
    } else return null;
    const names = {}, t = T.name;
    if (t) for (let k = 0, n = t.readUInt16BE(2), base = t.readUInt16BE(4); k < n; k++) {
      const o = 6 + k * 12, plat = t.readUInt16BE(o), lang = t.readUInt16BE(o + 4), id = t.readUInt16BE(o + 6), raw = Buffer.from(t.subarray(base + t.readUInt16BE(o + 10), base + t.readUInt16BE(o + 10) + t.readUInt16BE(o + 8)));
      const s = (plat === 1 ? raw.toString('latin1') : raw.swap16().toString('utf16le')).trim();
      if (s && (!names[id] || (plat === 3 && lang === 0x409))) names[id] = s;
    }
    const family = names[16] || names[1], style = names[17] || names[2] || 'Regular';
    if (!family) return null;
    const out = { family, style, weight: T['OS/2'] ? T['OS/2'].readUInt16BE(4) : 400, italic: /italic|oblique/i.test(style) };
    if (T.fvar) for (let k = 0, at = T.fvar.readUInt16BE(4), n = T.fvar.readUInt16BE(8), sz = T.fvar.readUInt16BE(10); k < n; k++) {
      const o = at + k * sz; if (T.fvar.toString('latin1', o, o + 4) === 'wght') out.range = [T.fvar.readInt32BE(o + 4) / 65536, T.fvar.readInt32BE(o + 12) / 65536];
    }
    return out;
  } catch { return null; }
}
// a file that will not say its name: read it from the file name
function fontFromName(name) {
  const base = name.replace(/\.[^.]+$/, ''), italic = /italic|oblique/i.test(base);
  const W = [[/thin/i, 100], [/extra-?light/i, 200], [/light/i, 300], [/medium/i, 500], [/semi-?bold/i, 600], [/extra-?bold/i, 800], [/bold/i, 700], [/black/i, 900]].find(x => x[0].test(base));
  const family = base.replace(/[-_ ]?(variablefont|wght|thin|extra-?light|light|regular|medium|semi-?bold|extra-?bold|bold|black|italic|oblique|\d{3})/gi, '').replace(/[-_]+/g, ' ').trim() || base;
  return { family, style: italic ? 'Italic' : 'Regular', weight: W ? W[1] : 400, italic };
}

// ---------- colours and text styles out of a tokens file, a stylesheet or pasted text ----------
const short = h => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h).toLowerCase();
const hexIn = v => { const m = /^\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\s*;?\s*$/i.exec(String(v ?? '')); return m ? short(m[1]) : null; };
const px = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 && !/em|%/.test(String(v)) ? n : null; };
function readTokens(text) {
  const colours = [], styles = [], seen = new Set();
  const colour = (name, hex, note) => { const k = name.toLowerCase(); if (!name || seen.has(k)) return; seen.add(k); colours.push({ name: clip(name, 60), hex, note: clip(note, 300) }); };
  let j = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
  if (j && typeof j === 'object') {
    const walk = (o, key) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(x => walk(x, key)); return; }
      const val = o.$value ?? o.value ?? o.hex, name = typeof o.name === 'string' ? o.name : key;
      const v = val && typeof val === 'object' ? Object.values(val).map(hexIn).find(Boolean) : hexIn(val);
      if (v) { colour(name, v, o.usage || o.$description || o.description || ''); return; }
      if (o.fontSize && px(o.fontSize)) { styles.push({ name: clip(name, 60), size: px(o.fontSize), line: px(o.lineHeight), weight: Number(o.fontWeight) || 400, spacing: clip(o.letterSpacing, 12), family: '' }); return; }
      for (const [k, x] of Object.entries(o)) { const h = typeof x === 'string' && k !== 'usage' ? hexIn(x) : null; if (h) colour(k, h, ''); else walk(x, k); }
    };
    walk(j, '');
    // styles name their font by role ("title"); the roles are spelled out once
    const fam = j.type && j.type.families; const groups = j.type && Array.isArray(j.type.groups) ? j.type.groups : [];
    for (const g of groups) for (const s of g.styles || []) { const hit = styles.find(x => x.name === s.name); if (hit) hit.family = clip(String((fam && fam[s.family || g.family]) || s.family || g.family || '').split(',')[0].replace(/["']/g, ''), 80); }
  } else {
    const decl = /--([\w-]+)\s*:\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\b/gi; let m, any = false;
    while ((m = decl.exec(text))) { any = true; colour(m[1], short(m[2]), ''); }
    // pasted by hand: "blush #e1afa1", one or many
    if (!any) { const free = /(?:^|[\n,;])?\s*([\p{L}][\p{L}\d _-]*?)?\s*[:=]?\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\b/giu; while ((m = free.exec(text))) colour((m[1] || '').trim() || short(m[2]), short(m[2]), ''); }
  }
  return { colours, styles };
}
function addTokens(area, text) {
  const got = readTokens(text), have = rows(area); let n = 0;
  for (const c of got.colours) {
    const old = have.find(r => r.section === 'colour' && r.name.toLowerCase() === c.name.toLowerCase());
    if (old) { if (old.hex !== c.hex) { db.prepare('UPDATE brand_things SET hex = ? WHERE id = ?').run(c.hex, old.id); n++; } } else { add(area, { section: 'colour', ...c }); n++; }
  }
  for (const s of got.styles) {
    const { name, ...meta } = s, old = have.find(r => r.section === 'style' && r.name === name);
    if (old) db.prepare('UPDATE brand_things SET meta = ? WHERE id = ?').run(JSON.stringify(meta), old.id); else add(area, { section: 'style', name, meta });
    n++;
  }
  return n;
}

// ---------- downloads ----------
const slug = n => clip(n, 60).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';
const coloursOf = area => rows(area).filter(r => r.section === 'colour');
const css = area => ':root {\n' + coloursOf(area).map(c => `  --${slug(c.name)}: ${c.hex};${c.note ? ` /* ${c.note.replace(/\*\//g, '')} */` : ''}`).join('\n') + '\n}\n';
const json = area => JSON.stringify({ colours: coloursOf(area).map(c => ({ name: c.name, hex: c.hex, ...(c.note ? { usage: c.note } : {}) })) }, null, 2) + '\n';
const cleanName = n => clip(n, 120).replace(/[/\\:\0-\x1f]/g, '-').replace(/^\.+/, '') || 'file';
const componentName = r => slug(r.name) + '.html';
function dataOf(r) {
  if (r.section === 'component') return Buffer.from(r.code || '', 'utf8');
  try { return fs.readFileSync(path.join(FILES_DIR, path.basename(r.file))); } catch { return null; }
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = buf => { let c = -1; for (let k = 0; k < buf.length; k++) c = (c >>> 8) ^ CRC[(c ^ buf[k]) & 255]; return (c ^ -1) >>> 0; };
function zip(files) {
  const parts = [], dir = [], used = new Set(), d = new Date(); let at = 0;
  const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const f of files) {
    let name = f.name; for (let k = 2; used.has(name.toLowerCase()); k++) name = f.name.replace(/(\.[^./]*)?$/, `-${k}$1`);
    used.add(name.toLowerCase());
    const n = Buffer.from(name, 'utf8'), small = zlib.deflateRawSync(f.data), packed = small.length < f.data.length, body = packed ? small : f.data;
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(packed ? 8 : 0, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8);
    h.writeUInt32LE(crc(f.data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(f.data.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, body);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
    dir.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail.subarray(0, 14), n);
    at += 30 + n.length + body.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, cd, end]);
}
// what: { id } one thing, { ids } picked ones, { section } a chapter, { colours: 'css' | 'json' }, or nothing for everything
function pack(area, what) {
  const all = rows(area), title = (db.prepare('SELECT name FROM areas WHERE id = ?').get(area) || {}).name || 'brand';
  if (what.colours) return { name: 'colours.' + what.colours, data: Buffer.from(what.colours === 'css' ? css(area) : json(area), 'utf8') };
  const fileName = r => r.section === 'component' ? componentName(r) : cleanName(r.name);
  if (what.id) { const r = all.find(x => x.id === what.id), data = r && (r.file || r.section === 'component') ? dataOf(r) : null; return data ? { name: fileName(r), data } : null; }
  const secs = what.section ? CHAPTER[what.section] : null; if (what.section && !secs) return null;
  const pick = all.filter(r => (what.ids ? what.ids.includes(r.id) : !secs || secs.includes(r.section)) && (r.file || r.section === 'component'));
  const files = pick.map(r => ({ name: (secs ? '' : FOLDER_OF[r.section] + '/') + fileName(r), data: dataOf(r) })).filter(f => f.data);
  if (coloursOf(area).length && (what.colourFiles || (!what.ids && (!secs || secs.includes('colour'))))) {
    const want = what.colourFiles || ['css', 'json'];
    for (const k of want) files.push({ name: (secs ? '' : 'Colours/') + 'colours.' + k, data: Buffer.from(k === 'css' ? css(area) : json(area), 'utf8') });
  }
  if (!files.length) return null;
  if (files.length === 1 && (what.ids || what.section)) return { name: path.basename(files[0].name), data: files[0].data };
  return { name: slug(title) + (what.section ? '-' + what.section : '') + '.zip', data: zip(files) };
}
// inside the braindump app there is no download bar, so the server puts the file in Downloads itself
function saveToDownloads(p) {
  const dir = process.env.BRAINDUMP_DOWNLOADS || path.join(os.homedir(), 'Downloads'), ext = path.extname(p.name), base = p.name.slice(0, p.name.length - ext.length);
  for (let k = 1; k < 1000; k++) {
    const full = path.join(dir, k === 1 ? p.name : `${base} ${k}${ext}`);
    try { fs.writeFileSync(full, p.data, { flag: 'wx' }); return path.basename(full); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('No free name');
}

// ---------- routes ----------
// Answers a /api/brand request and returns true, or returns false when it is not one.
async function handle(req, res, url, { send, readBody, readJson, HttpError }) {
  const p = url.pathname, m = req.method; let g;
  if (!p.startsWith('/api/brand/')) return false;
  if ((g = /^\/api\/brand\/things\/(\d+)$/.exec(p))) {
    const id = Number(g[1]), r = row(id); if (!r) throw new HttpError(404, 'Not found');
    if (m === 'DELETE') { remove(id); send(res, 200, get(r.area_id)); return true; }
    if (m === 'PATCH') {
      const b = await readJson(req), sets = {};
      if (typeof b.name === 'string' && b.name.trim()) sets.name = clip(b.name, 120);
      if (typeof b.note === 'string') sets.note = clip(b.note, 600);
      if (typeof b.hex === 'string' && HEX.test(b.hex)) sets.hex = b.hex.toLowerCase();
      if (typeof b.code === 'string' && r.section === 'component') { sets.code = b.code.slice(0, 500000); sets.size = Buffer.byteLength(sets.code); }
      // a file can move to another chapter that holds files
      if (r.file && r.section !== 'font' && ['logo', 'icon', 'signature', 'image', 'other'].includes(b.section)) sets.section = b.section;
      if (b.meta && typeof b.meta === 'object') sets.meta = JSON.stringify({ ...parse(r.meta, {}), ...b.meta }).slice(0, 4000);
      const k = Object.keys(sets); if (k.length) db.prepare(`UPDATE brand_things SET ${k.map(x => x + ' = ?').join(', ')} WHERE id = ?`).run(...k.map(x => sets[x]), id);
      send(res, 200, get(r.area_id)); return true;
    }
  }
  if (!(g = /^\/api\/brand\/(\d+)(?:\/(file|things|tokens|download|save))?$/.exec(p))) throw new HttpError(404, 'Not found');
  const area = Number(g[1]), what = g[2]; if (!isBrand(area)) throw new HttpError(404, 'Not found');
  if (!what && m === 'GET') { send(res, 200, get(area)); return true; }
  // the guidebook's own words: logo rule, font uses, hidden "don't" examples
  if (!what && m === 'PATCH') {
    const b = await readJson(req), t = JSON.stringify({ ...textOf(area), ...(b.text && typeof b.text === 'object' ? b.text : {}) });
    if (t.length > 40000) throw new HttpError(400, 'Too long');
    db.prepare('UPDATE areas SET brand = ? WHERE id = ?').run(t, area); send(res, 200, get(area)); return true;
  }
  if (what === 'file' && m === 'POST') {
    const buf = await readBody(req, 200 * 1024 * 1024); if (!buf.length) throw new HttpError(400, 'Empty file');
    let name = 'file', meta = {};
    try { name = decodeURIComponent(String(req.headers['x-filename'] || 'file')); } catch { /* keep */ }
    try { meta = JSON.parse(decodeURIComponent(String(req.headers['x-meta'] || '%7B%7D'))); } catch { /* keep */ }
    name = cleanName(path.basename(name));
    const section = SECTIONS.includes(req.headers['x-section']) && !['colour', 'style', 'component'].includes(req.headers['x-section']) ? req.headers['x-section'] : 'other';
    // the same file dropped again is already here
    const old = rows(area).find(r => r.section === section && r.name === name && r.size === buf.length);
    if (old) { send(res, 200, { thing: shape(old), known: true }); return true; }
    const saved = capture.saveAttachment(buf, name, /^(image|other)$/.test(section) || /^(logo|icon|signature)$/.test(section) ? req.headers['content-type'] : '');
    if (/\.heic$/i.test(name) && saved.file.endsWith('.jpg')) name = name.replace(/\.heic$/i, '.jpg');
    const m0 = section === 'font' ? fontInfo(buf) || fontFromName(name) : { w: Number(meta.w) || null, h: Number(meta.h) || null, clear: !!meta.clear, light: !!meta.light };
    send(res, 200, { thing: add(area, { section, name, file: saved.file, size: buf.length, meta: m0 }) }); return true;
  }
  if (what === 'tokens' && m === 'POST') { const b = await readJson(req), n = addTokens(area, String(b.text || '')); send(res, 200, { ...get(area), added: n }); return true; }
  if (what === 'things' && m === 'POST') {
    const b = await readJson(req);
    if (b.section !== 'component' || !clip(b.code, 10)) throw new HttpError(400, 'Nothing to save');
    const code = String(b.code).slice(0, 500000), name = clip(b.name, 120) || 'Component';
    if (!rows(area).some(r => r.section === 'component' && r.name === name && r.code === code)) add(area, { section: 'component', name, code, size: Buffer.byteLength(code) });
    send(res, 200, get(area)); return true;
  }
  if ((what === 'download' && m === 'GET') || (what === 'save' && m === 'POST')) {
    const q = url.searchParams, w = {};
    if (q.get('id')) w.id = Number(q.get('id'));
    if (q.has('ids')) w.ids = q.get('ids').split(',').filter(Boolean).map(Number);
    if (q.get('with')) w.colourFiles = q.get('with').split(',').filter(x => x === 'css' || x === 'json');
    if (q.get('section')) w.section = q.get('section');
    if (/^(css|json)$/.test(q.get('colours') || '')) w.colours = q.get('colours');
    const out = pack(area, w); if (!out) throw new HttpError(404, 'Nothing to download');
    if (what === 'save') {
      const o = req.headers.origin; if (o && !/^http:\/\/([a-z0-9.-]+\.)?(localhost|127\.0\.0\.1)(:\d+)?$/i.test(o)) throw new HttpError(403, 'Not allowed');
      send(res, 200, { saved: saveToDownloads(out) }); return true;
    }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': out.data.length, 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="${out.name.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(out.name)}` });
    res.end(out.data); return true;
  }
  throw new HttpError(404, 'Not found');
}

module.exports = { handle, isBrand, removeAll };
