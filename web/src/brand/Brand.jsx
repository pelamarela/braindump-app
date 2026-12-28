import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../core/start.js'
import { Ic } from '../common/bits.jsx'
import { Pop } from '../gifts/Pop.jsx'
import { tok } from '../design/tokens.js'
import { CHAPTERS, HOLDS, addComponent, addFiles, addTokens, book, busy, change, copy, dims, download, ext, families, familyOf, fontFaces, go, hsl, kb, load, pairs, pick, picked, ratio, removeThings, rgb, setText, slug, stem, sum, unpick } from './data.js'

// A brand guidebook (an Area of kind 'brand'): everything on one map, and a page per chapter.
// The brand supplies the only colour; specimen sheets have square corners, the app's own controls are round.

const ACCEPT = { logo: 'image/*,.svg', images: 'image/*', fonts: '.otf,.ttf,.woff,.woff2' }
const onColour = h => ratio(h, tok('ink')) >= ratio(h, tok('card')) ? tok('ink') : tok('card')
const ink = things => things.filter(t => t.section === 'colour').map(t => t.hex).sort((a, b) => ratio(b, '#ffffff') - ratio(a, '#ffffff'))[0] || tok('ink')

/* ---------- the chapter tabs, in the bar on top ---------- */
export function BrandTabs() {
  const cur = L().S.f.chap || ''
  return <nav className="gbtabs" aria-label="Chapters">{CHAPTERS.map(([k, n]) => <button key={k} className={k === cur ? 'on' : ''} aria-current={k === cur ? 'page' : undefined} onClick={() => go(k)}>{n}</button>)}</nav>
}

/* ---------- small pieces ---------- */
const IconBtn = ({ icon, label, onClick, ...p }) => <button type="button" className="gbi" aria-label={label} title={label} onClick={onClick} {...p}><Ic n={icon} px={16} /></button>
const Btn = ({ icon, dark, small, children, ...p }) => <button type="button" className={'gbb' + (dark ? ' dark' : '') + (small ? ' small' : '')} {...p}>{icon && <Ic n={icon} px={small ? 14 : 16} />}{children}</button>
const Img = ({ t, ...p }) => <img src={t.file} alt={stem(t.name)} loading="lazy" draggable="false" {...p} />

// words you change by clicking them; they save when you leave the field
function Words({ value, hint, label, onSave, one, className = '' }) {
  const ref = useRef(null)
  const fit = () => { const e = ref.current; if (e && !one) { e.style.height = 'auto'; e.style.height = e.scrollHeight + 'px' } }
  useLayoutEffect(() => { if (ref.current && document.activeElement !== ref.current) ref.current.value = value || ''; fit() })
  const p = { ref, defaultValue: value || '', placeholder: hint, 'aria-label': label, className: 'gbw ' + className, onInput: fit, spellCheck: false,
    onBlur: e => { const v = e.target.value.trim(); if (v !== (value || '')) onSave(v) },
    onKeyDown: e => { if (e.key === 'Escape') { e.stopPropagation(); e.target.value = value || ''; e.target.blur() } if (e.key === 'Enter' && (one || !e.shiftKey)) { e.preventDefault(); e.target.blur() } } }
  return one ? <input {...p} autoComplete="off" /> : <textarea {...p} rows={1} />
}

// a delete that asks for a second click
function Delete({ n, onYes }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t) }, [sure])
  return <button type="button" className={'gbb' + (sure ? ' sure' : '')} onClick={() => sure ? onYes() : setSure(true)}>{sure ? `Delete ${n > 1 ? n + ' files' : 'it'}?` : 'Delete'}</button>
}

function Crumbs({ a, chap }) {
  const X = L(), up = a.parent_id != null ? X.areaById(a.parent_id) : null
  return (
    <div className="crumbs">
      <button data-aback="">Home</button>
      {up && <><Ic n="chevron-right" px={13} /><button data-aback={up.id}>{up.name}</button></>}
      <Ic n="chevron-right" px={13} />
      {chap ? <><button onClick={() => go('')}>{a.name}</button><Ic n="chevron-right" px={13} /><b>{chap}</b></> : <b>{a.name}</b>}
    </div>
  )
}

// files are picked with the Mac's own window
function pickFiles(id, target, accept) {
  const i = document.createElement('input'); i.type = 'file'; i.multiple = true; if (accept) i.accept = accept
  i.onchange = () => addFiles(id, [...i.files], target); i.click()
}
const AddBtn = ({ onClick }) => busy.total ? <span className="gbbusy" role="status">{`Adding ${busy.total - busy.left} of ${busy.total}`}</span> : <Btn icon="plus" onClick={onClick}>Add</Btn>

