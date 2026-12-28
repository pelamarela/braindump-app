import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Ic } from '../common/bits.jsx'
import { Pop } from '../gifts/Pop.jsx'
import { useRem } from '../rem/data.js'
import { bankMonths, bills, car, cats as catsOf, eur, flat, income, monthData, MONTHS, plan, POR_GROUPS, SHORT } from './sums.js'
import { day, importFiles, monthName, saveBill, saveSub, set, setCat, toggleSub, undoCat, usePregled } from './data.js'
import Chart from './Chart.jsx'

// Pregled: her money in three pages (28 Dec 2026, from the canvas). Pregled = income, flat and car; Poraba = the month as
// tiles and its payments; Načrt = an ordinary month, where to save, bills and subscriptions. In Slovenian, as she asked.
const C = ['var(--green-dark)', 'var(--yellow-base)', 'var(--blue-dark)', 'var(--orange-base)']
const TABS = [['pregled', 'Pregled'], ['poraba', 'Poraba'], ['nacrt', 'Načrt']]
const e2 = v => eur(v, 2), cap = s => s[0].toUpperCase() + s.slice(1)
const Key = ({ c }) => <i className="zkey" style={{ background: c }}></i>

// a table: head and rows of cells; `cls` says how each column looks (n = numbers on the right, mu = grey)
function Table({ head, rows, cls = [] }) {
  return (
    <table className="ztab">
      <thead><tr>{head.map((h, k) => <th key={k} className={cls[k]}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, k) => <tr key={r.key ?? k} className={r.sum ? 'ztot' : r.cut ? 'zcut' : undefined}>{r.v.map((x, n) => <td key={n} className={cls[n]}>{x}</td>)}</tr>)}</tbody>
    </table>
  )
}
const Part = ({ title, side, children, className, style }) => <section className={className} style={style}>{title && <div className="zhead"><h2>{title}</h2>{side}</div>}{children}</section>

/* ---------- Pregled ---------- */
const PAY = [['net', 'Neto'], ['doh', 'Akontacija dohodnine'], ['pri', 'Prispevki'], ['str', 'Stroški']]
const RUN = [['habit', 'Habit'], ['elek', 'Elektrika'], ['t2', 'T-2'], ['rtv', 'RTV']]
const CARC = { Gorivo: C[0], Zavarovanje: C[1], 'Teh. + Reg.': C[2], Parkiranje: C[3], Servisi: 'var(--pink-dark)', Vinjeta: 'var(--teal-dark)', Drugo: 'var(--muted)' }
// three panels, one per topic: its table on the left, its own graph on the right; the same columns in all three
function Money({ docs }) {
  const I = income(docs), F = flat(docs), A = car(docs), cls = ['', 'n', 'n', 'n mu']
  const every = x => x.run + x.rez + x.other + x.kredit, row = (n, k, c) => { const f = k ? x => x[k] : every; return { v: [c ? <><Key c={c} />{n}</> : n, e2(f(F.last)), e2(F.months.reduce((a, x) => a + f(x), 0)), F.before ? e2(f(F.before)) : ''] } }
  return (
    <div className="ztopics">
      {I && <Part title="Dohodek" className="ztopic">
        <Table cls={cls} head={['', MONTHS[I.last.m], `leto ${I.year}`, 'delež']} rows={[
          ...PAY.map(([k, n], i) => ({ v: [<><Key c={C[i]} />{n}</>, e2(I.last[k]), e2(I.total[k]), Math.round(I.total[k] / I.total.eur * 100) + ' %'] })),
          { sum: true, v: ['Izplačilo', e2(I.last.eur), e2(I.total.eur), '100 %'] }]} />
        <Chart height={208} step={1000} label={`Izplačila po mesecih ${I.year}`} series={PAY.map(([, name], i) => ({ name, color: C[i] }))} data={I.months.map(x => ({ label: SHORT[x.m], name: cap(MONTHS[x.m]), parts: PAY.map(([k]) => x[k]) }))} />
      </Part>}
      {F && <Part title="Flat" className="ztopic">
        <Table cls={cls} head={['', MONTHS[F.last.m], `leto ${F.year}`, F.before ? <><i className="zkey dot"></i>{`${SHORT[F.last.m]} ${F.year - 1}`}</> : '']} rows={[
          ...RUN.map(([k, n], i) => row(n, k, C[i])), { ...row('Tekoči stroški', 'run'), sum: true },
          row('Rezervni sklad', 'rez'), row('Zavarovanje, Vita, davek', 'other'), row('Kredit (Obrok)', 'kredit'), { ...row('Skupaj'), sum: true }]} />
        <Chart height={336} step={100} label={`Stroški stanovanja po mesecih ${F.year}, pika je leto prej`} dotName={String(F.year - 1)} series={RUN.map(([, name], i) => ({ name, color: C[i] }))} data={F.months.map(x => ({ label: SHORT[x.m], name: cap(MONTHS[x.m]), parts: RUN.map(([k]) => x[k]), dot: (F.prev.find(p => p.m === x.m) || {}).run }))} />
      </Part>}
      {A && <Part title="Avto" className="ztopic">
        <Table cls={cls} head={['', MONTHS[A.last.m], `leto ${A.year}`, '']} rows={[
          ...A.cats.map(c => ({ v: [<><Key c={CARC[c.name] || CARC.Drugo} />{c.name}</>, e2(c.last), e2(c.total), ''] })), { sum: true, v: ['Skupaj', e2(A.last.sum), e2(A.total), ''] }]} />
        <div style={{ width: 56 + A.months.length * 40, maxWidth: '100%' }}><Chart height={144} step={200} label={`Avto po mesecih ${A.year}`} series={A.cats.map(c => ({ name: c.name, color: CARC[c.name] || CARC.Drugo }))} data={A.months.map(x => ({ label: SHORT[x.m], name: cap(MONTHS[x.m]), parts: A.cats.map(c => x.v[c.name]) }))} /></div>
      </Part>}
    </div>
  )
}

