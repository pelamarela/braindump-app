import { useEffect, useReducer } from 'react'
import { Ic } from '../common/bits.jsx'
import { Button, Chip, Switch } from '../ui/ui.jsx'
import { useRem } from '../rem/data.js'
import { HOURS, KINDS, LATER, SOUNDS, allLists, allow, change, flipIn, ntf, onNtf, openSettings, play, test } from './data.js'

// The Notifications page: one row for each kind of banner, its calendars or lists under it, then what counts for all of them.
// Every change is saved at once. The banners themselves are macOS's own (scripts/app/notify.swift).

const Pick = ({ label, v, list, set, off }) => (
  <span className="nsel"><select className="fld" disabled={off} value={v} aria-label={label} onChange={e => set(e.target.value)}>{list.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></span>
)
// it keeps its width when switched (she asked, 28 Dec 2026): a plus holds the tick's place
const Cal = ({ on, name, off, flip }) => <Chip on={on} disabled={off} flip={flip}>{!on && <Ic n="plus" px={16} />}{name}</Chip>
const hours = HOURS.map(h => [h, h]), untimed = [...hours, ['off', 'Off']], sounds = SOUNDS.map(s => [s, s || 'No sound'])

function Access() {
  const box = (h, p, b) => <div className="kco"><div><h2>{h}</h2><p>{p}</p></div>{b}</div>
  if (ntf.access === 'ask') return box('Let braindump send banners', 'Your Mac asks for permission once.', <Button onClick={allow}>Turn on banners</Button>)
  if (ntf.access === 'denied') return box('Banners are off for braindump', 'Turn them on under Notifications, braindump, then come back here.', <Button onClick={openSettings}>Open settings</Button>)
  if (ntf.access === 'old') return box('Quit and reopen braindump', 'Banners start working after that.')
  if (ntf.access === 'none') return box('Banners come from the Mac app', 'Open braindump from its icon to get them.')
  return null
}

export default function Notify() {
  const [, redraw] = useReducer(x => x + 1, 0)
  useRem()
  useEffect(() => onNtf(redraw), [])
  const s = ntf.set, live = k => s[k].on && !(s.hour === 'off' && (k === 'items' || k === 'gifts')), chips = {
    events: ntf.cals.map(c => <Cal key={c.id} off={!s.events.on} name={c.name} on={!s.offCals.includes(c.id)} flip={() => flipIn('offCals', c.id)} />),
    tasks: allLists().map(l => <Cal key={l.key} off={!s.tasks.on} name={l.name} on={!s.offLists.includes(l.key)} flip={() => flipIn('offLists', l.key)} />),
  }
  return (
    <div className="npage">
      <header><h1>Notifications</h1><Button kind="plain" disabled={ntf.access !== 'full'} onClick={test}>Send a test</Button></header>
      <Access />
      {KINDS.map(({ k, name, icon, shade, when }) => (
        <section key={k} className={live(k) ? '' : 'noff'} aria-label={name}>
          <div className="nrow">
            <span className="tkb1" style={{ '--cv-bg': `var(--${shade}-light)` }}><Ic n={icon} px={16} /></span><b>{name}</b>
            <Pick off={!live(k)} label={name + ', when'} v={s[k].when} list={when} set={v => change(k, { when: v })} />
            <Pick off={!live(k)} label={name + ', sound'} v={s[k].sound} list={sounds} set={v => { change(k, { sound: v }); play(v) }} />
            <Switch label={name} on={s[k].on} flip={() => change(k, { on: !s[k].on })} />
          </div>
          {chips[k] && chips[k].length > 0 && <div className="nchips">{chips[k]}</div>}
        </section>
      ))}
      <h2>For all of them</h2>
      <section><div className="nrow"><b>Things without an hour come at</b><Pick label="Things without an hour come at" v={s.hour} list={untimed} set={v => change('hour', v)} /></div></section>
      <section><div className="nrow"><b>Later button on tasks brings it back after</b><Pick label="Later button on tasks brings it back after" v={s.later} list={LATER} set={v => change('later', v)} /></div></section>
      <section className={s.quiet.on ? '' : 'noff'}><div className="nrow"><b>Quiet hours</b>
        <Pick off={!s.quiet.on} label="Quiet from" v={s.quiet.from} list={hours} set={v => change('quiet', { from: v })} /><span>to</span>
        <Pick off={!s.quiet.on} label="Quiet until" v={s.quiet.to} list={hours} set={v => change('quiet', { to: v })} />
        <Switch label="Quiet hours" on={s.quiet.on} flip={() => change('quiet', { on: !s.quiet.on })} /></div></section>
    </div>
  )
}
