// The pen drawings: stickers in Edit month, and the small ones an emoji in an event's name turns into.
export const DRAW = {
  heart: ['0 0 60 52', ['M30 49C10 34 2 22 7 11c5-9 18-7 23 4C34 4 48 2 53 11c5 12-4 23-24 38']],
  star: ['0 0 56 54', ['M28 4l7 16 17 2-13 12 4 17-15-9-15 9 4-17L4 22l17-2z']],
  note: ['0 0 60 66', ['M16 52c-2 8-13 9-14 3s9-9 14-5M17 50L19 14 51 6l-1 36M50 46c-2 7-13 8-14 2s9-8 14-4M19 23l31-8']],
  wave: ['0 0 90 30', ['M2 9c8-10 14-8 20-1s14 7 20-1 14-7 20 1 14 6 26-2', 'M6 24c8-10 14-8 20-1s14 7 20-1 14-7 20 1 10 4 18 0']],
  bee: ['0 0 70 50', ['M14 30c0-9 9-14 20-14s21 5 21 14-9 13-21 13S13 39 14 30', 'M27 17c-2 8-2 17 0 25M38 16c-2 9-2 18 0 27', 'M30 16C22 8 24 1 30 2s7 7 5 14M37 16c0-9 6-14 11-12s2 9-5 13', 'M14 26C9 22 7 19 8 15M55 30l6 1']],
  cake: ['0 0 60 56', ['M6 30c0-5 48-6 48 0v21c-15 3-33 3-48 1z', 'M6 38c6 6 9-1 15 3s9-3 15 1 10-3 18-1', 'M30 26V13M30 9c-3-3 0-6 1-8 2 3 2 6-1 8']],
  bag: ['0 0 50 60', ['M6 20l3 36c10 2 22 2 32 0l3-37C32 17 18 17 6 20', 'M16 26C14 10 18 3 25 3s10 7 9 22']],
  box: ['0 0 60 54', ['M5 15L29 4l26 10v28L31 52 5 41z', 'M5 15l26 10 24-11M31 25v27M17 9l26 11']],
  tree: ['0 0 44 56', ['M22 3L10 18h7L6 32h10L3 46h38L28 32h10L27 18h7z', 'M22 46v8']],
  clock: ['0 0 44 50', ['M22 10C8 10 3 20 4 30c1 11 9 17 19 16 11-1 18-8 17-18-1-11-8-18-18-18', 'M22 19v10l7 4M17 3h10M22 3v7']],
}
// not in Edit month: marks an out of office day
const PALM = ['0 0 50 56', ['M20 54C26 42 27 30 25 18M12 54c8-2 16-2 24 0', 'M25 18C19 8 9 8 3 16c6-2 10-1 13 1M25 18C15 15 8 21 8 31c4-5 8-7 12-8', 'M25 18C30 7 40 7 47 14c-6-1-10 0-13 2M25 18c10-3 17 3 18 12-4-5-8-6-13-7']]
export const Pen = ({ n, className = 'pen' }) => <svg className={className} viewBox={(DRAW[n] || PALM)[0]} aria-hidden="true">{(DRAW[n] || PALM)[1].map(d => <path key={d} d={d} />)}</svg>
export const Box = ({ done }) => <svg className="pbox" viewBox="0 0 28 28" aria-hidden="true"><path d="M4 5C11 3 18 3 25 4c1 7 0 14 0 21-7 1-14 1-21 0C3 18 3 11 5 3" />{done && <path d="M8 14l5 6L25 2" />}</svg>

const EMOJI = [[/🐝/u, 'bee'], [/🎄|🎅|🌲/u, 'tree'], [/🎂|🍰|🥳|🎉/u, 'cake'], [/❤|♥|💕|💖|💗|💘|💓|💞|🩷|🥰|😍/u, 'heart'], [/⭐|🌟|✨/u, 'star'], [/🎵|🎶|🎤|🎧/u, 'note'], [/📦/u, 'box'], [/🛍|🛒/u, 'bag'], [/⏰|⏱|⏲|🕐/u, 'clock'], [/🌊|🏊/u, 'wave']]
// "trojčice 🎄" -> the words without it, and the tree to draw
export function penTitle(t) {
  const m = EMOJI.find(([r]) => r.test(t)); if (!m) return { t }
  const rest = t.replace(new RegExp(m[0].source, 'gu'), '').replace(/[\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim()
  return rest ? { t: rest, draw: m[1] } : { t }
}
