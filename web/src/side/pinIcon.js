// Every pinned item has an icon of its own, picked at random from this batch and then kept (on this Mac), so pins can be told
// apart in the collapsed column. Her rule (30 Dec 2026): never the same icon twice. That is why nothing here is also used by the
// rest of the side column, the lists (rem/data.js), the events or another page: keep it so when adding one.
export const BATCH = ['apple', 'banana', 'grape', 'carrot', 'ice-cream-cone', 'donut', 'lollipop', 'popcorn', 'sandwich', 'egg-fried', 'cup-soda',
  'cat', 'dog', 'squirrel', 'snail', 'bug', 'rat', 'egg', 'flower', 'flower-2', 'tree-pine', 'wheat', 'nut',
  'flame', 'droplet', 'rainbow', 'tornado', 'waves', 'orbit', 'earth', 'satellite', 'bot', 'brain', 'skull', 'eye',
  'bike', 'bus', 'tractor', 'ship', 'castle', 'ferris-wheel', 'lighthouse', 'fence', 'sofa', 'bath', 'armchair', 'shower-head',
  'brush', 'camera', 'clapperboard', 'piano', 'microscope', 'magnet', 'hammer', 'wrench', 'axe', 'sword', 'shield', 'dices',
  'gamepad-2', 'trophy', 'medal', 'volleyball', 'party-popper', 'wand-sparkles', 'shirt', 'glasses', 'hourglass', 'compass', 'binoculars', 'backpack', 'mailbox', 'megaphone', 'plug']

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
