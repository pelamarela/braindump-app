// One-off: copies the attachments (images, files) of Apple Notes into notes already imported into braindump.
// Run with the braindump server running:  node scripts/notes-attachments.js
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const capture = require('../lib/capture');
const PORT = process.env.PORT || 4173;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-att-'));

const JXA = `
const app = Application('Notes'); app.includeStandardAdditions = true;
const out = []; const notes = app.notes(); let k = 0;
for (let i = 0; i < notes.length; i++) {
  const n = notes[i];
  try {
    let folder = ''; try { folder = n.container().name(); } catch (e) {}
    if (/^recently deleted$/i.test(folder)) continue;
    const at = n.attachments(); if (!at.length) continue;
    const files = [];
    for (let j = 0; j < at.length; j++) {
      try {
        const name = at[j].name(); const ext = (name.match(/\\.[A-Za-z0-9]{1,6}$/) || [''])[0];
        const p = '${TMP}/' + (k++) + ext;
        app.save(at[j], { in: Path(p) });
        files.push({ name: name, path: p });
      } catch (e) {}
    }
    if (files.length) out.push({ title: n.name(), created: n.creationDate().getTime(), files: files });
  } catch (e) {}
}
JSON.stringify(out);`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = (m, u, b) => fetch('http://127.0.0.1:' + PORT + u, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) }).then(r => r.json());

execFile('osascript', ['-l', 'JavaScript', '-e', JXA], { maxBuffer: 512 * 1024 * 1024, timeout: 20 * 60 * 1000 }, async (err, stdout) => {
  if (err) { console.error('Notes read failed:', String(err.stderr || err.message).slice(0, 300)); process.exit(1); }
  const notes = JSON.parse(stdout);
  const { items } = await api('GET', '/api/state');
  let done = 0, missing = 0, files = 0;
  for (const n of notes) {
    const it = items.find(i => i.source === 'notes' && Math.abs(i.created_at - n.created) < 2000 && i.title.trim() === String(n.title).trim())
      || items.find(i => i.source === 'notes' && i.title.trim() === String(n.title).trim());
    if (!it) { missing++; continue; }
    if ((it.body || '').includes('/files/')) continue;
    let html = it.body.startsWith('<!--rte-->') ? it.body.slice(10) : it.body.split('\n').map(l => `<div>${l ? esc(l) : '<br>'}</div>`).join('');
    for (const f of n.files) {
      try {
        const r = capture.saveAttachment(fs.readFileSync(f.path), f.name, '');
        html += r.image ? `<div><img src="/files/${r.file}"></div>` : `<div><a class="att" href="/files/${r.file}" download="${esc(f.name)}" target="_blank">${esc(f.name)}</a></div>`;
        files++;
      } catch (e) {}
    }
    await api('PATCH', '/api/items/' + it.id, { body: '<!--rte-->' + html });
    done++;
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(JSON.stringify({ notes_with_attachments: notes.length, updated: done, files, not_found: missing }));
});
