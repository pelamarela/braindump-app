import { __late } from './late.js'

// Starts the app's behaviour once the page frame is on screen (it looks up parts of that frame as it loads).
export function startCore() {
  if (window.__coreStarted) return
  window.__coreStarted = true
  import('./all.js')
}

// What the screens read and call. Empty until the behaviour has loaded.
export const L = () => (__late.LS ? __late : null)
