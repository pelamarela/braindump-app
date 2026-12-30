import { useState } from 'react'
import { L } from '../core/start.js'
import { allLists, areasOfList, keyOf, openOnHome, setAreasOf } from '../lists/data.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from '../home/Masonry.jsx'
import { HomeLists, useGroceries } from '../home/Home.jsx'
import { idOf, rem, useRem } from '../rem/data.js'
import When from '../cal/When.jsx'
import Brick, { Card } from '../home/Brick.jsx'
import { ListCard, NewListCard } from '../lists/ListCard.jsx'
import Food from '../pregled/Food.jsx'
import { usePregled } from '../pregled/data.js'
import { Button, Count, IconButton } from '../ui/ui.jsx'

// The Library: All items, an opened Area, a Horizon or Tag, Imported, New, and search results.
// Same as the old renderBody (the part after Home, Tasks, When bored and Shopping), areaHead,
// mosaicHTML, renderGrid and renderList. Clicks, typing into lists and dragging
// tasks are still handled by the old shared handlers on the middle area, which ask this to redraw.

const horIcon = name => /today/i.test(name) ? 'sun' : /some/i.test(name) ? 'calendar-days' : 'clock'

// a picture for a row: the item's own picture, a soft square for notes and tasks, else a coloured letter
export function Thumb({ i, cls }) {
  const X = L(), src = X.thumbSrc(i)
  if (src) return <img className={cls} src={src} alt="" loading="lazy" />
  if (i.kind === 'note' || i.kind === 'todo' || i.kind === 'list') return <div className={cls} style={{ background: 'var(--soft)' }}></div>
  let word = i.brand || ''
  if (!word && i.url) { try { word = new URL(i.url).hostname.replace(/^www\./, '') } catch { /* not a web address */ } }
  const ch = (word || i.title || '?').trim().charAt(0).toUpperCase()
  return <div className={cls + ' ph0'} style={{ background: X.grad(X.hueOf(i.id)) }}><span>{ch}</span></div>
}

// an opened Area: way back, folder, name, count, its Horizons and Tags to narrow it, its sub-areas
function AreaHead({ a }) {
  const X = L(), S = X.S, f = S.f, cnt = X.areaCounts()
  const kidsList = X.kids(a.id)
  const scope = [...S.items, ...rem.items].filter(i => !i.in_import && X.inAreas(i, X.shownIn(a.id)))
  const hz = S.horizons.map(h => [h, scope.filter(i => i.horizon_id === h.id).length]).filter(([h, n]) => n || f.horizon === h.id)
  const tg = {}; scope.forEach(i => i.tags.forEach(t => { tg[t] = (tg[t] || 0) + 1 }))
  const tagList = Object.keys(tg).sort((x, y) => tg[y] - tg[x]).slice(0, 14)
  const parent = a.parent_id != null ? X.areaById(a.parent_id) : null
  return (
    <>
      <div className="crumbs">
        <button data-aback="">Home</button>
        {parent && <><Ic n="chevron-right" px={13} /><button data-aback={parent.id}>{parent.name}</button></>}
        <Ic n="chevron-right" px={13} /><b>{a.name}</b>
      </div>
      <div className="ahead2">
        <span className="afh" dangerouslySetInnerHTML={{ __html: X.folderSVG(a) }}></span>
        <div className="aht">
          <div className="atl"><h1>{a.name}</h1><Count n={cnt[a.id]} label={`${cnt[a.id]} items`} /></div>
          <div className="achips">
            {hz.map(([h, n]) => <button key={h.id} className={'ach2 ' + (f.horizon === h.id ? 'on' : '')} data-ahor={h.id}><Ic n={horIcon(h.name)} px={13} />{h.name + ' '}<em>{n}</em></button>)}
            {tagList.map(t => <button key={t} className={`pill ${X.tagClass(t)}${f.tag === t ? ' on' : ''}`} data-atag={t}>{t}</button>)}
            {kidsList.map(k => <button key={'a' + k.id} className="asub" data-asub={k.id}><Ic n="folder" px={14} />{k.name}{!k.kind && <em>{cnt[k.id] || 0}</em>}</button>)}
          </div>
        </div>
        <div className="aacts">
          <Button kind="plain" icon="plus" className="aset2" data-newlist={a.id} aria-label="New list">New list</Button>
          <Button kind="plain" icon="settings" className="aset2" data-areaset={a.id} aria-label="Area settings">Area settings</Button>
        </div>
      </div>
    </>
  )
}

