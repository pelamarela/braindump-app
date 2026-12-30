import { useEffect, useState } from 'react'
import { ask, native } from '../cal/data.js'

// "Open braindump at login" in Settings, General. macOS keeps the setting (scripts/app/login.swift), nothing is saved here.
// state: on, off, blocked (switched off in System Settings), none (in a browser), old (an app from before this setting)
export function useLogin() {
  const [state, setState] = useState(native() ? 'off' : 'none'), [error, setError] = useState('')
  const check = () => native() && ask({ op: 'loginStatus' }).then(r => setState(r.state), () => setState('old'))
  useEffect(() => { check(); addEventListener('focus', check); return () => removeEventListener('focus', check) }, [])
  const flip = () => { setError(''); ask({ op: 'loginSet', on: state !== 'on' }).then(r => setState(r.state), e => setError(e.message)) }
  return { state, error, flip, openSettings: () => ask({ op: 'loginSettings' }).catch(() => {}) }
}
