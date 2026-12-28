// Pregled: her money (income, flat, car, bank statements, plan) and Oli's food. An Area of kind 'pregled' shows the money;
// the food tile sits in the Area named in the food settings. It came from the Pregled artifact on 28 Dec 2026.
// Everything is kept as small JSON documents in one table; the sums are made on screen (web/src/pregled/sums.js).
const store = require('./db');
const { db } = store;

db.exec(`
CREATE TABLE IF NOT EXISTS pregled_docs (
  key TEXT PRIMARY KEY,                -- cfg | plan | bills | food | foodlog | dates | bank/<bank>-<month> | sheet/<flat|sp|car>-<year> | sheet/fuel
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`);

const parse = t => { try { return JSON.parse(t); } catch { return null; } };
const get = key => { const r = db.prepare('SELECT data FROM pregled_docs WHERE key = ?').get(key); return r ? parse(r.data) : null; };
const set = (key, data) => db.prepare('INSERT INTO pregled_docs (key, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(key, JSON.stringify(data), Date.now());
const isPregled = id => !!db.prepare("SELECT 1 FROM areas WHERE id = ? AND kind = 'pregled'").get(id);
const inUse = () => !!db.prepare("SELECT 1 FROM pregled_docs WHERE key LIKE 'bank/%' LIMIT 1").get();

/* ---------- Oli's food ---------- */
const DAY = 864e5, ISO = /^\d{4}-\d{2}-\d{2}$/;
const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const isoOf = t => new Date(t).toISOString().slice(0, 10);
const today = () => { const d = new Date(); return isoOf(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
const DEF = { dailyDryG: 280, dailyCans: 2 / 3, leadDays: 10, bagKg: 12, cansPerOrder: 18 };
const byDate = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);

// what is eaten a day, learned from the last 5 orders; with fewer than 2 the set portions
function rates(log) {
  const dels = log.filter(x => x.type === 'dostava').sort(byDate).slice(-5);
  if (dels.length < 2) return {};
  const days = (utc(dels[dels.length - 1].at) - utc(dels[0].at)) / DAY; if (days < 14) return {};
  const used = dels.slice(0, -1), g = used.reduce((a, x) => a + (x.kg || 0) * 1000, 0) / days, n = used.reduce((a, x) => a + (x.cans || 0), 0) / days;
  return { ...(g > 0 ? { dailyDryG: g } : {}), ...(n > 0 ? { dailyCans: n } : {}) };
}
function food() {
  const doc = get('food'); if (!doc) return null;
  const log = get('foodlog') || [], c = { ...DEF, ...doc, ...rates(log) }, t = utc(today()), since = at => (t - utc(at)) / DAY;
  const dry = c.dry ? Math.max(0, c.dry.g - c.dailyDryG * since(c.dry.at)) : 0, cans = c.cans ? Math.max(0, c.cans.n - c.dailyCans * since(c.cans.at)) : 0;
  const dDry = dry / c.dailyDryG, dCans = cans / c.dailyCans, first = Math.floor(Math.min(dDry, dCans) + 1e-6);
  const full = Math.max(c.bagKg * 1000 / c.dailyDryG, dDry, dCans, 1); // both bars on one scale of days, so the shorter one runs out first
  return { area: c.area, bagKg: c.bagKg, cansPerOrder: c.cansPerOrder, dry, cans, dDry, dCans, pDry: dDry / full, pCans: dCans / full, out: first <= 0, orderBy: isoOf(t + (first - c.leadDays) * DAY), daily: { g: c.dailyDryG, cans: c.dailyCans }, log: log.slice().sort(byDate).reverse() };
}
// the task "Naroči hrano" carries the day the tile shows; a new one comes with the next delivery
function foodTask(delivered) {
  const f = food(), doc = get('food'); if (!f || !db.prepare('SELECT 1 FROM areas WHERE id = ?').get(f.area)) return;
  const due = f.orderBy < today() ? today() : f.orderBy, t = doc.task && store.getItem(doc.task);
  if (t && !t.done) { if (t.due !== due) store.updateItem(t.id, { due }); return; }
  if (!delivered && doc.task) return; // ordered already, waiting for it to arrive
  const made = store.createItem({ kind: 'todo', title: 'Naroči hrano', area_id: f.area, is_new: false });
  store.updateItem(made.id, { due }); set('food', { ...doc, task: made.id });
}
function addFood(b) {
  const was = get('food'); if (b.type === 'dostava' && was && was.dry && b.at < was.dry.at) b.past = true; // the stock was counted after that day already
  const f = food() || { dry: 0, cans: 0, daily: { g: DEF.dailyDryG, cans: DEF.dailyCans } }, doc = get('food') || {}, log = get('foodlog') || [];
  const num = v => Math.max(0, Number(v) || 0), dose = { g: f.daily.g, cans: f.daily.cans }, id = 'f' + Date.now().toString(36);
  if (b.type === 'dostava') {
    const kg = num(b.kg), cans = num(b.cans), e = { id, type: 'dostava', at: b.at, kg, cans, canG: 400, dose };
    if (!b.past) { // what was left on that day, plus what arrived
      const back = (utc(today()) - utc(b.at)) / DAY;
      e.dryG = Math.round(f.dry + dose.g * back + kg * 1000); e.cansN = f.cans + dose.cans * back + cans;
      set('food', { ...doc, dry: { g: e.dryG, at: b.at }, cans: { n: e.cansN, at: b.at }, lastDelivery: b.at });
    }
    set('foodlog', [...log, e]);
  } else {
    const at = today(), g = Math.round(num(b.kg) * 1000), n = num(b.cans);
    set('food', { ...doc, dry: { g, at }, cans: { n, at } });
    set('foodlog', [...log, { id, type: 'popravek', at, dryG: g, cansN: n, estDryG: Math.round(f.dry), estCans: Math.round(f.cans * 10) / 10, dose }]);
  }
  foodTask(b.type === 'dostava' && !b.past);
}

/* ---------- everything the screens need ---------- */
const all = () => ({ docs: Object.fromEntries(db.prepare("SELECT key, data FROM pregled_docs WHERE key NOT LIKE 'food%' AND key <> 'dates'").all().map(r => [r.key, parse(r.data)])), food: food() });

const isRows = r => Array.isArray(r) && r.length > 1 && r.length < 2000 && r.every(x => Array.isArray(x) && x.length < 60 && x.every(c => c == null || typeof c !== 'object'));
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function handle(req, res, url, { send, readJson, HttpError }) {
  const p = url.pathname, m = req.method; if (!p.startsWith('/api/pregled')) return false;
  const done = extra => { send(res, 200, { ...all(), ...extra }); return true; };
  if (p === '/api/pregled' && m === 'GET') return done();

  // dates that wait to become repeating reminders; only the Mac app can add those (web/src/rem/data.js)
  if (p === '/api/pregled/dates' && m === 'GET') { send(res, 200, { dates: get('dates') || [] }); return true; }
  const added = /^\/api\/pregled\/dates\/([\w-]+)$/.exec(p);
  if (added && m === 'DELETE') { set('dates', (get('dates') || []).filter(d => d.id !== added[1])); send(res, 200, { dates: get('dates') }); return true; }

  // one document: categories (cfg), the plan (plan) or the yearly bills (bills)
  const doc = /^\/api\/pregled\/doc\/(cfg|plan|bills)$/.exec(p);
  if (doc && m === 'PUT') {
    const b = await readJson(req);
    if (!b || typeof b.data !== 'object' || !b.data || Array.isArray(b.data) !== (doc[1] === 'bills')) throw new HttpError(400, 'Nothing to save');
    set(doc[1], b.data); return done();
  }
  // a bank statement: payments already there are replaced, others are kept
  if (p === '/api/pregled/bank' && m === 'POST') {
    const b = await readJson(req);
    if (!/^(nlb|n26)$/.test(b.bank) || !Array.isArray(b.tx) || !b.tx.length) throw new HttpError(400, 'No payments');
    const by = {};
    for (const t of b.tx) {
      if (!t || !ISO.test(t.d) || typeof t.amt !== 'number' || !Number.isFinite(t.amt) || !t.id) throw new HttpError(400, 'Unknown payment');
      const k = t.d.slice(0, 7); if (!MONTH.test(k)) throw new HttpError(400, 'Unknown month');
      (by[k] ||= []).push({ id: String(t.id).slice(0, 400), d: t.d, name: String(t.name || '').slice(0, 400), amt: t.amt, ...(b.bank === 'nlb' ? { bc: String(t.bc || ''), acct: String(t.acct || '') } : {}) });
    }
    db.exec('BEGIN');
    try {
      for (const [k, tx] of Object.entries(by)) {
        const key = `bank/${b.bank}-${k}`, ids = new Set(tx.map(t => t.id)), old = (get(key) || {}).tx || [];
        set(key, { bank: b.bank, month: k, tx: old.filter(t => !ids.has(t.id)).concat(tx), importedAt: new Date().toISOString() });
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return done({ months: Object.keys(by).sort() });
  }
  // her Google Sheets, copied in once a day by a Claude task: { "flat-2026": rows, "sp-2026": rows, "car-2026": rows, "fuel": rows }
  if (p === '/api/pregled/sheets' && m === 'PUT') {
    const b = await readJson(req), keys = Object.keys(b || {});
    if (!keys.length || !keys.every(k => /^((flat|sp|car)-\d{4}|fuel)$/.test(k) && isRows(b[k]))) throw new HttpError(400, 'Unknown sheet');
    keys.forEach(k => set('sheet/' + k, b[k]));
    send(res, 200, { saved: keys }); return true;
  }
  // the short summary the Shopping page reads
  if (p === '/api/pregled/spending' && m === 'PUT') {
    const b = await readJson(req), n = v => typeof v === 'number' && Number.isFinite(v);
    if (!Array.isArray(b.rows) || !b.rows.length || !b.rows.every(r => MONTH.test(r.month) && n(r.spend) && n(r.shopping) && n(r.income) && typeof r.banks === 'string')) throw new HttpError(400, 'Nothing to save');
    send(res, 200, { spending: store.setSpending(b.rows) }); return true;
  }
  if (p === '/api/pregled/food' && m === 'POST') {
    const b = await readJson(req);
    if (!/^(dostava|popravek)$/.test(b.type) || (b.type === 'dostava' && (!ISO.test(b.at) || b.at > today()))) throw new HttpError(400, 'Unknown entry');
    addFood(b); return done({ items: store.allItems().filter(i => i.id === (get('food') || {}).task) });
  }
  const gone = /^\/api\/pregled\/food\/([\w-]+)$/.exec(p);
  if (gone && m === 'DELETE') {
    set('foodlog', (get('foodlog') || []).filter(x => x.id !== gone[1])); foodTask(false);
    return done({ items: store.allItems().filter(i => i.id === (get('food') || {}).task) });
  }
  throw new HttpError(404, 'Not found');
}

module.exports = { handle, isPregled, inUse, get, set, foodTask };