// an opened Area: its task lists in a row of their own (you can work in them), then, a bit apart,
// all other tiles in one flow: pinned first, then the rest (the first 120 until "Show all")
function AreaFlow({ items, a, canDrag, only }) {
  const X = L(), S = X.S, inside = X.shownIn(a.id), f = S.f, byAge = (x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0) || x.created_at - y.created_at
  const lists = items.filter(i => i.kind === 'list').sort(byAge), rest = only ? [] : items.filter(i => i.kind !== 'list')
  // a reminder marked with this Area, when its list is not one of those above
  const shownLists = new Set([...lists.map(i => 'i:' + i.id), ...(f.kind === 'todo' ? [] : allLists()).filter(l => l.kind === 'rem' && areasOfList(l).some(x => inside.has(x))).map(l => l.key)])
  if (!only && !f.tag && !f.horizon && !f.date && !f.added && (!f.kind || f.kind === 'todo')) {
    const loose = rem.items.filter(i => !i.done && !shownLists.has(keyOf(i)) && setAreasOf(i).some(x => inside.has(x)))
    if (loose.length) { rest.push(...loose); rest.sort((x, y) => S.sort === 'oldest' ? x.created_at - y.created_at : y.created_at - x.created_at) }
  }
  const all = [...rest.filter(i => i.pinned), ...rest.filter(i => !i.pinned)], cut = S.restAll ? all : all.slice(0, 120)
  const naming = S.newList === a.id
  const fd = usePregled().food, food = fd && fd.area === a.id && !f.tag && !f.horizon && !f.date && !f.added && !f.kind ? fd : null // Oli's food leads its Area
  // Reminders lists that are set to show in this Area (list menu, Show in Areas)
  const rems = f.tag || f.horizon || f.date || f.added || (f.kind && f.kind !== 'list') ? [] : allLists().filter(l => l.kind === 'rem' && areasOfList(l).some(x => inside.has(x)))
  if (!all.length && !lists.length && !rems.length && !naming && !food) return only ? null : <div className="empty">Nothing here</div>
  const cards = [naming && <NewListCard key="new" />, ...lists.map(i => <Brick key={i.id} i={i} live eager draggable={canDrag && canDrag(i)} />), ...rems.map(l => <ListCard key={l.key} l={l} live />)].filter(Boolean)
  // a list on its own takes half the width, with the tiles beside and under it (she asked, 28 Dec 2026)
  const beside = cards.length === 1 && !only && !food && all.length > 0
  return (
    <>
      {cards.length > 0 && !beside && <div className={cards.length === 1 ? 'tllists one' : 'tllists'}>{cards}</div>}
      {only && food && <Food f={food} alone />}
      {!only && (all.length > 0 || food) && <Masonry items={cut} canDrag={canDrag} half={beside} lead={beside ? <div className="mhalf">{cards}</div> : food && <Food f={food} />} />}
      {all.length > cut.length && <Button kind="plain" className="showall" data-restall="">{`Show all ${all.length}`}</Button>}
    </>
  )
}

// pinned items first, a line, then the rest (the first 120 until "Show all"); `lead` stays on top of the first column
function Mosaic({ items, canDrag, lead }) {
  const S = L().S
  const pins = items.filter(i => i.pinned), rest = items.filter(i => !i.pinned)
  const cut = S.restAll ? rest : rest.slice(0, 120)
  return (
    <>
      {pins.length > 0 && <Masonry items={pins} canDrag={canDrag} lead={lead} wide />}
      {(rest.length > 0 || (lead && !pins.length)) && (
        <>
          {pins.length > 0 && <div className="divline"></div>}
          <Masonry items={cut} canDrag={canDrag} lead={pins.length ? undefined : lead} wide />
          {rest.length > cut.length && <Button kind="plain" className="showall" data-restall="">{`Show all ${rest.length}`}</Button>}
        </>
      )}
    </>
  )
}

