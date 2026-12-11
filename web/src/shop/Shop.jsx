import { useLayoutEffect } from 'react'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'

// Shopping (round 4, 10 Dec 2026): the wishlist fills the page as an even grid, the months sit in a panel
// at the bottom as tick lists, and the panel folds into one line. Clicks, prices, money, tags, renaming,
// sorting and dragging are still handled by shop/behaviour.js through the data- attributes below.

function Thumb({ i, cls, px = 16 }) {
  const X = L(), t = X.thumbSrc(i)
  if (t) return <img className={cls} src={t} alt="" draggable={false} />
  return <span className={cls + ' spno'}><Ic n="shopping-bag" px={px} /></span>
}

// a price typed straight in; a price in another currency shows as it is and never counts in the euro months
function Price({ i, empty = 'Price' }) {
  const X = L(), c = X.costOf(i), fx = X.fxPrice(i), price = c != null ? X.num(c) : ''
  return <label className={'shprice' + (fx ? ' fx' : '')}><input key={price} data-cost={i.id} defaultValue={price} placeholder={fx || empty} inputMode="decimal" autoComplete="off" aria-label={'Price of ' + i.title} /><span>€</span></label>
}

// delete: the first click arms it for 3 seconds, the second deletes (behaviour.js)
function Del({ i }) {
  const sure = L().S.shopSure === i.id
  return <button className={'shsz shdel' + (sure ? ' sure' : '')} data-shdel={i.id} aria-label={sure ? 'Click again to delete' : 'Delete ' + i.title} title={sure ? 'Click again to delete' : 'Delete'}><Ic n={sure ? 'check' : 'trash-2'} px={14} /></button>
}

const ShopLink = ({ i }) => <a className="shsz" href={i.url} target="_blank" rel="noopener" aria-label="Open the shop's page" title="Open the shop's page"><Ic n="external-link" px={14} /></a>

// a thing's name; a click on it turns it into a field (behaviour.js does that)
function Name({ i, cls }) {
  const S = L().S
  if (S.shopRename === i.id) return <input className="shren" data-rename={i.id} defaultValue={i.title} aria-label="Name" autoComplete="off" />
  return <b className={cls}>{i.title}</b>
}

function CardTags({ i }) {
  const X = L(), S = X.S, tags = X.shopTags(i)
  return (
    <span className="shct">
      {tags.map(t => (
        <span key={t} className={'pill ' + X.tagClass(t)}>
          <button className="shtg" data-shtag={t}>{t}</button>
          <button className="shtx" data-tagrm={i.id} data-t={t} aria-label={'Remove tag ' + t}><Ic n="x" px={11} /></button>
        </span>
      ))}
      {S.tagEdit === i.id
        ? <input className="shtin" data-tagin={i.id} placeholder="Tag" aria-label="New tag" autoComplete="off" role="combobox" aria-expanded="true" aria-controls="shTagSug" />
        : <button className="shtadd" data-tagadd={i.id} aria-label="Add a tag"><Ic n="plus" px={12} />{tags.length ? '' : 'Tag'}</button>}
    </span>
  )
}

// shop · price, as text; the price is typed in the List or once the thing is planned for a month
function meta(X, i) {
  const c = X.costOf(i), price = c != null ? X.eur(c) : X.fxPrice(i) || ''
  return [X.shopOf(i), price].filter(Boolean).join(' · ')
}

function Card({ i }) {
  const X = L()
  return (
    <div className="spc" data-shc={i.id} title={i.title}>
      <span className="sppic">
        <Thumb i={i} cls="sppimg" px={20} />
        <span className="spacts">
          {i.url && <ShopLink i={i} />}
          <Del i={i} />
        </span>
      </span>
      <Name i={i} cls="shln sptt" />
      <span className="spmt">{meta(X, i)}</span>
      <CardTags i={i} />
    </div>
  )
}

