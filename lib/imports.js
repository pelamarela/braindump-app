// Imports for braindump: Apple Notes and Safari bookmarks. No Claude calls here.
// Both functions: importX(createItem, opts?) -> { imported, skipped, error? }
// opts (all optional, mainly for tests):
//   existing: array of items already in braindump (default: db.allItems(), loaded only when needed)
//   raw:      the raw osascript / plutil output (string), skips running the real command
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const SAFARI_FILE = path.join(os.homedir(), 'Library', 'Safari', 'Bookmarks.plist');
const FDA_MESSAGE = 'Terminal or the app that runs the server needs Full Disk Access. Open System Settings, Privacy & Security, Full Disk Access, switch it on, then try again.';

function run(cmd, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 512 * 1024 * 1024, timeout }, (err, stdout, stderr) => {
      if (err) { err.stderr = String(stderr || ''); return reject(err); }
      resolve(String(stdout));
    });
  });
}

function existingItems(opts) {
  if (opts && Array.isArray(opts.existing)) return opts.existing;
  return require('./db').allItems(); // loaded only now, so tests never open the real database
}

const squash = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const noteKey = (title, body) => squash(title) + '\n' + squash(body);

// ---------- Apple Notes ----------

const NOTES_JXA = `
const app = Application('Notes');
const out = [];
const notes = app.notes();
for (let i = 0; i < notes.length; i++) {
  const n = notes[i];
  try {
    let folder = '';
    try { folder = n.container().name(); } catch (e) {}
    let created = null;
    try { created = n.creationDate().getTime(); } catch (e) {}
    out.push({ title: n.name(), body: n.plaintext(), created: created, folder: folder });
  } catch (e) {}
}
JSON.stringify(out);
`;

function notesErrorMessage(err) {
  const text = String((err && (err.stderr || err.message)) || '');
  if (/-1743|not authori[sz]ed|not allowed/i.test(text)) {
    return 'Notes did not allow access. Open System Settings, Privacy & Security, Automation, and allow Terminal (or the app that runs the server) to control Notes, then try again.';
  }
  if (err && (err.killed || err.signal === 'SIGTERM')) {
    return 'Notes took too long to answer. Open the Notes app once, then try again.';
  }
  if (/application isn.t running|can.t get application|-600|-10810/i.test(text)) {
    return 'Could not open the Notes app. Open Notes once, then try again.';
  }
  return 'Could not read Apple Notes. Make sure the Notes app is installed and this app is allowed to control it.';
}

// Takes the raw JSON text from osascript. Pure apart from createItem.
function importNotesFromRaw(raw, createItem, existing) {
  let list;
  try { list = JSON.parse(raw); } catch (e) { return { imported: 0, skipped: 0, error: 'Apple Notes gave an answer that could not be read.' }; }
  if (!Array.isArray(list)) return { imported: 0, skipped: 0, error: 'Apple Notes gave an answer that could not be read.' };

  const seen = new Set(existing.filter(i => i.kind !== 'bookmark').map(i => noteKey(i.title, i.body)));
  let imported = 0, skipped = 0;
  for (const n of list) {
    if (!n) { skipped++; continue; }
    const folder = String(n.folder || '').trim();
    if (/^recently deleted$/i.test(folder)) { skipped++; continue; }
    let text = String(n.body || '').replace(/\r\n?/g, '\n');
    let title = String(n.title || '').trim();
    // Notes plain text starts with the title; keep it only once.
    const lines = text.split('\n');
    if (lines.length && (!title || lines[0].trim() === title)) {
      if (!title) title = lines[0].trim();
      lines.shift();
      text = lines.join('\n');
    }
    const body = text.replace(/^\n+/, '').replace(/\s+$/, '');
    if (!title && !body) { skipped++; continue; }
    if (!title) title = body.split('\n')[0].slice(0, 80);
    const key = noteKey(title, body);
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);
    const item = { kind: 'note', title, body, source: 'notes', is_new: true, tags: folder ? [folder.toLowerCase()] : [] };
    if (Number.isFinite(n.created)) item.created_at = n.created;
    try { createItem(item); imported++; } catch (e) { skipped++; }
  }
  return { imported, skipped };
}

async function importNotes(createItem, opts = {}) {
  let raw = opts.raw;
  if (raw == null) {
    try { raw = await run('osascript', ['-l', 'JavaScript', '-e', NOTES_JXA], 5 * 60 * 1000); }
    catch (err) { return { imported: 0, skipped: 0, error: notesErrorMessage(err) }; }
  }
  return importNotesFromRaw(raw, createItem, existingItems(opts));
}

// ---------- Safari ----------

const GENERIC_FOLDERS = { bookmarksmenu: null, bookmarksbar: 'favorites' };

function folderTag(title, isReadingList) {
  if (isReadingList) return 'reading list';
  const t = String(title || '').trim();
  if (!t) return null;
  const k = t.toLowerCase().replace(/\s+/g, '');
  if (k in GENERIC_FOLDERS) return GENERIC_FOLDERS[k];
  return t.toLowerCase();
}

