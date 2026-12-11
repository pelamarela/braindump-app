import { L } from '../core/start.js'
import { Ic, AreaMark } from '../common/bits.jsx'
import Masonry from '../home/Masonry.jsx'
import { Card } from '../home/Brick.jsx'
import { TaskLine } from '../home/Home.jsx'

// The Library: All items, an opened Area, a Horizon or Tag, Imported, New, and search results.
// Same as the old renderBody (the part after Home, Tasks, When bored and Shopping), areaHead,
// areaListsHTML, mosaicHTML, renderGrid and renderList. Clicks, typing into lists and dragging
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
  const scope = S.items.filter(i => !i.in_import && X.inAreas(i, X.descendants(a.id)))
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
          <h1>{a.name}</h1>
          <p>{`${cnt[a.id] || 0} items`}</p>
          <div className="achips">
            {hz.map(([h, n]) => <button key={h.id} className={'ach2 ' + (f.horizon === h.id ? 'on' : '')} data-ahor={h.id}><Ic n={horIcon(h.name)} px={13} />{h.name + ' '}<em>{n}</em></button>)}
            {tagList.map(t => <button key={t} className={`pill ${X.tagClass(t)}${f.tag === t ? ' on' : ''}`} data-atag={t}>{t}</button>)}
          </div>
          {kidsList.length > 0 && (
            <div className="asubs">
              {kidsList.map(k => <button key={k.id} data-asub={k.id}><Ic n="folder" px={14} />{k.name}<span>{cnt[k.id] || 0}</span></button>)}
            </div>
          )}
        </div>
        <div className="aacts">
          <button className="ghost aset2" data-newlist={a.id} aria-label="New list"><Ic n="plus" px={14} />New list</button>
          <button className="ghost aset2" data-areaset={a.id} aria-label="Area settings"><Ic n="settings" px={14} />Area settings</button>
        </div>
      </div>
    </>
  )
}

// an opened Area: each of its task lists in full, with its own add row; tasks can be dragged between them
function AreaLists({ a }) {
  const X = L(), S = X.S
  const d = X.descendants(a.id)
  const lists = S.items.filter(i => i.kind === 'list' && !i.in_import && X.inAreas(i, d)).sort((x, y) => x.created_at - y.created_at)
  if (!lists.length && S.newList !== a.id) return null
  return (
    <section className="alists" aria-label="Task lists">
      {lists.map(l => {
        const ts = X.listTasks(l.id), open = ts.filter(t => !t.done).sort(X.taskOrder)
        return (
          <div key={l.id} className="alist" data-droplist={l.id}>
            <div className="hbox">
              <div className="alh">
                <h2><button className="alt" data-open={l.id}><Ic n="list-todo" px={15} />{l.title}</button></h2>
                <span>{`${open.length} open`}</span>
              </div>
              {open.length ? open.map(t => <TaskLine key={t.id} i={t} inList draggable />) : <div className="tempty">Nothing to do</div>}
              <div className="addt"><span className="tcheck ghost"></span><input data-listin={l.id} placeholder="Add a task" aria-label={'Add a task to ' + l.title} autoComplete="off" /></div>
            </div>
          </div>
        )
      })}
      {S.newList === a.id && (
        <div className="alist alnew">
          <div className="addt">
            <span className="ic" style={{ '--i': 'url(/icons/list-todo.svg)', width: 18, height: 18 }}></span>
            <input id="newlistin" placeholder="List name" aria-label="New list name" autoComplete="off" />
            <button className="btn alnewb" data-savelist="">Save list</button>
          </div>
        </div>
      )}
    </section>
  )
}

// pinned items first, a line, then the rest (the first 120 until "Show all")
function Mosaic({ items, canDrag }) {
  const S = L().S
  const pins = items.filter(i => i.pinned), rest = items.filter(i => !i.pinned)
  const cut = S.restAll ? rest : rest.slice(0, 120)
  return (
    <>
      {pins.length > 0 && <Masonry items={pins} canDrag={canDrag} />}
      {rest.length > 0 && (
        <>
          {pins.length > 0 && <div className="divline"></div>}
          <Masonry items={cut} canDrag={canDrag} />
          {rest.length > cut.length && <button className="showall" data-restall="">{`Show all ${rest.length}`}</button>}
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
          <div key={i.id} className={'row' + (picked ? ' picked' : '') + (S.sel === i.id ? ' sel' : '')} data-id={i.id} draggable={(canDrag && canDrag(i)) || undefined}>
            <span className="pick">{picked ? '✓' : ''}</span>
            <Thumb i={i} cls="th" />
            <div><div style={{ fontWeight: 500 }}>{i.title}</div><div className="m">{i.brand || X.KIND_NAME[i.kind]}</div></div>
            <div className="m">{X.areaNames(i) && <><span style={{ marginRight: 7, display: 'inline-flex', verticalAlign: 'middle' }}><AreaMark id={i.area_id} px={14} /></span>{X.areaNames(i)}</>}</div>
            <div className="m">{X.hName(i.horizon_id)}</div>
            <div className="m" title={X.ago(i.created_at)}>{X.fmtDate(i.created_at)}</div>
            <button className="dots rowdots" data-details={i.id} aria-label="Details">…</button>
          </div>
        )
      })}
    </div>
  )
}

export default function Library() {
  const X = L(), S = X.S
  let items = X.filtered()
  const searching = S.f.q.trim() || S.ask, mosaic = S.view === 'grid' && !searching && !S.f.isNew && !S.f.imported
  const area = X.inArea()
  const count = items.length
  // tasks that sit in a list show inside their list, not as bricks of their own (search still finds them);
  // in an opened Area the lists themselves show above as whole lists
  // (but under a tag, Horizon or date filter their list is not shown, so they must show here or the count would promise items that are not there)
  const narrowed = S.f.tag || S.f.horizon || S.f.date
  if (!searching && !narrowed && S.f.kind !== 'todo') items = items.filter(i => !(i.kind === 'todo' && i.list_id && X.item(i.list_id)))
  if (area && !searching) items = items.filter(i => i.kind !== 'list')
  // in an opened Area, tasks can be dragged into a list, between lists, or back out
  const canDrag = area && !searching ? i => i.kind === 'todo' : null

  let body
  if (!items.length) body = S.ask && S.ask.answer ? null : <div className="empty">Nothing here</div>
  else if (S.view === 'list') body = <List items={items} canDrag={canDrag} />
  else if (mosaic) body = <Mosaic items={items} canDrag={canDrag} />
  else body = <Grid items={items} canDrag={canDrag} />

  return (
    <>
      {area && !searching
        ? <><AreaHead a={area} /><AreaLists a={area} /></>
        : <div className="heading"><h1>{S.f.q ? 'Results' : S.f.label}</h1><span>{count}</span></div>}
      {S.ask && <div className="ans">{S.ask.answer}</div>}
      {S.notice && <p className="line">{S.notice}</p>}
      {area && !searching ? <div className="aloose" data-droplist="">{body}</div> : body}
    </>
  )
}