// a brand's component, drawn on its own small page: no scripts run, and it gets the brand's fonts and colours
function Frame({ code, things, high = 200, grow }) {
  const [h, setH] = useState(high)
  const vars = things.filter(t => t.section === 'colour').map(t => `--${slug(t.name)}:${t.hex}`).join(';')
  const doc = `<!doctype html><style>${fontFaces(things, true)}:root{${vars}}html,body{margin:0}body{min-height:100vh;box-sizing:border-box;padding:24px;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:center}</style>${code}`
  return <iframe className="gbframe" title="Component" sandbox="allow-same-origin" tabIndex={-1} loading="lazy" srcDoc={doc} style={{ height: grow ? h : high }}
    onLoad={e => { if (!grow) return; try { setH(Math.min(900, Math.max(high, e.target.contentDocument.documentElement.scrollHeight))) } catch { /* keep */ } }} />
}

function Dialog({ title, close, children }) {
  useEffect(() => {
    const back = document.activeElement, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    document.addEventListener('keydown', key, true); return () => { document.removeEventListener('keydown', key, true); if (back && back.isConnected) back.focus() }
  }, [close])
  return createPortal(<div className="scrim open" onMouseDown={e => { if (e.target === e.currentTarget) close() }}><div className="modal gbdlg" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div></div>, document.body)
}

/* ---------- colours, sized by their place in the list ---------- */
const Swatch = ({ c, on, onClick, hex = true, ...p }) => <button type="button" className={'gbsw' + (on ? ' on' : '')} style={{ background: c.hex, color: onColour(c.hex), '--w': p.w || 1 }} onClick={onClick || (() => copy(c.hex))} title={onClick ? c.name : 'Copy ' + c.hex}><b>{c.name}</b>{hex && <span>{c.hex}</span>}</button>
function ColourMap({ cols }) {
  const [first, ...rest] = cols, lines = []
  if (rest.length) lines.push(rest.splice(0, 2)); while (rest.length) lines.push(rest.splice(0, rest.length === 5 ? 3 : 4))
  return <div className="gbmap"><Swatch c={first} />{lines.length > 0 && <div className="gblines">{lines.map((l, k) => <div key={k}>{l.map(c => <Swatch key={c.id} c={c} hex={l.length < 5} />)}</div>)}</div>}</div>
}