// the List: one row per thing, columns you can sort by
function ListRow({ i }) {
  const X = L()
  return (
    <div className="shlr" data-shc={i.id}>
      <Thumb i={i} cls="shlt" />
      <span className="shlm"><Name i={i} cls="shln" /></span>
      <CardTags i={i} />
      <Price i={i} />
      <span className="shls">{X.shopOf(i)}</span>
      <span className="splx">{i.url && <ShopLink i={i} />}<Del i={i} /></span>
    </div>
  )
}
function List({ items }) {
  const X = L(), so = X.listSort()
  const Col = ({ k, label }) => <button className={'shlc' + (so.by === k ? ' on' : '')} data-shsort={k} aria-label={'Sort by ' + label}>{label}{so.by === k && <Ic n={so.dir > 0 ? 'arrow-up' : 'arrow-down'} px={13} />}</button>
  return (
    <div className="shlist">
      <div className="shlhead"><span></span><Col k="name" label="Name" /><span>Tags</span><Col k="price" label="Price" /><Col k="shop" label="Shop" /><span></span></div>
      {X.sortRows(items).map(i => <ListRow key={i.id} i={i} />)}
    </div>
  )
}

// what a month holds: its money, what is planned and spent
function money(X, k) {
  const its = X.monthItems(k), b = X.budgetFor(k)
  const plan = its.reduce((s, i) => s + (X.costOf(i) || 0), 0)
  const left = b != null ? b - plan : null
  return { its, b, left, lvl: b ? Math.min(100, 100 * plan / b) : 0 }
}

// the money left, as text; a click turns it into the month's budget field
function Money({ k, m }) {
  const X = L(), S = X.S, u = X.suggested(), name = X.monthName(k)
  if (S.shopBudget === k) return (
    <label className="spbud"><input data-budget={k} defaultValue={m.b != null ? X.num(m.b) : ''} placeholder={u != null ? X.num(u) : '0'} maxLength={4} inputMode="decimal" autoComplete="off" aria-label={'Money for ' + name} /><span>€</span></label>
  )
  const txt = m.left == null ? 'Set money' : m.left < 0 ? X.eur(-m.left) + ' over' : X.eur(m.left) + ' left'
  return <button className="spmoney" data-budgetedit={k} title={m.b != null ? 'Money for ' + name + ': ' + X.eur(m.b) : 'Set money for ' + name}>{txt}</button>
}

function Row({ i }) {
  return (
    <div className={'sprow' + (i.bought ? ' got' : '')} data-shr={i.id}>
      <button className={'sptick' + (i.bought ? ' on' : '')} data-buy={i.id} aria-label={'Bought: ' + i.title} aria-pressed={String(!!i.bought)}>{i.bought && <Ic n="check" px={12} />}</button>
      <span className="spnm" title={i.title}>{i.title}</span>
      <Price i={i} empty={i.bought ? 'Paid' : 'Price'} />
    </div>
  )
}

function Month({ k }) {
  const X = L(), S = X.S, m = money(X, k)
  return (
    <section className={'spm' + (m.left != null && m.left < 0 ? ' over' : '') + (S.shopLanded === 'month:' + k ? ' landed' : '')} data-drop={'month:' + k} aria-label={X.monthName(k)}>
      <div className="spmh"><b>{X.shopMonth(k)}</b><Money k={k} m={m} /></div>
      <div className="spbar"><i style={{ width: m.lvl + '%' }}></i></div>
      <div className="sprows">{m.its.map(i => <Row key={i.id} i={i} />)}</div>
    </section>
  )
}

// folded: each month as one small piece (name, money, bar), still a place to drop things
function Mini({ k }) {
  const X = L(), S = X.S, m = money(X, k)
  return (
    <section className={'spm spmini' + (m.left != null && m.left < 0 ? ' over' : '') + (S.shopLanded === 'month:' + k ? ' landed' : '')} data-drop={'month:' + k} aria-label={X.monthName(k)}>
      <div className="spmh"><b>{X.shopMonth(k)}</b><Money k={k} m={m} /></div>
      <div className="spbar"><i style={{ width: m.lvl + '%' }}></i></div>
    </section>
  )
}

