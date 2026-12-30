// The planner month's pictures, drawings and handwriting. They live in braindump only, never in Apple Calendar.
// A thing hangs on a day (date) and sits at x, y inside that day's square; x, y and w are parts of a square
// (w = 0.5 is half a day wide), so the page looks the same in any window size.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./db');
const capture = require('./capture');
const { db, FILES_DIR } = store;

db.exec(`
CREATE TABLE IF NOT EXISTS month_art (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,                 -- 'YYYY-MM-DD'
  kind TEXT NOT NULL,                 -- pic | draw | text
  file TEXT,                          -- the picture as it was added, inside data/files
  cut TEXT,                           -- the same picture with its background cut away, if there is one
  look TEXT NOT NULL DEFAULT 'photo', -- sticker | cut | photo
  name TEXT NOT NULL DEFAULT '',      -- which drawing
  text TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL,
  rot REAL NOT NULL DEFAULT 0, z INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS month_art_date ON month_art(date);
-- her picture library: every picture ever added to a month, once each, until she takes it out
CREATE TABLE IF NOT EXISTS month_pics (
  id INTEGER PRIMARY KEY,
  file TEXT NOT NULL UNIQUE,
  cut TEXT,
  hash TEXT NOT NULL UNIQUE,          -- of the picture itself, so the same one is never kept twice
  added_at INTEGER NOT NULL
);
`);

const OWN = /^month-[a-f0-9]{24}\.[a-z0-9]{2,5}$/; // only files made here are ever deleted here
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const url = f => f ? '/files/' + f : null;
const shape = r => ({ id: r.id, date: r.date, kind: r.kind, file: url(r.file), cut: url(r.cut), look: r.look, name: r.name, text: r.text, x: r.x, y: r.y, w: r.w, rot: r.rot });
const get = m => db.prepare('SELECT * FROM month_art WHERE date LIKE ? ORDER BY z, id').all(m + '-%').map(shape);

const full = f => path.join(FILES_DIR, f);
const own = f => { const n = path.basename(String(f || '')); return OWN.test(n) && fs.existsSync(full(n)) ? n : null; };
const used = f => ['month_art', 'month_pics'].some(t => db.prepare(`SELECT 1 FROM ${t} WHERE file = ? OR cut = ?`).get(f, f));
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

// gives a freshly saved file a name of this page's own
function adopt(name) {
  const to = 'month-' + crypto.randomBytes(12).toString('hex') + path.extname(name).toLowerCase();
  fs.renameSync(full(name), full(to));
  return to;
}

/* ---------- the picture library ---------- */
const hashOf = n => crypto.createHash('sha256').update(fs.readFileSync(full(n))).digest('hex');
const pic = r => ({ id: r.id, file: url(r.file), cut: url(r.cut) });
const library = () => db.prepare('SELECT * FROM month_pics ORDER BY added_at DESC, id DESC').all().map(pic);
// keeps a new picture; one that is already there comes to the front instead, with its cut-out
function keep(name) {
  const hash = hashOf(name), old = db.prepare('SELECT * FROM month_pics WHERE hash = ?').get(hash);
  if (old && fs.existsSync(full(old.file))) {
    if (old.file !== name) fs.rm(full(name), () => {});
    db.prepare('UPDATE month_pics SET added_at = ? WHERE id = ?').run(Date.now(), old.id);
    return pic(old);
  }
  if (old) db.prepare('DELETE FROM month_pics WHERE id = ?').run(old.id);
  db.prepare('INSERT INTO month_pics (file, hash, added_at) VALUES (?, ?, ?)').run(name, hash, Date.now());
  return pic(db.prepare('SELECT * FROM month_pics WHERE file = ?').get(name));
}
// pictures put on a month before the library existed
if (!db.prepare('SELECT 1 FROM month_pics LIMIT 1').get()) {
  for (const r of db.prepare("SELECT file, MAX(cut) AS cut FROM month_art WHERE kind = 'pic' GROUP BY file ORDER BY MIN(id)").all()) {
    try { db.prepare('INSERT OR IGNORE INTO month_pics (file, cut, hash, added_at) VALUES (?, ?, ?, ?)').run(r.file, r.cut, hashOf(r.file), Date.now()); } catch (e) { console.error('Month pictures:', e.message); }
  }
}