/* ---------- overview: everything on one map ---------- */
function Cell({ name, chap, drop, wide, high, query, empty, onEmpty, children }) {
  const id = L().inArea().id
  return (
    <section style={{ gridColumn: `span ${wide}` }} data-bdrop={drop}>
      <div className="gblb"><button onClick={() => go(chap)}>{name}</button>{!empty && <IconBtn icon="download" label={`Download ${name.toLowerCase()}`} onClick={() => download(id, query)} />}</div>
      {empty ? <button className="gbs hint" style={{ height: high }} onClick={onEmpty}>{empty}</button> : <div className="gbs" style={{ height: high }}>{children}</div>}
    </section>
  )
}
function Overview({ a, b, ask }) {
  const of = s => b.things.filter(t => t.section === s), cols = of('colour'), fams = families(b.things), imgs = of('image'), comps = of('component')
  const logo = of('logo')[0], icons = of('icon'), sign = of('signature').find(t => t.meta.light) || of('signature')[0], none = !b.things.length
  const all = sum(b.things.filter(t => t.file || t.code))
  return (
    <>
      <Crumbs a={a} />
      <div className="gbh"><h1>{a.name}</h1>
        {(!none || busy.total > 0) && <AddBtn onClick={() => pickFiles(a.id)} />}
        <Btn icon="settings" data-areaset={a.id}>Settings</Btn>
        {!none && <Btn dark icon="download" onClick={() => download(a.id)}>{`Download all${all ? ', ' + kb(all) : ''}`}</Btn>}
      </div>
      {none && !busy.total && <div className="gbdrop"><span>Drop a folder and every file goes to its place</span><Btn dark onClick={() => pickFiles(a.id)}>Choose files</Btn></div>}
      <div className="gbgrid">
        <Cell name="Logo" chap="logo" drop="logo" wide={5} high={280} query="section=logo" empty={!logo && 'Drop SVG or PNG'} onEmpty={() => pickFiles(a.id, 'logo', ACCEPT.logo)}>
          {logo && <button className={'gbfill' + (logo.meta.light ? ' dark' : '')} style={logo.meta.light ? { background: ink(b.things) } : undefined} onClick={() => go('logo')} aria-label="Open Logo"><Img t={logo} className="gbfit" /></button>}
        </Cell>
        <Cell name="Colours" chap="colours" drop="colour" wide={7} high={280} query="section=colours" empty={!cols.length && 'Paste hex codes or drop tokens.json'} onEmpty={() => ask('colours')}>{cols.length > 0 && <ColourMap cols={cols} />}</Cell>
        <Cell name="Fonts" chap="fonts" drop="font" wide={7} high={212} query="section=fonts" empty={!fams.length && 'Drop OTF, TTF or WOFF2'} onEmpty={() => pickFiles(a.id, 'font', ACCEPT.fonts)}>
          {fams.length > 0 && <button className="gbfill gbfonts" onClick={() => go('fonts')} aria-label="Open Fonts">{fams.slice(0, 3).map(f => <span key={f.name}><span style={{ fontFamily: `"${f.css}"` }}>Aa</span><span>{f.name}</span></span>)}</button>}
        </Cell>
        <Cell name="Images" chap="images" drop="image" wide={5} high={212} query="section=images" empty={!imgs.length && 'Drop JPG or PNG'} onEmpty={() => pickFiles(a.id, 'image', ACCEPT.images)}>
          {imgs.length > 0 && <button className="gbfill gbpics" onClick={() => go('images')} aria-label="Open Images">{imgs.slice(0, 3).map(t => <Img key={t.id} t={t} />)}</button>}
        </Cell>
        <Cell name="Components" chap="components" drop="component" wide={6} high={188} query="section=components" empty={!comps.length && 'Paste HTML'} onEmpty={() => ask('component')}>
          {comps.length > 0 && <button className="gbfill gbpics" onClick={() => go('components')} aria-label="Open Components">{comps.slice(0, 2).map(t => <Frame key={t.id} code={t.code} things={b.things} high={188} />)}</button>}
        </Cell>
        <Cell name="Icons" chap="logo" drop="icon" wide={3} high={188} query="section=icons" empty={!icons.length && 'Drop SVG or PNG'} onEmpty={() => pickFiles(a.id, 'icon', ACCEPT.logo)}>
          {icons.length > 0 && <button className="gbfill gbicons" onClick={() => go('logo')} aria-label="Open Logo">{(icons.length > 2 ? icons.slice(0, 3) : [icons[0], icons[0], icons[0]]).map((t, k) => <Img key={k} t={t} className={icons.length > 2 ? 'same' : ''} />)}</button>}
        </Cell>
        <Cell name="Signature" chap="logo" drop="signature" wide={3} high={188} query="section=signature" empty={!sign && 'Drop SVG or PNG'} onEmpty={() => pickFiles(a.id, 'signature', ACCEPT.logo)}>
          {sign && <button className="gbfill" style={sign.meta.light ? { background: ink(b.things) } : undefined} onClick={() => go('logo')} aria-label="Open Logo"><Img t={sign} className="gbfit" /></button>}
        </Cell>
      </div>
    </>
  )
}

/* ---------- a chapter's title, Add and Download ---------- */
function Head({ a, title, add, children }) {
  return <><Crumbs a={a} chap={title} /><div className="gbh"><h1>{title}</h1><AddBtn onClick={add} />{children}</div></>
}
const Picked = ({ a, list, extra = 0, query }) => (
  <>
    {list.length > 0 && <Delete n={list.length} onYes={() => removeThings(a.id, list.map(t => t.id))} />}
    <Btn onClick={unpick}>Clear</Btn>
    <Btn dark icon="download" onClick={() => download(a.id, query)}>{`Download ${list.length + extra}${list.length ? ', ' + kb(sum(list)) : ''}`}</Btn>
  </>
)
const Nothing = ({ text, button, onClick, drop }) => <div className="gbdrop" data-bdrop={drop}><span>{text}</span><Btn dark onClick={onClick}>{button}</Btn></div>
const FileRow = ({ a, t, name, more }) => <div className="gbrow"><span className="nm">{name || t.name}</span><span className="m">{more}</span><span className="m kb">{kb(t.size)}</span><IconBtn icon="download" label={'Download ' + t.name} onClick={() => download(a.id, 'id=' + t.id)} /></div>

