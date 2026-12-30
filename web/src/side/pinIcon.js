import ART from './pinArt.json'

// Every pinned item has an icon and a colour of its own, picked at random once and then kept (on this Mac).
// They are drawn like the star they replace: filled, with a black outline, no circle behind.
// Her rules (30 Dec 2026): different icons AND different colours, never the same icon twice. A colour comes back only once all
// eight are in use, and never on two pins next to each other. Each icon has the colours that suit it.
// The drawings (pinArt.json) are Lucide's; a new one has to look good filled in, at 14 px.
export const COLOURS = ['pink', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple']
export const SUITS = {
  heart: 'pink red purple', flower: 'pink purple yellow blue red', moon: 'yellow blue purple', cloud: 'blue pink purple', crown: 'yellow pink purple',
  rocket: 'red blue orange teal', cherry: 'red pink', ghost: 'purple blue teal pink green', gem: 'blue pink teal purple green', clover: 'green teal',
  sailboat: 'blue red teal orange', umbrella: 'red purple blue teal pink', rabbit: 'pink orange purple blue', fish: 'orange blue teal', bird: 'blue yellow red teal',
  turtle: 'green teal', cat: 'orange yellow purple', snail: 'orange green pink', candy: 'pink purple red teal', cookie: 'orange yellow', pizza: 'yellow orange red',
  donut: 'pink purple orange', apple: 'red green', 'ice-cream-cone': 'pink teal green orange', citrus: 'orange yellow red', carrot: 'orange', grape: 'purple',
  rainbow: 'purple pink blue', 'tree-pine': 'green teal', leaf: 'green', feather: 'blue teal purple', mountain: 'green blue purple', shell: 'pink orange',
  flame: 'orange red', zap: 'yellow orange', lightbulb: 'yellow', sparkle: 'teal blue purple', balloon: 'red blue pink purple', cupcake: 'pink purple',
  lollipop: 'pink purple red teal', popcorn: 'red yellow', trophy: 'yellow orange', 'gamepad-2': 'purple blue pink', camera: 'blue teal red pink', puzzle: 'green blue purple orange', shirt: 'blue green teal pink',
}
for (const k in SUITS) SUITS[k] = SUITS[k].split(' ')
export const art = n => ART[n]

const KEY = 'bd-pins'
let given = null
// pins: every pinned item, in order; taken: icons your lists have now -> Map of id to { icon, colour }
export function pinIcons(pins, taken = [], any = Math.random) {
  if (!given) try { given = JSON.parse(localStorage.getItem(KEY)) || {} } catch { given = {} }
  const was = JSON.stringify(given), out = new Map(), icons = new Set(taken), n = pins.length, col = {}
  const pick = list => list[Math.floor(any() * list.length)]
  const next = k => [pins[k - 1], pins[k + 1]].map(p => p && out.has(p.id) && out.get(p.id).colour)
  const fits = (c, k) => n <= COLOURS.length ? !col[c] : !next(k).includes(c)
  const put = (i, icon, colour) => { out.set(i.id, { icon, colour }); icons.add(icon); col[colour] = (col[colour] || 0) + 1; given[i.id] = [icon, colour] }
  // what they already have stays
  pins.forEach((i, k) => { const [a, c] = given[i.id] || []; if (SUITS[a] && SUITS[a].includes(c) && !icons.has(a) && fits(c, k)) put(i, a, c) })
  pins.forEach((i, k) => {
    if (out.has(i.id)) return
    const free = Object.keys(SUITS).filter(a => !icons.has(a)), can = COLOURS.filter(c => free.some(a => SUITS[a].includes(c)))
    if (!can.length) return // more pins than icons: those keep the star
    const ok = can.filter(c => fits(c, k)), from = ok.length ? ok : can, least = Math.min(...from.map(c => col[c] || 0))
    const colour = pick(from.filter(c => (col[c] || 0) === least))
    put(i, pick(free.filter(a => SUITS[a].includes(colour))), colour)
  })
  if (JSON.stringify(given) !== was) try { localStorage.setItem(KEY, JSON.stringify(given)); localStorage.removeItem('bd-pin-icons') } catch { /* ignore */ }
  return out
}