// Done in Edit month: the month becomes exactly this list
function put(m, list) {
  const before = db.prepare('SELECT file, cut FROM month_art WHERE date LIKE ?').all(m + '-%').flatMap(r => [r.file, r.cut]);
  const rows = [];
  for (const a of list.slice(0, 200)) {
    if (!a || !String(a.date || '').startsWith(m + '-') || !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) continue;
    const file = own(a.file), cut = own(a.cut), text = String(a.text || '').trim().slice(0, 200), name = String(a.name || '').slice(0, 30);
    if (a.kind === 'pic' ? !file : a.kind === 'draw' ? !name : a.kind === 'text' ? !text : true) continue;
    const pic = a.kind === 'pic';
    rows.push([a.date, a.kind, pic ? file : null, pic ? cut : null, pic && a.look === 'sticker' ? 'sticker' : pic && cut && a.look === 'cut' ? 'cut' : 'photo', a.kind === 'draw' ? name : '', a.kind === 'text' ? text : '',
      num(a.x, -7, 7, 0), num(a.y, -7, 7, 0), num(a.w, 0.05, 4, 0.5), num(a.rot, -180, 180, 0), rows.length]);
  }
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM month_art WHERE date LIKE ?').run(m + '-%');
    const ins = db.prepare('INSERT INTO month_art (date, kind, file, cut, look, name, text, x, y, w, rot, z) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
    rows.forEach(r => ins.run(...r));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  for (const f of new Set(before)) if (f && OWN.test(f) && !used(f)) fs.rm(full(f), () => {});
  return get(m);
}

// pictures added and then cancelled are cleared a day later
function sweep() {
  try {
    for (const f of fs.readdirSync(FILES_DIR)) if (OWN.test(f) && !used(f) && Date.now() - fs.statSync(full(f)).mtimeMs > 864e5) fs.rmSync(full(f));
  } catch (e) { console.error('Month pictures: clean-up failed:', e.message); }
}
setTimeout(sweep, 10000).unref();

async function handle(req, res, u, { send, readBody, readJson, HttpError }) {
  const p = u.pathname, m = req.method;
  if (!p.startsWith('/api/month/')) return false;
  if (p === '/api/month/library' && m === 'GET') { send(res, 200, { pics: library() }); return true; }
  const l = /^\/api\/month\/library\/(\d+)$/.exec(p);
  // taken out of the library only: months that use it keep it (its files go at a later start, once nothing uses them)
  if (l && m === 'DELETE') { db.prepare('DELETE FROM month_pics WHERE id = ?').run(Number(l[1])); send(res, 200, { pics: library() }); return true; }
  if (p === '/api/month/picture' && m === 'POST') {
    const type = String(req.headers['content-type'] || '');
    let name = null;
    if (type.startsWith('application/json')) {
      const b = await readJson(req);
      if (b.item) { // a picture that is already in braindump: a copy, so deleting that item never empties the month
        const it = db.prepare('SELECT image_file FROM items WHERE id = ?').get(Number(b.item));
        if (it && it.image_file && fs.existsSync(full(it.image_file))) {
          name = 'month-' + crypto.randomBytes(12).toString('hex') + path.extname(it.image_file).toLowerCase();
          fs.copyFileSync(full(it.image_file), full(name));
          send(res, 200, keep(name)); return true;
        }
      } else if (/^https?:\/\//i.test(String(b.url || ''))) {
        name = await capture.saveRemoteImage(String(b.url));
        if (!name) { // a page, not a picture: take the page's own picture
          const meta = await capture.fetchLinkMeta(String(b.url)).catch(() => null);
          name = meta && meta.image_url ? await capture.saveRemoteImage(meta.image_url) : null;
        }
      }
      if (!name) throw new HttpError(400, 'No picture found there');
    } else {
      const buf = await readBody(req);
      if (!buf.length) throw new HttpError(400, 'Empty file');
      let hint = 'picture'; try { hint = path.basename(decodeURIComponent(String(req.headers['x-filename'] || 'picture'))); } catch { /* keep */ }
      const saved = capture.saveAttachment(buf, hint, type);
      if (!saved.image) { fs.rm(full(saved.file), () => {}); throw new HttpError(400, 'That is not a picture'); }
      name = saved.file;
    }
    name = adopt(name);
    const of = own(req.headers['x-cut-of']);
    if (of) { db.prepare('UPDATE month_pics SET cut = ? WHERE file = ?').run(name, of); send(res, 200, { file: url(name) }); return true; }
    send(res, 200, keep(name)); return true;
  }
  const g = /^\/api\/month\/([\d-]+)$/.exec(p);
  if (g && MONTH.test(g[1])) {
    if (m === 'GET') { send(res, 200, { art: get(g[1]) }); return true; }
    if (m === 'PUT') {
      const b = await readJson(req);
      if (!Array.isArray(b.art)) throw new HttpError(400, 'art must be a list');
      send(res, 200, { art: put(g[1], b.art) }); return true;
    }
  }
  throw new HttpError(404, 'Not found');
}
module.exports = { handle };
