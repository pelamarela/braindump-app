// The design system tokens for JS: colours used in inline styles, SVG, canvas drawing and palettes.
// Values come straight from tokens.json, so a "sync tokens" changes them here too.
import json from './tokens.json'

const all = {}
for (const f of ['color', 'spacing', 'radius', 'shadow', 'size', 'zIndex', 'stroke']) for (const k of json[f].tokens) all[k.name] = k.value
const resolve = (v, n = 0) => (typeof v === 'string' && /^\{[a-z0-9-]+\}$/.test(v) && n < 10 ? resolve(all[v.slice(1, -1)], n + 1) : v)

// tok('ink') -> '#1d1d1b'
export const tok = (name) => {
  if (!(name in all)) throw new Error(`Unknown design token: ${name}`)
  return resolve(all[name])
}
export const FAMILIES = ['pink', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'grey']
// fam('pink', 'light') -> the pink light shade
export const fam = (name, shade) => tok(`${name}-${shade}`)
export const font = (family) => json.type.families[family]
