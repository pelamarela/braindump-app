import { useEffect, useLayoutEffect, useRef } from 'react'
import { startCore } from './core/start.js'
import Side from './side/Side.jsx'
import Float from './float/Float.jsx'
import Add from './add/Add.jsx'
import Views from './home/Views.jsx'
import ItemMenu from './common/ItemMenu.jsx'
import RemHost from './rem/RemHost.jsx'
import { startNtf } from './notify/data.js'
import Car from './car/Car.jsx'
import { attachHandlers } from './content/handlers.js'
import { attachPageHandlers } from './content/pageHandlers.js'

const ic = (name, size) => ({ '--i': `url(/icons/${name}.svg)`, width: size, height: size })
// The page frame. Parts not moved to React yet are filled in by the old scripts, which start once this is on screen.
export default function App() {
  const add = useRef(null)
  useLayoutEffect(() => { attachHandlers(); attachPageHandlers() }, [])
  useEffect(() => { startCore(); startNtf() }, [])

  return (
    <>
      <a className="skip" href="#content">Skip to items</a>
      <div className="app">
        <aside className="side" id="side" aria-label="Library navigation"><Side /></aside>
        <main className="main" aria-label="Items">
          <h1 className="sr" id="pageh">Library</h1>
          <div className="top">
            <button className="menu" id="menu" aria-label="Menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
            <Views />
            <h2 className="ttl" id="ttl"></h2>
            <div className="chiprow" id="chips"></div>
            <div id="topend"></div>
          </div>
          <div className="content" id="content" tabIndex={-1}></div>
          <Float onAdd={() => window.__calAdd ? window.__calAdd() : add.current()} />
        </main>
        <aside className="panel" id="panel"></aside>
        <nav className="tabbar" id="tabbar" aria-label="Sections">
          <button data-tab="home"><span className="ic" style={ic('house', 22)}></span>Home</button>
          <button data-tab="lib"><span className="ic" style={ic('library', 22)}></span>Library</button>
          <button data-tab="tasks"><span className="ic" style={ic('list-checks', 22)}></span>Tasks<b id="tabn"></b></button>
        </nav>
      </div>

      <Add api={add} />
      <Car />
      <ItemMenu />
      <RemHost />
      <div className="scrim" id="areaScrim"><div className="modal aset" id="areaSet" role="dialog" aria-modal="true" aria-label="Area settings"></div></div>
      <div className="scrim" id="mgrScrim"><div className="modal mgr" id="mgr" role="dialog" aria-modal="true" aria-label="Manage"></div></div>
      <input type="file" id="boardFile" accept="image/*" hidden />
    </>
  )
}
