import { useState } from 'react'
import { Ic } from '../common/bits.jsx'
import { Float } from '../cal/Event.jsx'
import { STATUS } from './data.js'
import { IconButton } from '../ui/ui.jsx'

// A work task in the schedule: a briefcase where an event has its icon, a dot for the status at the end, never a tick. There is nothing to
// click, drag or change, so it carries no data-id: the shared clicks, dragging and right-click menu don't know it.
const Dot = ({ s }) => <i className={'wdot ' + s} role="img" aria-label={STATUS[s]} title={STATUS[s]}></i>
const from = t => [t.project, t.topic].filter(Boolean).join(', ')
// always in this order: icon, project, name, and the dot at the end; no number (she asked, 29 Dec 2026)
const Name = ({ t }) => <><span className="wnm">{t.project && <span className="wpro">{t.project}</span>}<span className={t.status === 'done' ? 'wdn' : undefined}>{t.title}</span></span><Dot s={t.status} /></>
const Subs = ({ t }) => t.subtasks.length > 0 && <ul>{t.subtasks.map((s, n) => <li key={s.id || n}><span className={'wnm' + (s.status === 'done' ? ' wdn' : '')}>{s.title}</span><Dot s={s.status} /></li>)}</ul>

// everything at once: the week on Home, the List and one whole day
export const WorkRow = ({ t }) => (
  <div className="wtask" role="group" aria-label={'Work task: ' + t.title}>
    <span className="wcase" title={['Work task', from(t)].filter(Boolean).join(', ')}><Ic n="briefcase" px={16} /></span>
    <div className="wbody"><div className="wline"><Name t={t} /></div><Subs t={t} /></div>
  </div>
)

// a narrow place (Month, Week): one line, and a click shows the rest
export function WorkChip({ t, className }) {
  const [at, setAt] = useState(null), close = () => setAt(null)
  return (
    <>
      <button className={className + ' wchip'} title={`Work task: ${t.title}`} onClick={e => { e.stopPropagation(); setAt(e.currentTarget.getBoundingClientRect()) }}><Ic n="briefcase" px={14} /><Name t={t} /></button>
      {at && <Float rect={at} label="Work task" close={close}>
        <div onClick={e => e.stopPropagation()}>
          <div className="kpt"><h2>{t.title}</h2><IconButton icon="x" label="Close" onClick={close} /></div>
          <div className="kpr"><Ic n="briefcase" px={16} /><div>Work task</div></div>
          <div className="kpr"><span className="wcase"><Dot s={t.status} /></span><div>{STATUS[t.status]}</div></div>
          {from(t) && <div className="kpr"><Ic n="folder" px={16} /><div>{from(t)}</div></div>}
          {t.subtasks.length > 0 && <div className="kpr wsubs"><Ic n="list-checks" px={16} /><Subs t={t} /></div>}
        </div>
      </Float>}
    </>
  )
}