/* ---------- Poraba ---------- */
// a category keeps its colour in every month
const FAM = { 'Hrana – trgovina': 'green', 'Šport & wellness': 'yellow', 'Restavracije & dostava': 'blue', Gotovina: 'orange', Naročnine: 'pink', 'Darila & osebno': 'teal', 'Zdravje & nega': 'red', 'Telefon & obroki': 'green', Oli: 'yellow', Nakupi: 'blue', 'Avto & prevoz': 'orange', Banka: 'pink', Potovanja: 'teal', Drugo: 'purple', 'PayPal – nerazvrščeno': 'red', Neznano: 'red' }
// tiles that fill a box, each as big as its money (squarified)
function tiles(list, w, h) {
  const all = list.reduce((a, q) => a + q.v, 0), out = []; let L = list.map(q => ({ ...q, a: q.v * w * h / all })), x = 0, y = 0
  const worst = (r, s) => { const S = r.reduce((a, q) => a + q.a, 0); return Math.max(...r.map(q => Math.max(s * s * q.a / (S * S), S * S / (s * s * q.a)))) }
  while (L.length) {
    const s = Math.min(w, h), r = [L[0]]; let i = 1; while (i < L.length && worst([...r, L[i]], s) <= worst(r, s)) r.push(L[i++])
    const t = r.reduce((a, q) => a + q.a, 0) / s; let o = 0
    for (const q of r) { const l = q.a / t; out.push(w >= h ? { ...q, x, y: y + o, w: t, h: l } : { ...q, x: x + o, y, w: l, h: t }); o += l }
    if (w >= h) { x += t; w -= t } else { y += t; h -= t }
    L = L.slice(i)
  }
  return out
}
function Tiles({ cats, D, open }) {
  const box = useRef(null), [s, setS] = useState(null)
  useLayoutEffect(() => { const el = box.current, fit = () => setS([el.clientWidth + 8, el.clientHeight + 8]), ro = new ResizeObserver(fit); fit(); ro.observe(el); return () => ro.disconnect() }, [])
  const least = cats.reduce((a, c) => a + Math.max(0, -D.byCat[c].sum), 0) * .014 || 1 // the smallest still have room for their name
  const list = cats.map(c => ({ c, v: Math.max(least, -D.byCat[c].sum) })).sort((a, b) => b.v - a.v)
  return (
    <div className="zmap" ref={box}>
      {s && list.length > 0 && tiles(list, ...s).map(q => {
        const f = FAM[q.c] || 'purple', sum = eur(-D.byCat[q.c].sum)
        return <button key={q.c} type="button" className={(q.c === open ? 'on' : '') + (q.h < 64 ? ' flat' : '') + (q.w < 96 ? ' slim' : '')} aria-pressed={q.c === open} title={`${q.c}, ${sum}`} onClick={() => set({ cat: q.c, undo: null })}
          style={{ left: q.x, top: q.y, width: q.w - 8, height: q.h - 8, background: `var(--${f}-light)`, color: `var(--${f}-dark)` }}><span>{q.c}</span><b>{sum}</b></button>
      })}
    </div>
  )
}
const payee = n => n.split('|')[0].replace(/^NAKUP /i, '').replace(/CRV\*/ig, '').replace(/\s+\d+[,.]\d+ EUR$/, '').trim() || n
function Spending({ P }) {
  const [pop, setPop] = useState(null), close = useCallback(() => setPop(null), [])
  const ms = bankMonths(P.docs); if (!ms.length) return <div className="empty">Uvozi izpisek iz NLB Klik ali N26 (CSV).</div>
  const m = ms.includes(P.month) ? P.month : ms[ms.length - 1], at = ms.indexOf(m), D = monthData(P.docs, m), O = at > 0 && monthData(P.docs, ms[at - 1])
  const cats = POR_GROUPS.spend.cats.filter(c => D.byCat[c] && Math.abs(D.byCat[c].sum) > .005).sort((a, b) => D.byCat[a].sum - D.byCat[b].sum)
  const open = cats.includes(P.cat) ? P.cat : cats[0], f = FAM[open] || 'purple'
  const line = (n, k, s = -1) => ({ v: [n, e2(s * D[k]), O ? Math.abs(O[k]) < .005 ? '–' : e2(s * O[k]) : ''] })
  const pick = (e, t) => { const r = e.currentTarget.getBoundingClientRect(); setPop({ rect: r, align: 'left', label: 'Kategorija', items: catsOf(P.docs).map(c => ({ label: c, on: c === t.cat, act: () => c !== t.cat && setCat(t, c, payee(t.name)) })) }) }
  return (
    <div className="zpor">
      <Tiles cats={cats} D={D} open={open} />
      <div className="zright">
        {open && <Part title={open} className="zsel" key={m + open} style={{ '--sl': `var(--${f}-light)`, '--sd': `var(--${f}-dark)` }}>
          <div className="zscroll">
            <Table cls={['', '', 'mu', 'n']} head={['Datum', 'Plačilo', 'Banka', 'Znesek']} rows={D.byCat[open].tx.slice().sort((a, b) => a.d < b.d ? -1 : 1).map(t => ({ key: t.id, v: [day(t.d), <button type="button" className="zpay" title={`${t.name}\nSpremeni kategorijo`} onClick={e => pick(e, t)}>{payee(t.name)}</button>, t.bank.toUpperCase(), e2(-t.amt)] }))} />
          </div>
        </Part>}
        {P.undo && <p className="znote" role="status">{P.undo.text} <button type="button" className="zlink" onClick={undoCat}>Razveljavi</button></p>}
        <Part title="Mesec" className="zmon"><Table cls={['', 'n', 'n mu']} head={['', MONTHS[+m.slice(5) - 1], O ? MONTHS[+ms[at - 1].slice(5) - 1] : '']} rows={[
          line('Prišlo', 'inc', 1), line('Vsakdanja poraba', 'spend'), line('Dom in zavarovanja', 'fixed'), line('s.p.', 'sp'), line('Večji nakupi', 'big'),
          { sum: true, v: ['Ostalo', (D.left > 0 ? '+' : '') + e2(D.left), O ? (O.left > 0 ? '+' : '') + e2(O.left) : ''] }]} /></Part>
      </div>
      <Pop pop={pop} close={close} />
    </div>
  )
}
function MonthBar({ P }) {
  const file = useRef(null), ms = bankMonths(P.docs), m = ms.includes(P.month) ? P.month : ms[ms.length - 1], at = ms.indexOf(m)
  const go = k => set({ month: ms[k], cat: null, undo: null }), missing = m ? ['nlb', 'n26'].filter(b => !monthData(P.docs, m).banks.includes(b)) : []
  return (
    <>
      {missing.length > 0 && <span className="mu zmiss">{`Manjka ${missing.map(b => b.toUpperCase()).join(', ')}`}</span>}
      {m && <><button type="button" className="ib" aria-label="Prejšnji mesec" disabled={at < 1} onClick={() => go(at - 1)}><Ic n="chevron-left" px={16} /></button>
        <b className="zmonth" aria-live="polite">{cap(monthName(m))}</b>
        <button type="button" className="ib" aria-label="Naslednji mesec" disabled={at >= ms.length - 1} onClick={() => go(at + 1)}><Ic n="chevron-right" px={16} /></button></>}
      <button type="button" className="btn zup" onClick={() => file.current.click()}><Ic n="upload" px={16} />Uvozi CSV</button>
      <input ref={file} type="file" accept=".csv,text/csv" multiple hidden onChange={e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) importFiles(l) }} />
    </>
  )
}

