// Link metadata and image files for braindump. No packages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const FILES_DIR = path.join(process.env.BRAINDUMP_DATA ? path.resolve(process.env.BRAINDUMP_DATA) : path.join(__dirname, '..', 'data'), 'files');
fs.mkdirSync(FILES_DIR, { recursive: true });

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const MAX_HTML = 2 * 1024 * 1024;
const MAX_IMAGE = 20 * 1024 * 1024;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', pound: '£', cent: '¢', yen: '¥', copy: '©', reg: '®', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
function decode(s) {
  return String(s == null ? '' : s)
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => safeChar(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => safeChar(parseInt(d, 10), m))
    .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENTITIES ? ENTITIES[n.toLowerCase()] : m));
}
function safeChar(c, fallback) { try { return String.fromCodePoint(c); } catch { return fallback; } }
const clean = s => decode(s).replace(/\s+/g, ' ').trim();

async function fetchWithTimeout(url, opts = {}, ms = 10000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { redirect: 'follow', ...opts, signal: ctl.signal });
  } finally { clearTimeout(timer); }
}

// Read a response body up to a byte limit.
async function readLimited(res, limit) {
  if (!res.body) return Buffer.alloc(0);
  const chunks = []; let n = 0;
  for await (const c of res.body) {
    chunks.push(c); n += c.length;
    if (n > limit) break;
  }
  return Buffer.concat(chunks).subarray(0, limit);
}

function metaMap(html) {
  const map = {};
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const key = (/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag) || [])[1];
    const val = (/\bcontent\s*=\s*"([^"]*)"/i.exec(tag) || /\bcontent\s*=\s*'([^']*)'/i.exec(tag) || [])[1];
    if (key && val != null) {
      const k = key.toLowerCase();
      if (!(k in map) && val.trim()) map[k] = clean(val);
    }
  }
  return map;
}

function jsonLdBlocks(html) {
  const out = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    try { out.push(JSON.parse(m[1].trim())); } catch { /* ignore broken block */ }
  }
  return out;
}
function flatten(node, acc = []) {
  if (Array.isArray(node)) node.forEach(n => flatten(n, acc));
  else if (node && typeof node === 'object') {
    acc.push(node);
    if (node['@graph']) flatten(node['@graph'], acc);
  }
  return acc;
}
const typesOf = n => [].concat(n['@type'] || []).map(String);
const nameOf = v => {
  if (!v) return null;
  if (Array.isArray(v)) return nameOf(v[0]);
  if (typeof v === 'string') return clean(v) || null;
  if (typeof v === 'object') return nameOf(v.name);
  return null;
};
const imageOf = v => {
  if (!v) return null;
  if (Array.isArray(v)) return imageOf(v[0]);
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return v.url || v.contentUrl || null;
  return null;
};

const SYMBOLS = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', CAD: 'CA$', AUD: 'A$', CHF: 'CHF ', SEK: 'SEK ', NOK: 'NOK ', DKK: 'DKK ', PLN: 'PLN ', CZK: 'CZK ' };
function formatPrice(amount, currency) {
  if (amount == null || amount === '') return null;
  const a = String(amount).trim();
  if (!a) return null;
  if (!currency) return a;
  const c = String(currency).toUpperCase();
  const sym = SYMBOLS[c];
  if (sym) return sym.endsWith(' ') ? sym + a : sym + a;
  return c + ' ' + a;
}
function priceFromOffer(o) {
  if (!o) return null;
  if (Array.isArray(o)) return priceFromOffer(o[0]);
  const spec = o.priceSpecification && (Array.isArray(o.priceSpecification) ? o.priceSpecification[0] : o.priceSpecification);
  const amount = o.price ?? o.lowPrice ?? (spec && spec.price);
  const cur = o.priceCurrency || (spec && spec.priceCurrency);
  if (amount == null && o.offers) return priceFromOffer(o.offers);
  return formatPrice(amount, cur);
}

function absolute(u, base) {
  if (!u) return null;
  try { return new URL(decode(u).trim(), base).href; } catch { return null; }
}

function siteName(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
}

