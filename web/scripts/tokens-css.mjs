// Turns src/design/tokens.json (a copy of the braindump design system's tokens) into CSS variables.
// Runs from vite.config.js on every build and whenever tokens.json changes during `npm run dev`.
// Do not edit src/styles/tokens.css by hand: change tokens.json (or "sync tokens" from the design system) instead.
import fs from 'node:fs'
import path from 'node:path'

const FAMILIES = ['color', 'spacing', 'radius', 'shadow', 'size', 'zIndex', 'stroke']
const val = (v) => (typeof v === 'string' && /^\{[a-z0-9-]+\}$/.test(v) ? `var(--${v.slice(1, -1)})` : v)

export function tokensToCss(t) {
  const out = ['/* Generated from src/design/tokens.json by scripts/tokens-css.mjs. Do not edit by hand. */', ':root{']
  for (const f of FAMILIES) {
    if (!t[f]) continue
    out.push(`  /* ${f} */`)
    for (const k of t[f].tokens) out.push(`  --${k.name}:${val(k.value)};`)
  }
  out.push('  /* fonts */')
  for (const [k, v] of Object.entries(t.type.families)) out.push(`  --font-${k}:${v};`)
  out.push('  /* text styles: --fs size, --lh line height, --fw weight, --ls letter spacing, --text the whole font shorthand */')
  for (const g of t.type.groups) for (const s of g.styles) {
    const fam = `var(--font-${g.family})`
    out.push(`  --fs-${s.name}:${s.fontSize}; --lh-${s.name}:${s.lineHeight}; --fw-${s.name}:${s.fontWeight};${s.letterSpacing ? ` --ls-${s.name}:${s.letterSpacing};` : ''} --text-${s.name}:${s.fontWeight} ${s.fontSize}/${s.lineHeight} ${fam};`)
  }
  out.push('}', '')
  return out.join('\n')
}

export function writeTokensCss(root) {
  const src = path.join(root, 'src/design/tokens.json')
  const dst = path.join(root, 'src/styles/tokens.css')
  const css = tokensToCss(JSON.parse(fs.readFileSync(src, 'utf8')))
  if (!fs.existsSync(dst) || fs.readFileSync(dst, 'utf8') !== css) fs.writeFileSync(dst, css)
}
