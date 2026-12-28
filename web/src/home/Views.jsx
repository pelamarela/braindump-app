import { useEffect, useReducer } from 'react'
import { flushSync } from 'react-dom'
import { L } from '../core/start.js'
import { PregledBar } from '../pregled/Pregled.jsx'

// Home's switch: Focused (Inbox and week), All (every item, with the filters) and When bored.
// It lives in the bar above the page, so it never scrolls away.
export default function Views() {
  const [, redraw] = useReducer(x => x + 1, 0)
  useEffect(() => { window.__renderViews = () => flushSync(redraw); return () => { delete window.__renderViews } }, [])
  const X = L(), at = X && X.S && X.homeView && X.homeView()
  if (X && X.S && X.isPregled && X.isPregled()) return <PregledBar /> // Pregled has the same switch in the same place
  if (!at) return null
  const views = [['focused', 'Focused', X.goHome], ['all', 'All', X.goAll], X.boredH() && ['bored', 'When bored', X.goBored]].filter(Boolean)
  return (
    <div className="ksg vsw hviews" role="group" aria-label="View">
      {views.map(([k, name, go]) => <button key={k} className={k === at ? 'on' : ''} aria-pressed={k === at} onClick={() => k !== at && go()}>{name}</button>)}
    </div>
  )
}