// Walk the plist (as JSON) and collect { url, title, tag }.
function collectSafari(root) {
  const found = [];
  (function walk(node, tag, inReading) {
    if (!node || typeof node !== 'object') return;
    const type = node.WebBookmarkType;
    if (type === 'WebBookmarkTypeProxy') return; // History etc.
    if (type === 'WebBookmarkTypeLeaf') {
      const url = String(node.URLString || '').trim();
      if (!url) return;
      const title = String((node.URIDictionary && node.URIDictionary.title) || node.Title || '').trim();
      found.push({ url, title, tag, reading: inReading });
      return;
    }
    if (Array.isArray(node.Children)) {
      const isReading = node.Title === 'com.apple.ReadingList';
      const nextReading = inReading || isReading;
      const nextTag = isReading ? 'reading list' : (inReading ? tag : (folderTag(node.Title, false) ?? (node === root ? null : tag)));
      for (const c of node.Children) walk(c, nextTag, nextReading);
    }
  })(root, null, false);
  return found;
}

const urlKey = u => String(u || '').trim().replace(/\/+$/, '').toLowerCase();

// Takes the plist converted to JSON text. Pure apart from createItem.
function importSafariFromRaw(raw, createItem, existing) {
  let root;
  try { root = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return { imported: 0, skipped: 0, error: 'The Safari bookmarks file could not be read.' }; }
  if (!root || typeof root !== 'object') return { imported: 0, skipped: 0, error: 'The Safari bookmarks file could not be read.' };

  return importBookmarkList(collectSafari(root), createItem, existing);
}

function importBookmarkList(list, createItem, existing) {
  const seen = new Set(existing.filter(i => i.url).map(i => urlKey(i.url)));
  let imported = 0, skipped = 0;
  for (const b of list) {
    const k = urlKey(b.url);
    if (seen.has(k)) { skipped++; continue; }
    seen.add(k);
    let title = b.title;
    if (!title) { try { title = new URL(b.url).hostname.replace(/^www\./, ''); } catch (e) { title = b.url; } }
    try {
      createItem({ kind: 'bookmark', title, url: b.url, source: 'safari', is_new: true, tags: b.tag ? [b.tag] : [] });
      imported++;
    } catch (e) { skipped++; }
  }
  return { imported, skipped };
}

const unHtml = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();

// Safari's File > Export > Bookmarks file (Netscape HTML): folders are <H3>, nested in <DL>.
function collectSafariHtml(html) {
  const found = [], stack = [];
  let pending = null;
  const re = /<H3[^>]*>([\s\S]*?)<\/H3>|<DL[^>]*>|<\/DL>|<A\s[^>]*?HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>/gi;
  let m;
  while ((m = re.exec(html))) {
    const t = m[0].toUpperCase();
    if (m[1] !== undefined) pending = unHtml(m[1]);
    else if (t.startsWith('<DL')) { stack.push(pending); pending = null; }
    else if (t.startsWith('</DL')) stack.pop();
    else {
      const url = unHtml(m[2]);
      if (!/^https?:/i.test(url)) continue;
      const folder = [...stack].reverse().find(f => f);
      const reading = stack.some(f => /^reading list$/i.test(f || ''));
      found.push({ url, title: unHtml(m[3]), tag: reading ? 'reading list' : (folder ? folderTag(folder, false) : null) });
    }
  }
  return found;
}

// A file the user picked: Safari's exported HTML, or a Bookmarks.plist copy (binary or XML).
async function importSafariFile(buf, createItem, opts = {}) {
  const head = buf.slice(0, 4096).toString('latin1');
  const existing = existingItems(opts);
  if (/<(!DOCTYPE NETSCAPE|DL|A\s)/i.test(head) || /<A\s+HREF=/i.test(buf.toString('utf8'))) {
    return importBookmarkList(collectSafariHtml(buf.toString('utf8')), createItem, existing);
  }
  if (/^bplist|<\?xml|<plist/i.test(head)) {
    const tmp = path.join(os.tmpdir(), 'braindump-bookmarks-' + process.pid + '-' + Date.now() + '.plist');
    require('node:fs').writeFileSync(tmp, buf);
    try {
      const raw = await run('plutil', ['-convert', 'json', '-o', '-', tmp], 60 * 1000);
      return importSafariFromRaw(raw, createItem, existing);
    } catch (e) {
      return { imported: 0, skipped: 0, error: 'That file could not be read as Safari bookmarks.' };
    } finally { try { require('node:fs').unlinkSync(tmp); } catch (e) {} }
  }
  return { imported: 0, skipped: 0, error: 'That file is not a Safari bookmarks file. Use File, Export, Bookmarks in Safari.' };
}

async function importSafari(createItem, opts = {}) {
  let raw = opts.raw;
  if (raw == null) {
    try { raw = await run('plutil', ['-convert', 'json', '-o', '-', opts.file || SAFARI_FILE], 60 * 1000); }
    catch (err) {
      const text = String((err && (err.stderr || err.message)) || '');
      if (/no such file|doesn.t exist|not found/i.test(text) && !/not permitted|permission/i.test(text)) {
        return { imported: 0, skipped: 0, error: 'Safari bookmarks file was not found on this Mac.' };
      }
      return { imported: 0, skipped: 0, error: FDA_MESSAGE };
    }
  }
  return importSafariFromRaw(raw, createItem, existingItems(opts));
}

module.exports = { importNotes, importSafari, importSafariFile, collectSafariHtml, importNotesFromRaw, importSafariFromRaw, collectSafari };
