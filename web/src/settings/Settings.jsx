import { useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import { L } from '../core/start.js'
import { AreaMark } from '../common/bits.jsx'
import Notify from '../notify/Notify.jsx'
import { ntf, onNtf, test } from '../notify/data.js'
import { Button, IconButton, Input, Seg, Switch } from '../ui/ui.jsx'
import { useLogin } from './login.js'

// Settings: one page with a tab for each kind of setting (she asked, 30 Dec 2026; before that Notifications and Manage were two pages).
// The tabs and the tab's own buttons sit in the bar on top, like Home's switch (drawn by home/Views.jsx).
// Clicks and dragging in Areas, Horizons and Tags are in content/pageHandlers.js (inside .mpage and .setbar).
const TABS = [['general', 'General'], ['notifications', 'Notifications'], ['areas', 'Areas'], ['horizons', 'Horizons'], ['tags', 'Tags']]

function TestBanner() {
  const [, redraw] = useReducer(x => x + 1, 0)
  useEffect(() => onNtf(redraw), [])
  return <Button kind="plain" disabled={ntf.access !== 'full'} onClick={test}>Send a test</Button>
}
export function SettingsBar() {
  const X = L(), at = X.S.setTab
  return (
    <>
      <Seg className="ksg hviews" label="Settings" at={at} set={k => X.goSettings(k)} list={TABS} />
      <div className="setbar">
        {at === 'notifications' && <TestBanner />}
        {at === 'areas' && <><Button kind="text" data-sortareas="">Sort A–Z</Button><Button kind="plain" icon="plus" data-addarea="">Add area</Button></>}
        {at === 'horizons' && <Button kind="plain" icon="plus" data-addhor="">Add horizon</Button>}
        {at === 'tags' && <Button kind="plain" icon="plus" data-addtag="">Add tag</Button>}
      </div>
    </>
  )
}

/* ---------- General ---------- */
const LOGIN_NOTE = { none: 'Open braindump from its icon to change this.', old: 'Quit and reopen braindump to change this.', blocked: 'Your Mac blocks this. Allow braindump in Login Items.' }
function AtLogin() {
  const { state, error, flip, openSettings } = useLogin(), note = error || LOGIN_NOTE[state]
  return (
    <section>
      <div className="nrow"><b>Open braindump at login</b>
        {state === 'blocked' && <Button kind="plain" onClick={openSettings}>Open settings</Button>}
        <Switch className="s-row" label="Open braindump at login" on={state === 'on'} disabled={state === 'none' || state === 'old'} flip={flip} /></div>
      {note && <p className="res" role="status">{note}</p>}
    </section>
  )
}
const General = () => (
  <>
    <AtLogin />
    <section><div className="nrow"><b>Apple Notes</b><Button kind="plain" data-imp="notes" aria-label="Import Apple Notes">Import</Button></div></section>
    <section>
      <div className="nrow"><b>Safari bookmarks</b><Button kind="plain" data-impfile="" aria-label="Import Safari bookmarks">Import</Button></div>
      <p className="res">In Safari: File, Export, Bookmarks. Then pick the file here.</p>
    </section>
    <input type="file" id="impfile" accept=".html,.htm,.plist" hidden />
    <p className="res" id="impres" role="status" aria-live="polite"></p>
  </>
)

/* ---------- Areas, Horizons, Tags ---------- */
// a name you can type in: it follows the data, but never while you are in the field
function Name({ v, ...rest }) {
  const el = useRef(null)
  useLayoutEffect(() => { if (el.current !== document.activeElement) el.current.value = v }, [v])
  return <Input size="sm" bare ref={el} defaultValue={v} {...rest} />
}
const Pin = ({ k, of }) => <IconButton icon="pin" className="pinb" data-pin={k + ':' + of.id} title="Pin to top of sidebar" label={'Pin ' + of.name} aria-pressed={!!of.pinned} />

const Areas = () => L().areaRows(true).map(({ a, d }) => (
  <div key={a.id} className={'ed ' + (d ? 'sub' : '')} data-row={a.id} style={d > 1 ? { paddingLeft: 22 * d } : undefined}>
    <span className="grip" data-grip={a.id} title="Drag to move">⋮⋮</span>
    <button className="cmark" data-mfold={a.id} title="Folder" aria-label={'Folder for ' + a.name}><AreaMark id={a.id} px={24} /></button>
    <Name v={a.name} data-an={a.id} aria-label="Area name" />
    <Pin k="area" of={a} />
    {!a.kind && <IconButton icon="plus" data-sub={a.id} title="Add sub-area" label={'Add sub-area to ' + a.name} />}
    <IconButton icon="x" data-rma={a.id} label={'Remove area ' + a.name} />
  </div>
))
const Horizons = () => L().S.horizons.map(x => (
  <div key={x.id} className="ed" data-hrow={x.id}>
    <span className="grip" data-hgrip={x.id} title="Drag to move">⋮⋮</span>
    <Name v={x.name} data-hn={x.id} aria-label="Horizon name" />
    <Pin k="hor" of={x} />
    <IconButton icon="x" data-rmh={x.id} label={'Remove horizon ' + x.name} />
  </div>
))
const Tags = () => L().S.tags.map(t => (
  <div key={t.id} className="ed" data-trow={t.id}>
    <span className="grip" data-tgrip={t.id} title="Drag to move">⋮⋮</span>
    <span className={'tdot pill ' + L().tagClass(t.name)}></span>
    <Name v={t.name} data-tn={t.id} aria-label="Tag name" />
    <Pin k="tag" of={t} />
    <IconButton icon="x" data-rmt={t.id} label={'Remove tag ' + t.name} />
  </div>
))

const PAGE = { general: General, notifications: Notify, areas: Areas, horizons: Horizons, tags: Tags }
export default function Settings() {
  const at = L().S.setTab, Page = PAGE[at]
  return <div className={'npage' + (at === 'notifications' ? '' : ' mpage')}><h1 className="sr">Settings, {TABS.find(t => t[0] === at)[1]}</h1><Page /></div>
}
