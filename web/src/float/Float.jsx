import { useEffect, useRef } from 'react'
import { L } from '../core/start.js'

// The floating bar: Search (small until used), Add, and Save while an item is open.
const X_ = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>

export default function Float({ onAdd }) {
  const bar = useRef(null), q = useRef(null), timer = useRef(null), seq = useRef(0)
  const open = () => { bar.current.classList.add('open'); q.current.focus() }

  const close = () => { if (!q.current.value.trim()) bar.current.classList.remove('open') }

  const changed = () => {
    const X = L(), S = X.S, v = q.current.value
    S.f.q = v; S.ask = null; S.searchIds = null; S.notice = null
    if (S.view === 'canvas') { X.leaveBoard(); S.view = 'grid' }
    clearTimeout(timer.current)
    const n = ++seq.current
    X.render()
    if (!v.trim()) return
    timer.current = setTimeout(async () => {
      const r = await X.api('GET', '/api/search?smart=0&q=' + encodeURIComponent(v))
      if (n !== seq.current || !r.ids) return
      S.searchIds = r.ids; X.refreshLists()
    }, 150)
  }

  const enter = async e => {
    if (e.key !== 'Enter') return
    const X = L(), S = X.S, v = q.current.value.trim(); if (!v) return
    clearTimeout(timer.current); const n = ++seq.current
    const wantAsk = /\?\s*$/.test(v) || e.metaKey || e.ctrlKey
    S.notice = null; S.ask = null
    if (!S.has_key) { S.notice = X.NO_KEY; X.refreshLists(); return }
    if (wantAsk) {
      const r = await X.api('POST', '/api/ask', { q: v })
      if (n !== seq.current) return
      if (r && r.answer != null && r.ok !== false) S.ask = { answer: r.answer, ids: r.ids || [] }
      else if (r && r.reason === 'no-key') S.notice = X.NO_KEY
    } else {
      const r = await X.api('GET', '/api/search?smart=1&q=' + encodeURIComponent(v))
      if (n !== seq.current) return
      if (r && r.ids) S.searchIds = r.ids; else if (r && r.reason === 'no-key') S.notice = X.NO_KEY
    }
    X.refreshLists()
  }

  useEffect(() => {
    window.__search = { changed, close } // going back to a page with a search re-runs it
    const key = e => {
      const a = document.activeElement
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(a.tagName) && !a.isContentEditable) { e.preventDefault(); open() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  return (
    <div className="float" id="float" ref={bar}>
      <div className="fsrch" id="fsrch">
        <button className="fsb" id="fsb" type="button" aria-label="Search" onClick={open}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg><span>Search</span></button>
        <input id="q" ref={q} placeholder="Search or ask Claude" aria-label="Search or ask Claude" autoComplete="off" onInput={changed} onKeyDown={enter} onBlur={() => setTimeout(close, 120)} />
        <button className="fx" id="qclear" type="button" aria-label="Clear search" onClick={() => { q.current.value = ''; changed(); bar.current.classList.remove('open') }}><X_ /></button>
      </div>
      <button className="fbtn" id="fadd" type="button" aria-label="Add" onClick={onAdd}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg><span>Add</span></button>
      <button className="fbtn" id="fsave" type="button" aria-label="Save" onClick={() => L().closePanel()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg><span>Save</span></button>
    </div>
  )
}
