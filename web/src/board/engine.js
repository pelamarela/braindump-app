import { __late } from '../core/late.js'
import { B, KIND_NAME, S, api, esc, flushBoard, fmtDate, grad, hueOf, item, leaveBoard, openBoard, openItem, render, saveBoardSoon, startPoll } from '../core/app.js'
import { renderSide } from '../core/layout.js'
import { tok, fam, font } from '../design/tokens.js'

/* Board canvas: free-form canvas for braindump. Hands over from app.js via BoardApp.mount(B). */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const FONTS = {
    sans: font('ui'),
    serif: 'Georgia,"Times New Roman",serif',
    mono: 'ui-monospace,"SF Mono",Menlo,Consolas,monospace',
    hand: '"Caveat","Bradley Hand","Segoe Print","Comic Sans MS",cursive'
  };
  const FONT_NAMES = { sans: 'Sans', serif: 'Serif', mono: 'Mono', hand: 'Handwritten' };
  const SIZES = [12, 14, 16, 18, 24, 32, 48, 64, 96];
  const C = { ink: tok('ink'), muted: tok('muted'), card: tok('card'), page: tok('page'), soft: tok('soft'), hair: tok('hair'), line: tok('line'), note: tok('sticky'), frame: tok('soft'), shape: fam('green', 'light'), shapeLine: fam('green', 'dark') };
  const R = { ui: parseFloat(tok('radius-ui')), row: parseFloat(tok('radius-row')), none: 0 };
  const PASTEL = [tok('sticky'), ...['orange', 'pink', 'purple', 'blue', 'green', 'grey'].map(f => fam(f, 'light'))];
  const FILLS = [tok('card')].concat(PASTEL, [fam('orange', 'base'), fam('yellow', 'base'), fam('green', 'base'), fam('green', 'dark'), fam('blue', 'base'), tok('ink')]);
  const INK = [tok('ink'), tok('muted'), fam('orange', 'base'), fam('yellow', 'base'), fam('green', 'base'), fam('green', 'dark'), fam('teal', 'base'), fam('blue', 'base'), fam('purple', 'base'), fam('pink', 'dark'), tok('card')];
  const PEN_COLORS = [tok('ink'), fam('green', 'dark'), fam('orange', 'base'), fam('blue', 'base'), fam('yellow', 'base')];
  const PEN_W = [2, 4, 8];
  const SW_OPTS = [0, 1, 2, 4, 6, 10];
  const STICKERS = {
    Faces: ['😀', '😂', '😍', '😎', '🤔', '😴', '🥳', '😭', '😡', '🤯', '🙃', '😇'],
    Hands: ['👍', '👎', '👏', '🙌', '🙏', '💪', '✌️', '👌', '👋', '🤝', '☝️', '👀'],
    Symbols: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💔', '✨', '⭐', '🔥', '💯', '✅', '❌', '❓', '❗', '💡'],
    Nature: ['🌱', '🌿', '🌸', '🌻', '🌲', '🌈', '☀️', '🌙', '⛅', '❄️', '🌊', '🍀'],
    Food: ['☕', '🍕', '🍎', '🍰', '🍷', '🥑', '🍓', '🍪', '🥐', '🍜', '🍫', '🥂'],
    Objects: ['📌', '📎', '📷', '🎧', '💻', '📱', '📚', '✏️', '🎁', '🏠', '🛍️', '🔑'],
    Travel: ['✈️', '🚗', '🚲', '🏖️', '⛰️', '🗺️', '🧳', '🏝️', '🌍', '🚆', '⛵', '🎒']
  };
  const DEF = {
    note: { w: 180, h: 180, size: 14 }, text: { size: 18 }, img: { w: 200, h: 200 }, link: { w: 200, size: 14 },
    shape: { w: 160, h: 110, size: 16 }, sticker: { w: 96, h: 96 }, frame: { w: 360, h: 260 },
    item: { w: 220, h: 240 }, board: { w: 200, h: 150 }, swatch: { w: 44, h: 44 }
  };
  const AUTOH = { note: 1, text: 1, link: 1 };
  const TEXTABLE = { note: 1, text: 1, shape: 1, link: 1 };
  const FILLABLE = { note: 1, text: 1, shape: 1, frame: 1 };
  const MINW = 24;

  let X = null; // active board context
  const nav = { stack: [], keep: false };
  let clip = null, clipN = 0;
  const previews = {};

  const rad = d => d * Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const rot2 = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  const r1 = v => Math.round(v * 10) / 10;
  const q = (s, r) => (r || document).querySelector(s);
  const ic = (d, w) => `<svg width="${w || 16}" height="${w || 16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    left: ic('<path d="M4 6h16M4 12h10M4 18h14"/>'), center: ic('<path d="M4 6h16M7 12h10M5 18h14"/>'), right: ic('<path d="M4 6h16M10 12h10M6 18h14"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    unlock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7-2.6"/>'),
    trash: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    undo: ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', 15), redo: ic('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', 15),
    fit: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 15),
    lib: ic('<rect x="4" y="4" width="6" height="16" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="14" width="7" height="6" rx="1.5"/>', 15),
    exp: ic('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 15),
    rect: ic('<rect x="4" y="5" width="16" height="14" rx="2"/>', 18), ellipse: ic('<ellipse cx="12" cy="12" rx="8" ry="7"/>', 18),
    triangle: ic('<path d="M12 5 20 19H4z"/>', 18), line: ic('<path d="M5 19 19 5"/>', 18), arrow: ic('<path d="M5 19 19 5M10 5h9v9"/>', 18),
    curve: ic('<path d="M4 18C4 8 20 16 20 6"/>', 16), straight: ic('<path d="M4 18 20 6"/>', 16), head: ic('<path d="M4 12h15M14 6l6 6-6 6"/>', 16)
  };

  /* ---------- context ---------- */
  function cx() {
    if (X && (X.B !== B || !X.vp.isConnected)) { X = null; }
    return X;
  }
  const byId = id => X.B.els.find(e => e.id === id);
  const els = () => X.B.els;

  /* ---------- geometry ---------- */
  const ctr = e => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });
  function pts4(e) {
    const c = ctr(e), a = rad(e.rot || 0), hw = e.w / 2, hh = e.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => { const r = rot2(x, y, a); return { x: c.x + r.x, y: c.y + r.y }; });
  }
  function boxOf(e) {
    if (e.t === 'conn') {
      const g = connPts(e), m = (e.sw || 2) + 6;
      return { l: Math.min(g.a.x, g.b.x) - m, t: Math.min(g.a.y, g.b.y) - m, r: Math.max(g.a.x, g.b.x) + m, b: Math.max(g.a.y, g.b.y) + m };
    }
    const p = pts4(e);
    return { l: Math.min(...p.map(a => a.x)), t: Math.min(...p.map(a => a.y)), r: Math.max(...p.map(a => a.x)), b: Math.max(...p.map(a => a.y)) };
  }
  function union(list) {
    const b = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
    list.forEach(x => { b.l = Math.min(b.l, x.l); b.t = Math.min(b.t, x.t); b.r = Math.max(b.r, x.r); b.b = Math.max(b.b, x.b); });
    return b;
  }
  const hits = (a, b) => a.l <= b.r && a.r >= b.l && a.t <= b.b && a.b >= b.t;
  function inside(e, p) {
    const c = ctr(e), l = rot2(p.x - c.x, p.y - c.y, -rad(e.rot || 0));
    return Math.abs(l.x) <= e.w / 2 && Math.abs(l.y) <= e.h / 2;
  }

  /* ---------- connectors ---------- */
  function endRef(c, end) {
    const r = c[end];
    if (r && r.id != null) { const t = byId(r.id); if (t && t.t !== 'conn') return { el: t }; }
    return { pt: { x: (r && r.x) || 0, y: (r && r.y) || 0 } };
  }
  function boundary(el, target) {
    const c = ctr(el), a = rad(el.rot || 0), l = rot2(target.x - c.x, target.y - c.y, -a);
    const hw = el.w / 2, hh = el.h / 2;
    let t;
    if (el.t === 'shape' && el.shape === 'ellipse') t = 1 / Math.max(1e-6, Math.hypot(l.x / hw, l.y / hh));
    else t = 1 / Math.max(1e-6, Math.abs(l.x) / hw, Math.abs(l.y) / hh);
    if (t >= 1) return c;
    const p = rot2(l.x * t, l.y * t, a);
    return { x: c.x + p.x, y: c.y + p.y };
  }
  function normalOut(el, p) {
    const c = ctr(el), a = rad(el.rot || 0), l = rot2(p.x - c.x, p.y - c.y, -a);
    const n = Math.abs(l.x) / (el.w / 2) > Math.abs(l.y) / (el.h / 2) ? { x: Math.sign(l.x) || 1, y: 0 } : { x: 0, y: Math.sign(l.y) || 1 };
    return rot2(n.x, n.y, a);
  }
  function connPts(c) {
    const A = endRef(c, 'from'), Bn = endRef(c, 'to');
    const ca = A.el ? ctr(A.el) : A.pt, cb = Bn.el ? ctr(Bn.el) : Bn.pt;
    const a = A.el ? boundary(A.el, cb) : A.pt, b = Bn.el ? boundary(Bn.el, ca) : Bn.pt;
    return { a, b, na: A.el ? normalOut(A.el, a) : null, nb: Bn.el ? normalOut(Bn.el, b) : null };
  }
  function connGeom(c) {
    const g = connPts(c), a = g.a, b = g.b, dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
    let d, tan;
    if (c.curve) {
      const k = Math.max(40, dist * 0.4), ux = dx / dist, uy = dy / dist;
      let c1, c2;
      if (g.na || g.nb) {
        c1 = g.na ? { x: a.x + g.na.x * k, y: a.y + g.na.y * k } : { x: a.x + ux * k, y: a.y + uy * k };
        c2 = g.nb ? { x: b.x + g.nb.x * k, y: b.y + g.nb.y * k } : { x: b.x - ux * k, y: b.y - uy * k };
      } else {
        const px = -uy * dist * 0.25, py = ux * dist * 0.25;
        c1 = { x: a.x + dx / 3 + px, y: a.y + dy / 3 + py }; c2 = { x: a.x + dx * 2 / 3 + px, y: a.y + dy * 2 / 3 + py };
      }
      d = `M${r1(a.x)} ${r1(a.y)}C${r1(c1.x)} ${r1(c1.y)} ${r1(c2.x)} ${r1(c2.y)} ${r1(b.x)} ${r1(b.y)}`;
      tan = { x: b.x - c2.x, y: b.y - c2.y };
    } else { d = `M${r1(a.x)} ${r1(a.y)}L${r1(b.x)} ${r1(b.y)}`; tan = { x: dx, y: dy }; }
    let head = '';
    if (c.arrow) {
      const L = Math.hypot(tan.x, tan.y) || 1, ux = tan.x / L, uy = tan.y / L, s = 9 + (c.sw || 2) * 1.5;
      const bx = b.x - ux * s, by = b.y - uy * s, nx = -uy * s * 0.55, ny = ux * s * 0.55;
      head = `M${r1(b.x)} ${r1(b.y)}L${r1(bx + nx)} ${r1(by + ny)}L${r1(bx - nx)} ${r1(by - ny)}Z`;
    }
    return { d, head, a, b };
  }
  function renderConns() {
    if (!X) return;
    const parts = [];
    for (const c of els()) {
      if (c.t !== 'conn') continue;
      const g = connGeom(c), col = c.stroke || C.ink, sel = X.sel.has(c.id);
      parts.push(`<g data-cid="${c.id}" class="${sel ? 'sel' : ''}"><path class="hit" d="${g.d}"/>${sel ? `<path class="halo" d="${g.d}" style="stroke-width:${(c.sw || 2) + 6}px"/>` : ''}<path d="${g.d}" fill="none" stroke="${col}" stroke-width="${c.sw || 2}" stroke-linecap="round"/>${g.head ? `<path d="${g.head}" fill="${col}" stroke="${col}" stroke-width="1" stroke-linejoin="round"/>` : ''}</g>`);
    }
    X.cn.innerHTML = parts.join('');
  }

  /* ---------- painting ---------- */
  function tcss(e) {
    const d = DEF[e.t] || {};
    const bold = e.bold ? 700 : (e.t === 'text' ? 500 : 400);
    return `font-family:${FONTS[e.font || 'sans']};font-size:${e.size || d.size || 14}px;font-weight:${bold};font-style:${e.italic ? 'italic' : 'normal'};text-align:${e.align || (e.t === 'shape' ? 'center' : 'left')};color:${e.color || C.ink};`;
  }
  function penPath(e) {
    const p = e.pts || []; if (!p.length) return '';
    const sx = e.w0 ? e.w / e.w0 : 1, sy = e.h0 ? e.h / e.h0 : 1;
    const P = p.map(a => [a[0] * sx, a[1] * sy]);
    if (P.length === 1) return `M${r1(P[0][0])} ${r1(P[0][1])}l0.01 0`;
    let d = `M${r1(P[0][0])} ${r1(P[0][1])}`;
    for (let i = 1; i < P.length - 1; i++) {
      const m = [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2];
      d += `Q${r1(P[i][0])} ${r1(P[i][1])} ${r1(m[0])} ${r1(m[1])}`;
    }
    const l = P[P.length - 1];
    return d + `L${r1(l[0])} ${r1(l[1])}`;
  }
  function shapePath(e) {
    const sw = e.sw == null ? 2 : e.sw, w = e.w, h = e.h, o = sw / 2;
    if (e.shape === 'triangle') return `M${r1(w / 2)} ${o}L${r1(w - o)} ${r1(h - o)}L${o} ${r1(h - o)}Z`;
    return '';
  }
  function drawShape(e, n) {
    const s = n.querySelector('svg.sh'); if (!s) return;
    const sw = e.sw == null ? 2 : e.sw, w = e.w, h = e.h, o = sw / 2;
    const fill = e.fill === 'none' ? 'none' : (e.fill || C.shape), stroke = sw ? (e.stroke || C.shapeLine) : 'none';
    let inner;
    if (e.shape === 'ellipse') inner = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(1, w / 2 - o)}" ry="${Math.max(1, h / 2 - o)}"/>`;
    else if (e.shape === 'triangle') inner = `<path d="${shapePath(e)}" stroke-linejoin="round"/>`;
    else inner = `<rect x="${o}" y="${o}" width="${Math.max(1, w - sw)}" height="${Math.max(1, h - sw)}" rx="12"/>`;
    s.setAttribute('width', w); s.setAttribute('height', h);
    s.innerHTML = `<g fill="${fill}" stroke="${stroke}" stroke-width="${sw}">${inner}</g>`;
  }
  function drawPen(e, n) {
    const s = n.querySelector('svg.pn'); if (!s) return;
    s.setAttribute('width', e.w); s.setAttribute('height', e.h);
    s.innerHTML = `<path d="${penPath(e)}" fill="none" stroke="${e.stroke || C.ink}" stroke-width="${e.sw || 4}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function boardPreview(id, cb) {
    if (previews[id] !== undefined) { cb(previews[id]); return; }
    previews[id] = null;
    api('GET', '/api/boards/' + id).then(r => {
      const f = (r && Array.isArray(r.elements) ? r.elements : []).find(x => x.t === 'img' && x.file);
      previews[id] = f ? f.file : '';
      if (cx()) els().forEach(e => { if (e.t === 'board' && e.item_id === id) paint(e); });
    });
  }
  function build(e, n) {
    const t = e.t;
    n.removeAttribute('style');
    let h = '';
    if (TEXTABLE[t]) n.style.cssText = tcss(e);
    if (t === 'note') {
      n.style.background = e.fill || C.note; h = '<div class="t" data-k="txt"></div>';
    } else if (t === 'text') {
      if (e.fill === 'none') { n.style.background = 'transparent'; n.style.border = '1px solid transparent'; n.style.boxShadow = 'none'; }
      else n.style.background = e.fill || C.card;
      h = '<div class="t" data-k="txt"></div>';
    } else if (t === 'link') {
      n.style.background = e.fill && e.fill !== 'none' ? e.fill : C.card;
      h = '<div class="ttl" data-k="txt"></div><div class="s" data-k="sub"></div>';
    } else if (t === 'shape') {
      h = '<svg class="sh"></svg><div class="t" data-k="txt"></div>';
    } else if (t === 'img') {
      h = `<img src="${esc(e.file || '')}" alt="${esc(e.alt || 'Image')}" draggable="false">`;
    } else if (t === 'pen') {
      h = '<svg class="pn"></svg>';
    } else if (t === 'sticker') {
      h = '<span class="em"></span>';
    } else if (t === 'frame') {
      n.style.background = e.fill || C.frame;
      h = '<div class="fh"><span class="t" data-k="txt"></span></div>';
    } else if (t === 'swatch') {
      n.style.background = e.fill || C.line; n.title = e.fill || '';
    } else if (t === 'item') {
      const it = item(e.item_id);
      h = it ? `<div class="ci">${it.image ? `<img src="${esc(it.image)}" alt="" draggable="false">` : `<i style="background:${grad(hueOf(it.id))}"></i>`}</div><div class="cb"><div class="k"></div><div class="ct"></div><div class="cd"></div></div>`
        : '<div class="cb"><div class="ct">Deleted</div></div>';
    } else if (t === 'board') {
      const it = item(e.item_id), pv = previews[e.item_id];
      h = `<div class="ci">${pv ? `<img src="${esc(pv)}" alt="" draggable="false">` : `<i style="background:${grad(hueOf(e.item_id || 1))}"></i>`}</div><div class="cb"><div class="k">Board</div><div class="ct"></div></div>`;
      if (pv === undefined && it) boardPreview(e.item_id, () => {});
    }
    n.innerHTML = h + (e.locked ? `<span class="lkm">${ICONS.lock}</span>` : '');
    n.querySelectorAll('[data-k]').forEach(x => { x.textContent = e[x.dataset.k] || ''; });
    if (t === 'sticker') n.querySelector('.em').textContent = e.emoji || '';
    if (t === 'item') {
      const it = item(e.item_id);
      if (it) { n.querySelector('.k').textContent = KIND_NAME[it.kind] || it.kind; n.querySelector('.ct').textContent = it.title || (it.body || '').split('\n')[0] || KIND_NAME[it.kind]; n.querySelector('.cd').textContent = fmtDate(it.created_at); }
    }
    if (t === 'board') { const it = item(e.item_id); n.querySelector('.ct').textContent = it ? (it.title || 'Board') : 'Deleted'; }
  }
  const KIND_LABEL = { note: 'Sticky note', text: 'Text', link: 'Link', shape: 'Shape', img: 'Image', pen: 'Drawing', sticker: 'Sticker', frame: 'Frame', swatch: 'Colour swatch', item: 'Item', board: 'Board' };
  function labelOf(e, n) {
    const it = (e.t === 'item' || e.t === 'board') ? item(e.item_id) : null;
    const txt = (e.txt || e.emoji || (it && it.title) || e.fill && e.t === 'swatch' && e.fill || '').toString().replace(/\s+/g, ' ').trim().slice(0, 60);
    n.setAttribute('aria-label', (KIND_LABEL[e.t] || 'Item') + (txt ? ': ' + txt : '') + (e.locked ? ' (locked)' : ''));
  }
  function paint(e) {
    if (!X) return;
    if (e.t === 'conn') { renderConns(); return; }
    let n = X.nodes.get(e.id);
    if (!n) { n = document.createElement('div'); n.dataset.eid = e.id; X.world.appendChild(n); X.nodes.set(e.id, n); }
    n.className = 'bel ' + e.t + (e.shape ? ' ' + e.shape : '') + (e.sq ? ' sq' : '') + (e.locked ? ' locked' : '');
    n.tabIndex = 0; n.setAttribute('role', 'group'); n.setAttribute('aria-roledescription', 'board item');
    n.onfocus = () => { if (X && !X.sel.has(e.id) && byId(e.id)) setSel([e.id]); };
    build(e, n); labelOf(e, n);
    place(e);
  }
  function place(e, light) {
    const n = X.nodes.get(e.id); if (!n) return;
    const d = DEF[e.t] || {}, s = n.style;
    if (e.w == null) {
      if (d.w) e.w = d.w;
      else { s.width = 'max-content'; s.maxWidth = '420px'; s.left = '-9999px'; e.w = Math.max(MINW, Math.ceil(n.offsetWidth)); s.maxWidth = ''; }
    }
    if (e.h == null && d.h && !AUTOH[e.t]) e.h = d.h;
    s.left = e.x + 'px'; s.top = e.y + 'px'; s.width = e.w + 'px'; s.zIndex = e.z || 0;
    s.transform = e.rot ? `rotate(${e.rot}deg)` : '';
    if (light) return;
    if (AUTOH[e.t]) {
      s.height = 'auto'; s.minHeight = (e.t === 'note' ? (e.h || d.h || 0) : 0) + 'px';
      e.h = Math.max(20, n.offsetHeight);
    } else { s.height = e.h + 'px'; }
    if (e.t === 'shape') drawShape(e, n);
    else if (e.t === 'pen') drawPen(e, n);
    else if (e.t === 'sticker') n.style.fontSize = Math.min(e.w, e.h) * 0.8 + 'px';
  }
  function rebuildAll() {
    const ids = new Set(els().map(e => e.id));
    X.nodes.forEach((n, id) => { if (!ids.has(id)) { n.remove(); X.nodes.delete(id); } });
    els().forEach(e => { if (e.t !== 'conn') paint(e); });
    renderConns();
    X.sel = new Set([...X.sel].filter(id => ids.has(id)));
    selChanged();
  }
  const minZ = () => els().reduce((m, e) => Math.min(m, e.z || 0), 0);
  const maxZ = () => els().reduce((m, e) => Math.max(m, e.z || 0), 0);

  /* ---------- history ---------- */
  function commit() {
    if (!X) return false;
    const s = JSON.stringify(els());
    if (s === X.hist.cur) return false;
    X.hist.undo.push(X.hist.cur); if (X.hist.undo.length > 150) X.hist.undo.shift();
    X.hist.cur = s; X.hist.redo = [];
    B.dirty = true; saveBoardSoon(); urState(); return true;
  }
  function restore(s) { B.els = JSON.parse(s); X.hist.cur = s; B.dirty = true; saveBoardSoon(); rebuildAll(); urState(); }
  function undo() { if (!X || !X.hist.undo.length) return; X.hist.redo.push(X.hist.cur); restore(X.hist.undo.pop()); }
  function redo() { if (!X || !X.hist.redo.length) return; X.hist.undo.push(X.hist.cur); restore(X.hist.redo.pop()); }
  function urState() {
    if (!X) return;
    const u = q('[data-z="undo"]', X.host), r = q('[data-z="redo"]', X.host);
    if (u) u.disabled = !X.hist.undo.length; if (r) r.disabled = !X.hist.redo.length;
  }

  /* ---------- selection ---------- */
  const selEls = () => els().filter(e => X.sel.has(e.id));
  function setSel(ids) {
    const s = new Set(ids);
    els().forEach(e => { if (e.g && s.has(e.id)) els().forEach(o => { if (o.g === e.g) s.add(o.id); }); });
    X.sel = s; selChanged();
  }
  function selChanged() {
    X.nodes.forEach((n, id) => n.classList.toggle('sel', X.sel.has(id)));
    renderConns(); drawSel(); buildFT();
  }
  function members(f) { return els().filter(e => e.fr === f.id); }
  function withMembers(list) {
    const s = new Set(list);
    list.forEach(e => { if (e.t === 'frame') members(e).forEach(m => s.add(m)); });
    return [...s];
  }

  /* ---------- view ---------- */
  function toWorld(px, py) { const r = X.vp.getBoundingClientRect(); return { x: (px - r.left - X.V.x) / X.V.z, y: (py - r.top - X.V.y) / X.V.z }; }
  const toScreen = (x, y) => ({ x: x * X.V.z + X.V.x, y: y * X.V.z + X.V.y });
  function applyView(skipSave) {
    const V = X.V;
    X.world.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.z})`;
    X.vp.style.backgroundSize = `${22 * V.z}px ${22 * V.z}px`;
    X.vp.style.backgroundPosition = `${V.x}px ${V.y}px`;
    X.vp.classList.toggle('nodots', V.z < 0.3);
    const zl = q('[data-z="pct"]', X.host); if (zl) zl.textContent = Math.round(V.z * 100) + '%';
    drawSel();
    if (!skipSave) {
      clearTimeout(X.vt); const id = X.B.id, v = { x: V.x, y: V.y, z: V.z };
      X.vt = setTimeout(() => { try { localStorage.setItem('board.view.' + id, JSON.stringify(v)); } catch (e) { /* ignore */ } }, 250);
    }
  }
  function zoomAt(px, py, nz) {
    const V = X.V; nz = clamp(nz, 0.1, 4);
    const r = X.vp.getBoundingClientRect(), sx = px - r.left, sy = py - r.top;
    const wx = (sx - V.x) / V.z, wy = (sy - V.y) / V.z;
    V.z = nz; V.x = sx - wx * nz; V.y = sy - wy * nz; applyView();
  }
  function zoomCenter(f) { const r = X.vp.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, X.V.z * f); }
  function fit(list) {
    list = list || els(); const V = X.V, r = X.vp.getBoundingClientRect();
    if (!list.length) { V.x = 80; V.y = 110; V.z = 1; applyView(); return; }
    const b = union(list.map(boxOf)), pad = 70, w = b.r - b.l, h = b.b - b.t;
    const z = clamp(Math.min((r.width - pad * 2) / Math.max(w, 1), (r.height - pad * 2 - 40) / Math.max(h, 1), 1.5), 0.1, 4);
    V.z = z; V.x = r.width / 2 - (b.l + w / 2) * z; V.y = r.height / 2 - (b.t + h / 2) * z + 20; applyView();
  }
  function worldCenter() { const r = X.vp.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); }

  /* ---------- overlay ---------- */
  const HANDLES = { nw: [0, 0], n: [50, 0], ne: [100, 0], e: [100, 50], se: [100, 100], s: [50, 100], sw: [0, 100], w: [0, 50] };
  function drawSel() {
    if (!X) return;
    const ov = X.ov, V = X.V; let h = '';
    const list = selEls();
    (X.guides || []).forEach(g => {
      if (g.x != null) { const a = toScreen(g.x, g.y1), b = toScreen(g.x, g.y2); h += `<i class="gl" style="left:${a.x}px;top:${a.y}px;width:1px;height:${b.y - a.y}px"></i>`; }
      else { const a = toScreen(g.x1, g.y), b = toScreen(g.x2, g.y); h += `<i class="gl" style="left:${a.x}px;top:${a.y}px;height:1px;width:${b.x - a.x}px"></i>`; }
    });
    const shapes = list.filter(e => e.t !== 'conn');
    X.selBox = null;
    if (list.length === 1 && list[0].t === 'conn') {
      const g = connPts(list[0]);
      [['from', g.a], ['to', g.b]].forEach(([k, p]) => { const s = toScreen(p.x, p.y); h += `<i class="he" data-h="${k}" style="left:${s.x}px;top:${s.y}px"></i>`; });
      const b = boxOf(list[0]), a = toScreen(b.l, b.t), z = toScreen(b.r, b.b); X.selBox = { l: a.x, t: a.y, r: z.x, b: z.y };
    } else if (shapes.length) {
      const single = shapes.length === 1 && list.length === 1;
      const locked = shapes.every(e => e.locked);
      shapes.forEach(e => {
        const c = toScreen(ctr(e).x, ctr(e).y), w = e.w * V.z, hh = e.h * V.z;
        h += `<i class="sm ${e.locked ? 'lk' : ''}" style="left:${c.x - w / 2}px;top:${c.y - hh / 2}px;width:${w}px;height:${hh}px;transform:rotate(${e.rot || 0}deg)"></i>`;
      });
      let L, T, W, H, rot = 0, e0 = shapes[0];
      if (single) {
        const c = toScreen(ctr(e0).x, ctr(e0).y); W = e0.w * V.z; H = e0.h * V.z; L = c.x - W / 2; T = c.y - H / 2; rot = e0.rot || 0;
      } else {
        const b = union(shapes.map(boxOf)), a = toScreen(b.l, b.t), z = toScreen(b.r, b.b);
        L = a.x; T = a.y; W = z.x - a.x; H = z.y - a.y;
      }
      let hs = '';
      if (!locked) {
        const only = single && AUTOH_ONLY(e0) ? ['e', 'w'] : Object.keys(HANDLES);
        only.forEach(k => { hs += `<i class="hd" data-h="${k}" style="left:${HANDLES[k][0]}%;top:${HANDLES[k][1]}%"></i>`; });
        hs += `<i class="hd hr" data-h="rot"></i>`;
        if (single && e0.t !== 'swatch') hs += `<i class="hd hc" data-h="conn"></i>`;
      } else if (single) hs += `<i class="hd hc" data-h="conn"></i>`;
      h += `<div class="sb" style="left:${L}px;top:${T}px;width:${W}px;height:${H}px;transform:rotate(${rot}deg)">${hs}</div>`;
      const cc = { x: L + W / 2, y: T + H / 2 }, ang = rad(rot), ex = Math.abs(W / 2 * Math.cos(ang)) + Math.abs(H / 2 * Math.sin(ang)), ey = Math.abs(W / 2 * Math.sin(ang)) + Math.abs(H / 2 * Math.cos(ang));
      X.selBox = { l: cc.x - ex, t: cc.y - ey, r: cc.x + ex, b: cc.y + ey };
    }
    ov.innerHTML = h;
    placeFT();
  }
  const AUTOH_ONLY = e => e.t === 'text' || e.t === 'link';

  /* ---------- floating toolbar ---------- */
  const colorBtn = (k, v, label) => `<button class="sw" data-a="pick-${k}" title="${label}"><i style="background:${v === 'none' || !v ? 'transparent' : v}" class="${v === 'none' ? 'none' : ''}"></i></button>`;
  function buildFT() {
    if (!X) return;
    const ft = X.ft, list = selEls();
    closePops();
    if (!list.length) { ft.hidden = true; ft.innerHTML = ''; return; }
    const tx = list.filter(e => TEXTABLE[e.t]), fl = list.filter(e => FILLABLE[e.t]);
    const sk = list.filter(e => (e.t === 'shape') || e.t === 'pen' || e.t === 'conn');
    const one = list.length === 1 ? list[0] : null;
    let h = '';
    if (tx.length) {
      const e0 = tx[0], size = e0.size || (DEF[e0.t] || {}).size || 14;
      h += `<select data-a="font" title="Font">${Object.keys(FONTS).map(k => `<option value="${k}" ${(e0.font || 'sans') === k ? 'selected' : ''}>${FONT_NAMES[k]}</option>`).join('')}</select>`;
      h += `<span class="grp"><button data-a="size-">−</button><span class="fs">${size}</span><button data-a="size+">+</button></span>`;
      h += `<button data-a="bold" class="${e0.bold ? 'on' : ''}"><b>B</b></button><button data-a="italic" class="${e0.italic ? 'on' : ''}"><i>I</i></button>`;
      h += `<button data-a="align" title="Align">${ICONS[e0.align || (e0.t === 'shape' ? 'center' : 'left')]}</button>`;
      h += `<button class="sw tc" data-a="pick-color" title="Text colour"><b style="border-color:${e0.color || C.ink}">A</b></button>`;
    }
    if (fl.length) h += colorBtn('fill', fl[0].fill || (fl[0].t === 'note' ? C.note : fl[0].t === 'shape' ? C.shape : fl[0].t === 'frame' ? C.frame : C.card), 'Fill');
    if (sk.length) {
      const s0 = sk[0];
      h += colorBtn('stroke', s0.stroke || (s0.t === 'shape' ? C.shapeLine : C.ink), 'Colour');
      h += `<button data-a="sw" title="Width"><span class="wv">${s0.sw == null ? (s0.t === 'pen' ? 4 : 2) : s0.sw}</span></button>`;
    }
    if (one && one.t === 'conn') {
      h += `<button data-a="arrow" class="${one.arrow ? 'on' : ''}" title="Arrow">${ICONS.head}</button>`;
      h += `<button data-a="curve" title="${one.curve ? 'Curved' : 'Straight'}">${one.curve ? ICONS.curve : ICONS.straight}</button>`;
    }
    const im = list.filter(e => e.t === 'img');
    if (im.length) h += `<button data-a="square" class="${im.every(e => e.sq) ? 'on' : ''}" aria-pressed="${im.every(e => e.sq)}">Square corners</button>`;
    if (one && one.t === 'img') h += `<button data-a="palette">Palette</button>`;
    if (h) h += '<span class="sep"></span>';
    const allLocked = list.every(e => e.locked);
    h += `<button data-a="lock" class="${allLocked ? 'on' : ''}" title="${allLocked ? 'Unlock' : 'Lock'}">${allLocked ? ICONS.lock : ICONS.unlock}</button>`;
    h += `<button data-a="front">Front</button><button data-a="back">Back</button><button data-a="dup">Duplicate</button><button data-a="del" title="Delete">${ICONS.trash}</button>`;
    ft.innerHTML = h; ft.hidden = false;
    placeFT();
  }
  function placeFT() {
    const ft = X.ft, b = X.selBox;
    if (!b || ft.hidden || (X.G && X.G.moved)) { ft.style.visibility = 'hidden'; return; }
    ft.style.visibility = 'visible';
    const vw = X.vp.clientWidth, vh = X.vp.clientHeight, w = ft.offsetWidth, hh = ft.offsetHeight;
    let left = clamp((b.l + b.r) / 2 - w / 2, 8, Math.max(8, vw - w - 8));
    let top = b.t - hh - 46;
    if (top < 56) top = Math.min(b.b + 46, vh - hh - 70);
    ft.style.left = left + 'px'; ft.style.top = Math.max(52, top) + 'px';
  }
  function applyStyle(fn, filter) {
    const list = selEls().filter(filter || (() => true));
    if (!list.length) return;
    list.forEach(e => { fn(e); paint(e); });
    renderConns(); commit(); drawSel(); buildFT();
  }
  function nextSize(e, dir) {
    const cur = e.size || (DEF[e.t] || {}).size || 14;
    let i = SIZES.findIndex(s => s >= cur); if (i < 0) i = SIZES.length - 1;
    if (SIZES[i] !== cur && dir < 0) i = Math.max(0, i); else i = clamp(i + dir, 0, SIZES.length - 1);
    return SIZES[i];
  }
  function onFT(ev) {
    const b = ev.target.closest('[data-a]'); if (!b || b.tagName === 'SELECT') return;
    const a = b.dataset.a;
    if (a.startsWith('pick-')) { colorPop(a.slice(5), b); return; }
    if (a === 'size-' || a === 'size+') applyStyle(e => { e.size = nextSize(e, a === 'size+' ? 1 : -1); }, e => TEXTABLE[e.t]);
    else if (a === 'bold') { const v = !selEls().find(e => TEXTABLE[e.t]).bold; applyStyle(e => { e.bold = v; }, e => TEXTABLE[e.t]); }
    else if (a === 'italic') { const v = !selEls().find(e => TEXTABLE[e.t]).italic; applyStyle(e => { e.italic = v; }, e => TEXTABLE[e.t]); }
    else if (a === 'align') { const e0 = selEls().find(e => TEXTABLE[e.t]), cur = e0.align || (e0.t === 'shape' ? 'center' : 'left'); const nx = { left: 'center', center: 'right', right: 'left' }[cur]; applyStyle(e => { e.align = nx; }, e => TEXTABLE[e.t]); }
    else if (a === 'sw') {
      const s0 = selEls().find(e => e.t === 'shape' || e.t === 'pen' || e.t === 'conn'), cur = s0.sw == null ? (s0.t === 'pen' ? 4 : 2) : s0.sw;
      const opts = s0.t === 'shape' ? SW_OPTS : SW_OPTS.slice(1); let nx = opts[(opts.indexOf(cur) + 1) % opts.length]; if (nx == null) nx = opts[0];
      applyStyle(e => { e.sw = nx; }, e => e.t === 'shape' || e.t === 'pen' || e.t === 'conn');
    }
    else if (a === 'arrow') applyStyle(e => { e.arrow = !e.arrow; }, e => e.t === 'conn');
    else if (a === 'curve') applyStyle(e => { e.curve = !e.curve; }, e => e.t === 'conn');
    else if (a === 'square') { const v = !selEls().filter(e => e.t === 'img').every(e => e.sq); applyStyle(e => { e.sq = v; }, e => e.t === 'img'); }
    else if (a === 'palette') makePalette(selEls()[0]);
    else if (a === 'lock') lockSel();
    else if (a === 'front') order(1);
    else if (a === 'back') order(-1);
    else if (a === 'dup') duplicate();
    else if (a === 'del') del();
  }
  function colorPop(kind, anchor) {
    const list = selEls();
    let pal = kind === 'fill' ? FILLS : INK;
    if (kind === 'fill' && list.every(e => e.t === 'note')) pal = PASTEL;
    const cur = kind === 'color' ? (list.find(e => TEXTABLE[e.t]) || {}).color : null;
    let h = pal.map(c => `<button class="cs" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('');
    if (kind === 'fill' && list.some(e => e.t !== 'note' && e.t !== 'frame')) h += `<button class="cs none" data-c="none" title="None"></button>`;
    h += `<label class="cs cust" title="Custom"><input type="color" value="${C.shapeLine}" aria-label="Custom colour"></label>`;
    showPop(anchor, `<div class="cp">${h}</div>`, ev => {
      const c = ev.target.closest('[data-c]'); if (!c) return;
      setColor(kind, c.dataset.c);
    }, ev => { if (ev.target.type === 'color') { setColor(kind, ev.target.value, true); } });
    void cur;
  }
  function setColor(kind, c, keep) {
    const f = {
      color: [e => { e.color = c; }, e => TEXTABLE[e.t]],
      fill: [e => { e.fill = c; }, e => FILLABLE[e.t]],
      stroke: [e => { e.stroke = c; }, e => e.t === 'shape' || e.t === 'pen' || e.t === 'conn']
    }[kind];
    const list = selEls().filter(f[1]);
    list.forEach(e => { f[0](e); paint(e); });
    renderConns();
    if (!keep) { commit(); buildFT(); } else { clearTimeout(X.ct); X.ct = setTimeout(() => commit(), 300); }
  }
  function showPop(anchor, html, onClick, onInput) {
    closePops();
    const p = document.createElement('div'); p.className = 'bpop'; p.innerHTML = html;
    X.host.appendChild(p); X.pop = p;
    const hr = X.host.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    const w = p.offsetWidth, hh = p.offsetHeight;
    let left = clamp(ar.left - hr.left + ar.width / 2 - w / 2, 8, hr.width - w - 8);
    let top = ar.top - hr.top - hh - 8; if (top < 8) top = ar.bottom - hr.top + 8;
    p.style.left = left + 'px'; p.style.top = top + 'px';
    p.addEventListener('click', onClick); if (onInput) p.addEventListener('input', onInput);
    p.addEventListener('pointerdown', ev => ev.stopPropagation());
    X.popAnchor = anchor;
  }
  function closePops() { if (X && X.pop) { X.pop.remove(); X.pop = null; } }

  /* ---------- element operations ---------- */
  function addEl(n, o) {
    o = o || {};
    n.id = n.id || uid();
    if (n.z == null) n.z = n.t === 'frame' ? minZ() - 1 : maxZ() + 1;
    els().push(n); paint(n);
    if (n.t !== 'conn' && n.t !== 'frame') assignFrame(n);
    if (!o.noSel) setSel([n.id]); else selChanged();
    commit();
    if (o.edit) startEdit(n, null, true);
    return n;
  }
  function spot(w, h) {
    const c = worldCenter(), k = (X.addN = ((X.addN || 0) + 1) % 7) * 22;
    return { x: Math.round(c.x - (w || 0) / 2 + k - 66), y: Math.round(c.y - (h || 0) / 2 + k - 66) };
  }
  function addKind(t, extra) {
    const d = DEF[t] || {}, p = spot(d.w || 200, d.h || 80);
    const n = Object.assign({ t, x: p.x, y: p.y }, extra || {});
    if (t === 'note') { n.txt = 'Note'; }
    if (t === 'text') { n.txt = 'Text'; n.w = 200; }
    if (t === 'link') { n.txt = 'Link'; n.sub = ''; }
    return addEl(n, { edit: t === 'note' || t === 'text' });
  }
  function assignFrame(e) {
    const c = ctr(e), fs = els().filter(f => f.t === 'frame' && f !== e && inside(f, c)).sort((a, b) => a.w * a.h - b.w * b.h);
    if (fs.length) e.fr = fs[0].id; else delete e.fr;
  }
  function detachConns(ids) {
    els().forEach(c => {
      if (c.t !== 'conn') return;
      ['from', 'to'].forEach(k => {
        if (c[k] && c[k].id != null && ids.has(c[k].id)) {
          const r = endRef(c, k), g = connPts(c); const p = k === 'from' ? g.a : g.b;
          c[k] = { x: r1(p.x), y: r1(p.y) };
        }
      });
    });
  }
  function del() {
    if (!X) return;
    const list = selEls().filter(e => !e.locked); if (!list.length) return;
    const ids = new Set(list.map(e => e.id));
    detachConns(ids);
    els().forEach(e => { if (ids.has(e.fr)) delete e.fr; });
    B.els = els().filter(e => !ids.has(e.id)); X.B = B;
    ids.forEach(id => { const n = X.nodes.get(id); if (n) { n.remove(); X.nodes.delete(id); } });
    X.sel = new Set([...X.sel].filter(id => !ids.has(id)));
    renderConns(); selChanged(); commit();
  }
  function lockSel() {
    const list = selEls(); if (!list.length) return;
    const v = !list.every(e => e.locked);
    list.forEach(e => { if (v) e.locked = true; else delete e.locked; paint(e); });
    commit(); selChanged();
  }
  function order(dir) {
    const list = selEls().filter(e => e.t !== 'conn'); if (!list.length) return;
    const sorted = list.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
    if (dir > 0) { let m = maxZ(); sorted.forEach(e => { e.z = ++m; }); }
    else { let m = minZ() - sorted.length; sorted.forEach(e => { e.z = m++; }); }
    list.forEach(e => place(e, true)); commit();
  }
  function cloneSet(list, offset) {
    const all = withMembers(list), idm = {}, gm = {};
    const copies = all.map(e => { const c = JSON.parse(JSON.stringify(e)); idm[e.id] = c.id = uid(); return c; });
    copies.forEach(c => {
      c.x = (c.x || 0) + offset; c.y = (c.y || 0) + offset;
      if (c.g) c.g = gm[c.g] = gm[c.g] || uid();
      if (c.fr) { if (idm[c.fr]) c.fr = idm[c.fr]; else delete c.fr; }
      if (c.t === 'conn') {
        ['from', 'to'].forEach(k => {
          const r = c[k];
          if (r && r.id != null) {
            if (idm[r.id]) c[k] = { id: idm[r.id] };
            else { const o = byId(r.id); const p = o ? ctr(o) : { x: 0, y: 0 }; c[k] = { x: r1(p.x + offset), y: r1(p.y + offset) }; }
          } else if (r) c[k] = { x: r.x + offset, y: r.y + offset };
        });
      }
    });
    return copies;
  }
  function duplicate() {
    if (!X) return;
    const list = selEls(); if (!list.length) return;
    const copies = cloneSet(list, 24); let m = maxZ();
    copies.sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(c => { if (c.t !== 'frame') c.z = ++m; delete c.locked; els().push(c); paint(c); });
    renderConns(); setSel(copies.map(c => c.id)); commit();
  }
  function copySel() {
    if (!X || !X.sel.size) return;
    const list = selEls();
    clip = withMembers(list).map(e => JSON.parse(JSON.stringify(e))); clipN = 0;
    try { navigator.clipboard.writeText('board-clip').catch(() => {}); } catch (e) { /* ignore */ }
  }
  function pasteClip() {
    if (!X || !clip || !clip.length) return;
    clipN++;
    const copies = cloneSetFrom(clip, 24 * clipN); let m = maxZ();
    copies.sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(c => { if (c.t !== 'frame') c.z = ++m; delete c.locked; els().push(c); paint(c); });
    renderConns(); setSel(copies.map(c => c.id)); commit();
  }
  function cloneSetFrom(list, offset) {
    const idm = {}, gm = {};
    const copies = list.map(e => { const c = JSON.parse(JSON.stringify(e)); idm[e.id] = c.id = uid(); return c; });
    copies.forEach(c => {
      c.x = (c.x || 0) + offset; c.y = (c.y || 0) + offset;
      if (c.g) c.g = gm[c.g] = gm[c.g] || uid();
      if (c.fr) { if (idm[c.fr]) c.fr = idm[c.fr]; else delete c.fr; }
      if (c.t === 'conn') {
        ['from', 'to'].forEach(k => {
          const r = c[k];
          if (r && r.id != null) { if (idm[r.id]) c[k] = { id: idm[r.id] }; else { const o = byId(r.id); c[k] = o ? { id: r.id } : { x: 0, y: 0 }; } }
          else if (r) c[k] = { x: r.x + offset, y: r.y + offset };
        });
      }
    });
    return copies;
  }

  /* ---------- text editing ---------- */
  function startEdit(e, hint, selectAll) {
    const n = X.nodes.get(e.id); if (!n || e.locked) return;
    let node = hint && hint.closest ? hint.closest('[data-k]') : null;
    if (!node || !n.contains(node)) node = n.querySelector('[data-k]');
    if (!node) return;
    const key = node.dataset.k;
    node.contentEditable = 'plaintext-only'; if (node.contentEditable !== 'plaintext-only') node.contentEditable = 'true';
    node.classList.add('editing');
    node.focus();
    if (selectAll || !node.textContent) { const r = document.createRange(); r.selectNodeContents(node); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    node.oninput = () => { if (AUTOH[e.t]) { e.h = Math.max(20, n.offsetHeight); } drawSel(); };
    node.onblur = () => {
      node.contentEditable = 'false'; node.classList.remove('editing'); node.oninput = null; node.onblur = null;
      if (!X || !byId(e.id)) return;
      e[key] = node.textContent;
      if (e.t === 'text' && !e.txt.trim()) { B.els = els().filter(x => x !== e); n.remove(); X.nodes.delete(e.id); X.sel.delete(e.id); selChanged(); commit(); return; }
      labelOf(e, n); place(e); drawSel(); commit();
    };
    node.onkeydown = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); node.blur(); } };
  }

  /* ---------- gestures ---------- */
  const touches = new Map();
  const cap = (n, ev) => { try { n.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic or ended pointer */ } };
  function startPan(ev) { X.G = { type: 'pan', sx: ev.clientX, sy: ev.clientY, vx: X.V.x, vy: X.V.y }; X.vp.classList.add('panning'); }
  function onDown(ev) {
    const c = cx(); if (!c) return;
    const t = ev.target;
    if (t.closest('[contenteditable=true]')) return;
    const ae = document.activeElement; if (ae && ae.isContentEditable) ae.blur();
    closePops();
    if (ev.pointerType === 'touch') {
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 2) { const [a, b] = [...touches.values()]; X.G = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: X.V.z, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, V0: { x: X.V.x, y: X.V.y } }; cap(c.vp, ev); return; }
      if (touches.size > 2) return;
    }
    if (ev.pointerType === 'mouse' && ev.button !== 0 && ev.button !== 1) return;
    cap(c.vp, ev);
    const p = toWorld(ev.clientX, ev.clientY);
    const base = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, p, shift: ev.shiftKey, touch: ev.pointerType === 'touch', moved: false };
    if (ev.button === 1 || c.space) { ev.preventDefault(); startPan(ev); return; }
    const hd = t.closest('[data-h]');
    if (hd) { startHandle(ev, hd.dataset.h, base); return; }
    if (c.tool === 'pen') { startPen(base); return; }
    if (c.tool === 'shape' || c.tool === 'frame') { c.G = Object.assign(base, { type: 'create' }); return; }
    const cg = t.closest('[data-cid]');
    const nd = t.closest('.bel');
    let e = null;
    if (cg) e = byId(cg.dataset.cid); else if (nd) e = byId(nd.dataset.eid);
    if (e) { startMove(ev, e, base); return; }
    // empty canvas
    if (base.touch) { startPan(ev); c.G.empty = true; c.G.moved = false; c.G.sx = ev.clientX; return; }
    c.G = Object.assign(base, { type: 'marquee', init: ev.shiftKey ? new Set(c.sel) : new Set() });
  }
  function startMove(ev, e, base) {
    const shift = ev.shiftKey;
    let deferToggle = false, collapse = false;
    if (shift) { if (X.sel.has(e.id)) deferToggle = true; else setSel([...X.sel, e.id]); }
    else if (!X.sel.has(e.id)) setSel([e.id]);
    else if (X.sel.size > 1) collapse = true;
    const list = selEls();
    let movers = withMembers(list.filter(m => m.t !== 'conn' || true)).filter(m => !m.locked);
    const mset = new Set(movers.map(m => m.id));
    const startPos = new Map();
    movers.forEach(m => {
      if (m.t === 'conn') startPos.set(m.id, { from: m.from && m.from.id == null ? { x: m.from.x, y: m.from.y } : null, to: m.to && m.to.id == null ? { x: m.to.x, y: m.to.y } : null });
      else startPos.set(m.id, { x: m.x, y: m.y });
    });
    const mv = movers.filter(m => m.t !== 'conn');
    X.G = Object.assign(base, {
      type: 'move', e, movers, mset, startPos, deferToggle, collapse,
      mbox: mv.length ? union(mv.map(boxOf)) : null,
      cands: els().filter(o => o.t !== 'conn' && !mset.has(o.id)).map(boxOf),
      tapEl: e
    });
  }
  function startHandle(ev, k, base) {
    const list = selEls().filter(e => e.t !== 'conn');
    if (k === 'from' || k === 'to') { X.G = Object.assign(base, { type: 'end', end: k, c: selEls()[0] }); return; }
    if (k === 'conn') { X.G = Object.assign(base, { type: 'connect', src: list[0] }); return; }
    const all = selEls();
    if (all.some(e => e.locked)) return;
    const single = list.length === 1 && all.length === 1;
    const start = list.map(e => ({ e, x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot || 0, pts: e.pts }));
    const conns = all.filter(e => e.t === 'conn').map(c => ({ c, from: c.from && c.from.id == null ? { x: c.from.x, y: c.from.y } : null, to: c.to && c.to.id == null ? { x: c.to.x, y: c.to.y } : null }));
    const bb = single ? { x: list[0].x, y: list[0].y, w: list[0].w, h: list[0].h, rot: list[0].rot || 0 } : (() => { const b = union(list.map(boxOf)); return { x: b.l, y: b.t, w: b.r - b.l, h: b.b - b.t, rot: 0 }; })();
    const cc = { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 };
    X.G = Object.assign(base, { type: k === 'rot' ? 'rotate' : 'resize', h: k, start, conns, bb, cc, single, a0: Math.atan2(base.p.y - cc.y, base.p.x - cc.x) });
  }
  function startPen(base) {
    const p = base.p;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', 'none'); path.setAttribute('stroke', X.pen.c); path.setAttribute('stroke-width', X.pen.w);
    path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
    X.tmp.appendChild(path);
    X.G = Object.assign(base, { type: 'pen', pts: [[p.x, p.y]], path });
    path.setAttribute('d', `M${p.x} ${p.y}l0.01 0`);
  }
  function onMove(ev) {
    const c = cx(); if (!c) return;
    if (ev.pointerType === 'touch' && touches.has(ev.pointerId)) touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const G = c.G; if (!G) return;
    if (G.type === 'pinch') {
      if (touches.size < 2) return;
      const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const r = c.vp.getBoundingClientRect(), nz = clamp(G.z0 * d / G.d0, 0.1, 4);
      const wx = (G.mid.x - r.left - G.V0.x) / G.z0, wy = (G.mid.y - r.top - G.V0.y) / G.z0;
      c.V.z = nz; c.V.x = mid.x - r.left - wx * nz; c.V.y = mid.y - r.top - wy * nz; applyView(); return;
    }
    if (ev.pointerId !== G.id && G.id != null) return;
    const dxs = ev.clientX - G.sx, dys = ev.clientY - G.sy, dist = Math.hypot(dxs, dys);
    if (G.type === 'pan') {
      if (G.empty && dist < 4 && !G.moved) return; G.moved = true;
      c.V.x = G.vx + (ev.clientX - G.sx); c.V.y = G.vy + (ev.clientY - G.sy); applyView(true); return;
    }
    const p = toWorld(ev.clientX, ev.clientY);
    if (!G.moved && dist < 3) return;
    if (!G.moved) { G.moved = true; if (G.type !== 'marquee') { c.ft.style.visibility = 'hidden'; } }
    if (G.type === 'move') doMove(G, p, ev);
    else if (G.type === 'marquee') doMarquee(G, ev);
    else if (G.type === 'resize') doResize(G, p, ev);
    else if (G.type === 'rotate') doRotate(G, p, ev);
    else if (G.type === 'pen') {
      const l = G.pts[G.pts.length - 1];
      if (Math.hypot(p.x - l[0], p.y - l[1]) * c.V.z > 2) { G.pts.push([p.x, p.y]); G.path.setAttribute('d', penPath({ pts: G.pts.map(a => [a[0], a[1]]) })); }
    }
    else if (G.type === 'create') doCreate(G, p, ev);
    else if (G.type === 'end') doEnd(G, p, ev);
    else if (G.type === 'connect') doConnect(G, p, ev);
  }
  function doMove(G, p, ev) {
    let dx = p.x - G.p.x, dy = p.y - G.p.y;
    if (G.collapse) G.collapse = false;
    G.deferToggle = false;
    X.guides = [];
    if (G.mbox && !ev.altKey) {
      const thr = 6 / X.V.z, m = { l: G.mbox.l + dx, r: G.mbox.r + dx, t: G.mbox.t + dy, b: G.mbox.b + dy };
      const mx = [m.l, (m.l + m.r) / 2, m.r], my = [m.t, (m.t + m.b) / 2, m.b];
      let bx = null, by = null;
      G.cands.forEach(cb => {
        [cb.l, (cb.l + cb.r) / 2, cb.r].forEach(v => mx.forEach(a => { const d = v - a; if (Math.abs(d) < thr && (bx === null || Math.abs(d) < Math.abs(bx))) bx = d; }));
        [cb.t, (cb.t + cb.b) / 2, cb.b].forEach(v => my.forEach(a => { const d = v - a; if (Math.abs(d) < thr && (by === null || Math.abs(d) < Math.abs(by))) by = d; }));
      });
      if (bx !== null) dx += bx; if (by !== null) dy += by;
      const f = { l: G.mbox.l + dx, r: G.mbox.r + dx, t: G.mbox.t + dy, b: G.mbox.b + dy };
      const fx = [f.l, (f.l + f.r) / 2, f.r], fy = [f.t, (f.t + f.b) / 2, f.b];
      G.cands.forEach(cb => {
        [cb.l, (cb.l + cb.r) / 2, cb.r].forEach(v => { if (fx.some(a => Math.abs(a - v) < 0.5)) X.guides.push({ x: v, y1: Math.min(f.t, cb.t), y2: Math.max(f.b, cb.b) }); });
        [cb.t, (cb.t + cb.b) / 2, cb.b].forEach(v => { if (fy.some(a => Math.abs(a - v) < 0.5)) X.guides.push({ y: v, x1: Math.min(f.l, cb.l), x2: Math.max(f.r, cb.r) }); });
      });
    }
    G.movers.forEach(m => {
      const s = G.startPos.get(m.id);
      if (m.t === 'conn') { if (s.from) m.from = { x: r1(s.from.x + dx), y: r1(s.from.y + dy) }; if (s.to) m.to = { x: r1(s.to.x + dx), y: r1(s.to.y + dy) }; }
      else { m.x = r1(s.x + dx); m.y = r1(s.y + dy); place(m, true); }
    });
    renderConns(); drawSel();
  }
  function doMarquee(G, ev) {
    const r = X.vp.getBoundingClientRect();
    const a = { x: G.sx - r.left, y: G.sy - r.top }, b = { x: ev.clientX - r.left, y: ev.clientY - r.top };
    const L = Math.min(a.x, b.x), T = Math.min(a.y, b.y), W = Math.abs(a.x - b.x), H = Math.abs(a.y - b.y);
    let mq = q('.mq', X.ov); if (!mq) { mq = document.createElement('div'); mq.className = 'mq'; X.ov.appendChild(mq); }
    mq.style.cssText = `left:${L}px;top:${T}px;width:${W}px;height:${H}px`;
    const w1 = toWorld(ev.clientX, ev.clientY), w0 = G.p, wb = { l: Math.min(w0.x, w1.x), r: Math.max(w0.x, w1.x), t: Math.min(w0.y, w1.y), b: Math.max(w0.y, w1.y) };
    const ids = new Set(G.init);
    els().forEach(e => { if (hits(boxOf(e), wb)) ids.add(e.id); });
    const keep = mq;
    X.sel = new Set(ids); setSelNoDraw(ids);
    if (!keep.isConnected) X.ov.appendChild(keep);
  }
  function setSelNoDraw(ids) {
    const s = new Set(ids);
    els().forEach(e => { if (e.g && s.has(e.id)) els().forEach(o => { if (o.g === e.g) s.add(o.id); }); });
    X.sel = s;
    X.nodes.forEach((n, id) => n.classList.toggle('sel', s.has(id)));
    renderConns();
  }
  function resizeBox(st, hx, hy, p, lock, min) {
    const co = Math.cos(rad(st.rot)), si = Math.sin(rad(st.rot));
    const cxx = st.x + st.w / 2, cyy = st.y + st.h / 2, dx = p.x - cxx, dy = p.y - cyy;
    const qx = dx * co + dy * si, qy = -dx * si + dy * co;
    let nw = st.w, nh = st.h;
    if (hx) nw = hx > 0 ? qx + st.w / 2 : st.w / 2 - qx;
    if (hy) nh = hy > 0 ? qy + st.h / 2 : st.h / 2 - qy;
    if (lock) {
      if (hx && hy) { const s = Math.max(nw / st.w, nh / st.h); nw = st.w * s; nh = st.h * s; }
      else if (hx) nh = st.h * nw / st.w; else nw = st.w * nh / st.h;
    }
    nw = Math.max(min, nw); nh = Math.max(min, nh);
    if (lock && hx && hy) { const s = Math.max(nw / st.w, nh / st.h); nw = st.w * s; nh = st.h * s; }
    const lcx = hx > 0 ? -st.w / 2 + nw / 2 : hx < 0 ? st.w / 2 - nw / 2 : 0;
    const lcy = hy > 0 ? -st.h / 2 + nh / 2 : hy < 0 ? st.h / 2 - nh / 2 : 0;
    const ncx = cxx + lcx * co - lcy * si, ncy = cyy + lcx * si + lcy * co;
    return { x: ncx - nw / 2, y: ncy - nh / 2, w: nw, h: nh };
  }
  function doResize(G, p, ev) {
    const [hx, hy] = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] }[G.h];
    const e0 = G.start[0].e;
    const ratioDefault = G.single && (e0.t === 'img' || e0.t === 'sticker' || e0.t === 'pen' || e0.t === 'swatch');
    const lock = ratioDefault ? !ev.shiftKey : ev.shiftKey;
    const nb = resizeBox(G.bb, hx, hy, p, lock, G.single && AUTOH_ONLY(e0) ? 40 : MINW);
    if (G.single) {
      Object.assign(e0, { x: r1(nb.x), y: r1(nb.y), w: r1(nb.w), h: r1(nb.h) });
      place(e0);
    } else {
      const sx = nb.w / G.bb.w, sy = nb.h / G.bb.h;
      G.start.forEach(s => {
        const e = s.e, cX = nb.x + (s.x + s.w / 2 - G.bb.x) * sx, cY = nb.y + (s.y + s.h / 2 - G.bb.y) * sy;
        e.w = r1(Math.max(MINW, s.w * sx)); e.h = r1(Math.max(MINW, s.h * sy)); e.x = r1(cX - e.w / 2); e.y = r1(cY - e.h / 2); place(e);
      });
      G.conns.forEach(o => {
        ['from', 'to'].forEach(k => { if (o[k]) o.c[k] = { x: r1(nb.x + (o[k].x - G.bb.x) * sx), y: r1(nb.y + (o[k].y - G.bb.y) * sy) }; });
      });
    }
    renderConns(); drawSel();
  }
  function doRotate(G, p, ev) {
    let da = Math.atan2(p.y - G.cc.y, p.x - G.cc.x) - G.a0;
    let deg = da * 180 / Math.PI;
    if (G.single) {
      let r = G.start[0].rot + deg;
      if (ev.shiftKey) r = Math.round(r / 15) * 15;
      else { const sn = Math.round(r / 45) * 45; if (Math.abs(r - sn) < 3) r = sn; }
      r = ((r + 180) % 360 + 360) % 360 - 180;
      const e = G.start[0].e; e.rot = r1(r); place(e, true);
    } else {
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      const a = rad(deg);
      G.start.forEach(s => {
        const c0 = { x: s.x + s.w / 2 - G.cc.x, y: s.y + s.h / 2 - G.cc.y }, r = rot2(c0.x, c0.y, a), e = s.e;
        e.x = r1(G.cc.x + r.x - e.w / 2); e.y = r1(G.cc.y + r.y - e.h / 2); e.rot = r1(((s.rot + deg + 180) % 360 + 360) % 360 - 180); place(e, true);
      });
      G.conns.forEach(o => ['from', 'to'].forEach(k => { if (o[k]) { const r = rot2(o[k].x - G.cc.x, o[k].y - G.cc.y, a); o.c[k] = { x: r1(G.cc.x + r.x), y: r1(G.cc.y + r.y) }; } }));
    }
    renderConns(); drawSel();
  }
  function hitEl(p, exclude) {
    const list = els().filter(e => e.t !== 'conn' && e !== exclude && inside(e, p));
    const nf = list.filter(e => e.t !== 'frame');
    const use = nf.length ? nf : list;
    return use.sort((a, b) => (b.z || 0) - (a.z || 0))[0] || null;
  }
  function setHot(el) {
    X.nodes.forEach((n, id) => n.classList.toggle('hot', !!el && id === el.id));
  }
  function doEnd(G, p) {
    const tgt = hitEl(p, null);
    setHot(tgt);
    G.c[G.end] = tgt ? { id: tgt.id } : { x: r1(p.x), y: r1(p.y) };
    renderConns(); drawSel();
  }
  function doConnect(G, p) {
    if (!G.conn) {
      G.conn = { id: uid(), t: 'conn', from: { id: G.src.id }, to: { x: p.x, y: p.y }, arrow: true, curve: false, stroke: C.ink, sw: 2, z: 0 };
      els().push(G.conn);
    }
    const hit = hitEl(p, G.src); setHot(hit);
    G.conn.to = hit ? { id: hit.id } : { x: r1(p.x), y: r1(p.y) };
    renderConns();
  }
  function doCreate(G, p, ev) {
    const kind = G.kind || (G.kind = X.tool === 'frame' ? 'frame' : X.shape);
    if (kind === 'line' || kind === 'arrow') {
      if (!G.el) { G.el = { id: uid(), t: 'conn', from: { x: G.p.x, y: G.p.y }, to: { x: p.x, y: p.y }, arrow: kind === 'arrow', curve: false, stroke: C.ink, sw: 2, z: maxZ() + 1 }; els().push(G.el); }
      let tx = p.x, ty = p.y;
      if (ev.shiftKey) { const a = Math.round(Math.atan2(p.y - G.p.y, p.x - G.p.x) / (Math.PI / 4)) * Math.PI / 4, d = Math.hypot(p.x - G.p.x, p.y - G.p.y); tx = G.p.x + Math.cos(a) * d; ty = G.p.y + Math.sin(a) * d; }
      G.el.to = { x: r1(tx), y: r1(ty) }; renderConns(); return;
    }
    let l = Math.min(G.p.x, p.x), t = Math.min(G.p.y, p.y), w = Math.abs(p.x - G.p.x), h = Math.abs(p.y - G.p.y);
    if (ev.shiftKey && kind !== 'frame') { const s = Math.max(w, h); w = h = s; l = p.x < G.p.x ? G.p.x - s : G.p.x; t = p.y < G.p.y ? G.p.y - s : G.p.y; }
    if (!G.el) {
      G.el = kind === 'frame' ? { id: uid(), t: 'frame', txt: 'Frame', x: l, y: t, w, h, z: minZ() - 1 }
        : { id: uid(), t: 'shape', shape: kind, x: l, y: t, w, h, z: maxZ() + 1, txt: '' };
      els().push(G.el);
    }
    Object.assign(G.el, { x: r1(l), y: r1(t), w: r1(Math.max(MINW, w)), h: r1(Math.max(MINW, h)) });
    paint(G.el);
  }
  function onUp(ev) {
    const c = cx(); if (!c) return;
    if (ev.pointerType === 'touch') {
      touches.delete(ev.pointerId);
      if (c.G && c.G.type === 'pinch') { if (touches.size < 2) { c.G = null; c.vp.classList.remove('panning'); } return; }
    }
    const G = c.G; if (!G || (G.id != null && ev.pointerId !== G.id)) return;
    c.G = null; c.guides = [];
    c.vp.classList.remove('panning');
    const p = toWorld(ev.clientX, ev.clientY);
    if (G.type === 'pan') {
      if (G.empty && !G.moved) { if (!ev.shiftKey) setSel([]); tapEmpty(ev, p); }
      applyView(); return;
    }
    if (G.type === 'marquee') {
      const mq = q('.mq', c.ov); if (mq) mq.remove();
      if (!G.moved) { if (!G.shift) setSel([]); tapEmpty(ev, p); } else selChanged();
      return;
    }
    if (G.type === 'move') {
      if (!G.moved) {
        if (G.deferToggle) setSel([...c.sel].filter(id => id !== G.e.id));
        else if (G.collapse) setSel([G.e.id]);
        const e = G.e;
        const now = Date.now(), dbl = c.last && c.last.id === e.id && now - c.last.t < 400 && Math.hypot(ev.clientX - c.last.x, ev.clientY - c.last.y) < 8;
        c.last = dbl ? null : { id: e.id, t: now, x: ev.clientX, y: ev.clientY };
        if (dbl) { dbltap(e, ev); return; }
        if (e.t === 'swatch') copyHex(e.fill);
        else if (e.t === 'board' && !G.shift && e.item_id) enter(e.item_id);
        drawSel(); buildFT(); return;
      }
      const mvd = new Set(G.movers.map(m => m.id));
      G.movers.forEach(m => { if (m.t !== 'conn' && m.t !== 'frame' && !(m.fr && mvd.has(m.fr)) && G.e) assignFrameIfDragged(m, G); });
      commit(); selChanged(); return;
    }
    if (G.type === 'resize' || G.type === 'rotate') {
      if (G.moved) { G.start.forEach(s => { if (AUTOH[s.e.t]) place(s.e); }); commit(); } drawSel(); buildFT(); return;
    }
    if (G.type === 'end') { setHot(null); commit(); selChanged(); return; }
    if (G.type === 'connect') {
      setHot(null);
      if (G.conn) {
        const d = Math.hypot(G.sx - ev.clientX, G.sy - ev.clientY);
        if (d < 14) B.els = els().filter(x => x !== G.conn);
        else { G.conn.z = maxZ() + 1; setSel([G.conn.id]); commit(); return; }
        X.B = B;
      }
      renderConns(); selChanged(); return;
    }
    if (G.type === 'pen') {
      G.path.remove();
      const P = G.pts, sw = c.pen.w, pad = sw / 2 + 1;
      const xs = P.map(a => a[0]), ys = P.map(a => a[1]), l = Math.min(...xs) - pad, t = Math.min(...ys) - pad;
      const w = Math.max(...xs) + pad - l, h = Math.max(...ys) + pad - t;
      const e = { id: uid(), t: 'pen', x: r1(l), y: r1(t), w: r1(w), h: r1(h), w0: r1(w), h0: r1(h), pts: P.map(a => [r1(a[0] - l), r1(a[1] - t)]), stroke: c.pen.c, sw, z: maxZ() + 1 };
      els().push(e); paint(e); assignFrame(e); setSel([e.id]); commit(); return;
    }
    if (G.type === 'create') {
      const kind = G.kind || (c.tool === 'frame' ? 'frame' : c.shape);
      let e = G.el;
      if (!G.moved || !e) {
        if (e) B.els = els().filter(x => x !== e);
        const z = maxZ() + 1;
        if (kind === 'line' || kind === 'arrow') e = { id: uid(), t: 'conn', from: { x: r1(p.x - 80), y: r1(p.y) }, to: { x: r1(p.x + 80), y: r1(p.y) }, arrow: kind === 'arrow', stroke: C.ink, sw: 2, z };
        else if (kind === 'frame') e = { id: uid(), t: 'frame', txt: 'Frame', x: r1(p.x - 180), y: r1(p.y - 130), w: 360, h: 260, z: minZ() - 1 };
        else e = { id: uid(), t: 'shape', shape: kind, x: r1(p.x - 80), y: r1(p.y - 55), w: 160, h: 110, z, txt: '' };
        els().push(e); paint(e);
      }
      if (e.t === 'shape' && e.w < 30 && e.h < 30) { e.w = 160; e.h = 110; }
      if (e.t !== 'frame' && e.t !== 'conn') assignFrame(e);
      setTool('select'); setSel([e.id]); commit();
      return;
    }
  }
  function assignFrameIfDragged(m, G) {
    // only elements the user dragged themselves change frame
    if (!G.mset.has(m.id)) return;
    assignFrame(m);
  }
  function tapEmpty(ev, p) {
    const now = Date.now(), c = X;
    const dbl = c.lastE && now - c.lastE.t < 400 && Math.hypot(ev.clientX - c.lastE.x, ev.clientY - c.lastE.y) < 10;
    c.lastE = dbl ? null : { t: now, x: ev.clientX, y: ev.clientY };
    if (dbl) {
      const n = addEl({ t: 'text', txt: 'Text', x: Math.round(p.x), y: Math.round(p.y) }, { edit: true });
      void n;
    }
  }
  function dbltap(e, ev) {
    if (e.t === 'item' || e.t === 'board') {
      const it = item(e.item_id); if (!it) return;
      if (it.kind === 'board') enter(it.id); else openItem(it.id);
      return;
    }
    if (e.t === 'img' || e.t === 'pen' || e.t === 'sticker' || e.t === 'swatch' || e.t === 'conn') return;
    const at = document.elementFromPoint(ev.clientX, ev.clientY);
    startEdit(e, at, false);
  }
  function copyHex(hex) {
    const done = () => toast('Copied ' + hex);
    try { navigator.clipboard.writeText(hex).then(done, () => { fallbackCopy(hex); done(); }); } catch (e) { fallbackCopy(hex); done(); }
  }
  function fallbackCopy(t) {
    try { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } catch (e) { /* ignore */ }
  }
  function toast(msg) {
    if (!X) return;
    let t = q('.btoast', X.host); if (!t) { t = document.createElement('div'); t.className = 'btoast'; X.host.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 1600);
  }
  function setTool(t, shape) {
    X.tool = t; if (shape) X.shape = shape;
    X.vp.classList.toggle('pen', t === 'pen'); X.vp.classList.toggle('draw', t === 'shape' || t === 'frame');
    q('[data-add="pen"]', X.host) && q('[data-add="pen"]', X.host).classList.toggle('on', t === 'pen');
    q('[data-add="shape"]', X.host) && q('[data-add="shape"]', X.host).classList.toggle('on', t === 'shape');
    q('[data-add="frame"]', X.host) && q('[data-add="frame"]', X.host).classList.toggle('on', t === 'frame');
    if (t !== 'pen') closePops();
  }

  /* ---------- wheel / keys / paste ---------- */
  function onWheel(ev) {
    const c = cx(); if (!c) return;
    if (ev.target.closest('.dr,.bpop,.bft')) return;
    ev.preventDefault();
    const mouse = ev.deltaMode === 1 || (ev.deltaX === 0 && Number.isInteger(ev.deltaY) && Math.abs(ev.deltaY) >= 100);
    if (ev.ctrlKey || ev.metaKey || mouse) {
      const d = ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY;
      zoomAt(ev.clientX, ev.clientY, c.V.z * Math.exp(-d * (ev.ctrlKey ? 0.01 : 0.0015)));
    } else { c.V.x -= ev.deltaX; c.V.y -= ev.deltaY; applyView(); }
  }
  document.addEventListener('keydown', ev => {
    const c = cx(); if (!c) return;
    const tg = ev.target, typing = tg.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(tg.tagName);
    if (ev.key === ' ' && !typing) { c.space = true; c.vp.classList.add('pan'); ev.preventDefault(); return; }
    if (typing) return;
    if (document.querySelector('.scrim.open')) return;
    const mod = ev.metaKey || ev.ctrlKey, k = ev.key.toLowerCase();
    if (mod && k === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y') { ev.preventDefault(); redo(); return; }
    if (mod && k === 'c') { copySel(); return; }
    if (mod && k === 'd') { ev.preventDefault(); duplicate(); return; }
    if (mod && k === 'a') { ev.preventDefault(); setSel(els().map(e => e.id)); return; }
    if (mod && (k === ']' || k === '[')) { ev.preventDefault(); order(k === ']' ? 1 : -1); return; }
    if (mod && k === '0') { ev.preventDefault(); fit(); return; }
    if (k === 'enter' && c.sel.size === 1) { const e = selEls()[0]; if (e && TEXTABLE[e.t] && !e.locked) { ev.preventDefault(); startEdit(e, null, false); return; } }
    if (k === 'delete' || k === 'backspace') { if (c.sel.size) { ev.preventDefault(); del(); } return; }
    if (k === 'escape') { if (c.G && c.G.type === 'pen') return; setTool('select'); setSel([]); closePops(); return; }
    if (k.startsWith('arrow') && c.sel.size) {
      ev.preventDefault();
      const s = ev.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
      withMembers(selEls()).filter(e => e.t !== 'conn' && !e.locked).forEach(e => { e.x += dx; e.y += dy; place(e, true); });
      selEls().filter(e => e.t === 'conn' && !e.locked).forEach(e => { ['from', 'to'].forEach(kk => { if (e[kk] && e[kk].id == null) e[kk] = { x: e[kk].x + dx, y: e[kk].y + dy }; }); });
      renderConns(); drawSel(); clearTimeout(c.nt); c.nt = setTimeout(() => commit(), 400);
    }
  });
  document.addEventListener('keyup', ev => {
    if (ev.key === ' ' && X) { X.space = false; X.vp.classList.remove('pan'); }
  });
  document.addEventListener('paste', ev => {
    const c = cx(); if (!c) return;
    const t = ev.target; if (t.isContentEditable || /INPUT|TEXTAREA/.test(t.tagName)) return;
    const cd = ev.clipboardData; if (!cd) return;
    if ([...(cd.files || [])].some(f => /^image\//.test(f.type))) return; // app.js adds the image
    const txt = (cd.getData('text/plain') || '').trim();
    ev.preventDefault();
    if ((!txt || txt === 'board-clip') && clip) { pasteClip(); return; }
    if (!txt) return;
    const p = spot(220, 60);
    if (/^https?:\/\/\S+$/.test(txt) && /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/i.test((() => { try { return new URL(txt).hostname; } catch (e) { return ''; } })())) { addPin(txt); return; }
    if (/^https?:\/\/\S+$/.test(txt)) { let host = txt; try { host = new URL(txt).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ } addEl({ t: 'link', txt: host, sub: txt, x: p.x, y: p.y }); }
    else addEl({ t: 'text', txt: txt.slice(0, 2000), x: p.x, y: p.y, w: 260 });
  });
  addEventListener('resize', () => { if (cx()) drawSel(); });

  /* ---------- palette from a photo ---------- */
  function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }
  function medianCut(px, n) {
    let boxes = [px];
    while (boxes.length < n) {
      let bi = -1, best = -1, ch = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        for (let k = 0; k < 3; k++) {
          let mn = 255, mx = 0; b.forEach(p => { if (p[k] < mn) mn = p[k]; if (p[k] > mx) mx = p[k]; });
          const sc = (mx - mn) * Math.sqrt(b.length); if (sc > best) { best = sc; bi = i; ch = k; }
        }
      });
      if (bi < 0) break;
      const b = boxes[bi].slice().sort((a, c) => a[ch] - c[ch]), m = b.length >> 1;
      boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
    }
    return boxes.filter(b => b.length).map(b => {
      const s = [0, 0, 0]; b.forEach(p => { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; });
      return { c: s.map(v => Math.round(v / b.length)), n: b.length };
    }).sort((a, b) => b.n - a.n).map(o => '#' + o.c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase());
  }
  async function makePalette(e) {
    if (!e || e.t !== 'img') return;
    let im; try { im = await loadImg(e.file); } catch (err) { return; }
    const cv = document.createElement('canvas'), k = 80 / Math.max(im.naturalWidth, im.naturalHeight, 1);
    cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height).data, px = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
    if (!px.length || !cx()) return;
    const cols = medianCut(px, 5), size = clamp((e.w - 32) / 5, 28, 48), gid = uid();
    let m = maxZ();
    const made = cols.map((hex, i) => ({ id: uid(), t: 'swatch', g: gid, fill: hex, x: r1(e.x + i * (size + 8)), y: r1(e.y + e.h + 16), w: r1(size), h: r1(size), z: ++m }));
    made.forEach(s => { els().push(s); paint(s); });
    setSel(made.map(s => s.id)); commit();
  }

  /* ---------- drawer ---------- */
  function toggleDrawer(force) {
    if (!X) return;
    const open = force != null ? force : !X.drawer;
    if (!open) { if (X.drawer) { X.drawer.remove(); X.drawer = null; } q('[data-b="lib"]', X.host).classList.remove('on'); return; }
    if (X.drawer) return;
    q('[data-b="lib"]', X.host).classList.add('on');
    const d = document.createElement('div'); d.className = 'dr';
    d.innerHTML = `<input class="drq" placeholder="Search" aria-label="Search" autocomplete="off"><div class="drl"></div>`;
    X.host.appendChild(d); X.drawer = d;
    d.addEventListener('pointerdown', ev => ev.stopPropagation());
    const inp = q('.drq', d), list = q('.drl', d);
    let seq = 0, tm = null, shown = [];
    const draw = items => {
      shown = items.slice(0, 120);
      list.innerHTML = shown.map(i => `<div class="dri" data-it="${i.id}"><span class="drt">${i.image ? `<img src="${esc(i.image)}" alt="" draggable="false">` : `<i style="background:${grad(hueOf(i.id))}"></i>`}</span><span class="drx"><b>${esc(i.title || (i.body || '').split('\n')[0] || KIND_NAME[i.kind])}</b><small>${esc(KIND_NAME[i.kind] || i.kind)} · ${esc(fmtDate(i.created_at))}</small></span></div>`).join('') || '<div class="dre">Nothing here</div>';
    };
    const base = () => S.items.filter(i => i.id !== X.B.id).slice().sort((a, b) => b.created_at - a.created_at);
    draw(base());
    inp.oninput = () => {
      clearTimeout(tm);
      const v = inp.value.trim(); if (!v) { draw(base()); return; }
      const my = ++seq;
      tm = setTimeout(async () => {
        const r = await api('GET', '/api/search?smart=0&q=' + encodeURIComponent(v));
        if (my !== seq || !X) return;
        draw((r.ids || []).map(item).filter(Boolean).filter(i => i.id !== X.B.id));
      }, 200);
    };
    list.addEventListener('pointerdown', ev => {
      const row = ev.target.closest('.dri'); if (!row) return;
      const it = item(+row.dataset.it); if (!it) return;
      const sx = ev.clientX, sy = ev.clientY; let ghost = null;
      const mv = m => {
        if (m.pointerType !== 'mouse') return;
        if (!ghost && Math.hypot(m.clientX - sx, m.clientY - sy) > 6) { ghost = row.cloneNode(true); ghost.className = 'dri ghost'; document.body.appendChild(ghost); }
        if (ghost) { ghost.style.left = m.clientX + 8 + 'px'; ghost.style.top = m.clientY + 8 + 'px'; }
      };
      const up = u => {
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
        if (ghost) {
          ghost.remove();
          if (!X) return;
          const r = X.vp.getBoundingClientRect();
          if (u.clientX > r.left && u.clientX < r.right && u.clientY > r.top && u.clientY < r.bottom && !d.contains(document.elementFromPoint(u.clientX, u.clientY))) {
            const p = toWorld(u.clientX, u.clientY); addItemCard(it, p.x, p.y);
          }
        } else if (Math.hypot(u.clientX - sx, u.clientY - sy) < 6) addItemCard(it);
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  }
  function addItemCard(it, x, y) {
    const d = DEF.item, h = it.image ? 240 : 120;
    const p = x != null ? { x: x - d.w / 2, y: y - h / 2 } : spot(d.w, h);
    return addEl({ t: 'item', item_id: it.id, x: Math.round(p.x), y: Math.round(p.y), w: d.w, h });
  }

  /* ---------- boards in boards ---------- */
  async function newBoard() {
    const it = await api('POST', '/api/items', { kind: 'board', text: 'Board' });
    if (!it || !it.id) return;
    S.items.unshift(it); renderSide(); startPoll();
    if (!cx()) return;
    const d = DEF.board, p = spot(d.w, d.h);
    addEl({ t: 'board', item_id: it.id, x: Math.round(p.x), y: Math.round(p.y), w: d.w, h: d.h });
  }
  function enter(id) {
    if (!X) return;
    flushBoard(); nav.stack.push(X.B.id); nav.keep = true; openBoard(id);
  }
  function back() {
    flushBoard();
    if (nav.stack.length) { const p = nav.stack.pop(); nav.keep = true; openBoard(p); }
    else { nav.stack = []; leaveBoard(); S.view = 'grid'; render(); }
  }

  /* ---------- export ---------- */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function fontOf(e, size, bold) {
    return `${e.italic ? 'italic ' : ''}${bold != null ? bold : (e.bold ? 700 : (e.t === 'text' ? 500 : 400))} ${size}px ${FONTS[e.font || 'sans']}`;
  }
  function wrap(g, text, maxW) {
    const out = [];
    String(text || '').split('\n').forEach(par => {
      if (!par) { out.push(''); return; }
      let line = '';
      par.split(/(\s+)/).forEach(tok => {
        if (!tok) return;
        const test = line + tok;
        if (g.measureText(test).width <= maxW || !line) {
          if (g.measureText(tok).width > maxW && !/^\s+$/.test(tok)) {
            // break long word by characters
            for (const ch of tok) { if (g.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; }
          } else line = test;
        } else { out.push(line.replace(/\s+$/, '')); line = /^\s+$/.test(tok) ? '' : tok; }
      });
      out.push(line.replace(/\s+$/, ''));
    });
    return out;
  }
  function drawText(g, e, text, x, y, w, h, o) {
    o = o || {};
    const size = o.size || e.size || (DEF[e.t] || {}).size || 14;
    g.font = o.font || fontOf(e, size); g.fillStyle = o.color || e.color || C.ink; g.textBaseline = 'top';
    const lines = wrap(g, text, w), lh = size * 1.4, total = lines.length * lh;
    const align = o.align || e.align || (e.t === 'shape' ? 'center' : 'left');
    let ty = o.middle ? y + (h - total) / 2 : y;
    g.textAlign = align;
    const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    lines.forEach((l, i) => { const yy = ty + i * lh + (lh - size) / 2 - size * 0.08; if (!o.clipH || yy < y + o.clipH) g.fillText(l, tx, yy); });
    g.textAlign = 'left';
    return total;
  }
  function cover(g, im, x, y, w, h, r) {
    g.save(); rr(g, x, y, w, h, r); g.clip();
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    g.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
  }
  function drawEl(g, e, imgs) {
    if (e.t === 'conn') {
      const o = connGeom(e), col = e.stroke || C.ink;
      g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = e.sw || 2; g.lineCap = 'round'; g.lineJoin = 'round';
      g.stroke(new Path2D(o.d)); if (o.head) { g.fill(new Path2D(o.head)); g.stroke(new Path2D(o.head)); } g.restore(); return;
    }
    const c = ctr(e);
    g.save(); g.translate(c.x, c.y); g.rotate(rad(e.rot || 0)); g.translate(-e.w / 2, -e.h / 2);
    const w = e.w, h = e.h, t = e.t;
    if (t === 'note') {
      g.save(); g.shadowColor = 'rgba(20,20,10,.14)'; g.shadowBlur = 14; g.shadowOffsetY = 4; g.fillStyle = e.fill || C.note; rr(g, 0, 0, w, h, R.none); g.fill(); g.restore();
      drawText(g, e, e.txt, 14, 14, w - 28, h - 28);
    } else if (t === 'text') {
      if (e.fill !== 'none') { g.save(); g.shadowColor = 'rgba(20,20,10,.08)'; g.shadowBlur = 10; g.shadowOffsetY = 2; g.fillStyle = e.fill || C.card; rr(g, 0, 0, w, h, R.ui); g.fill(); g.restore(); g.strokeStyle = C.hair; g.lineWidth = 1; rr(g, 0.5, 0.5, w - 1, h - 1, R.ui); g.stroke(); }
      drawText(g, e, e.txt, 16, 12, w - 32, h - 24);
    } else if (t === 'link') {
      g.save(); g.shadowColor = 'rgba(20,20,10,.08)'; g.shadowBlur = 10; g.shadowOffsetY = 2; g.fillStyle = e.fill && e.fill !== 'none' ? e.fill : C.card; rr(g, 0, 0, w, h, R.ui); g.fill(); g.restore();
      g.strokeStyle = C.hair; rr(g, 0.5, 0.5, w - 1, h - 1, R.ui); g.stroke();
      const th = drawText(g, e, e.txt, 14, 12, w - 28, h, { font: fontOf(e, e.size || 14, e.bold ? 700 : 500) });
      drawText(g, e, e.sub, 14, 12 + th + 2, w - 28, h, { size: 12, color: C.muted, font: fontOf(e, 12, 400) });
    } else if (t === 'shape') {
      const sw = e.sw == null ? 2 : e.sw, o = sw / 2, fill = e.fill === 'none' ? null : (e.fill || C.shape);
      g.lineWidth = sw; g.strokeStyle = e.stroke || C.shapeLine; g.fillStyle = fill || C.ink; g.lineJoin = 'round';
      g.beginPath();
      if (e.shape === 'ellipse') g.ellipse(w / 2, h / 2, Math.max(1, w / 2 - o), Math.max(1, h / 2 - o), 0, 0, Math.PI * 2);
      else if (e.shape === 'triangle') { g.moveTo(w / 2, o); g.lineTo(w - o, h - o); g.lineTo(o, h - o); g.closePath(); }
      else rr(g, o, o, w - sw, h - sw, 12);
      if (fill) g.fill(); if (sw) g.stroke();
      if (e.txt) { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); drawText(g, e, e.txt, 12, 8, w - 24, h - 16, { middle: true }); g.restore(); }
    } else if (t === 'img') {
      const im = imgs.get(e.file); g.save(); g.shadowColor = 'rgba(20,20,10,.14)'; g.shadowBlur = 14; g.shadowOffsetY = 4; g.fillStyle = C.card; rr(g, 0, 0, w, h, e.sq ? 0 : R.ui); g.fill(); g.restore();
      if (im) cover(g, im, 0, 0, w, h, e.sq ? 0 : R.ui);
    } else if (t === 'pen') {
      g.strokeStyle = e.stroke || C.ink; g.lineWidth = e.sw || 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(penPath(e)));
    } else if (t === 'sticker') {
      g.font = `${Math.min(w, h) * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C.ink;
      g.fillText(e.emoji || '', w / 2, h / 2 + Math.min(w, h) * 0.04);
    } else if (t === 'frame') {
      g.fillStyle = e.fill || C.frame; rr(g, 0, 0, w, h, R.ui); g.fill(); g.strokeStyle = C.hair; g.lineWidth = 1; rr(g, 0.5, 0.5, w - 1, h - 1, R.ui); g.stroke();
      g.font = '500 14px ' + FONTS.sans; g.fillStyle = C.ink; g.textBaseline = 'top'; g.fillText(e.txt || '', 14, 9, w - 28);
    } else if (t === 'swatch') {
      g.fillStyle = e.fill || C.line; rr(g, 0, 0, w, h, R.row); g.fill(); g.strokeStyle = C.line; rr(g, 0.5, 0.5, w - 1, h - 1, R.row); g.stroke();
    } else if (t === 'item' || t === 'board') {
      const it = item(e.item_id);
      g.save(); g.shadowColor = 'rgba(20,20,10,.08)'; g.shadowBlur = 10; g.shadowOffsetY = 2; g.fillStyle = C.card; rr(g, 0, 0, w, h, R.ui); g.fill(); g.restore();
      g.strokeStyle = C.hair; g.lineWidth = 1; rr(g, 0.5, 0.5, w - 1, h - 1, R.ui); g.stroke();
      const file = t === 'item' ? (it && it.image) : previews[e.item_id], ih = file || t === 'board' ? Math.round(h * 0.58) : 0, im = file && imgs.get(file);
      if (ih) { if (im) cover(g, im, 0, 0, w, ih, R.ui); else { g.save(); rr(g, 0, 0, w, ih, R.ui); g.clip(); g.fillStyle = C.soft; g.fillRect(0, 0, w, ih); g.restore(); } }
      const kind = t === 'board' ? 'Board' : (it ? (KIND_NAME[it.kind] || it.kind) : ''), title = it ? (it.title || (it.body || '').split('\n')[0] || kind) : 'Deleted';
      g.font = '500 11px ' + FONTS.sans; g.fillStyle = C.muted; g.textBaseline = 'top'; g.fillText(String(kind).toUpperCase(), 14, ih + 12);
      g.font = '500 14px ' + FONTS.sans; g.fillStyle = C.ink;
      const lines = wrap(g, title, w - 28).slice(0, ih ? 2 : 4); lines.forEach((l, i) => g.fillText(l, 14, ih + 30 + i * 19));
      if (t === 'item' && it) { g.font = '12px ' + FONTS.sans; g.fillStyle = C.muted; g.fillText(fmtDate(it.created_at), 14, h - 22); }
    }
    if (e.locked) { /* lock mark is an editing aid only */ }
    g.restore();
  }
  async function exportCanvas(onlySel) {
    if (!X) return null;
    let list = onlySel ? withMembers(selEls()) : els().slice();
    if (onlySel) { const ids = new Set(list.map(e => e.id)); els().forEach(c => { if (c.t === 'conn' && !ids.has(c.id) && [c.from, c.to].every(r => r && (r.id == null || ids.has(r.id)))) { list.push(c); } }); }
    if (!list.length) return null;
    try { await document.fonts.load(`16px "Caveat"`); } catch (e) { /* offline */ }
    const imgs = new Map(), files = new Set();
    list.forEach(e => { if (e.t === 'img' && e.file) files.add(e.file); if (e.t === 'item') { const it = item(e.item_id); if (it && it.image) files.add(it.image); } if (e.t === 'board') { const pv = previews[e.item_id]; if (pv) files.add(pv); } });
    await Promise.all([...files].map(f => loadImg(f).then(im => imgs.set(f, im)).catch(() => {})));
    const b = union(list.map(boxOf)), M = 40, W = Math.ceil(b.r - b.l + M * 2), H = Math.ceil(b.b - b.t + M * 2);
    const sc = Math.min(2, 8000 / Math.max(W, H), Math.sqrt(36e6 / (W * H)));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(W * sc)); cv.height = Math.max(1, Math.round(H * sc));
    const g = cv.getContext('2d'); g.scale(sc, sc);
    g.fillStyle = C.page; g.fillRect(0, 0, W, H);
    g.translate(M - b.l, M - b.t);
    const sorted = list.filter(e => e.t !== 'conn').sort((a, c) => (a.z || 0) - (c.z || 0));
    sorted.forEach(e => drawEl(g, e, imgs));
    list.filter(e => e.t === 'conn').forEach(e => drawEl(g, e, imgs));
    return cv;
  }
  async function exportPNG(onlySel) {
    const cv = await exportCanvas(onlySel); if (!cv) return null;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const it = item(X.B.id) || {}, name = ((it.title || 'board').replace(/[^\w\- ]+/g, '').trim() || 'board') + '.png';
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return { name, size: blob.size, w: cv.width, h: cv.height };
  }

  /* ---------- stickers / pen / shape pickers ---------- */
  function stickerPop(anchor) {
    let h = '<div class="stk">';
    Object.keys(STICKERS).forEach(k => { h += `<h6>${k}</h6><div class="sg">${STICKERS[k].map(s => `<button data-e="${s}">${s}</button>`).join('')}</div>`; });
    showPop(anchor, h + '</div>', ev => {
      const b = ev.target.closest('[data-e]'); if (!b) return;
      const d = DEF.sticker, p = spot(d.w, d.h);
      closePops(); addEl({ t: 'sticker', emoji: b.dataset.e, x: p.x, y: p.y, w: d.w, h: d.h });
    });
  }
  function shapePop(anchor) {
    const items = [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['triangle', 'Triangle'], ['line', 'Line'], ['arrow', 'Arrow']];
    showPop(anchor, `<div class="shp">${items.map(([k, n]) => `<button data-s="${k}" title="${n}" class="${X.tool === 'shape' && X.shape === k ? 'on' : ''}">${ICONS[k]}</button>`).join('')}</div>`, ev => {
      const b = ev.target.closest('[data-s]'); if (!b) return;
      setTool('shape', b.dataset.s); closePops(); setSel([]);
    });
  }
  function penPop(anchor) {
    const render = () => `<div class="pnp"><div class="pc">${PEN_COLORS.map(c => `<button data-pc="${c}" class="cs ${X.pen.c === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div><div class="pw">${PEN_W.map(w => `<button data-pw="${w}" class="${X.pen.w === w ? 'on' : ''}"><i style="height:${w}px"></i></button>`).join('')}</div></div>`;
    showPop(anchor, render(), ev => {
      const c = ev.target.closest('[data-pc]'), w = ev.target.closest('[data-pw]');
      if (c) X.pen.c = c.dataset.pc; else if (w) X.pen.w = +w.dataset.pw; else return;
      X.pop.innerHTML = render();
    });
  }

  /* ---------- mount ---------- */
  function mount(Bo) {
    const vp = document.getElementById('board'); if (!vp) return;
    const host = vp.parentNode;
    if (!nav.keep) nav.stack = []; nav.keep = false;
    touches.clear();
    vp.innerHTML = '<div class="bw"><svg class="cn" width="1" height="1"></svg><svg class="tmp" width="1" height="1"></svg></div><div class="ov"></div>';
    const world = q('.bw', vp);
    vp.setAttribute('role', 'group'); vp.setAttribute('aria-label', 'Board canvas'); vp.setAttribute('aria-description', 'Tab moves between items. Arrow keys move the selected item, Enter edits its text, Delete removes it, Escape deselects.');
    X = { B: Bo, vp, host, world, cn: q('.cn', vp), tmp: q('.tmp', vp), ov: q('.ov', vp), V: { x: 80, y: 110, z: 1 }, sel: new Set(), tool: 'select', shape: 'rect', pen: { c: PEN_COLORS[0], w: 4 }, nodes: new Map(), hist: { undo: [], redo: [], cur: '' }, G: null, guides: [], addN: 0 };
    // toolbars
    host.querySelectorAll('.bft,.bpop,.dr,.zc,.btoast').forEach(n => n.remove());
    const ft = document.createElement('div'); ft.className = 'bft'; ft.hidden = true; host.appendChild(ft); X.ft = ft;
    ft.addEventListener('click', onFT); ft.addEventListener('pointerdown', ev => ev.stopPropagation());
    ft.addEventListener('change', ev => { if (ev.target.dataset.a === 'font') { const v = ev.target.value; applyStyle(e => { e.font = v; }, e => TEXTABLE[e.t]); } });
    const tb = q('.toolbar', host);
    tb.innerHTML = ['note:Note', 'text:Text', 'shape:Shape', 'pen:Pen', 'sticker:Sticker', 'frame:Frame', 'img:Image', 'pin:Pinterest', 'link:Link'].map(s => { const [k, n] = s.split(':'); return `<button data-add="${k}">${n}</button>`; }).join('');
    tb.onclick = ev => {
      const a = ev.target.closest('[data-add]'); if (!a || !cx()) return;
      const t = a.dataset.add; ev.stopPropagation();
      if (X.pop && X.popAnchor === a) { closePops(); return; }
      closePops();
      if (t === 'img') { q('#boardFile').click(); return; }
      if (t === 'board') { newBoard(); return; }
      if (t === 'pin') {
        showPop(a, '<div class="pinp"><input id="boardPinIn" placeholder="Paste a Pinterest link, press Enter" aria-label="Pinterest link"></div>', () => {});
        const inp = q('#boardPinIn'); inp.focus();
        inp.onkeydown = e2 => { e2.stopPropagation(); if (e2.key === 'Escape') closePops(); if (e2.key === 'Enter' && inp.value.trim()) { const u = inp.value.trim(); closePops(); addPin(u); } };
        return;
      }
      if (t === 'sticker') { stickerPop(a); return; }
      if (t === 'shape') { if (X.tool === 'shape') { setTool('select'); return; } shapePop(a); return; }
      if (t === 'pen') { if (X.tool === 'pen') { setTool('select'); return; } setTool('pen'); setSel([]); penPop(a); return; }
      if (t === 'frame') { setTool(X.tool === 'frame' ? 'select' : 'frame'); setSel([]); return; }
      setTool('select'); addKind(t);
    };
    const bar = q('.boardbar', host);
    if (bar && !q('[data-b="lib"]', bar)) {
      bar.insertAdjacentHTML('beforeend', `<button type="button" class="ib" data-b="lib" aria-label="braindump">${ICONS.lib}</button><button type="button" class="ib" data-b="exp" aria-label="Export">${ICONS.exp}</button>`);
      bar.addEventListener('click', ev => {
        const b = ev.target.closest('[data-b]'); if (!b || !cx()) return;
        if (b.dataset.b === 'lib') toggleDrawer();
        else if (b.dataset.b === 'exp') {
          showPop(b, `<div class="xp"><button data-x="all">Board</button><button data-x="sel" ${X.sel.size ? '' : 'disabled'}>Selection</button></div>`, e2 => { const x = e2.target.closest('[data-x]'); if (!x || x.disabled) return; closePops(); exportPNG(x.dataset.x === 'sel'); });
        }
      });
    }
    const zc = document.createElement('div'); zc.className = 'zc';
    zc.innerHTML = `<button data-z="undo" aria-label="Undo" disabled>${ICONS.undo}</button><button data-z="redo" aria-label="Redo" disabled>${ICONS.redo}</button><span class="zs"></span><button data-z="out" aria-label="Zoom out">−</button><button data-z="pct" class="pct">100%</button><button data-z="in" aria-label="Zoom in">+</button><button data-z="fit" aria-label="Fit">${ICONS.fit}</button>`;
    host.appendChild(zc);
    zc.addEventListener('pointerdown', ev => ev.stopPropagation());
    zc.addEventListener('click', ev => {
      const b = ev.target.closest('[data-z]'); if (!b || !cx()) return;
      const z = b.dataset.z;
      if (z === 'undo') undo(); else if (z === 'redo') redo(); else if (z === 'in') zoomCenter(1.25); else if (z === 'out') zoomCenter(0.8);
      else if (z === 'pct') { const r = vp.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1); } else if (z === 'fit') fit(X.sel.size ? selEls() : null);
    });
    vp.addEventListener('pointerdown', onDown); vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp); vp.addEventListener('pointercancel', onUp);
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('contextmenu', ev => { if (ev.target.closest('.bel,.ov')) ev.preventDefault(); });
    // content
    els().forEach((e, i) => { if (e.z == null) e.z = e.t === 'frame' ? -1 : i + 1; });
    els().forEach(e => { if (e.t !== 'conn') paint(e); });
    renderConns();
    let v = null; try { v = JSON.parse(localStorage.getItem('board.view.' + Bo.id) || 'null'); } catch (e) { v = null; }
    if (v && isFinite(v.x) && isFinite(v.y) && isFinite(v.z)) { X.V.x = v.x; X.V.y = v.y; X.V.z = clamp(v.z, 0.1, 4); applyView(true); }
    else if (els().length) fit(); else applyView(true);
    X.hist.cur = JSON.stringify(els());
    if (X.drawer) toggleDrawer(false);
  }
  // Pinterest link -> the pin's image, added to the board
  function addPin(url) {
    toast('Getting the pin…');
    return fetch('/api/pin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) })
      .then(r => r.json()).catch(() => ({ error: 'Pinterest did not open.' }))
      .then(r => { if (r.error) { toast(r.error); return; } return addImage(r.file); });
  }
  function addImage(file, px, py) {
    if (!cx()) return Promise.resolve();
    return loadImg(file).then(im => [im.naturalWidth, im.naturalHeight], () => [200, 200]).then(dim => {
      if (!cx()) return;
      const w = 220, h = Math.round(w * dim[1] / (dim[0] || 1));
      let p = px != null ? toWorld(px, py) : null;
      const s = p ? { x: p.x, y: p.y } : (() => { const q2 = spot(w, h); return { x: q2.x + w / 2, y: q2.y + h / 2 }; })();
      addEl({ t: 'img', x: Math.round(s.x - w / 2), y: Math.round(s.y - h / 2), w, h, file });
    });
  }

  window.BoardApp = {
    mount, back, enter, addImage, exportCanvas, exportPNG, undo, redo, fit: () => X && fit(),
    state: () => X, addKind: t => X && addKind(t), copy: copySel, paste: pasteClip, duplicate, del, setSel: ids => X && setSel(ids), palette: id => X && makePalette(byId(id)),
    medianCut, connGeom, stack: () => nav.stack.slice()
  };
})();

export {  }