/* ---------- Načrt ---------- */
const OF = ['januarja', 'februarja', 'marca', 'aprila', 'maja', 'junija', 'julija', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra']
// a number or a name you change by clicking it; Enter or leaving the field keeps it, Escape does not
function Edit({ value, label, show, num, save }) {
  const [on, setOn] = useState(false), left = useRef(false)
  if (!on) return <button type="button" className="zedit" title={label} aria-label={`${label}: ${show || value}`} onClick={() => { left.current = false; setOn(true) }}>{show || value}</button>
  const done = e => { if (left.current) return; left.current = true; setOn(false); const t = e.target.value.trim(), v = num ? parseFloat(t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : t; if (num ? v >= 0 : v) if (v !== value) save(v) }
  return <input className={'fld zin' + (num ? ' n' : '')} autoFocus defaultValue={num ? String(value ?? '').replace('.', ',') : value} inputMode={num ? 'decimal' : undefined} aria-label={label} onFocus={e => e.target.select()} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done(e); else if (e.key === 'Escape') { e.stopPropagation(); left.current = true; setOn(false) } }} />
}
function Plan({ docs }) {
  const rem = useRem(), N = plan(docs), [pop, setPop] = useState(null), close = useCallback(() => setPop(null), [])
  if (!N) return <div className="empty">Najprej uvozi izpiske v Porabi.</div>
  const d = new Date(), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, B = bills(docs, rem.items, iso).filter(b => +b.date.slice(0, 4) - d.getFullYear() < 2), ys = [...new Set(B.map(b => b.date.slice(0, 4)))]
  const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), cut = N.subs.filter(s => s.cut), short = N.left < 0
  const saves = [...N.cuts.map(c => [`${c.name.split(' & ')[0]}, tretjino manj`, c.now, c.year]), ...(cut.length ? [['Naročnine, ki jih odpoveš', sum(cut, s => s.month), sum(cut, s => s.year)]] : [])]
  const from = +N.from.slice(5) - 1, to = +N.to.slice(5) - 1
  return (
    <div className="zcmp">
      <section><p className="zttl">{short ? `Vsak mesec porabiš ${eur(-N.left)} več, kot dobiš` : `Vsak mesec ti ostane ${eur(N.left)}`}</p><p className="zsay">{from === to ? `Po podatkih ${OF[to]}, brez večjih nakupov.` : `Povprečje od ${OF[from]} do ${OF[to]}, brez večjih nakupov.`}</p></section>
      <div className="z2">
        <div className="zcol">
          <Part title="Običajen mesec"><Table cls={['', 'n']} head={['', 'na mesec']} rows={[{ v: ['Dobiš', eur(N.gets)] }, { v: ['Fiksni stroški', eur(-N.fixed)] }, { v: ['Ostala poraba', eur(-N.other)] }, { sum: true, v: [short ? 'Zmanjka' : 'Ostane', eur(N.left)] }]} /></Part>
          {saves.length > 0 && <Part title="Kje lahko prihraniš"><Table cls={['', 'n', 'n']} head={['', 'zdaj na mesec', 'prihranek na leto']} rows={[...saves.map(([n, a, b]) => ({ v: [n, eur(a), eur(b)] })), { sum: true, v: ['Skupaj', '', eur(sum(saves, s => s[2]))] }]} /></Part>}
          {B.length > 0 && <Part title={ys.length === 1 ? `Večji računi v ${ys[0]}` : 'Večji računi'}><Table cls={['', 'n mu', 'n']} head={['', 'rok', 'znesek']} rows={[
            ...B.map(b => ({ key: b.id, v: [b.title, day(b.date) + (ys.length > 1 ? ' ' + b.date.slice(0, 4) : ''), <Edit num value={b.amt} show={b.amt == null ? 'Vpiši' : e2(b.amt)} label={`Znesek, ${b.title}`} save={v => saveBill(b.id, Math.round(v * 100) / 100)} />] })),
            { sum: true, v: ['Skupaj', '', e2(sum(B, b => b.amt || 0))] }]} /></Part>}
        </div>
        <Part title="Naročnine"><Table cls={['s', 'n', 'n', 'n']} head={['', 'na mesec', 'na leto', '']} rows={[
          ...N.subs.map(s => ({ key: s.k, cut: s.cut, v: [<Edit value={s.name} label="Ime" save={name => saveSub(s, { name })} />, e2(s.month),
            <button type="button" className="zedit" title={`Plačuješ ${s.freq}`} onClick={e => setPop({ rect: e.currentTarget.getBoundingClientRect(), label: 'Kako pogosto', items: ['mesečno', 'letno'].map(q => ({ label: cap(q), on: s.freq === q, act: () => q !== s.freq && saveSub(s, { freq: q }) })) })}>{eur(s.year)}</button>,
            <button type="button" className="zlink" onClick={() => toggleSub(s.k)} aria-label={`${s.name}: ${s.cut ? 'obdržim' : 'odpovem'}`}>{s.cut ? 'Obdržim' : 'Odpovem'}</button>] })),
          { sum: true, v: ['Skupaj', e2(sum(N.subs, s => s.month)), eur(sum(N.subs, s => s.year)), ''] }]} /></Part>
      </div>
      <Pop pop={pop} close={close} />
    </div>
  )
}

