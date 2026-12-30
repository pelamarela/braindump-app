import { useEffect, useReducer } from 'react'

// Work tasks in the schedule, from the shared file (lib/work.js). Only for looking: no ticking, editing, moving or deleting.
// The file is checked every minute. When it can't be read, the last version stays, also after a restart (kept on this Mac only).
const KEY = 'bd-work', EVERY = 60000
export const STATUS = { open: 'Open', prog: 'In progress', wait: 'Waiting', done: 'Done' }

let tasks = []; try { const l = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(l)) tasks = l } catch { /* ignore */ }
let last = JSON.stringify(tasks), started = false
const subs = new Set()

async function check() {
  try {
    const r = await fetch('/api/work', { cache: 'no-store' }); if (!r.ok) return
    const l = (await r.json()).tasks, s = JSON.stringify(l); if (!Array.isArray(l) || s === last) return
    tasks = l; last = s
    try { localStorage.setItem(KEY, s) } catch { /* ignore */ }
    subs.forEach(f => f())
  } catch { /* the last version stays */ }
}
export function startWork() {
  if (started) return
  started = true; check(); setInterval(check, EVERY); addEventListener('focus', check)
}
export function useWork() {
  const [, redraw] = useReducer(x => x + 1, 0)
  useEffect(() => {
    subs.add(redraw)
    startWork()
    return () => { subs.delete(redraw) }
  }, [])
}
export const workOn = k => tasks.filter(t => t.days.includes(k))