/* ---------- logo ---------- */
function Logo({ a, b }) {
  const logos = b.things.filter(t => t.section === 'logo'), icons = b.things.filter(t => t.section === 'icon'), signs = b.things.filter(t => t.section === 'signature')
  const [cur, setCur] = useState(null)
  // the same drawing in several formats is one logo
  const kinds = []; logos.forEach(t => { const k = kinds.find(x => x.key === stem(t.name).toLowerCase()); if (k) k.files.push(t); else kinds.push({ key: stem(t.name).toLowerCase(), files: [t] }) })
  const on = kinds.find(k => k.key === cur) || kinds[0], main = on && (on.files.find(t => ext(t.name) === 'SVG') || on.files[0]), ground = t => t.meta.light ? { background: ink(b.things) } : undefined
  const mid = b.things.filter(t => t.section === 'colour').find(c => { const v = ratio(c.hex, '#ffffff'); return v > 1.6 && v < 6 && Math.max(...rgb(c.hex)) - Math.min(...rgb(c.hex)) > 24 }), photo = b.things.find(t => t.section === 'image')
  const hidden = b.text.donts || [], donts = main ? [
    ['stretch', 'Stretch it', <Img key="i" t={main} style={{ width: 190, height: 92, objectFit: 'fill' }} />],
    ['crop', 'Crop it', <Img key="i" t={main} className="gbcrop" />],
    mid && ['colour', `Put it on ${mid.name}`, <Img key="i" t={main} className="gbfit" />, mid.hex],
    photo && ['photo', 'Put it on a busy photo', <span key="i" className="gbbusyp"><Img t={photo} /><Img t={main} /></span>]
  ].filter(d => d && !hidden.includes(d[0])) : []
  const add = () => pickFiles(a.id, 'logo', ACCEPT.logo), mine = b.things.filter(t => HOLDS.logo.includes(t.section))
  return (
    <>
      <Head a={a} title="Logo" add={add}>{mine.length > 0 && <Btn dark icon="download" onClick={() => download(a.id, 'section=logo')}>{`Download logo, ${kb(sum(mine))}`}</Btn>}</Head>
      {!main && <Nothing text="Drop your logo as SVG or PNG" button="Choose files" onClick={add} drop="logo" />}
      {main && (
        <div className="gbtwo gbpart">
          <div className="gbs gbstage" style={ground(main)}><span className={'gbspace' + (main.meta.light ? ' light' : '')}><Img t={main} loading="eager" /><i></i><i></i><i></i><i></i><em>¼</em><em>¼</em></span></div>
          <div className="gbside">
            {kinds.length > 1 && <div className="gbkinds">{kinds.map(k => <button key={k.key} className={k === on ? 'on' : ''} onClick={() => setCur(k.key)}><span className="gbs" style={ground(k.files[0])}><Img t={k.files[0]} /></span><span>{k.files[0].note || stem(k.files[0].name)}</span></button>)}</div>}
            <Words one key={'n' + main.id} className="gbuse" value={main.note} hint="Where it is used" label="Where this logo is used" onSave={v => change(a.id, main.id, { note: v })} />
            <Words value={b.text.logo ?? 'Leave a quarter of the logo’s width free on every side.'} hint="Rules for the logo" label="Rules for the logo" onSave={v => setText(a.id, { logo: v })} />
            <div className="gbend">
              {on.files.map(t => <FileRow key={t.id} a={a} t={t} name={`Logo, ${ext(t.name)}`} more={dims(t)} />)}
              {!on.files.some(t => ext(t.name) === 'SVG') && <div className="gbrow"><span className="nm m">Logo, SVG</span><Btn small icon="plus" onClick={() => pickFiles(a.id, 'logo', '.svg')}>Add file</Btn></div>}
            </div>
          </div>
        </div>
      )}
      {(donts.length > 0 || (main && hidden.length > 0)) && (
        <section className="gbpart"><div className="gbh2"><h2>Don’t</h2>{hidden.length > 0 && <Btn small onClick={() => setText(a.id, { donts: [] })}>Show all</Btn>}</div>
          <div className="gbfour">{donts.map(([k, n, pic, bg]) => <div key={k} className="gbdont"><div className="gbs" style={{ height: 180, background: bg || (main.meta.light && k !== 'photo' ? ink(b.things) : undefined) }}>{pic}</div><div className="gbcap">{n}<IconBtn icon="x" label={`Hide “${n}”`} onClick={() => setText(a.id, { donts: [...hidden, k] })} /></div></div>)}</div></section>
      )}
      {[['Icons', icons, 'gbfour'], ['Signature', signs, 'gbhalf']].map(([n, list, cls]) => list.length > 0 && (
        <section key={n} className="gbpart"><div className="gbh2"><h2>{n}</h2></div>
          <div className={cls}>{list.map(t => <div key={t.id}><div className="gbs" style={{ height: n === 'Icons' ? 140 : 200, ...ground(t) }}><Img t={t} className={n === 'Icons' ? 'gbicon' : 'gbfit'} /></div><FileRow a={a} t={t} name={t.note || stem(t.name)} more={n === 'Icons' ? '' : dims(t)} /></div>)}</div></section>
      ))}
    </>
  )
}