// A title made from the link itself, for when the page tells us nothing: ".../topshop-skewed-boyfriend-jean" → "Topshop skewed boyfriend jean"
function titleFromUrl(url) {
  try {
    const seg = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean).pop() || '';
    const t = seg.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
    return /[a-z]{3}/i.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : null;
  } catch { return null; }
}
// Shopify shops answer /products/<handle>.js with the product as JSON, also when the page itself is blocked
const EURO_HOST = /(^|\.)eu\.|\.(si|de|at|fr|it|es|nl|be|ie|pt|fi|gr|sk|lt|lv|ee|hr|lu|mt|cy|eu)$/i;
async function shopifyMeta(url) {
  try {
    const u = new URL(url), m = /^(.*\/products\/[^/?#]+)/.exec(u.pathname);
    if (!m) return null;
    const res = await fetchWithTimeout(u.origin + m[1] + '.js', { headers: { 'User-Agent': UA, Accept: 'application/json' } }, 10000);
    if (!res.ok) return { status: res.status, retry: res.headers.get('retry-after') };
    const p = JSON.parse((await readLimited(res, MAX_HTML)).toString('utf8'));
    if (!p || !p.title) return null;
    const vid = u.searchParams.get('variant'), v = (p.variants || []).find(x => String(x.id) === vid);
    const cents = v ? v.price : p.price, img = (v && v.featured_image && v.featured_image.src) || p.featured_image || (p.images || [])[0];
    return {
      title: clean(p.title), brand: p.vendor ? clean(p.vendor) : null,
      price: cents != null ? formatPrice((cents / 100).toFixed(2), EURO_HOST.test(u.hostname) ? 'EUR' : null) : null,
      image_url: img ? absolute(img, u.origin) : null,
      description: p.description ? clean(String(p.description).replace(/<[^>]+>/g, ' ')).slice(0, 600) : null
    };
  } catch { return null; }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// A shop that says "too many requests" gets one more try after the wait it asks for (at most a minute and a half)
async function politeFetch(url, opts) {
  let res = await fetchWithTimeout(url, opts, 10000);
  const after = Number(res.headers.get('retry-after'));
  if (res.status === 429 && after > 0 && after <= 90) { await wait(after * 1000 + 500); res = await fetchWithTimeout(url, opts, 10000); }
  return res;
}

async function fetchLinkMeta(url) {
  const out = await pageMeta(url);
  // the page gave no price or picture (blocked, or built in the browser): ask Shopify, then fall back to the link's own words
  if (!out.price || !out.image_url) {
    let s = await shopifyMeta(url);
    if (s && s.status === 429 && Number(s.retry) > 0 && Number(s.retry) <= 90) { await wait(Number(s.retry) * 1000 + 500); s = await shopifyMeta(url); }
    if (s && s.title) {
      if (!out.title) out.title = s.title;
      if (!out.price) out.price = s.price;
      if (!out.image_url) out.image_url = s.image_url;
      if (!out.description) out.description = s.description;
      if (s.brand && (!out.brand || out.brand === siteName(url))) out.brand = s.brand;
    }
  }
  if (!out.title) out.title = titleFromUrl(url);
  return out;
}

async function pageMeta(url) {
  const out = { title: null, brand: null, price: null, image_url: null, description: null };
  try {
    const res = await politeFetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }
    });
    const finalUrl = res.url || url;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    out.brand = siteName(finalUrl);
    if (ctype.startsWith('image/')) { out.image_url = finalUrl; return out; }
    if (!res.ok) return out;
    const html = (await readLimited(res, MAX_HTML)).toString('utf8');
    const meta = metaMap(html);

    let title = meta['og:title'] || meta['twitter:title'];
    if (!title) { const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html); if (t) title = clean(t[1]); }
    let description = meta['og:description'] || meta['twitter:description'] || meta['description'];
    let image = meta['og:image'] || meta['og:image:url'] || meta['og:image:secure_url'] || meta['twitter:image'] || meta['twitter:image:src'];
    let brand = meta['og:site_name'];
    let price = null;

    const nodes = jsonLdBlocks(html).flatMap(b => flatten(b));
    const product = nodes.find(n => typesOf(n).some(t => /^Product$/i.test(t) || /ProductGroup/i.test(t)));
    if (product) {
      // a product group (sizes, colours) keeps price and picture on its variants: use the one this link points at
      const vars = [].concat(product.hasVariant || []).filter(v => v && typeof v === 'object');
      if (vars.length) {
        const page = (new URL(finalUrl).pathname.split('/').pop() || '').replace(/\.[a-z]+$/i, '');
        const seg = v => String(v.url || v['@id'] || '').split(/[?#]/)[0].split('/').pop().replace(/\.[a-z]+$/i, '');
        const v = (page && vars.find(x => seg(x) === page || String(x.sku || '') === page)) || (page && vars.find(x => seg(x).startsWith(page) || String(x.sku || '').startsWith(page))) || vars[0];
        if (!product.offers && v.offers) product.offers = v.offers;
        if (!product.image && v.image) product.image = v.image;
      }
      // brand given only as a link to another block on the page ({"@id": ...}): look up its name
      if (product.brand && product.brand['@id'] && !product.brand.name) { const b = nodes.find(n => n['@id'] === product.brand['@id'] && n.name); if (b) product.brand = b; }
      price = priceFromOffer(product.offers) || null;
      const pb = nameOf(product.brand);
      if (pb) brand = pb;
      if (!title) title = nameOf(product.name);
      if (!image) image = imageOf(product.image);
      if (!description && product.description) description = clean(product.description);
    } else {
      const art = nodes.find(n => typesOf(n).some(t => /Article|NewsArticle|BlogPosting|Recipe|WebPage/i.test(t)));
      if (art) {
        if (!title) title = nameOf(art.headline || art.name);
        if (!image) image = imageOf(art.image);
        if (!description && art.description) description = clean(art.description);
      }
    }
    if (!price) {
      const amount = meta['product:price:amount'] || meta['og:price:amount'] || meta['price'];
      const cur = meta['product:price:currency'] || meta['og:price:currency'] || meta['pricecurrency'];
      price = formatPrice(amount, cur);
    }
    if (!brand) brand = meta['product:brand'] || meta['application-name'] || siteName(finalUrl);
    // no price in the product data: ASOS keeps it only in its page state, next to the product's own id from the link
    // ("productId":210356243,"productPrice":{"current":{"value":32,"text":"£32.00"}}); other products on the page have their own
    if (!price) {
      const pid = /\/prd\/(\d+)/.exec(new URL(finalUrl).pathname);
      const st = pid && new RegExp('"productId"\\s*:\\s*' + pid[1] + '\\s*,\\s*"productPrice"\\s*:\\s*\\{\\s*"current"\\s*:\\s*\\{\\s*"value"\\s*:\\s*[\\d.]+\\s*,\\s*"text"\\s*:\\s*"([^"]{1,30})"').exec(html);
      if (st) price = clean(st[1]);
    }
    // no preview tags: take the photo the page marks as the product's own (itemprop="image"), or <link rel="image_src">
    if (!image) {
      const tag = /<(?:img|meta|link)\b[^>]*\bitemprop\s*=\s*["']image["'][^>]*>/i.exec(html) || /<link\b[^>]*\brel\s*=\s*["']image_src["'][^>]*>/i.exec(html);
      const at = tag && /\b(?:content|src|href)\s*=\s*["']([^"']+)["']/i.exec(tag[0]);
      if (at) image = decode(at[1]);
    }

    out.title = title ? title.slice(0, 300) : null;
    out.brand = brand ? String(brand).slice(0, 120) : null;
    out.price = price || null;
    out.image_url = absolute(image, finalUrl);
    out.description = description ? description.slice(0, 600) : null;
  } catch { /* return what we have */ }
  return out;
}

function sniffExt(buf, contentType, hint) {
  if (buf.length > 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8) return '.jpg';
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
    if (buf.subarray(0, 3).toString() === 'GIF') return '.gif';
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return '.webp';
    if (buf.subarray(4, 8).toString() === 'ftyp') {
      const brand = buf.subarray(8, 12).toString();
      if (/^(heic|heix|mif1|msf1)/.test(brand)) return '.heic';
      if (/^avif/.test(brand)) return '.avif';
    }
    const head = buf.subarray(0, 256).toString('utf8').trimStart();
    if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return '.svg';
  }
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  const byType = { 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'image/avif': '.avif', 'image/heic': '.heic' };
  if (byType[ct]) return byType[ct];
  const e = path.extname(String(hint || '')).toLowerCase();
  if (/^\.(jpe?g|png|gif|webp|svg|avif|heic|bmp)$/.test(e)) return e === '.jpeg' ? '.jpg' : e;
  return '.jpg';
}

function saveBuffer(buf, filenameHint, contentType) {
  const name = crypto.randomBytes(12).toString('hex') + sniffExt(buf, contentType, filenameHint);
  fs.writeFileSync(path.join(FILES_DIR, name), buf);
  return name;
}

// Files attached to a note: images keep an image extension, anything else keeps its own (safe) extension.
function saveAttachment(buf, filenameHint, contentType) {
  const e = path.extname(String(filenameHint || '')).toLowerCase();
  const magic = buf.length > 12 && (buf[0] === 0xff && buf[1] === 0xd8 || buf.subarray(1, 4).toString() === 'PNG' || buf.subarray(0, 3).toString() === 'GIF' || (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP'));
  const image = magic || /^image\//.test(String(contentType || '')) || /^\.(jpe?g|png|gif|webp|svg|avif|heic|bmp)$/.test(e);
  if (image) {
    let file = saveBuffer(buf, filenameHint, contentType);
    if (file.endsWith('.heic')) { // browsers cannot show HEIC; macOS can convert it
      try {
        const src = path.join(FILES_DIR, file), out = src.replace(/\.heic$/, '.jpg');
        require('node:child_process').execFileSync('sips', ['-s', 'format', 'jpeg', src, '--out', out], { stdio: 'ignore', timeout: 30000 });
        fs.rmSync(src); file = path.basename(out);
      } catch (e) { /* keep the HEIC */ }
    }
    return { file, image: true };
  }
  const ext = /^\.[a-z0-9]{1,6}$/.test(e) ? e : '.bin';
  const name = crypto.randomBytes(12).toString('hex') + ext;
  fs.writeFileSync(path.join(FILES_DIR, name), buf);
  return { file: name, image: false };
}

// ---------- Pinterest: same approach as the inspo widget (the pin page's own preview image, Pinterest hosts only) ----------
const PIN_HOST = /^(([a-z0-9-]+\.)*pinterest\.(com|co\.uk|com\.au|com\.mx|com\.br|co\.kr|co\.nz|de|fr|es|it|nl|se|pl|ch|at|ie|ca|jp|ru|ph|cl|pt|dk|nz)|pin\.it)$/i;
const PIN_IMAGE_HOST = /(^|\.)pinimg\.com$/i;
const isPinLink = link => { try { const u = new URL(link); return /^https?:$/.test(u.protocol) && PIN_HOST.test(u.hostname); } catch { return false; } };

// Returns { buf, title } or null (the caller then saves a plain link instead). Never throws.
async function imageFromPin(link) {
  try {
    if (!isPinLink(link)) return null;
    const get = async (url, accept, max) => {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'InspoWidget/0.2 (personal local tool)', Accept: accept } });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return buf.length > max ? null : { buf, host: new URL(res.url).hostname, path: new URL(res.url).pathname };
    };
    const page = await get(link, 'text/html', 3000000);
    if (!page || !PIN_HOST.test(page.host) || !/\/pin\//.test(page.path)) return null;
    const html = page.buf.toString('utf8');
    const meta = prop => {
      const tag = (html.match(new RegExp('<meta[^>]+property=["\']' + prop + '["\'][^>]*>', 'i')) || html.match(new RegExp('<meta[^>]+content=[^>]*property=["\']' + prop + '["\'][^>]*>', 'i')) || [])[0];
      const m = tag && tag.match(/content=["']([^"']+)["']/i);
      return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'") : null;
    };
    const src = meta('og:image'); if (!src) return null;
    const iu = new URL(src); if (!PIN_IMAGE_HOST.test(iu.hostname)) return null;
    const big = src.replace(/\/\d+x(\d*)?\//, '/originals/');
    const img = (big !== src && await get(big, 'image/*', 25000000).catch(() => null)) || await get(src, 'image/*', 25000000);
    if (!img) return null;
    return { buf: img.buf, title: (meta('og:title') || '').replace(/\s*[|-]\s*Pinterest\s*$/i, '').trim() };
  } catch (e) { return null; }
}

async function saveRemoteImage(url) {
  try {
    if (!url) return null;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.8' } }, 10000);
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const buf = await readLimited(res, MAX_IMAGE);
    if (buf.length < 100) return null;
    const looksImage = ct.startsWith('image/') || /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(url);
    if (!looksImage) return null;
    if (ct.startsWith('text/')) return null;
    return saveBuffer(buf, url, ct);
  } catch { return null; }
}

function describeFile(name) {
  try {
    const safe = path.basename(String(name || ''));
    const buf = fs.readFileSync(path.join(FILES_DIR, safe));
    const types = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };
    const media_type = types[path.extname(safe).toLowerCase()];
    if (!media_type) return null; // Claude cannot read this type (svg, heic, avif)
    return { base64: buf.toString('base64'), media_type };
  } catch { return null; }
}

module.exports = { fetchLinkMeta, titleFromUrl, saveRemoteImage, saveBuffer, saveAttachment, imageFromPin, isPinLink, describeFile };
