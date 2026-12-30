// Pregled's sums, carried over unchanged from the Pregled artifact (28 Dec 2026): bank statements, categories, subscriptions,
// her Google Sheets (flat, s.p., car) and the plan. Pure functions: they take the saved documents and give back numbers.

export const MONTHS = ['januar', 'februar', 'marec', 'april', 'maj', 'junij', 'julij', 'avgust', 'september', 'oktober', 'november', 'december']
export const SHORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']
export const eur = (v, d = 0) => v == null || isNaN(v) ? '–' : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('sl-SI', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }) + '\u00a0€'
export const fromIso = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }

/* ---------- bank statements and their categories ---------- */
export const POR_GROUPS = {
  spend: { label: "Vsakdanja poraba", cats: ["Hrana – trgovina","Restavracije & dostava","Nakupi","Potovanja","Šport & wellness","Avto & prevoz","Oli","Naročnine","Telefon & obroki","Zdravje & nega","Darila & osebno","Gotovina","Banka","Drugo","PayPal – nerazvrščeno","Neznano"] },
  fixed: { label: "Dom in zavarovanja", cats: ["Stanovanje – tekoči","Rezervni sklad","Stanovanje – ostalo","Kredit","Zavarovanja"] },
  sp:    { label: "s.p.", cats: ["s.p. dajatve","s.p. stroški"] },
  big:   { label: "Večji nakupi", cats: ["Večji nakupi"] }, // one-off large purchases (e.g. the car): count in Odlivi, not in Vsakdanja poraba
  inc:   { label: "Prilivi", cats: ["Prihodki s.p.","Vračila","Drugi prilivi"] },
  excl:  { label: "Ne šteje", cats: ["Varčevanje & interno"] }
};
// people who send her money are income categories of their own: [{ cat, usual }], `usual` = the plan takes the median month
const people = docs => own(docs).people || []
const groupCats = (docs, k) => k === 'inc' ? [POR_GROUPS.inc.cats[0], ...people(docs).map(p => p.cat), ...POR_GROUPS.inc.cats.slice(1)] : POR_GROUPS[k].cats
export const cats = docs => Object.keys(POR_GROUPS).flatMap(k => groupCats(docs, k))
// what only she has (people, her own payees, subscriptions, the bank account of the reserve fund) is never in the code: it sits in
// the document `private` in her data. Without it these general rules are used.
const own = docs => docs.private || {}
const POR_RULES = [
  ["Prihodki s.p.", /racun-\d/],
  ["s.p. dajatve", /prispevki|plačilo davka|placilo davka/],
  ["s.p. stroški", /računovod|racunovod/],
  ["Kredit", /anuitet/],
  ["Stanovanje – tekoči", /elektro energija|rtv slovenija|rtv prispevek/],
  ["Telefon & obroki", /telekom slovenije/],
  ["Zavarovanja", /generali|triglav/],
  ["Banka", /vod\.? paketa|vodenja paketa|nadomestilo/],
  ["Avto & prevoz", /\buber\b|petrol|\bomv\b|\bmol\b|\bdars\b|parkir/],
  ["Hrana – trgovina", /\bspar(?![a-z])|interspar|hipermarket|mercator|hofer|lidl|\btus\b|tuš/],
  ["Restavracije & dostava", /wolt|restaurant|restavracija|glovo|pizzeria|bistro|kavarna|cafe/],
  ["Nakupi", /\bzara\b|amzn|amazon|\bikea\b|h&m|zalando/],
  ["Naročnine", /applecombill|apple\.com|adobe|anthropic|spotify|netflix|google/],
  ["Potovanja", /airbnb|booking\.com|ryanair|wizz|easyjet/],
  ["Gotovina", /dvig gotovine|\batm\b/],
  ["PayPal – nerazvrščeno", /paypal/]
];
const made = new WeakMap() // her rules as patterns, made once for each load
const rulesOf = docs => { const l = own(docs).rules; if (!l) return POR_RULES; if (!made.has(l)) made.set(l, l.map(([c, p]) => [c, new RegExp(p)])); return made.get(l) }
const NLB_CAT = { "Živila":"Hrana – trgovina", "Kavarne & Restavracije":"Restavracije & dostava", "Avto & Prevozi":"Avto & prevoz", "Šport & Prosti čas":"Šport & wellness", "Zdravje & Osebna nega":"Zdravje & nega", "Gotovina":"Gotovina", "Dom":"Stanovanje – ostalo", "Nakupi":"Nakupi" };
function csvRows(text){
  const out = []; let row = [], cur = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++){
    const ch = text[i];
    if (q){ if (ch === '"'){ if (text[i+1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true; else if (ch === ","){ row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r"){ if (ch === "\r" && text[i+1] === "\n") i++; row.push(cur); if (row.some(c => c !== "")) out.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  row.push(cur); if (row.some(c => c !== "")) out.push(row);
  return out.map(r => r.map(c => c.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).trim()));
}
export function parseBankCsv(text){
  const rows = csvRows(text); if (!rows.length) throw new Error("Prazna datoteka.");
  const h = rows[0], ix = n => h.findIndex(c => c.toLowerCase() === n.toLowerCase());
  const tx = [];
  if (ix("Booking Date") >= 0){ // N26
    const D = ix("Booking Date"), N = ix("Partner Name"), A = ix("Amount (EUR)"), R = ix("Payment Reference");
    const seen = {};
    rows.slice(1).forEach(r => { const d = r[D], name = [r[N], r[R]].filter(Boolean).join(" | "), amt = parseFloat(r[A]);
      if (!d || isNaN(amt)) return; const base = `n26-${d}-${name}-${amt}`; seen[base] = (seen[base]||0) + 1;
      tx.push({ id: base + "-" + seen[base], d, name, amt }); });
    return { bank: "n26", tx };
  }
  if (ix("Namen") >= 0 && ix("Znesek") >= 0){ // NLB
    const AC = ix("Račun prejemnika/plačnika"), NM = ix("Namen"), K = ix("Kategorija"), S = ix("+/-"), Z = ix("Znesek"), D = ix("Datum plačila"), P = ix("Naziv prejemnika/plačnika"), ST = ix("Status"), ID = ix("ID transakcije");
    const skipped = [], DRX = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/;
    rows.slice(1).forEach(r => { if ((r[ST]||"").toUpperCase() === "STORNO"){ skipped.push("storno: " + [r[P], r[NM]].filter(Boolean).join(" | ")); return; }
      let m = String(r[D]||"").match(DRX); if (!m){ const c = r.find(x => DRX.test(x)); if (c) m = c.match(DRX); } // date column empty (e.g. card payment not booked yet): take any other date in the row
      if (!m){ skipped.push("brez datuma: " + r.join(" ; ").slice(0, 90)); return; }
      const d = `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;
      const amt = parseFloat(String(r[Z]).replace(/\./g, c => String(r[Z]).includes(",") ? "" : c).replace(",", ".")) * (r[S] === "+" ? 1 : -1); if (isNaN(amt)){ skipped.push("brez zneska: " + r.join(" ; ").slice(0, 90)); return; }
      tx.push({ id: "nlb-" + (r[ID] || `${d}-${r[NM]}-${amt}`), d, name: [r[P], r[NM]].filter(Boolean).join(" | "), amt, bc: r[K] || "", acct: AC >= 0 ? (r[AC] || "") : "" }); });
    return { bank: "nlb", tx, skipped, rowCount: rows.length - 1 };
  }
  throw new Error("Ne prepoznam oblike (pričakujem izvoz iz NLB Klik ali N26).");
}
export const porKey = name => String(name).toLowerCase().replace(/nakup |crv\*|\d+[,.]\d+ eur|\b\d{4,}\b/g, " ").replace(/[|*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
export const porId = id => String(id).replace(/[^A-Za-z0-9_-]/g, "_"); // safe map key for stored overrides
function porCat(t, docs){
  const cfg = docs.cfg || {}, reserve = own(docs).reserve; // the reserve fund has an account of its own; the other one is the monthly bill
  if (cfg.overrides && cfg.overrides[porId(t.id)]) return cfg.overrides[porId(t.id)];
  const k = t.name.toLowerCase(), nk = porKey(t.name);
  if (/habit d\.o\.o/.test(k)) return (reserve && String(t.acct||"").replace(/\s/g,"") === reserve) || /rezerv/.test(k) ? "Rezervni sklad" : "Stanovanje – tekoči";
  for (const r of (cfg.rules || [])) if (r.pat && nk.includes(r.pat)) return r.cat;
  if (t.amt > 0 && /paypal|refund|vračil|vracil|povračil|povracil|storno/.test(k)) return "Vračila";
  for (const [c, rx] of rulesOf(docs)) if (rx.test(k)) return c;
  if (t.amt > 0) return "Drugi prilivi";
  if (t.bc && NLB_CAT[t.bc]) return NLB_CAT[t.bc];
  return "Neznano";
}
const isAuthTx = t => /^avtorizacija/i.test(t.name);
function dedupAuth(list){
  const word = t => (String(t.name).replace(/^avtorizacija\s*/i, "").replace(/crv\*|\*/gi, " ").trim().split(/\s+/)[0] || "").toLowerCase();
  return list.filter(a => { if (!isAuthTx(a) || a.amt >= 0) return true; const w = word(a); if (w.length < 3) return true;
    return !list.some(b => b !== a && !isAuthTx(b) && b.amt < 0 && String(b.name).toLowerCase().includes(w)
      && Math.abs(fromIso(b.d) - fromIso(a.d)) <= 5 * 864e5 && Math.abs(b.amt - a.amt) <= Math.abs(a.amt) * 0.1 + 0.005); });
}
const nAmt = t => (-t.amt).toFixed(2);
// one name per subscription; her own `charges` say which amounts belong together ({ has, from, to, key })
function nSubKey(t, docs){ const n = t.name.toLowerCase(), a = -t.amt;
  const c = (own(docs).charges || []).find(c => new RegExp(c.has).test(n) && a >= c.from && a <= c.to); if (c) return c.key;
  if (/paypal/.test(n)) return "paypal-" + nAmt(t);
  if (/applecombill|apple\.com/.test(n)) return "apple-" + nAmt(t);
  if (/anthropic/.test(n)) return "anthropic-" + nAmt(t);
  if (/adobe/.test(n)) return "adobe";
  if (/supabase/.test(n)) return "supabase";
  if (/incogni/.test(n)) return "incogni";
  return porKey(t.name) || t.name; }
// name, description and rhythm per subscription; her own edits in subInfo win
function nSubDef(k, docs){
  const d = (own(docs).subs || {})[k]; if (d) return { name: d[0], desc: d[1], freq: d[2] };
  let m;
  if ((m = /^apple-(.+)$/.exec(k))) return { name: `Apple – ${eur(+m[1], 2)}`, desc: "Ni med naročninami, verjetno enkraten nakup." };
  if ((m = /^paypal-(.+)$/.exec(k))) return { name: `PayPal – ${eur(+m[1], 2)}`, desc: "Preveri: PayPal → Samodejna plačila." };
  return {};
}
/* ---------- Google Sheets: rows as the Sheets connector gives them ---------- */
function money(s) {
  if (typeof s === 'number') return s
  s = String(s ?? '').trim(); if (!s || s === '/') return null
  const n = parseFloat(s.replace(/[^0-9.]/g, '')); if (isNaN(n)) return null
  return /^[−-]/.test(s) || /[−-][€$]/.test(s) ? -n : n
}
const monthIdx = s => MONTHS.indexOf(String(s || '').trim().toLowerCase())
const years = (docs, k) => Object.keys(docs).filter(x => x.startsWith(`sheet/${k}-`)).map(x => +x.slice(-4)).sort((a, b) => b - a)
// the newest year that already has something in it, so January still shows December
const newest = (docs, k, build) => { for (const y of years(docs, k)) { const r = build(docs[`sheet/${k}-${y}`], y); if (r && r.last) return r } return null }

// merged cells only carry their text in the first one
const spread = r => { let was = ''; return r.map(c => (was = String(c || '').trim() || was)) }
export const income = docs => newest(docs, 'sp', (rows, year) => {
  const first = rows.findIndex(r => monthIdx(r[0]) >= 0); if (first < 3) return null
  const wide = Math.max(...rows.slice(0, first).map(r => r.length)), pad = r => Array.from({ length: wide }, (_, k) => r[k] || '')
  const a = spread(pad(rows[0])), b = spread(pad(rows[1])), c = pad(rows[2]), col = f => a.findIndex((_, k) => f(a[k], b[k], c[k]))
  const C = { usd: col((x, y, z) => /PLAČA/i.test(x) && /Total/.test(y) && /US/.test(z)), eur: col((x, y, z) => /PLAČA/i.test(x) && /Total/.test(y) && /EUR/.test(z)),
    contrib: col((x, y) => /PRISPEVKI/i.test(x) && /Total/.test(y)), costs: col((x, y) => /Drugi stalni/i.test(x) && /Total/.test(y)), doh: col((x, y) => /PRISPEVKI/i.test(x) && /dohodnin/i.test(y)) }
  if (Object.values(C).some(v => v < 0)) return null
  const months = rows.slice(first).map(r => ({ m: monthIdx(r[0]), eur: money(r[C.eur]), usd: money(r[C.usd]), all: money(r[C.contrib]) || 0, str: money(r[C.costs]) || 0, doh: money(r[C.doh]) || 0 }))
    .filter(x => x.m >= 0 && x.usd > 0 && x.eur > 0).map(x => ({ m: x.m, eur: x.eur, net: x.eur - x.all - x.str, doh: x.doh, pri: x.all - x.doh, str: x.str }))
  const total = Object.fromEntries(['eur', 'net', 'doh', 'pri', 'str'].map(k => [k, months.reduce((n, x) => n + x[k], 0)]))
  return { year, months, last: months[months.length - 1], total }
})

function flatYear(rows) {
  const hi = (rows || []).findIndex(r => r.some(c => /Habit/i.test(c))); if (hi < 0) return []
  const h = rows[hi].map(x => String(x).toLowerCase()), at = n => h.findIndex(x => x.startsWith(n))
  const C = { habit: at('habit'), elek: at('elektrika'), t2: at('t2'), rtv: at('rtv'), rez: at('rezervni'), obrok: at('obrok'), zav: at('zavarovanje'), vita: at('vita'), davek: at('davek') }
  return rows.slice(hi + 1).filter(r => monthIdx(r[0]) >= 0).map(r => {
    const g = k => C[k] >= 0 ? money(r[C[k]]) : null, o = { m: monthIdx(r[0]), full: g('habit') != null && g('elek') != null }
    for (const k of ['habit', 'elek', 't2', 'rtv', 'rez']) o[k] = g(k) || 0
    o.other = (g('zav') || 0) + (g('vita') || 0) + (g('davek') || 0); o.kredit = g('obrok') || 0; o.run = o.habit + o.elek + o.t2 + o.rtv
    return o
  })
}
export const flat = docs => newest(docs, 'flat', (rows, year) => {
  const months = flatYear(rows).filter(x => x.full), prev = flatYear(docs[`sheet/flat-${year - 1}`]).filter(x => x.full), sum = k => months.reduce((n, x) => n + x[k], 0), last = months[months.length - 1]
  return { year, months, last, prev, before: last && prev.find(x => x.m === last.m), total: { rez: sum('rez'), other: sum('other'), kredit: sum('kredit') } }
})

/* ---------- the car: the year's sheet, with fuel from its own tab and from the bank ---------- */
const FUEL_RE = /petrol|\bomv\b|\bmol\b|shell|lukoil|\bagip\b|\beni\b|benzinsk/i
const carFrom = docs => own(docs).carFrom || '' // the first month with the car
function fuel(docs) {
  const rows = docs['sheet/fuel'] || [], fills = rows.slice(1).map(r => { const m = /(\d{1,2})\D+(\d{1,2})\D+(\d{4})/.exec(String(r[0] || '')); return m && { d: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, z: money(r[1]) } }).filter(f => f && f.z)
  // a fill the bank knows and the sheet does not (yet): over 10 €, smaller ones are the shop
  const bank = Object.entries(docs).filter(([k]) => k.startsWith('bank/')).flatMap(([, b]) => dedupAuth(b.tx)).filter(t => -t.amt >= 10 && t.d.slice(0, 7) >= carFrom(docs) && FUEL_RE.test(t.name) && !/avant2go/i.test(t.name))
  for (const t of bank) if (!fills.some(f => Math.abs(f.z + t.amt) < 0.005 && Math.abs(fromIso(f.d) - fromIso(t.d)) <= 5 * 864e5)) fills.push({ d: t.d, z: -t.amt })
  return fills
}
export function car(docs) {
  const fills = fuel(docs)
  return newest(docs, 'car', (rows, year) => {
    const hi = rows.findIndex(r => r.some(c => /^total$/i.test(String(c).trim()))); if (hi < 0) return null
    const cols = rows[hi].map((name, k) => ({ name: String(name).trim(), k })).filter(c => c.k > 0 && c.name && !/^total$/i.test(c.name))
    if (!cols.some(c => /^gorivo/i.test(c.name))) cols.unshift({ name: 'Gorivo', k: -1 })
    const months = rows.slice(hi + 1).filter(r => monthIdx(r[0]) >= 0).map(r => {
      const m = monthIdx(r[0]), key = `${year}-${String(m + 1).padStart(2, '0')}`
      const v = Object.fromEntries(cols.map(c => [c.name, /^gorivo/i.test(c.name) ? fills.filter(f => f.d.startsWith(key)).reduce((n, f) => n + f.z, 0) : money(r[c.k]) || 0]))
      return { m, key, v, sum: Object.values(v).reduce((a, b) => a + b, 0) }
    }).filter(x => x.key >= carFrom(docs))
    const used = months.filter(x => x.sum > 0), last = used[used.length - 1]; if (!last) return null
    const cats = cols.map(c => ({ name: c.name, last: last.v[c.name], total: used.reduce((n, x) => n + x.v[c.name], 0) })).filter(c => c.total > 0)
    return { year, last, cats, total: used.reduce((n, x) => n + x.sum, 0), months: months.filter(x => x.m <= last.m) }
  })
}

/* ---------- one month of the bank ---------- */
export const bankMonths = docs => [...new Set(Object.keys(docs).filter(k => k.startsWith('bank/')).map(k => docs[k].month))].sort()
export function monthData(docs, m) {
  const list = Object.keys(docs).filter(k => k.startsWith('bank/') && docs[k].month === m).map(k => docs[k])
  // the T-2 bill is the flat's internet and TV (the amount from the sheet) plus an instalment of her own
  const t2 = (flatYear(docs[`sheet/flat-${m.slice(0, 4)}`]).find(x => x.m === +m.slice(5) - 1 && x.t2) || {}).t2 || own(docs).t2
  const tx = list.flatMap(d => dedupAuth(d.tx || []).flatMap(t => {
    const cat = porCat(t, docs), o = { ...t, bank: d.bank, cat }
    if (cat === 'Stanovanje – tekoči' && /t - 2 d\.o\.o/i.test(t.name) && -t.amt > t2 + 0.005)
      return [{ ...o, amt: -t2, name: t.name + ' (internet/TV)' }, { ...o, id: t.id + '-obrok', amt: t.amt + t2, cat: 'Telefon & obroki', name: t.name + ' (obrok)' }]
    return [o]
  }))
  const byCat = {}; tx.forEach(t => { const c = byCat[t.cat] ||= { sum: 0, tx: [] }; c.sum += t.amt; c.tx.push(t) })
  const g = k => groupCats(docs, k).reduce((a, c) => a + (byCat[c] ? byCat[c].sum : 0), 0)
  const r = { tx, byCat, banks: [...new Set(list.map(d => d.bank))].sort(), spend: -g('spend'), fixed: -g('fixed'), sp: -g('sp'), big: -g('big'), inc: g('inc') }
  return { ...r, left: r.inc - r.spend - r.fixed - r.sp - r.big }
}
// what the Shopping page keeps about each month
export const summary = docs => bankMonths(docs).map(m => {
  const D = monthData(docs, m), r = v => Math.round(v * 100) / 100
  return { month: m, spend: r(D.spend), shopping: r(-(D.byCat['Nakupi'] ? D.byCat['Nakupi'].sum : 0)), income: r(D.inc), banks: D.banks.join(',') }
})

/* ---------- the plan: an ordinary month from the last three with both banks ---------- */
const FIXED_TOO = ['Naročnine', 'Telefon & obroki'], ONE_OFF = 300
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
function stats(docs, m) {
  const D = monthData(docs, m), not = new Set((docs.plan || {}).notOne || []), of = c => D.byCat[c] ? D.byCat[c].sum : 0
  let fixed = D.fixed + D.sp, optional = 0; const cats = {}
  POR_GROUPS.spend.cats.forEach(c => (D.byCat[c]?.tx || []).forEach(t => {
    const v = -t.amt
    if (FIXED_TOO.includes(c)) fixed += v
    else if (v < ONE_OFF || not.has(t.id)) { optional += v; cats[c] = (cats[c] || 0) + v }
  }))
  return { m, D, income: people(docs).filter(p => !p.usual).reduce((a, p) => a + of(p.cat), of('Prihodki s.p.')), usual: people(docs).filter(p => p.usual).reduce((a, p) => a + of(p.cat), 0), fixed, optional, cats }
}
const NO_CUT = ['Hrana – trgovina', 'Oli', 'Avto & prevoz', 'Banka', 'Neznano', 'PayPal – nerazvrščeno', 'Drugo']
export function plan(docs) {
  const all = bankMonths(docs); if (!all.length) return null
  const both = all.filter(m => { const b = monthData(docs, m).banks; return b.includes('nlb') && b.includes('n26') })
  const S = (both.length ? both : all).slice(-3).map(m => stats(docs, m)), avg = f => S.reduce((a, s) => a + f(s), 0) / S.length, cats = {}
  POR_GROUPS.spend.cats.forEach(c => { cats[c] = avg(s => s.cats[c] || 0) })
  const gets = avg(s => s.income) + median(S.map(s => s.usual)), fixed = avg(s => s.fixed), other = avg(s => s.optional), subs = subscriptions(docs, all.slice(-6))
  const cuts = Object.keys(cats).filter(c => !NO_CUT.includes(c) && cats[c] >= 100).sort((a, b) => cats[b] - cats[a]).slice(0, 2).map(c => ({ name: c, now: cats[c], year: cats[c] * 4 }))
  return { from: S[0].m, to: S[S.length - 1].m, gets, fixed, other, left: gets - fixed - other, cuts, subs }
}
function subscriptions(docs, months) {
  const P = docs.plan || {}, cut = new Set(P.cancel || []), o = {}
  const all = months.flatMap(m => (monthData(docs, m).byCat['Naročnine']?.tx || []).map(t => ({ t, m, k: nSubKey(t, docs) })))
  // single App Store purchases and extra Claude usage are not subscriptions
  const keep = own(docs).keep || [], once = k => /^(apple|anthropic)-\d/.test(k) && !keep.includes(k)
  all.filter(x => !once(x.k)).forEach(({ t, m, k }) => {
    const r = o[k] ||= { k, name: t.name.split('|')[0].trim(), months: new Set(), sum: 0, last: null }
    r.months.add(m); r.sum -= t.amt; if (!r.last || t.d > r.last.d) r.last = t
  })
  return Object.values(o).filter(r => r.sum > 0.005).map(r => {
    const def = nSubDef(r.k, docs), mine = (P.subInfo || []).find(x => x.k === r.k) || {}, freq = mine.freq || def.freq || (r.months.size >= 2 ? 'mesečno' : 'letno')
    const year = freq === 'letno' ? -r.last.amt : r.sum / months.length * 12
    return { k: r.k, name: mine.name || def.name || r.name, desc: mine.k ? mine.desc || '' : def.desc || '', freq, year, month: year / 12, cut: cut.has(r.k) }
  }).sort((a, b) => a.cut - b.cut || b.month - a.month)
}

/* ---------- yearly bills ---------- */
const same = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
// a bill's day comes from the reminder with the same name when there is one; a day that has passed moves on by its own rhythm
export function bills(docs, reminders, today) {
  return (docs.bills || []).map(b => {
    const r = reminders.find(x => x.due && !x.done && same(x.title) === same(b.title)); let date = r ? r.due : b.date
    for (let n = 0; date < today && n < 50; n++) date = `${+date.slice(0, 4) + (b.years || 1)}${date.slice(4)}`
    return { ...b, date }
  }).sort((a, b) => a.date < b.date ? -1 : 1)
}