function Months() {
  const X = L(), S = X.S, fold = X.shopFold()
  const from = S.shopFrom || (S.shopFrom = X.monthKey(new Date()))
  const keys = [0, 1, 2, 3].map(n => X.addMonths(from, n))
  return (
    <section className={'spdock' + (fold ? ' fold' : '')} aria-label="Months">
      <div className="spdh">
        <h2>Months</h2>
        {fold && <div className="spminis">{keys.map(k => <Mini key={k} k={k} />)}</div>}
        <span className="spctl">
          <button className="spib spmove" data-shmove="-1" aria-label="Earlier months"><Ic n="chevron-left" px={16} /></button>
          <button className="spib spmove" data-shmove="1" aria-label="Later months"><Ic n="chevron-right" px={16} /></button>
          <button className="spib" data-shfold="" aria-expanded={String(!fold)} aria-label={fold ? 'Show months' : 'Hide months'} title={fold ? 'Show months' : 'Hide months'}><Ic n={fold ? 'chevron-up' : 'chevron-down'} px={16} /></button>
        </span>
      </div>
      {!fold && <div className="spms">{keys.map(k => <Month key={k} k={k} />)}</div>}
    </section>
  )
}

export default function Shop() {
  const X = L(), S = X.S
  const all = X.boardItems(), list = X.shopView() === 'list'
  const used = {}; all.forEach(i => X.shopTags(i).forEach(t => { used[t] = (used[t] || 0) + 1 }))
  S.shopTags = X.picked().filter(t => used[t])
  const items = all.filter(i => X.picked().every(t => i.tags.includes(t)))
  const tags = Object.keys(used).sort((a, b) => used[b] - used[a] || a.localeCompare(b))

  // after drawing: price boxes as wide as their number; ask shops that block the server for what is missing
  useLayoutEffect(() => {
    const c = document.getElementById('content')
    c.querySelectorAll('[data-cost]').forEach(X.fitPrice)
    S.shop.filter(i => i.source === X.src() && i.url && (!i.image || !i.price) && Date.now() - i.created_at > 5000).forEach(X.browserFill)
  })

  const none = X.picked().length === 0
  return (
    <div className="sp">
      <section className="sppg" data-drop="board">
        <div className="sphd">
          <h1>Shopping</h1>
          <label className="spfld"><Ic n="link" px={16} /><input id="shopin" placeholder="Paste a link or type a thing to buy" aria-label="Add a thing to buy" autoComplete="off" /></label>
          <span className="spseg" role="group" aria-label="View">
            <button data-shview="list" aria-pressed={String(list)} aria-label="List"><Ic n="list" px={16} /></button>
            <button data-shview="board" aria-pressed={String(!list)} aria-label="Grid"><Ic n="layout-grid" px={16} /></button>
          </span>
        </div>
        {tags.length > 0 && (
          <div className="spchips" role="group" aria-label="Filter by tag">
            <button className={'spchip spall' + (none ? ' on' : '')} data-shclear="" aria-pressed={String(none)}>All<em>{all.length}</em></button>
            {tags.map(t => { const on = X.picked().includes(t); return <button key={t} className={`spchip pill ${X.tagClass(t)}${on ? ' on' : ''}`} data-shtag={t} aria-pressed={String(on)}>{t}<em>{used[t]}</em></button> })}
          </div>
        )}
        {!items.length ? <p className="spnone">{none ? 'Nothing here' : 'Nothing has all these tags'}</p>
          : list ? <List items={items} /> : <div className="spgrid">{items.map(i => <Card key={i.id} i={i} />)}</div>}
      </section>
      <Months />
    </div>
  )
}
