import { Ic } from '../common/bits.jsx'

// The component library (approved on the canvas page "Components", 28 Dec 2026). Every button, field and switch in the
// app is one of these; their looks are in styles/components.css. Markup written as text (core/, board/, shop/behaviour.js)
// uses the same classes. A dropdown is a plain <select className="fld">: ui/SelectHost.jsx opens braindump's own list.
const cx = (...a) => a.filter(Boolean).join(' ')

// One height for everything that stands on its own: 40. 'sm' (32) only inside a floating bar, another control or a list row.
// kind: none = main (black), 'plain', 'del', 'sure' (the second click before deleting), 'text'. size: 'sm' 32, none 40, 'lg' 48
// n: a number after the text, the icon always stays and keeps its place. hold: the longest text the button can show, whenever its text changes:
// the button is always that wide, with what it shows now in the middle. So a button never changes its size.
const Held = ({ hold, inside }) => hold ? <span className="hold"><span>{inside[0]}</span><span aria-hidden="true">{inside[1]}</span></span> : inside[0]
export const Button = ({ kind, size, icon, menu, n, hold, className, children, type = 'button', ...p }) => {
  const all = text => <>{icon && <Ic n={icon} px={16} />}{text}<Count n={n} />{menu && <Ic n="chevron-down" px={16} />}</>
  return <button type={type} className={cx('btn', kind && 'b-' + kind, size && 'b-' + size, menu && 'has-menu', className)} {...p}><Held hold={hold} inside={[all(children), all(hold)]} /></button>
}
// a delete that asks for a second click; sure: that click is next, ask: its question
export const DeleteButton = ({ sure, ask, ...p }) => <Button kind={sure ? 'sure' : 'del'} hold={ask} {...p}>{sure ? ask : 'Delete'}</Button>
// only an icon: 32, black, a soft grey circle on hover. label is for screen readers, title is the tip. With href it is a link.
// over: on a picture, with its own white circle
export const IconButton = ({ icon, label, over, className, children, href, ...p }) => {
  const all = { className: cx('ib', over && 'ib-over', className), 'aria-label': label, ...p }, inside = icon ? <Ic n={icon} px={16} /> : children
  return href ? <a href={href} {...all}>{inside}</a> : <button type="button" {...all}>{inside}</button>
}
// an underlined word inside text
export const TextLink = ({ hold, children, ...p }) => <button type="button" className="tlink" {...p}><Held hold={hold} inside={[children, hold]} /></button>
// how many, white on black: at the end of a button or next to a title. label: the same in words, as its tip
export const Count = ({ n, label }) => n > 0 ? <b className="cnt" role={label ? 'img' : undefined} aria-label={label} title={label}>{n}</b> : null
// the circle of a task: 16 in a list, 20 alone and on a tile (the place decides)
export const Tick = ({ done, label, ...p }) => <button type="button" className={cx('tcheck', done && 'done')} aria-label={label} aria-pressed={!!done} {...p} />

// size: 'sm' 32, none 40. bare: a name you change in its own row, its edge shows on hover and while typing
export const Input = ({ size, bare, className, ...p }) => <input className={cx('fld', size && 'f-' + size, bare && 'f-bare', className)} autoComplete="off" {...p} />
export const TextArea = ({ className, ...p }) => <textarea className={cx('fld', className)} {...p} />
export const Select = ({ size, className, ...p }) => <select className={cx('fld', size && 'f-' + size, className)} {...p} />
// a field with something in it besides the text: an icon, a word. tags: holds tags and grows with them
export const FieldBox = ({ icon, size, tags, className, children, ...p }) => {
  const El = tags ? 'div' : 'label'
  return <El className={cx('fbox', size && 'f-' + size, tags && 'f-tags', className)} {...p}>{icon && <Ic n={icon} px={16} />}{children}</El>
}
export const Labelled = ({ label, children }) => <label className="flab2"><span>{label}</span>{children}</label>
export const Switch = ({ on, label, flip, className, ...p }) => <button type="button" className={cx('sw2', className)} role="switch" aria-checked={!!on} aria-label={label} onClick={flip} {...p} />
// on left out: a chip that only opens or changes something, so it is never "chosen". menu: it opens a list, with the arrow at the end
// and a tick in its place when chosen. A chip is as wide with the tick as without it, so its neighbours never move
export const Chip = ({ on, flip, menu, children, ...p }) => <button type="button" className={cx('chip', menu && 'has-menu')} aria-pressed={on == null ? undefined : !!on} onClick={flip} {...p}>{on && !menu && <Ic n="check" px={16} />}{menu ? <><span className="cut">{children}</span><Ic n={on ? 'check' : 'chevron-down'} px={16} /></> : children}</button>
// one of a few views. list: [key, name, icon, count]; with an icon only the icon shows. set(key) on a click;
// attr puts the key on the button (data-v="list") for the shared click handlers; loose: clicking the chosen one calls set too
export const Seg = ({ list, at, set, label, attr, loose, className, ...p }) => (
  <div className={cx('vsw', className)} role="group" aria-label={label} {...p}>
    {list.map(([k, name, icon, n]) => <button type="button" key={k} className={k === at ? 'on' : ''} aria-pressed={k === at} aria-label={icon ? name : undefined} title={icon ? name : undefined} {...(attr && { [attr]: k })} onClick={set && (() => (loose || k !== at) && set(k))}>{icon ? <Ic n={icon} px={16} /> : name}{n != null && <em>{n}</em>}</button>)}
  </div>
)
