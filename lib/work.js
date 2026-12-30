// Work tasks for the schedule, from one shared file next to this project (she decided, 29 Dec 2026). Only ever read:
// nothing here writes to it, and its contents are never saved in braindump's data. BRAINDUMP_WORK points a test at a made-up file.
const fs = require('node:fs');
const path = require('node:path');

const FILE = process.env.BRAINDUMP_WORK || path.join(__dirname, '..', '..', '..', 'shared-schedule', 'schedule.json');
const STATUS = new Set(['open', 'prog', 'wait', 'done']);
const text = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
const status = v => STATUS.has(v) ? v : 'open';

async function read() {
  const o = JSON.parse(await fs.promises.readFile(FILE, 'utf8'));
  if (!o || !Array.isArray(o.tasks)) throw new Error('No tasks in the file');
  return o.tasks.filter(t => t && t.id != null).map(t => ({
    id: text(t.id), number: text(t.number), title: text(t.title), project: text(t.project), topic: text(t.topic), status: status(t.status),
    days: [...new Set((Array.isArray(t.days) ? t.days : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))],
    subtasks: (Array.isArray(t.subtasks) ? t.subtasks : []).filter(Boolean).map(s => ({ id: text(s.id), title: text(s.title), status: status(s.status) })),
  }));
}

async function handle(req, res, url, { send }) {
  if (url.pathname !== '/api/work') return false;
  if (req.method !== 'GET') { send(res, 405, { error: 'Work tasks can only be read' }); return true; }
  // missing or half-written: the page keeps what it had
  try { send(res, 200, { tasks: await read() }); } catch { send(res, 503, { error: 'The work tasks can’t be read right now' }); }
  return true;
}
module.exports = { handle };
