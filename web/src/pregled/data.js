import { useEffect, useReducer } from 'react'
import { L } from '../core/start.js'
import { say } from '../brand/data.js'
import { bankMonths, eur, MONTHS, parseBankCsv, porId, porKey, summary } from './sums.js'

// Pregled's data: loading, bank statements, categories, the plan and Oli's food. The server keeps it (lib/pregled.js).
export const P = { docs: null, food: null, state: 'none', tab: 'pregled', month: null, cat: null, note: '', undo: null }
const subs = new Set()
const tell = () => subs.forEach(f => f())
export const set = f => { Object.assign(P, f); tell() }

function take(r) {
  if (!r || !r.docs) return false
  P.docs = r.docs; P.food = r.food; P.state = 'ready'
  // the day of the task "Naroči hrano" moved with the food
  if (r.items && r.items.length) { const X = L(); r.items.forEach(i => { const k = X.S.items.findIndex(x => x.id === i.id); if (k >= 0) X.S.items[k] = i; else X.S.items.unshift(i) }); X.refreshLists(); X.renderSide() }
  tell(); return true
}
const send = async (method, url, body) => { const r = await L().api(method, url, body); if (!take(r)) { say('Ni shranjeno, poskusi znova'); return null } return r }

let asked = 0
async function load() {
  asked = Date.now(); if (P.state === 'none') P.state = 'loading'
  if (take(await L().api('GET', '/api/pregled'))) shopping(); else if (P.state !== 'ready') set({ state: 'old' })
}
export function usePregled() {
  const [, redraw] = useReducer(x => x + 1, 0)
  // read again when the page is opened later: the Sheets are copied in once a day, and food goes down every day
  useEffect(() => { subs.add(redraw); if (Date.now() - asked > 60000) load(); return () => { subs.delete(redraw) } }, [])
  return P
}

// the Shopping page reads a short summary of each month; it is only sent when it changed
async function shopping() {
  const X = L(), rows = summary(P.docs), key = l => JSON.stringify(l.map(r => [r.month, r.spend, r.shopping, r.income, r.banks]))
  if (!rows.length || key(rows) === key(X.S.spending || [])) return
  const r = await X.api('PUT', '/api/pregled/spending', { rows }); if (r && r.spending) X.S.spending = r.spending
}

const doc = (key, data) => send('PUT', '/api/pregled/doc/' + key, { data })
export const savePlan = f => doc('plan', { ...P.docs.plan, ...f })
export const saveBill = (id, amt) => doc('bills', P.docs.bills.map(b => b.id === id ? { ...b, amt } : b))
export const toggleSub = k => { const c = new Set((P.docs.plan || {}).cancel || []); c.has(k) ? c.delete(k) : c.add(k); return savePlan({ cancel: [...c] }) }
export const saveSub = (s, f) => savePlan({ subInfo: [...((P.docs.plan || {}).subInfo || []).filter(x => x.k !== s.k), { k: s.k, name: s.name, desc: s.desc, freq: s.freq, ...f }] })

// a payment into another category: for everything from the same payee, only PayPal is one payment at a time
export async function setCat(t, cat, name) {
  const was = P.docs.cfg || {}, next = { overrides: { ...was.overrides }, rules: [...(was.rules || [])] }, pat = porKey(t.name.replace(/ \((internet\/TV|obrok – robotski sesalnik)\)$/, ''))
  const id = porId(t.id)
  if (!/paypal/i.test(t.name) && !/-obrok$/.test(t.id) && pat.length >= 3) { next.rules = next.rules.filter(r => r.pat !== pat); next.rules.push({ pat, cat }); delete next.overrides[id] } else next.overrides[id] = cat
  if (await doc('cfg', next)) { set({ undo: { text: `${name} je zdaj v ${cat}.`, was } }); shopping() }
}
export async function undoCat() { const u = P.undo; if (u && await doc('cfg', u.was)) { set({ undo: null }); shopping() } }

const word = n => n % 100 === 1 ? 'plačilo' : n % 100 === 2 ? 'plačili' : [3, 4].includes(n % 100) ? 'plačila' : 'plačil'
const left = n => n % 100 === 1 ? 'vrstica ni uvožena' : n % 100 === 2 ? 'vrstici nista uvoženi' : [3, 4].includes(n % 100) ? 'vrstice niso uvožene' : 'vrstic ni uvoženih'
export const monthName = m => MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4)
export async function importFiles(files) {
  const notes = []
  for (const f of [...files]) {
    try {
      const { bank, tx, skipped } = parseBankCsv(await f.text()); if (!tx.length) throw new Error('V datoteki ni plačil.')
      const r = await send('POST', '/api/pregled/bank', { bank, tx }); if (!r) { notes.push(`${f.name}: ni shranjeno.`); continue }
      notes.push(`${bank.toUpperCase()}: ${tx.length} ${word(tx.length)}, ${r.months.map(monthName).join(', ')}.`)
      if (skipped && skipped.length) notes.push(`${skipped.length} ${left(skipped.length)}: ${skipped.join('; ')}`)
      set({ tab: 'poraba', month: r.months[r.months.length - 1], cat: null, undo: null })
    } catch (e) { notes.push(`${f.name}: ${e.message || 'uvoz ni uspel'}`) }
  }
  if (P.docs && bankMonths(P.docs).length) shopping()
  set({ note: notes.join(' ') })
}

export const addFood = b => send('POST', '/api/pregled/food', b)
export const removeFood = id => send('DELETE', '/api/pregled/food/' + id)
export const day = iso => `${+iso.slice(8)}. ${+iso.slice(5, 7)}.`
export const longDay = iso => `${day(iso)} ${iso.slice(0, 4)}`
export { eur }
