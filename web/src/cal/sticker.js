// A cut-out picture as a die-cut sticker, by the rules of her own script (cut-out-sticker-images, sticker_tool_v3.py):
// opaque white border of 3% of the longest side, cut in straight scissor lines instead of a smooth outline, holes filled
// with white, a soft low shadow and a tight one. Made on screen when it is needed; nothing extra is saved.

const SIDE = 900, BORDER = .03, CLOSE = 1.6, STRAIGHT = .17, ROUND = 2

// distance of every pixel to the nearest one that is on (squared, exact)
function distance(on, W, H) {
  const INF = 1e12, f = new Float64Array(W * H), n = Math.max(W, H), v = new Int32Array(n), z = new Float64Array(n + 1), a = new Float64Array(n)
  for (let i = 0; i < f.length; i++) f[i] = on[i] ? 0 : INF
  const line = (at, step, len) => {
    for (let q = 0; q < len; q++) a[q] = f[at + q * step]
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity
    for (let q = 1; q < len; q++) {
      let s; do { const p = v[k]; s = (a[q] + q * q - a[p] - p * p) / (2 * q - 2 * p) } while (s <= z[k] && --k > -1)
      v[++k] = q; z[k] = s; z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; f[at + q * step] = (q - v[k]) ** 2 + a[v[k]] }
  }
  for (let x = 0; x < W; x++) line(x, W, H)
  for (let y = 0; y < H; y++) line(y * W, 1, W)
  return f
}
const grow = (m, r, W, H) => { const d = distance(m, W, H); return m.map((_, i) => d[i] <= r * r ? 1 : 0) }
const shrink = (m, r, W, H) => { const d = distance(m.map(x => 1 - x), W, H); return m.map((_, i) => d[i] > r * r ? 1 : 0) }

// the outer edge of every separate piece, walked clockwise
function edges(m, W, H) {
  const seen = new Uint8Array(W * H), out = [], N = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
  const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i]) continue
    const st = [i]; seen[i] = 1; let size = 0
    while (st.length) { const p = st.pop(), x = p % W, y = (p - x) / W; size++; for (const [a, b] of N) { const q = (y + b) * W + x + a; if (at(x + a, y + b) && !seen[q]) { seen[q] = 1; st.push(q) } } }
    const sx = i % W, sy = (i - sx) / W, pts = [[sx, sy]]; let x = sx, y = sy, dir = 0, first = -1
    for (let n = 0; n < W * H; n++) {
      let k = 0; for (; k < 8; k++) { const t = (dir + 6 + k) % 8; if (at(x + N[t][0], y + N[t][1])) { dir = t; break } }
      if (k === 8) break
      if (x === sx && y === sy) { if (first === dir) break; if (first < 0) first = dir }
      x += N[dir][0]; y += N[dir][1]; pts.push([x, y])
    }
    out.push({ pts, size })
  }
  return out
}
// fewer points, joined by straight cuts (Douglas-Peucker on a closed line)
function straight(p, eps) {
  let far = 0, best = -1; p.forEach(([x, y], i) => { const d = (x - p[0][0]) ** 2 + (y - p[0][1]) ** 2; if (d > best) { best = d; far = i } })
  const run = (a, b) => {
    const keep = [], st = [[a, b]]
    while (st.length) {
      const [i, j] = st.pop(), [x1, y1] = p[i], [x2, y2] = p[j % p.length], l = Math.hypot(x2 - x1, y2 - y1) || 1; let m = 0, k = -1
      for (let q = i + 1; q < j; q++) { const d = Math.abs((x2 - x1) * (y1 - p[q][1]) - (x1 - p[q][0]) * (y2 - y1)) / l; if (d > m) { m = d; k = q } }
      if (m > eps) { st.push([i, k], [k, j]) } else keep.push(i)
    }
    return keep.sort((x, y) => x - y)
  }
  return [...run(0, far), ...run(far, p.length)].map(i => p[i])
}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
async function make(src) {
  const img = new Image(); img.src = src; await img.decode()
  const s = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s))
  const r = Math.max(6, Math.round(Math.max(w, h) * BORDER)), pad = Math.ceil(r * (1 + CLOSE)) + 4, W = w + pad * 2, H = h + pad * 2
  const base = canvas(W, H), b = base.getContext('2d', { willReadFrequently: true }); b.imageSmoothingQuality = 'high'; b.drawImage(img, pad, pad, w, h)
  const px = b.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = px[i * 4 + 3] > 40 ? 1 : 0
  if (!m.some(Boolean)) throw new Error('empty')
  const c = r * CLOSE, pieces = edges(shrink(grow(m, r + c, W, H), c, W, H), W, H), big = Math.max(...pieces.map(p => p.size))
  // the paper: straight cuts, only the sharpest corners a little round
  const cut = new Path2D()
  for (const { pts, size } of pieces) {
    if (size < big * .02) continue
    const p = straight(pts, r * STRAIGHT), n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2 + .5, (a[1] + b[1]) / 2 + .5]
    cut.moveTo(...mid(p[n - 1], p[0]))
    for (let i = 0; i < n; i++) cut.arcTo(p[i][0] + .5, p[i][1] + .5, ...mid(p[i], p[(i + 1) % n]), ROUND)
    cut.closePath()
  }
  const flat = canvas(W, H), f = flat.getContext('2d'); f.fillStyle = '#fff'; f.fill(cut); f.drawImage(base, 0, 0)
  // room for the shadow on every side, the same amount, so the sticker stays in the middle
  const room = Math.ceil(r * 1.1), out = canvas(W - (pad - r - 2) * 2 + room * 2, H - (pad - r - 2) * 2 + room * 2), o = out.getContext('2d'), k = room - (pad - r - 2)
  o.shadowColor = 'rgba(30,30,30,.5)'; o.shadowBlur = r * 1.1; o.shadowOffsetX = r * .1; o.shadowOffsetY = r * .35; o.drawImage(flat, k, k)
  o.shadowColor = 'rgba(30,30,30,.35)'; o.shadowBlur = r * .2; o.shadowOffsetX = r * .04; o.shadowOffsetY = r * .08; o.drawImage(flat, k, k)
  const blob = await new Promise(ok => out.toBlob(ok, 'image/png'))
  return URL.createObjectURL(blob)
}

const done = new Map()
export const sticker = src => { if (!done.has(src)) { const p = make(src); done.set(src, p); p.catch(() => done.delete(src)) } return done.get(src) }
