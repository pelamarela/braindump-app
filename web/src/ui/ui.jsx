import { Ic } from '../common/bits.jsx'

// The component library (approved on the canvas page "Components", 28 Dec 2026). Every button, field and switch in the
// app is one of these; their looks are in styles/components.css. Markup written as text (core/, board/, shop/behaviour.js)
// uses the same classes. A dropdown is a plain <select className="fld">: ui/SelectHost.jsx opens braindump's own list.
const cx = (...a) => a.filter(Boolean).join(' ')

// kind: none = main (black), 'plain', 'del', 'sure' (the second click before deleting), 'text'. size: 'sm' 32, none 40, 'lg' 48
export const Button = ({ kind, size, icon, menu, className, children, type = 'button', ...p }) => (
  <button type={type} className={cx('btn', kind && 'b-' + kind, size && 'b-' + size, className)} {...p}>
    {icon && <Ic n={icon} px={16} />}{children}{menu && <Ic n="chevron-down" px={16} />}
  </button>
)
export const Input = ({ className, ...p }) => <input className={cx('fld', className)} autoComplete="off" {...p} />
// a field with something in it besides the text: an icon, a word, tags
export const FieldBox = ({ icon, size, className, children, ...p }) => <label className={cx('fbox', size && 'f-' + size, className)} {...p}>{icon && <Ic n={icon} px={16} />}{children}</label>
export const Labelled = ({ label, children }) => <label className="flab2"><span>{label}</span>{children}</label>
export const Switch = ({ on, label, flip, className, ...p }) => <button type="button" className={cx('sw2', className)} role="switch" aria-checked={!!on} aria-label={label} onClick={flip} {...p} />
export const Chip = ({ on, flip, children, ...p }) => <button type="button" className="chip" aria-pressed={!!on} onClick={flip} {...p}>{on && <Ic n="check" px={16} />}{children}</button>
// one of a few views. list: [key, name, icon?]; with an icon only the icon shows
export const Seg = ({ list, at, set, label, className, ...p }) => (
  <div className={cx('vsw', className)} role="group" aria-label={label} {...p}>
    {list.map(([k, name, icon]) => <button type="button" key={k} className={k === at ? 'on' : ''} aria-pressed={k === at} aria-label={icon ? name : undefined} title={icon ? name : undefined} onClick={() => k !== at && set(k)}>{icon ? <Ic n={icon} px={16} /> : name}</button>)}
  </div>
)