/* ---------- colours ---------- */
function Colours({ a, b, ask }) {
  const cols = b.things.filter(t => t.section === 'colour'), [cur, setCur] = useState(null), c = cols.find(x => x.id === cur) || cols[0]
  const fam = families(b.things)[0], line = c && [['HEX', c.hex], ['RGB', rgb(c.hex).join(', ')], ['HSL', hsl(c.hex)], ['CSS', `var(--${slug(c.name)})`]]
  const first = cols.slice(0, 4), rest = [...cols.slice(4), null], rows = []; while (rest.length) rows.push(rest.splice(0, 7))
  return (
    <>
      <Head a={a} title="Colours" add={() => ask('colours')}>{cols.length > 0 && <><Btn icon="download" onClick={() => download(a.id, 'colours=json')}>JSON</Btn><Btn dark icon="download" onClick={() => download(a.id, 'colours=css')}>CSS</Btn></>}</Head>
      {!c && <Nothing text="Paste hex codes or drop a tokens file" button="Paste colours" onClick={() => ask('colours')} drop="colour" />}
      {c && (
        <div className="gbtwo slim gbpart">
          <div className="gbwall"><div style={{ height: 300 }}>{first.map((x, k) => <Swatch key={x.id} c={x} w={k < 3 ? 2 : 1} on={x === c} onClick={() => setCur(x.id)} />)}</div>
            {rows.map((r, k) => <div key={k} style={{ height: 160 }}>{r.map(x => x ? <Swatch key={x.id} c={x} on={x === c} onClick={() => setCur(x.id)} /> : <button key="add" className="gbsw plus" aria-label="Add a colour" onClick={() => ask('colours')}><Ic n="plus" px={20} /></button>)}</div>)}</div>
          <div className="gbside">
            <Words one key={'n' + c.id} className="gbname" value={c.name} label="Colour name" onSave={v => v ? change(a.id, c.id, { name: v }) : load(a.id)} />
            {line.map(([k, v]) => <div key={k} className="gbrow low"><span className="m k">{k}</span>{k === 'HEX' ? <Words one key={c.id} value={v} label="HEX" onSave={x => /^#?[0-9a-f]{6}$/i.test(x) ? change(a.id, c.id, { hex: '#' + x.replace('#', '') }) : load(a.id)} /> : <span className="nm">{v}</span>}<IconBtn icon="copy" label={'Copy ' + k} onClick={() => copy(v)} /></div>)}
            <Words key={'u' + c.id} className="gbtop" value={c.note} hint="Where it is used" label="Where this colour is used" onSave={v => change(a.id, c.id, { note: v })} />
            <div className="gbacts"><Delete key={c.id} n={1} onYes={() => removeThings(a.id, [c.id])} /></div>
          </div>
        </div>
      )}
      {cols.length > 1 && <section className="gbpart"><div className="gbh2"><h2>Text on colour</h2></div><div className="gbfour">{pairs(cols).map(([f, g]) => { const r = ratio(f.hex, g.hex); return <div key={f.id + '-' + g.id}><div className="gbpair" style={{ background: g.hex, color: f.hex }}><span style={fam ? { fontFamily: `"${fam.css}"` } : undefined}>Aa {(b.text.fonts && fam && b.text.fonts[fam.name] || {}).sample || a.name}</span></div><div className="gbcap m"><span>{`${f.name} on ${g.name}`}</span><span className={r < 4.5 ? 'no' : ''}>{r < 4.5 ? `${r.toFixed(1)}, not for text` : r.toFixed(1)}</span></div></div> })}</div></section>}
    </>
  )
}

/* ---------- fonts ---------- */
function Fonts({ a, b }) {
  const fams = families(b.things), T = b.text.fonts || {}, styles = b.things.filter(t => t.section === 'style').sort((x, y) => y.meta.size - x.meta.size), mine = b.things.filter(t => t.section === 'font')
  const save = (n, f) => setText(a.id, { fonts: { ...T, [n]: { ...T[n], ...f } } }), add = () => pickFiles(a.id, 'font', ACCEPT.fonts)
  return (
    <>
      <Head a={a} title="Fonts" add={add}>{mine.length > 0 && <Btn dark icon="download" onClick={() => download(a.id, 'section=fonts')}>{`Download fonts, ${kb(sum(mine))}`}</Btn>}</Head>
      {!fams.length && <Nothing text="Drop OTF, TTF or WOFF2 files" button="Choose files" onClick={add} drop="font" />}
      {fams.map(f => (
        <section key={f.name} className="gbtwo gbfam">
          <div className="gbs"><Words one value={(T[f.name] || {}).sample || f.name} label={`Sample text in ${f.name}`} onSave={v => save(f.name, { sample: v })} className="gbsample" key={f.css} /><style>{`.gbfam [aria-label="Sample text in ${f.name.replace(/["\\]/g, '')}"]{font-family:"${f.css}"}`}</style></div>
          <div className="gbside"><h2>{f.name}</h2><Words value={(T[f.name] || {}).use} hint="Where it is used" label={`Where ${f.name} is used`} onSave={v => save(f.name, { use: v })} />
            <div className="gbend">{f.files.map(t => <FileRow key={t.id} a={a} t={t} name={t.meta.range ? `Variable, ${t.meta.range.join(' to ')}` : t.meta.style} more={ext(t.name)} />)}</div></div>
        </section>
      ))}
      {styles.length > 0 && <section className="gbpart gbstyles"><div className="gbh2"><h2>Text styles</h2></div>{styles.map(s => { const f = familyOf(fams, s.meta.family); return <div key={s.id}><span>{s.name}</span><span style={{ fontFamily: f ? `"${f.css}"` : s.meta.family || undefined, fontSize: s.meta.size, lineHeight: s.meta.line ? s.meta.line + 'px' : 1.3, fontWeight: s.meta.weight, letterSpacing: s.meta.spacing || undefined }}>{f && T[f.name] && T[f.name].sample || s.meta.family || a.name}</span><span className="m">{s.meta.size + (s.meta.line ? ' / ' + s.meta.line : '')}</span></div> })}</section>}
    </>
  )
}

/* ---------- images ---------- */
function Images({ a, b }) {
  const imgs = b.things.filter(t => t.section === 'image'), sel = imgs.filter(t => picked.has(t.id)), add = () => pickFiles(a.id, 'image', ACCEPT.images)
  const box = useRef(null), [n, setN] = useState(4)
  useLayoutEffect(() => { const fit = () => { if (box.current) setN(Math.max(2, Math.min(6, Math.round(box.current.clientWidth / 246)))) }; fit(); const o = new ResizeObserver(fit); if (box.current) o.observe(box.current); return () => o.disconnect() }, [imgs.length > 0])
  const cols = Array.from({ length: n }, () => ({ h: 0, l: [] }))
  imgs.forEach(t => { const c = cols.reduce((x, y) => y.h < x.h - .01 ? y : x); c.l.push(t); c.h += (t.meta.w ? t.meta.h / t.meta.w : 1) + .07 })
  return (
    <>
      <Head a={a} title="Images" add={add}>{sel.length > 0 ? <Picked a={a} list={sel} query={'ids=' + sel.map(t => t.id)} /> : imgs.length > 0 && <Btn dark icon="download" onClick={() => download(a.id, 'section=images')}>{`Download images, ${kb(sum(imgs))}`}</Btn>}</Head>
      {!imgs.length && <Nothing text="Drop JPG or PNG files" button="Choose files" onClick={add} drop="image" />}
      {imgs.length > 0 && <div className="gbcols" ref={box}>{cols.map((c, k) => <div key={k}>{c.l.map(t => { const on = picked.has(t.id); return (
        <div key={t.id} className={'gbpic' + (on ? ' on' : '')}>
          <button aria-pressed={on} aria-label={`Pick ${t.name}`} onClick={() => pick(t.id)}><Img t={t} style={t.meta.w ? { aspectRatio: `${t.meta.w} / ${t.meta.h}` } : undefined} /><span className="gbtick">{on && <Ic n="check" px={14} />}</span></button>
          <div className="gbbar"><span>{dims(t)}</span><span>{kb(t.size)}</span><IconBtn icon="download" label={'Download ' + t.name} onClick={() => download(a.id, 'id=' + t.id)} /></div>
        </div>) })}</div>)}</div>}
    </>
  )
}

/* ---------- components ---------- */
function Components({ a, b, ask }) {
  const list = b.things.filter(t => t.section === 'component'), [pop, setPop] = useState(null)
  return (
    <>
      <Head a={a} title="Components" add={() => ask('component')}>{list.length > 0 && <Btn dark icon="download" onClick={() => download(a.id, 'section=components')}>Download all as HTML</Btn>}</Head>
      {!list.length && <Nothing text="Paste a component’s HTML or drop HTML files" button="Paste HTML" onClick={() => ask('component')} drop="component" />}
      <div className="gbhalf">{list.map(t => (
        <section key={t.id} className={t.meta.wide ? 'wide' : ''}>
          <div className="gblb"><span>{t.name}</span><IconBtn icon="copy" label={`Copy ${t.name} code`} onClick={() => copy(t.code, t.name)} /><IconBtn icon="ellipsis" label={`More for ${t.name}`} onClick={e => setPop({ rect: e.currentTarget.getBoundingClientRect(), label: t.name, items: [
            { label: 'Edit', icon: 'pencil', act: () => ask('component', t) },
            { label: 'Full width', icon: 'move-horizontal', on: !!t.meta.wide, act: () => change(a.id, t.id, { meta: { wide: !t.meta.wide } }) },
            { label: 'Download', icon: 'download', act: () => download(a.id, 'id=' + t.id) },
            { label: 'Delete', icon: 'trash-2', danger: true, act: () => removeThings(a.id, [t.id]) }] })} /></div>
          <div className="gbs"><Frame grow code={t.code} things={b.things} high={t.meta.wide ? 40 : 200} /></div>
        </section>
      ))}</div>
      <Pop pop={pop} close={() => setPop(null)} />
    </>
  )
}

/* ---------- files: everything in one list ---------- */
const GROUPS = [['Logo', HOLDS.logo], ['Colours', null], ['Fonts', ['font']], ['Images', ['image']], ['Components', ['component']], ['Other', ['other']]]
const PLACES = [['logo', 'Logo'], ['icon', 'Icons'], ['signature', 'Signature'], ['image', 'Images'], ['other', 'Other']]
function Thumb({ t, b, big }) {
  if (t.gen) return <span className={'gbth strip' + (big ? ' big' : '')}>{b.things.filter(x => x.section === 'colour').slice(0, big ? 12 : 4).map(c => <i key={c.id} style={{ background: c.hex }}></i>)}</span>
  if (t.section === 'font') { const f = familyOf(families(b.things), t.meta.family || t.name); return <span className={'gbth' + (big ? ' big' : '')} style={{ fontFamily: f && `"${f.css}"`, fontStyle: t.meta.italic ? 'italic' : 'normal', fontWeight: t.meta.range ? 400 : t.meta.weight }}>Aa</span> }
  if (t.section === 'component') return big ? <span className="gbth big"><Frame code={t.code} things={b.things} high={292} /></span> : <span className="gbth"><Ic n="code" px={16} /></span>
  if (t.meta.w) return <span className={'gbth' + (big ? ' big' : '')} style={t.meta.light ? { background: ink(b.things) } : undefined}><Img t={t} /></span>
  return <span className={'gbth' + (big ? ' big' : '')}><Ic n="file" px={big ? 20 : 16} /></span>
}
function Files({ a, b }) {
  const cols = b.things.filter(t => t.section === 'colour'), [cur, setCur] = useState(null)
  const gen = cols.length ? ['css', 'json'].map(k => ({ id: 'c-' + k, gen: k, name: 'colours.' + k, note: k === 'css' ? 'Websites' : 'Apps and tools', meta: {}, size: 0 })) : []
  const groups = GROUPS.map(([n, s]) => [n, s ? s.flatMap(k => b.things.filter(t => t.section === k)) : gen]).filter(g => g[1].length), all = groups.flatMap(g => g[1])
  const sel = all.filter(t => picked.has(t.id)), real = sel.filter(t => !t.gen), withs = sel.filter(t => t.gen).map(t => t.gen), t = all.find(x => x.id === cur) || all[0]
  const about = x => x.gen ? `${cols.length} colours` : x.section === 'font' ? (x.meta.range ? x.meta.range.join(' to ') : x.meta.style) : dims(x), q = x => x.gen ? 'colours=' + x.gen : 'id=' + x.id
  return (
    <>
      <Head a={a} title="Files" add={() => pickFiles(a.id)}>{sel.length > 0 ? <Picked a={a} list={real} extra={withs.length} query={'ids=' + real.map(x => x.id) + (withs.length ? '&with=' + withs : '')} /> : all.length > 0 && <Btn dark icon="download" onClick={() => download(a.id)}>Download all</Btn>}</Head>
      {!t && <Nothing text="Drop a folder and every file goes to its place" button="Choose files" onClick={() => pickFiles(a.id)} />}
      {t && <div className="gbtwo slim"><div className="gbfiles">{groups.map(([n, list]) => <section key={n}><h2>{n}</h2>{list.map(x => (
        <div key={x.id} className={'gbrow' + (x === t ? ' cur' : '')}>
          <button className={'gbtick' + (picked.has(x.id) ? ' on' : '')} role="checkbox" aria-checked={picked.has(x.id)} aria-label={`Pick ${x.name}`} onClick={() => pick(x.id)}>{picked.has(x.id) && <Ic n="check" px={14} />}</button>
          <button className="gbpickrow" onClick={() => setCur(x.id)}><Thumb t={x} b={b} /><span className="nm">{x.name}</span><span className="m use">{x.note}</span><span className="m dim">{about(x)}</span><span className="m kb">{x.gen ? '' : kb(x.size)}</span></button>
          <IconBtn icon="download" label={'Download ' + x.name} onClick={() => download(a.id, q(x))} />
        </div>))}</section>)}</div>
        <aside className="gbabout" key={t.id}><Thumb t={t} b={b} big />
          {t.gen ? <h3>{t.name}</h3> : <Words one className="gbfile" value={t.name} label="File name" onSave={v => v ? change(a.id, t.id, { name: v }) : load(a.id)} />}
          <dl>
            {about(t) && <div><dt>{t.gen ? 'Holds' : t.section === 'font' ? 'Style' : 'Size'}</dt><dd>{about(t)}</dd></div>}
            {!t.gen && <div><dt>Weight</dt><dd>{kb(t.size)}</dd></div>}
            {t.meta.w && <div><dt>Background</dt><dd>{t.meta.clear ? 'See-through' : 'Filled'}</dd></div>}
            {!t.gen && <div><dt>Used on</dt><dd><Words one value={t.note} hint="Add where" label="Used on" onSave={v => change(a.id, t.id, { note: v })} /></dd></div>}
            {PLACES.some(p => p[0] === t.section) && <div><dt>Chapter</dt><dd><label className="gbsel"><select value={t.section} aria-label="Chapter" onChange={e => change(a.id, t.id, { section: e.target.value })}>{PLACES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><Ic n="chevron-down" px={14} /></label></dd></div>}
          </dl>
          <div className="gbacts"><Btn icon="download" onClick={() => download(a.id, q(t))}>Download</Btn>{!t.gen && <Delete n={1} onYes={() => removeThings(a.id, [t.id])} />}</div>
        </aside></div>}
    </>
  )
}

/* ---------- adding colours and components by pasting ---------- */
function Ask({ a, what, thing, close }) {
  const [text, setText_] = useState(thing ? thing.code : ''), [name, setName] = useState(thing ? thing.name : ''), [bad, setBad] = useState(false), first = useRef(null)
  useEffect(() => { first.current.focus() }, [])
  const col = what === 'colours'
  const save = async e => {
    e.preventDefault(); if (!text.trim()) return
    if (col) { const r = await addTokens(a.id, text); if (r && r.added) close(); else setBad(true); return }
    if (thing) await change(a.id, thing.id, { name: name.trim() || thing.name, code: text }); else await addComponent(a.id, name.trim(), text)
    close()
  }
  return (
    <Dialog title={col ? 'Add colours' : thing ? 'Edit component' : 'Add a component'} close={close}>
      <form onSubmit={save}>
        {!col && <input ref={first} value={name} onChange={e => setName(e.target.value)} placeholder="Name" aria-label="Name" autoComplete="off" maxLength={120} />}
        <textarea ref={col ? first : undefined} value={text} onChange={e => { setText_(e.target.value); setBad(false) }} placeholder={col ? 'blush #e1afa1\nink #1b1210' : 'Paste HTML'} aria-label={col ? 'Colours' : 'HTML'} spellCheck={false} rows={8} />
        {bad && <p role="alert">No new colours found. Write a name and a hex code on each line.</p>}
        <div className="gbacts">{col && <Btn onClick={() => { close(); pickFiles(a.id, 'colour', '.json,.css') }}>Choose a file</Btn>}<Btn onClick={close}>Cancel</Btn><button type="submit" className="gbb dark" disabled={!text.trim()}>{thing ? 'Save' : 'Add'}</button></div>
      </form>
    </Dialog>
  )
}

const PAGES = { logo: Logo, colours: Colours, fonts: Fonts, images: Images, components: Components, files: Files }
function Guidebook({ a }) {
  const b = book(a.id), Page = PAGES[L().S.f.chap] || Overview, [asked, setAsked] = useState(null), close = useRef(() => setAsked(null)).current
  useEffect(() => { load(a.id) }, [a.id])
  if (!b) return null
  return (
    <div className="gb"><style>{fontFaces(b.things)}</style>
      <Page a={a} b={b} ask={(what, thing) => setAsked({ what, thing })} />
      {asked && <Ask a={a} {...asked} close={close} />}
    </div>
  )
}
export default function Brand() { const a = L().inArea(); return a ? <Guidebook key={a.id} a={a} /> : null }