// the same switch as on Home, in the bar above the page, so it never scrolls away (web/src/home/Views.jsx draws it)
export function PregledBar() {
  const P = usePregled(), go = k => { set({ tab: k, note: '' }); document.getElementById('content').scrollTop = 0 }
  return (
    <>
      <div className="ksg vsw hviews" role="group" aria-label="Zavihki" lang="sl">
        {TABS.map(([k, n]) => <button key={k} type="button" className={P.tab === k ? 'on' : ''} aria-pressed={P.tab === k} onClick={() => go(k)}>{n}</button>)}
      </div>
      <div className="zbar" lang="sl">{P.state === 'ready' && P.tab === 'poraba' && <MonthBar P={P} />}</div>
    </>
  )
}

export default function Pregled() {
  const P = usePregled(), ready = P.state === 'ready'
  return (
    <div className={'pg' + (P.tab === 'poraba' ? ' full' : '')} lang="sl">
      <h1 className="sr">{TABS.find(t => t[0] === P.tab)[1]}</h1>
      {P.note && <p className="znote zmsg" role="status"><span>{P.note}</span><button type="button" className="ib" aria-label="Zapri" onClick={() => set({ note: '' })}><Ic n="x" px={16} /></button></p>}
      {ready ? P.tab === 'poraba' ? <Spending P={P} /> : P.tab === 'nacrt' ? <Plan docs={P.docs} /> : <Money docs={P.docs} />
        : P.state === 'old' ? <div className="empty">Quit and reopen braindump first</div> : null}
    </div>
  )
}
