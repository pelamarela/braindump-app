import ART from './pinArt.json'

// Every pinned item has an icon of its own, picked at random from this batch and then kept (on this Mac), so pins can be told
// apart in the collapsed column. They are drawn like the star they replace: yellow with a black outline, no circle behind.
// Her rule (30 Dec 2026): never the same icon twice. That is why nothing in pinArt.json is also used by the rest of the side
// column, the lists (rem/data.js), the events or another page. The drawings are Lucide's; a new one has to look good filled in.
export const BATCH = Object.keys(ART)
export const art = n => ART[n]

const KEY = 'bd-pin-icons'
let given = null
// pins: every pinned item -> Map of id to icon name
export function pinIcons(pins, any = Math.random) {
  if (!given) try { given = JSON.parse(localStorage.getItem(KEY)) || {} } catch { given = {} }
  const out = new Map(), used = new Set(), was = JSON.stringify(given)
  for (const i of pins) { const n = given[i.id]; if (BATCH.includes(n) && !used.has(n)) { out.set(i.id, n); used.add(n) } }
  for (const i of pins) {
    if (out.has(i.id)) continue
    // first the ones nobody has had, then those of items that are no longer pinned
    const kept = new Set(Object.values(given)), free = BATCH.filter(n => !used.has(n)), fresh = free.filter(n => !kept.has(n)), from = fresh.length ? fresh : free
    const n = from[Math.floor(any() * from.length)]; if (!n) break // more pins than icons: those keep the star
    for (const k in given) if (given[k] === n) delete given[k]
    given[i.id] = n; out.set(i.id, n); used.add(n)
  }
  if (JSON.stringify(given) !== was) try { localStorage.setItem(KEY, JSON.stringify(given)) } catch { /* ignore */ }
  return out
}
