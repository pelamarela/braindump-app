// The week's day shapes: one per weekday, 72 wide and as tall as that day. Corners, scallops and waves keep
// their size and only get more of them, so nothing is ever stretched.
const W = 72
const arch = H => `M36 0a36 36 0 0 1 36 36V${H - 10}a10 10 0 0 1 -10 10H10a10 10 0 0 1 -10 -10V36a36 36 0 0 1 36 -36Z`
const ticket = H => { const m = H / 2; return `M10 0H62a10 10 0 0 1 10 10V${m - 6}a6 6 0 0 0 0 12V${H - 10}a10 10 0 0 1 -10 10H10a10 10 0 0 1 -10 -10V${m + 6}a6 6 0 0 0 0 -12V10a10 10 0 0 1 10 -10Z` }
const bubble = H => { const b = H - 10; return `M12 0H60a12 12 0 0 1 12 12V${b - 12}a12 12 0 0 1 -12 12H30L16 ${H}V${b}H12a12 12 0 0 1 -12 -12V12a12 12 0 0 1 12 -12Z` }
const pill = H => `M36 0a36 36 0 0 1 36 36V${H - 36}a36 36 0 0 1 -72 0V36a36 36 0 0 1 36 -36Z`
function wavy(H, A = 1.9) {
  const r = W / 2 - A, s = H - W, half = Math.PI * r, len = 2 * half + 2 * s, k = Math.round(len / 13.4), n = k * 10
  return 'M' + Array.from({ length: n }, (_, i) => {
    const q = len * i / n, off = A * Math.cos(2 * Math.PI * k * i / n)
    let x, y, nx, ny
    if (q < half) { const a = Math.PI + q / r; nx = Math.cos(a); ny = Math.sin(a); x = 36 + r * nx; y = 36 + r * ny }
    else if (q < half + s) { x = 36 + r; y = 36 + q - half; nx = 1; ny = 0 }
    else if (q < 2 * half + s) { const a = (q - half - s) / r; nx = Math.cos(a); ny = Math.sin(a); x = 36 + r * nx; y = H - 36 + r * ny }
    else { x = 36 - r; y = H - 36 - (q - 2 * half - s); nx = -1; ny = 0 }
    return `${(x + off * nx).toFixed(1)} ${(y + off * ny).toFixed(1)}`
  }).join('L') + 'Z'
}
function scallop(H, p = 6) {
  const k = 5, a = (W - 2 * p) / k, m = Math.round((H - 2 * p) / a), b = (H - 2 * p) / m
  return `M${p} ${p}` + [[a, 0, k, a / 2], [0, b, m, b / 2], [-a, 0, k, a / 2], [0, -b, m, b / 2]].map(([x, y, n, r]) => `a${r} ${r} 0 0 1 ${x} ${y}`.repeat(n)).join('') + 'Z'
}
function clover(H, p = 7) {
  const m = Math.max(2, Math.round((H - 2 * p) / 30)), b = (H - 2 * p) / m, r = b * 0.7
  return `M${p} ${p}` + 'a19.5 19.5 0 0 1 29 0'.repeat(2) + `a${r} ${r} 0 0 1 0 ${b}`.repeat(m) + 'a19.5 19.5 0 0 1 -29 0'.repeat(2) + `a${r} ${r} 0 0 1 0 ${-b}`.repeat(m) + 'Z'
}
const SHAPES = [arch, ticket, wavy, bubble, scallop, pill, clover] // Monday first

// one watcher for all of them; it only sets the outline, so nothing re-renders
const draw = el => { const h = el.clientHeight; if (h) el.firstChild.setAttribute('d', SHAPES[+el.dataset.day](Math.max(W, h))) }
const watcher = new ResizeObserver(es => es.forEach(e => draw(e.target)))
const watch = el => { if (!el) return; draw(el); watcher.observe(el); return () => watcher.unobserve(el) }
export const DayShape = ({ day }) => <svg className="dshape" data-day={day} aria-hidden="true" ref={watch}><path /></svg>
