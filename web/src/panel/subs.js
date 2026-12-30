import { L } from '../core/start.js'
import { isRem } from '../rem/data.js'

// Adding, changing and removing a subtask. A task's subtasks have their own table; a reminder's are kept in braindump next to
// its tags (Reminders gives apps no way to its own subtasks).
export async function subCall(id, method, sub, f) {
  const X = L()
  if (!isRem(id)) return X.api(method, sub ? '/api/subtasks/' + sub : '/api/subtasks', method === 'POST' ? { parent_id: id, ...f } : f)
  const i = X.item(id); if (!i) return
  const now = i.subs, subs = method === 'POST' ? [...now, { id: Math.max(0, ...now.map(x => x.id)) + 1, title: '', body: '', done: false, ...f }]
    : method === 'DELETE' ? now.filter(x => x.id !== sub) : now.map(x => x.id === sub ? { ...x, ...f } : x)
  await X.patch(id, { subs }); return { subs }
}
