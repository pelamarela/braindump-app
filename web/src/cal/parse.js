// Reads "Lunch with Ana tuesday 13:00" (English or Slovenian) into a title, a day and hours.
const MON = [['january', 'jan', 'januar', 'januarja'], ['february', 'feb', 'februar', 'februarja'], ['march', 'mar', 'marec', 'marca'], ['april', 'apr', 'aprila'], ['may', 'maj', 'maja'], ['june', 'jun', 'junij', 'junija'],
  ['july', 'jul', 'julij', 'julija'], ['august', 'aug', 'avg', 'avgust', 'avgusta'], ['september', 'sep', 'sept', 'septembra'], ['october', 'oct', 'okt', 'oktober', 'oktobra'], ['november', 'nov', 'novembra'], ['december', 'dec', 'decembra']]
const DAY = [['monday', 'ponedeljek'], ['tuesday', 'torek'], ['wednesday', 'sreda', 'sredo'], ['thursday', 'cetrtek'], ['friday', 'petek'], ['saturday', 'sobota', 'soboto'], ['sunday', 'nedelja', 'nedeljo']]
const SHORT = [['mon', 'pon'], ['tue', 'tor'], ['wed', 'sre'], ['thu', 'cet'], ['fri', 'pet'], ['sat', 'sob'], ['sun', 'ned']]
const alt = l => l.flat().sort((a, b) => b.length - a.length).join('|')
const idx = (l, w) => l.findIndex(x => x.includes(w))
// same length as the original, so positions still match
const flat = s => s.replace(/[^\x00-\x7f]/g, c => { const x = c.toLowerCase().normalize('NFD')[0]; return x && x.length === c.length ? x : c }).toLowerCase()

export function parse(text, today = new Date()) {
  let raw = text, low = flat(text); const out = {}
  const add = n => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n)
  const take = (re, f) => { const m = re.exec(low); if (!m || f(m) === false) return false; const e = m.index + m[0].length; raw = raw.slice(0, m.index) + ' ' + raw.slice(e); low = low.slice(0, m.index) + ' ' + low.slice(e); return true }
  const real = (y, m, d) => { const x = new Date(y, m, d); return x.getMonth() === m && x.getDate() === d ? x : null }
  // a day without a year is the next one that comes
  const date = (d, m, y) => { let x = real(y || today.getFullYear(), m, d); if (!x) return false; if (!y && x < add(-1)) x = real(today.getFullYear() + 1, m, d); if (!x) return false; out.day = x }
  const week = (w, next) => { const now = (today.getDay() + 6) % 7; out.day = next ? add(7 - now + w) : add((w - now + 7) % 7) }

  if (take(/(?:^|\s)(?:all day|cel dan|ves dan)(?=\s|$)/, () => {})) out.allDay = true
  void (take(/(?:^|\s)(?:on |dne )?(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}))?(?=\s|,|$)/, m => date(+m[1], +m[2] - 1, +m[3] || 0))
    || take(/(?:^|\s)(?:on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?=\s|,|$)/, m => date(+m[1], +m[2] - 1, +m[3] || 0))
    || take(new RegExp(`(?:^|\\s)(?:on |dne )?(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s?(${alt(MON)})(?:\\s(\\d{4}))?(?=\\s|,|$)`), m => date(+m[1], idx(MON, m[2]), +m[3] || 0))
    || take(new RegExp(`(?:^|\\s)(?:on )?(${alt(MON)})\\s(\\d{1,2})(?:st|nd|rd|th)?(?=\\s|,|$)`), m => date(+m[2], idx(MON, m[1]), 0))
    || take(/(?:^|\s)(day after tomorrow|pojutrisnjem|tomorrow|jutri|today|tonight|danes)(?=\s|,|$)/, m => { out.day = add(/^(day|poj)/.test(m[1]) ? 2 : /^(tom|jut)/.test(m[1]) ? 1 : 0) })
    || take(new RegExp(`(?:^|\\s)(?:on |v |ta )?(next |naslednj[aioe]+ )?(${alt(DAY)})(?=\\s|,|$)`), m => week(idx(DAY, m[2]), m[1]))
    || take(new RegExp(`(?:^|\\s)(?:on )?(next )?(${alt(SHORT)})(?=\\s+(?:at |ob )?\\d|\\s*$)`), m => week(idx(SHORT, m[2]), m[1])))

  const clock = (h, m, ap) => { h = +h; m = +(m || 0); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; return h < 24 && m < 60 ? h * 60 + m : null }
  const one = (h, m, ap) => { const a = clock(h, m, ap); if (a == null) return false; out.from = a }
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?\\s?(am|pm|h)?'
  void (take(new RegExp(`(?:^|\\s)(at |ob |od |from )?${T}\\s?(?:-|–|to |do )\\s?${T}(?=\\s|,|$)`), m => {
    if (!m[1] && !m[3] && !m[4] && !m[6] && !m[7]) return false // "2-3 people" is not a time
    const pm = m[4] || (m[7] === 'pm' && +m[2] <= +m[5] ? 'pm' : ''), a = clock(m[2], m[3], pm), z = clock(m[5], m[6], m[7]); if (a == null || z == null) return false
    out.from = a; out.to = z
  })
    || take(/(?:^|\s)(?:at |ob )?(\d{1,2})[:.](\d{2})\s?(am|pm|h)?(?=\s|,|$)/, m => one(m[1], m[2], m[3]))
    || take(/(?:^|\s)(?:at |ob )?(\d{1,2})\s?(am|pm|h)(?=\s|,|$)/, m => one(m[1], 0, m[2]))
    || take(/(?:^|\s)(?:at|ob) (\d{1,2})(?=\s|,|$)/, m => one(m[1])))

  out.title = raw.replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s(?:on|at|v|ob|na|od|from)$/i, '')
  return out
}
