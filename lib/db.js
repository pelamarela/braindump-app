// Storage for braindump. One SQLite file, built into Node (no packages).
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = process.env.BRAINDUMP_DATA ? path.resolve(process.env.BRAINDUMP_DATA) : path.join(__dirname, '..', 'data');
const FILES_DIR = path.join(DATA_DIR, 'files');
fs.mkdirSync(FILES_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'braindump.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS areas (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL,
  parent_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS horizons (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,              -- bookmark | note | image | board | todo
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  url TEXT, brand TEXT, price TEXT,
  image_file TEXT,                 -- file name inside data/files
  area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  horizon_id INTEGER REFERENCES horizons(id) ON DELETE SET NULL,
  summary TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',   -- related words written by Claude, for search
  image_desc TEXT NOT NULL DEFAULT '', -- what is in the picture, written by Claude, for search only
  done INTEGER NOT NULL DEFAULT 0,
  is_new INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'typed',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS subtasks (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS item_tags (
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
);
CREATE TABLE IF NOT EXISTS links (
  a_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  b_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  PRIMARY KEY (a_id, b_id)
);
CREATE TABLE IF NOT EXISTS boards (
  item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '[]'      -- JSON array of canvas elements
);
CREATE TABLE IF NOT EXISTS item_areas (
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, area_id)
);
-- Shopping: the money to spend in a month ('YYYY-MM'); 'usual' is the amount for every month that has none of its own
CREATE TABLE IF NOT EXISTS budgets (
  month TEXT PRIMARY KEY, amount REAL NOT NULL
);
-- Gifts: a block per person or occasion, due in a month ('YYYY-MM' or none); gift ideas sit in it via items.gift_for
CREATE TABLE IF NOT EXISTS gift_blocks (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', month TEXT, created_at INTEGER NOT NULL
);
-- Gifts since 10 Dec 2026: the people you give to. A gift_block is now one occasion of one person
-- (person_id, name = "Christmas", month). items.gift_person = an idea for that person,
-- items.gift_for = chosen for that occasion (given once its month has passed).
CREATE TABLE IF NOT EXISTS gift_people (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT 'pink', created_at INTEGER NOT NULL
);
-- Shopping: spending per month copied from Pregled (everyday spending, Nakupi = shopping, income)
CREATE TABLE IF NOT EXISTS spending (
  month TEXT PRIMARY KEY, spend REAL NOT NULL, shopping REAL NOT NULL, income REAL, banks TEXT NOT NULL DEFAULT ''
);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(text, tokenize='trigram');
`);

// Imported items wait in "Imported" until you place them. One-time: mark what was already imported.
try { db.exec('ALTER TABLE areas ADD COLUMN color TEXT'); } catch (e) { /* column already there */ }
try { db.exec('ALTER TABLE areas ADD COLUMN icon TEXT'); } catch (e) { /* column already there */ }
for (const sql of ['ALTER TABLE items ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE areas ADD COLUMN design TEXT', 'ALTER TABLE items ADD COLUMN due TEXT', 'ALTER TABLE areas ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE horizons ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE tags ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE tags ADD COLUMN position INTEGER',
  'ALTER TABLE items ADD COLUMN list_id INTEGER REFERENCES items(id) ON DELETE SET NULL', 'ALTER TABLE items ADD COLUMN hide_tasks INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE items ADD COLUMN month TEXT', 'ALTER TABLE items ADD COLUMN cost REAL', 'ALTER TABLE items ADD COLUMN bought INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE items ADD COLUMN shop_x REAL', 'ALTER TABLE items ADD COLUMN shop_y REAL',
  'ALTER TABLE items ADD COLUMN shop_small INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE items ADD COLUMN gift_for INTEGER',
  'ALTER TABLE items ADD COLUMN gift_person INTEGER', 'ALTER TABLE areas ADD COLUMN kind TEXT', 'ALTER TABLE areas ADD COLUMN off_home INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE areas ADD COLUMN off_parent INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE areas ADD COLUMN brand TEXT', 'ALTER TABLE gift_blocks ADD COLUMN person_id INTEGER', 'ALTER TABLE gift_blocks ADD COLUMN done INTEGER NOT NULL DEFAULT 0']) { try { db.exec(sql); } catch (e) { /* column already there */ } }
try {
  db.exec('ALTER TABLE items ADD COLUMN in_import INTEGER NOT NULL DEFAULT 0');
  db.exec("UPDATE items SET in_import = 1, is_new = 0 WHERE source IN ('notes','safari')");
} catch (e) { /* column already there */ }

// A task list can be kept off Home (off_home) and out of the Tasks page (hide_tasks), each on its own. Before 28 Dec 2026
// hide_tasks did both, so once: those lists stay off Home and show on the Tasks page.
try { db.exec('ALTER TABLE items ADD COLUMN off_home INTEGER NOT NULL DEFAULT 0'); db.exec("UPDATE items SET off_home = 1, hide_tasks = 0 WHERE kind = 'list' AND hide_tasks = 1"); } catch (e) { /* column already there */ }
// the same two for lists that are not items: Apple Reminders lists (by their id) and tasks without a list ('own')
db.exec('CREATE TABLE IF NOT EXISTS list_prefs (id TEXT PRIMARY KEY, off_home INTEGER NOT NULL DEFAULT 0, hide_tasks INTEGER NOT NULL DEFAULT 0)');
// `areas`: the Areas a Reminders list also shows in, as ids with commas (a list in braindump keeps them on the item)
try { db.exec("ALTER TABLE list_prefs ADD COLUMN areas TEXT NOT NULL DEFAULT ''"); } catch (e) { /* column already there */ }
const listPrefs = () => Object.fromEntries(db.prepare('SELECT id, off_home, hide_tasks, areas FROM list_prefs').all().map(r => [r.id, { off_home: !!r.off_home, hide_tasks: !!r.hide_tasks, areas: r.areas ? r.areas.split(',').map(Number) : [] }]));
// what braindump adds to one Apple reminder: the braindump list it is sorted into (0: braindump's own loose tasks) and its
// Areas (NULL: the same as its list's). The reminder itself stays in Reminders.
db.exec('CREATE TABLE IF NOT EXISTS rem_prefs (id TEXT PRIMARY KEY, list_id INTEGER, areas TEXT)');
// `extra` (JSON): what Reminders has no place for: tags, pinned, horizon_id, subs, created_at, and the note with its look (`body`,
// with `plain`, the text Reminders got from it: when the reminder's text differs, it was changed there and wins). `made` is
// when the reminder was made, to find it again if Apple gives it a new id.
try { db.exec('ALTER TABLE rem_prefs ADD COLUMN extra TEXT'); } catch (e) { /* column already there */ }
const remExtra = t => { try { return JSON.parse(t) || {}; } catch (e) { return {}; } };
const remPrefs = () => Object.fromEntries(db.prepare('SELECT id, list_id, areas, extra FROM rem_prefs').all().map(r => [r.id, { list_id: r.list_id, areas: r.areas == null ? null : r.areas ? r.areas.split(',').map(Number) : [], extra: remExtra(r.extra) }]));
function setRemPrefs(id, f) {
  const o = { list_id: null, areas: null, extra: {}, ...remPrefs()[id], ...f };
  for (const t of o.extra.tags || []) db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(t);
  if (o.list_id == null && o.areas == null && !Object.keys(o.extra).some(k => k !== 'made')) db.prepare('DELETE FROM rem_prefs WHERE id = ?').run(id);
  else db.prepare('INSERT INTO rem_prefs (id, list_id, areas, extra) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET list_id = excluded.list_id, areas = excluded.areas, extra = excluded.extra').run(id, o.list_id, o.areas && o.areas.join(','), JSON.stringify(o.extra));
  return remPrefs();
}
// a tag or Horizon that was renamed, merged or deleted changes on reminders too
function eachRemExtra(change) {
  for (const [id, p] of Object.entries(remPrefs())) if (change(p.extra)) db.prepare('UPDATE rem_prefs SET extra = ? WHERE id = ?').run(JSON.stringify(p.extra), id);
}
const remTag = (from, to) => eachRemExtra(x => (x.tags || []).includes(from) && (x.tags = [...new Set(x.tags.map(t => t === from ? to : t).filter(Boolean))], true));
const remHorizon = (from, to) => eachRemExtra(x => x.horizon_id === from && (to == null ? delete x.horizon_id : (x.horizon_id = to), true));
function setListPrefs(id, f) {
  const o = { off_home: false, hide_tasks: false, areas: [], ...listPrefs()[id], ...f };
  db.prepare('INSERT INTO list_prefs (id, off_home, hide_tasks, areas) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET off_home = excluded.off_home, hide_tasks = excluded.hide_tasks, areas = excluded.areas').run(id, o.off_home ? 1 : 0, o.hide_tasks ? 1 : 0, o.areas.join(','));
  return listPrefs();
}

// First run: the starting Areas and Horizons (all editable).
if (db.prepare('SELECT COUNT(*) c FROM areas').get().c === 0) {
  const ia = db.prepare('INSERT INTO areas (name, position) VALUES (?, ?)');
  ['Social content ideas', 'Pelamarela brand ideas', 'Cooking', 'Things to improve at home',
    'Shopping wishlist', 'Style boards', 'Unsorted'].forEach((n, i) => ia.run(n, i));
  const ih = db.prepare('INSERT INTO horizons (name, position) VALUES (?, ?)');
  ['Today', 'Someday'].forEach((n, i) => ih.run(n, i));
}

// things on the Shopping and Gifts boards live there only, apart from the library
const APART = new Set(['shop', 'gift']);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const now = () => Date.now();

function tagNames(id) {
  return db.prepare('SELECT t.name FROM tags t JOIN item_tags it ON it.tag_id = t.id WHERE it.item_id = ? ORDER BY t.name')
    .all(id).map(r => r.name);
}
function linkIds(id) {
  return db.prepare('SELECT b_id x FROM links WHERE a_id = ? UNION SELECT a_id x FROM links WHERE b_id = ?')
    .all(id, id).map(r => r.x);
}
// An item sits in its main Area (area_id) and any number of extra ones (item_areas). Main comes first.
function areasOf(r) {
  const extra = db.prepare('SELECT area_id FROM item_areas WHERE item_id = ? ORDER BY rowid').all(r.id).map(x => x.area_id).filter(a => a !== r.area_id);
  return r.area_id != null ? [r.area_id, ...extra] : extra;
}
function setAreas(id, ids) {
  const list = [...new Set(ids.map(Number).filter(Number.isInteger))];
  db.prepare('UPDATE items SET area_id = ? WHERE id = ?').run(list.length ? list[0] : unsortedId(), id);
  db.prepare('DELETE FROM item_areas WHERE item_id = ?').run(id);
  for (const a of list.slice(1)) db.prepare('INSERT OR IGNORE INTO item_areas (item_id, area_id) VALUES (?, ?)').run(id, a);
}
function subsOf(id) {
  return db.prepare('SELECT id, title, body, done FROM subtasks WHERE parent_id = ? ORDER BY id').all(id).map(x => ({ id: x.id, title: x.title, body: x.body, done: !!x.done }));
}
function addSub(parent, title) {
  const r = db.prepare('INSERT INTO subtasks (parent_id, title, created_at) VALUES (?, ?, ?)').run(parent, title, now());
  return Number(r.lastInsertRowid);
}
function updateSub(id, f) {
  const sets = [], vals = [];
  if ('title' in f) { sets.push('title = ?'); vals.push(String(f.title || '')); }
  if ('body' in f) { sets.push('body = ?'); vals.push(String(f.body || '')); }
  if ('done' in f) { sets.push('done = ?'); vals.push(f.done ? 1 : 0); }
  if (sets.length) db.prepare(`UPDATE subtasks SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
}
const subParent = id => { const r = db.prepare('SELECT parent_id FROM subtasks WHERE id = ?').get(id); return r ? r.parent_id : null; };
function deleteSub(id) { db.prepare('DELETE FROM subtasks WHERE id = ?').run(id); }
function shape(r) {
  if (!r) return null;
  return {
    id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url, brand: r.brand, price: r.price,
    image: r.image_file ? '/files/' + r.image_file : null,
    area_id: r.area_id, areas: areasOf(r), list_id: r.list_id ?? null, horizon_id: r.horizon_id, summary: r.summary, keywords: r.keywords,
    image_desc: r.image_desc, done: !!r.done, is_new: !!r.is_new, in_import: !!r.in_import, source: r.source, created_at: r.created_at, due: r.due || null, pinned: !!r.pinned, hide_tasks: !!r.hide_tasks, off_home: !!r.off_home,
    month: r.month || null, cost: r.cost ?? null, bought: !!r.bought, shop_x: r.shop_x ?? null, shop_y: r.shop_y ?? null, shop_small: !!r.shop_small, gift_for: r.gift_for ?? null, gift_person: r.gift_person ?? null,
    tags: tagNames(r.id), links: linkIds(r.id), subs: subsOf(r.id)
  };
}
const getItem = id => shape(db.prepare('SELECT * FROM items WHERE id = ?').get(id));
const allItems = () => db.prepare('SELECT * FROM items ORDER BY created_at DESC, id DESC').all().map(shape);

// Notes edited in the rich editor are stored as HTML after this marker; older ones are plain text.
const RTE = '<!--rte-->';
function plainBody(b) {
  b = b || '';
  if (!b.startsWith(RTE)) return b;
  return b.slice(RTE.length).replace(/<\/(div|p|li|ul|ol)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
}

// Text that search looks through, in one string per item.
function searchText(id) {
  const r = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!r) return '';
  const area = areasOf(r).map(a => (db.prepare('SELECT name FROM areas WHERE id = ?').get(a) || {}).name || '').join(' ');
  return norm([r.title, r.brand, plainBody(r.body), r.summary, r.keywords, r.image_desc, r.url, area, tagNames(id).join(' ')].join(' \n '));
}
function reindex(id) {
  db.prepare('DELETE FROM search WHERE rowid = ?').run(id);
  // things on the Shopping board are kept apart from the library: search never finds them
  if (db.prepare("SELECT 1 FROM items WHERE id = ? AND source NOT IN ('shop', 'gift')").get(id)) {
    db.prepare('INSERT INTO search (rowid, text) VALUES (?, ?)').run(id, searchText(id));
  }
}
function reindexAll() { db.prepare('SELECT id FROM items').all().forEach(r => reindex(r.id)); }

// Fuzzy text search: part of a word, any case, accents ignored.
// Every word must appear. Title and brand matches rank first. Falls back to
// "most of the letters match" when nothing matches exactly (typos).
function fuzzySearch(q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rows = db.prepare('SELECT id, title, brand FROM items').all();
  const score = (r, ws) => {
    const head = norm(r.title + ' ' + (r.brand || ''));
    return ws.reduce((s, w) => s + (head.includes(w) ? 3 : 1), 0);
  };
  const hit = new Set();
  const long = words.filter(w => w.length >= 3), short = words.filter(w => w.length < 3);
  let ids;
  if (long.length) {
    const m = long.map(w => '"' + w.replace(/"/g, '""') + '"').join(' AND ');
    ids = db.prepare('SELECT rowid FROM search WHERE search MATCH ?').all(m).map(r => r.rowid);
  } else ids = rows.map(r => r.id);
  for (const id of ids) {
    const t = (db.prepare('SELECT text FROM search WHERE rowid = ?').get(id) || {}).text || '';
    if (short.every(w => t.includes(w))) hit.add(id);
  }
  let out = [...hit];
  if (!out.length && long.length) {
    // typo fallback: share most three-letter pieces with the query
    const pieces = new Set();
    long.forEach(w => { for (let i = 0; i + 3 <= w.length; i++) pieces.add(w.slice(i, i + 3)); });
    const m = [...pieces].map(p => '"' + p.replace(/"/g, '""') + '"').join(' OR ');
    const cand = db.prepare('SELECT rowid FROM search WHERE search MATCH ?').all(m);
    const scored = [];
    for (const { rowid } of cand) {
      const t = (db.prepare('SELECT text FROM search WHERE rowid = ?').get(rowid) || {}).text || '';
      const n = [...pieces].filter(p => t.includes(p)).length;
      if (n / pieces.size >= 0.6) scored.push([rowid, n]);
    }
    out = scored.sort((a, b) => b[1] - a[1]).map(x => x[0]);
    return out;
  }
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  return out.sort((a, b) => score(byId[b], words) - score(byId[a], words));
}

// Create or update an item. `tags` is an array of names.
function createItem(f) {
  const r = db.prepare(`INSERT INTO items (kind,title,body,url,brand,price,image_file,area_id,horizon_id,summary,keywords,image_desc,done,is_new,source,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    f.kind || 'note', f.title || '', f.body || '', f.url || null, f.brand || null, f.price || null,
    f.image_file || null, APART.has(f.source) ? null : (f.area_id ?? unsortedId()), f.horizon_id ?? null, f.summary || '', f.keywords || '',
    f.image_desc || '', f.done ? 1 : 0, f.is_new === false ? 0 : 1, f.source || 'typed', f.created_at || now());
  if (f.in_import) db.prepare('UPDATE items SET in_import = 1 WHERE id = ?').run(Number(r.lastInsertRowid));
  const id = Number(r.lastInsertRowid);
  if (f.kind === 'board') db.prepare('INSERT INTO boards (item_id, data) VALUES (?, ?)').run(id, '[]');
  if (f.tags) setTags(id, f.tags);
  if (f.areas && f.areas.length) setAreas(id, f.areas);
  if (f.list_id) db.prepare('UPDATE items SET list_id = ? WHERE id = ?').run(f.list_id, id);
  reindex(id);
  return getItem(id);
}
const FIELDS = ['kind', 'title', 'body', 'url', 'brand', 'price', 'image_file', 'area_id', 'horizon_id', 'summary', 'keywords', 'image_desc', 'created_at', 'due', 'list_id', 'month', 'cost', 'shop_x', 'shop_y', 'gift_for', 'gift_person'];
function updateItem(id, f) {
  const sets = [], vals = [];
  for (const k of FIELDS) if (k in f) { sets.push(k + ' = ?'); vals.push(f[k] === '' && /_id$/.test(k) ? null : f[k]); }
  if ('done' in f) { sets.push('done = ?'); vals.push(f.done ? 1 : 0); }
  if ('is_new' in f) { sets.push('is_new = ?'); vals.push(f.is_new ? 1 : 0); }
  if ('in_import' in f) { sets.push('in_import = ?'); vals.push(f.in_import ? 1 : 0); }
  if ('pinned' in f) { sets.push('pinned = ?'); vals.push(f.pinned ? 1 : 0); }
  if ('hide_tasks' in f) { sets.push('hide_tasks = ?'); vals.push(f.hide_tasks ? 1 : 0); }
  if ('off_home' in f) { sets.push('off_home = ?'); vals.push(f.off_home ? 1 : 0); }
  if ('bought' in f) { sets.push('bought = ?'); vals.push(f.bought ? 1 : 0); }
  if ('shop_small' in f) { sets.push('shop_small = ?'); vals.push(f.shop_small ? 1 : 0); }
  if (sets.length) db.prepare(`UPDATE items SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
  if (f.tags) setTags(id, f.tags);
  if (f.areas) setAreas(id, f.areas);
  else if ('area_id' in f) db.prepare('DELETE FROM item_areas WHERE item_id = ? AND area_id = ?').run(id, f.area_id);
  reindex(id);
  return getItem(id);
}
function setTags(id, names) {
  db.prepare('DELETE FROM item_tags WHERE item_id = ?').run(id);
  for (const raw of [...new Set(names.map(n => String(n).trim()).filter(Boolean))]) {
    db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(raw);
    const t = db.prepare('SELECT id FROM tags WHERE name = ?').get(raw);
    db.prepare('INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)').run(id, t.id);
  }
}
function deleteItem(id) {
  const r = db.prepare('SELECT image_file FROM items WHERE id = ?').get(id);
  db.prepare('DELETE FROM search WHERE rowid = ?').run(id);
  db.prepare('DELETE FROM items WHERE id = ?').run(id);
  db.prepare('UPDATE rem_prefs SET list_id = NULL WHERE list_id = ?').run(id); // reminders sorted into a deleted list go back to their own
  if (r && r.image_file) fs.rm(path.join(FILES_DIR, r.image_file), () => {});
}
function unsortedId() {
  const r = db.prepare("SELECT id FROM areas WHERE name = 'Unsorted' LIMIT 1").get();
  return r ? r.id : null;
}

const taxonomy = () => ({
  areas: db.prepare('SELECT id, name, parent_id, position, color, icon, pinned, design, kind, off_home, off_parent FROM areas ORDER BY position, id').all(),
  horizons: db.prepare('SELECT id, name, position, pinned FROM horizons ORDER BY position, id').all(),
  tags: db.prepare('SELECT id, name, pinned, position FROM tags ORDER BY position IS NULL, position, name').all()
});

const budgets = () => db.prepare('SELECT month, amount FROM budgets ORDER BY month').all();
function setBudget(month, amount) {
  if (amount == null) db.prepare('DELETE FROM budgets WHERE month = ?').run(month);
  else db.prepare('INSERT INTO budgets (month, amount) VALUES (?, ?) ON CONFLICT(month) DO UPDATE SET amount = excluded.amount').run(month, amount);
  return budgets();
}

const spending = () => db.prepare('SELECT month, spend, shopping, income, banks FROM spending ORDER BY month').all();
function setSpending(rows) {
  db.exec('DELETE FROM spending');
  const ins = db.prepare('INSERT INTO spending (month, spend, shopping, income, banks) VALUES (?, ?, ?, ?, ?)');
  for (const r of rows) ins.run(r.month, r.spend, r.shopping, r.income, r.banks);
  return spending();
}

const giftBlocks = () => db.prepare('SELECT id, person_id, name, month, done, created_at FROM gift_blocks ORDER BY id').all().map(b => ({ ...b, done: !!b.done }));
function addGiftBlock(name, month, person) { db.prepare('INSERT INTO gift_blocks (name, month, person_id, created_at) VALUES (?, ?, ?, ?)').run(name, month, person, now()); return giftBlocks(); }
function updateGiftBlock(id, f) {
  if ('name' in f) db.prepare('UPDATE gift_blocks SET name = ? WHERE id = ?').run(f.name, id);
  if ('month' in f) db.prepare('UPDATE gift_blocks SET month = ? WHERE id = ?').run(f.month, id);
  if ('done' in f) db.prepare('UPDATE gift_blocks SET done = ? WHERE id = ?').run(f.done ? 1 : 0, id);
  return giftBlocks();
}
// deleting an occasion: what was chosen for it goes back to that person's ideas
function deleteGiftBlock(id) { db.prepare('UPDATE items SET gift_for = NULL, bought = 0 WHERE gift_for = ?').run(id); db.prepare('DELETE FROM gift_blocks WHERE id = ?').run(id); return giftBlocks(); }

// the people you give to; each gets the colour family used least so far
const GIFT_COLORS = ['pink', 'blue', 'green', 'yellow', 'purple', 'orange', 'teal', 'red'];
const giftPeople = () => db.prepare('SELECT id, name, color, created_at FROM gift_people ORDER BY id').all();
function nextGiftColor() {
  const used = {}; giftPeople().forEach(p => { used[p.color] = (used[p.color] || 0) + 1; });
  return GIFT_COLORS.slice().sort((a, b) => (used[a] || 0) - (used[b] || 0) || GIFT_COLORS.indexOf(a) - GIFT_COLORS.indexOf(b))[0];
}
function addGiftPerson(name, color) { db.prepare('INSERT INTO gift_people (name, color, created_at) VALUES (?, ?, ?)').run(name, color || nextGiftColor(), now()); return giftPeople(); }
function updateGiftPerson(id, f) { if ('name' in f) db.prepare('UPDATE gift_people SET name = ? WHERE id = ?').run(f.name, id); return giftPeople(); }
// deleting a person: their ideas and chosen gifts go to Unassigned, their occasions go
function deleteGiftPerson(id) {
  db.prepare('UPDATE items SET gift_person = NULL, gift_for = NULL, bought = 0 WHERE gift_person = ? OR gift_for IN (SELECT id FROM gift_blocks WHERE person_id = ?)').run(id, id);
  db.prepare('DELETE FROM gift_blocks WHERE person_id = ?').run(id);
  db.prepare('DELETE FROM gift_people WHERE id = ?').run(id);
}

// One-time move (10 Dec 2026): a block used to be "a person or an occasion" in one name ("xmas: jure",
// "miša bday"). Split each into a person and an occasion; bought gifts stay chosen for it, the rest become
// that person's ideas. A copy of the file is kept in backups first.
if (db.prepare('SELECT COUNT(*) c FROM gift_people').get().c === 0 && db.prepare('SELECT COUNT(*) c FROM gift_blocks WHERE person_id IS NULL').get().c > 0) {
  try { fs.mkdirSync(path.join(DATA_DIR, 'backups'), { recursive: true }); db.exec(`VACUUM INTO '${path.join(DATA_DIR, 'backups', 'braindump-before-gift-people-' + now() + '.db').replace(/'/g, "''")}'`); } catch (e) { console.error('Gift move backup failed:', e.message); }
  const OCC = [[/secret\s*santa/i, 'Secret santa'], [/\b(xmas|christmas|božič)\b/i, 'Christmas'], [/\b(bday|birthday|rojstni\s*dan)\b/i, 'Birthday']];
  const COLOR = { 'miša': 'pink', 'luci': 'blue', 'jure': 'green', 'mami': 'yellow', 'pia': 'purple' };
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  const byName = {};
  db.exec('BEGIN');
  try {
    for (const b of giftBlocks().filter(x => x.person_id == null)) {
      let occ = '', rest = b.name || '';
      for (const [re, label] of OCC) if (re.test(rest)) { occ = label; rest = rest.replace(re, ' '); break; }
      const who = rest.replace(/[:,·-]/g, ' ').replace(/\s+/g, ' ').trim() || occ || 'Someone';
      const key = who.toLowerCase();
      if (!byName[key]) { addGiftPerson(cap(who), COLOR[key]); byName[key] = giftPeople().slice(-1)[0].id; }
      const pid = byName[key];
      db.prepare('UPDATE gift_blocks SET person_id = ?, name = ? WHERE id = ?').run(pid, who === occ ? '' : occ, b.id);
      db.prepare('UPDATE items SET gift_person = ? WHERE gift_for = ?').run(pid, b.id);
      db.prepare('UPDATE items SET gift_for = NULL WHERE gift_for = ? AND bought = 0').run(b.id);
      db.prepare('UPDATE items SET bought = 0 WHERE gift_for = ?').run(b.id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); console.error('Gift move failed, nothing changed:', e.message); }
}

// Lines for the Map: links you made, shared tags, and shared Claude keywords.
function graph() {
  const items = allItems().filter(i => !APART.has(i.source));
  const edges = new Map();
  const add = (a, b, why) => {
    if (a === b) return;
    const k = a < b ? a + '-' + b : b + '-' + a;
    const e = edges.get(k) || { a: Math.min(a, b), b: Math.max(a, b), why: [] };
    if (!e.why.includes(why)) e.why.push(why);
    edges.set(k, e);
  };
  items.forEach(i => i.links.forEach(l => add(i.id, l, 'link')));
  const byTag = {};
  items.forEach(i => i.tags.forEach(t => (byTag[t] = byTag[t] || []).push(i.id)));
  Object.values(byTag).forEach(ids => { if (ids.length <= 40) ids.forEach((a, x) => ids.slice(x + 1).forEach(b => add(a, b, 'tag'))); });
  const kw = items.map(i => ({ id: i.id, set: new Set(norm(i.keywords).split(/[\s,]+/).filter(w => w.length > 3)) }));
  for (let x = 0; x < kw.length; x++) for (let y = x + 1; y < kw.length; y++) {
    let n = 0; kw[x].set.forEach(w => { if (kw[y].set.has(w)) n++; });
    if (n >= 3) add(kw[x].id, kw[y].id, 'meaning');
  }
  return { nodes: items.map(i => ({ id: i.id, title: i.title, kind: i.kind, area_id: i.area_id, areas: i.areas })), edges: [...edges.values()] };
}

reindexAll();

module.exports = { remPrefs, setRemPrefs, remTag, remHorizon, listPrefs, setListPrefs, addSub, updateSub, deleteSub, subParent, db, DATA_DIR, FILES_DIR, norm, getItem, allItems, createItem, updateItem, deleteItem, setTags, setAreas,
  reindex, reindexAll, fuzzySearch, taxonomy, graph, budgets, setBudget, spending, setSpending, giftBlocks, addGiftBlock, updateGiftBlock, deleteGiftBlock, giftPeople, addGiftPerson, updateGiftPerson, deleteGiftPerson, APART, unsortedId, plainBody };