// even columns, filled left to right (230px cards, 16px gaps)
function Grid({ items, canDrag }) {
  const c = document.getElementById('content')
  let w = innerWidth
  if (c && c.clientWidth) { const st = getComputedStyle(c); w = c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) }
  const n = Math.max(1, Math.floor((w + 16) / (230 + 16)))
  const cols = Array.from({ length: n }, () => [])
  items.forEach((it, k) => cols[k % n].push(it))
  return <div className="grid">{cols.map((col, k) => <div key={k} className="gcol">{col.map(i => <Card key={i.id} i={i} draggable={canDrag && canDrag(i)} />)}</div>)}</div>
}

function List({ items, canDrag }) {
  const X = L(), S = X.S
  return (
    <div className="list">
      {items.map(i => {
        const picked = S.multi.has(i.id)
        return (
          <div key={i.id} className={'row' + (i.kind === 'todo' && i.done ? ' isdone' : '') + (picked ? ' picked' : '') + (S.sel === i.id ? ' sel' : '')} {...idOf(i)} draggable={(canDrag && canDrag(i)) || undefined}>
            <span className="pick">{picked ? '✓' : ''}</span>
            <Thumb i={i} cls="th" />
            <div><div className="rt" style={{ fontWeight: 500 }}>{i.title}</div><div className="m">{i.brand || X.KIND_NAME[i.kind]}</div></div>
            <div className="m">{X.areaNames(i) && <><span style={{ marginRight: 7, display: 'inline-flex', verticalAlign: 'middle' }}><AreaMark id={i.area_id} px={14} /></span>{X.areaNames(i)}</>}</div>
            <div className="m">{X.hName(i.horizon_id)}</div>
            <div className="m" title={X.ago(i.created_at)}>{X.fmtDate(i.created_at)}{i.kind !== 'todo' && !!i.done && <span className="rok" title="Done"><Ic n="check" px={14} /></span>}</div>
            <IconButton icon="ellipsis" data-details={i.id} label="Details" />
          </div>
        )
      })}
    </div>
  )
}

export default function Library() {
  const X = L(), S = X.S, all = X.isAll()
  const [when, setWhen] = useState(null), gro = useGroceries()
  useRem()
  let items = X.filtered()
  const searching = S.f.q.trim() || S.ask, mosaic = S.view === 'grid' && !searching && !S.f.isNew && !S.f.imported
  const area = X.inArea()
  const count = items.length
  // tasks that sit in a list show inside their list, not as bricks of their own (search still finds them);
  // (but under a tag, Horizon or date filter their list is not shown, so they must show here or the count would promise items that are not there)
  const narrowed = S.f.tag || S.f.horizon || S.f.date || S.f.added
  if (!searching && !narrowed && S.f.kind !== 'todo') items = items.filter(i => !(i.kind === 'todo' && i.list_id && X.item(i.list_id)))
  // All on Home: the open tasks are one list on top, as in Focused; the filters show them as tiles again
  let lead
  if (all && mosaic && !narrowed && !S.f.kind && !S.selMode) {
    const open = openOnHome().sort(X.taskOrder), inList = new Set(open.map(i => i.id))
    items = items.filter(i => !inList.has(i.id)); lead = <HomeLists tasks={open} setWhen={setWhen} {...gro} />
  }
  // in an opened Area, tasks can be dragged into a list, between lists, or back out
  const canDrag = area && !searching ? i => i.kind === 'todo' : null

  let body
  if (area && !searching && S.view === 'grid') body = <AreaFlow items={items} a={area} canDrag={canDrag} />
  else if (area && !searching) body = <><AreaFlow items={items} a={area} only /><List items={items.filter(i => i.kind !== 'list')} canDrag={canDrag} /></>
  else if (!items.length && !lead) body = S.ask && S.ask.answer ? null : <div className="empty">Nothing here</div>
  else if (S.view === 'list') body = <List items={items} canDrag={canDrag} />
  else if (mosaic) body = <Mosaic items={items} canDrag={canDrag} lead={lead} />
  else body = <Grid items={items} canDrag={canDrag} />

  return (
    <>
      {area && !searching
        ? <AreaHead a={area} />
        : !all && <div className="heading"><h1>{S.f.q ? 'Results' : S.f.label}</h1><span>{count}</span></div>}
      {S.ask && <div className="ans">{S.ask.answer}</div>}
      {S.notice && <p className="line">{S.notice}</p>}
      {area && !searching ? <div className="aloose" data-droplist="">{body}</div> : body}
      {when && <When key={when.id} id={when.id} rect={when.rect} close={() => setWhen(null)} />}
    </>
  )
}
