import { L } from '../core/start.js'

// Small pieces used on several screens.

// a line icon from /icons, drawn in the text colour
// Narrow icons have more empty space on their sides than the others. --in is that extra; a button, chip or field that starts
// with one takes it off (components.css), so the space you see is the same with every icon.
const NARROW = { plus: '2px', check: '1px', user: '2px', x: '2px', pin: '2px' }
export const Ic = ({ n, px = 15 }) => <span className="ic" style={{ '--i': `url(/icons/${n}.svg)`, '--in': NARROW[n], width: px, height: px }}></span>

// An Area's mark: its folder if the Area exists, otherwise a dot in its colour (old areaMark)
export function AreaMark({ id, px = 14 }) {
  const X = L(), a = X.areaById(id)
  if (a) return <span className="amark" style={{ width: px }} dangerouslySetInnerHTML={{ __html: X.folderSVG(a) }}></span>
  const z = Math.round(px / 2)
  return <span className="dot" style={{ display: 'inline-block', width: z, height: z, borderRadius: '50%', background: X.areaColor(id) }}></span>
}
