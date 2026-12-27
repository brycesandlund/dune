import type { Appearance, Sex } from '../online/protocol.ts'

const starts =
  'Ad Ah Am As At Besh Bir Dar Daw Dih El Fa Far Had Hal Har Idr Ik Il Ir Jab Jah Jas Kah Kal Kas Khe Kir Lah Lam Mar Mas Mir Nef Nis Nur Om Or Qal Qas Rah Ram Rash Rih Sah Sal Shar Sih Sul Tal Taz Ur Ush Wah Yar Zal Zar Zay Zir'.split(
    ' ',
  )
const endings = {
  man: 'ad ahd ain al am an ar ash az eed eh el em en er es ibn id if il im in ir is iy om ud ul un ur'.split(
    ' ',
  ),
  woman:
    'a ah aya azi ea eila eir ela ema enna ia iha ila ima ina ira issa iya la li na rah ri sah sha ta una ya zah'.split(
      ' ',
    ),
}
export function givenName(sex: keyof typeof endings, index: number) {
  const ends = endings[sex]
  const n = index % (starts.length * ends.length)
  return starts[Math.floor(n / ends.length)] + ends[n % ends.length]
}

// Canonical display text only. Session and life IDs never come from a name.
export function cleanName(value: unknown) {
  if (typeof value !== 'string' || value.length > 80) return ''
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ')
  return name.length <= 20 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.'’\-]*$/u.test(name) ? name : ''
}
export function appearanceName(look: Appearance, sex: Sex) {
  return look.name ?? travellerName(sex, look.nameCode)
}
export function validAppearance(look: unknown, sex: Sex): look is Appearance {
  if (!look || typeof look !== 'object' || Array.isArray(look)) return false
  const { nameCode, name, outfit } = look as Appearance
  if (!Number.isInteger(outfit) || outfit < 0 || outfit >= 96) return false
  if ('name' in look) return !('nameCode' in look) && !!name && cleanName(name) === name
  return (
    typeof nameCode === 'number' &&
    Number.isInteger(nameCode) &&
    nameCode >= 0 &&
    nameCode < roots.length * endings[sex].length
  )
}

// Keep the prompt on the device. Image words select related sounds and
// the rest of the phrase supplies variation even for an unfamiliar theme.
const themes: [RegExp, string][] = [
  [
    /storm|thunder|lightning|fierce|blade|warrior|battle|fire|flame|strong|fighter/,
    'Kah Zar Rash Qas Har Kas Taz',
  ],
  [/moon|shadow|night|quiet|secret|dark|stealth|hunter|silent/, 'Sih Nef Ir Khe Mir Nis Shar'],
  [/water|river|rain|oasis|kind|healer|gentle|peace|life/, 'Lay Il Nur Sah Lam El Am'],
  [/sun|gold|dawn|day|star|bright|light|hope|leader/, 'Zay Sal Daw Or Rah Hal Ad'],
  [/sand|worm|desert|rock|earth|dune|stone|rider|mountain/, 'Had Ram Tal Dar Mar Qal Besh'],
  [/wind|sky|flight|bird|hawk|swift|fast|free/, 'Far Yar Idr Az Zay Sih Ur'],
]
const roots = [...new Set([...starts, ...themes.flatMap(([, sounds]) => sounds.split(' '))])]
export function travellerName(sex: Sex, code: number) {
  const ends = endings[sex]
  return roots[Math.floor(code / ends.length)] + ends[code % ends.length]
}

export function generateName(sex: Sex, prompt: string, round = 0, previous?: number) {
  const words = prompt.trim().toLowerCase()
  const pool = themes.filter(([re]) => re.test(words)).flatMap(([, sounds]) => sounds.split(' '))
  const stems = pool.length ? [...new Set(pool)] : starts
  const ends = endings[sex].filter((end) => !/short|brief/.test(words) || end.length <= 2)
  let seed = 2166136261
  for (const letter of words + '/' + round) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619)
  const take = (values: string[]) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return values[Math.floor((seed / 4294967296) * values.length)]
  }
  const stem = roots.indexOf(take(stems)) * endings[sex].length
  const end = take(ends)
  const code = stem + endings[sex].indexOf(end)
  if (code !== previous) return code
  // Even a short, tightly themed prompt must produce a new result on reroll.
  return stem + endings[sex].indexOf(ends[(ends.indexOf(end) + 1) % ends.length])
}

// Recover the last suggestion so the generator can avoid repeating it.
export function restoredName(sex: Sex, name: string) {
  for (const [i, stem] of roots.entries()) {
    if (!name.startsWith(stem)) continue
    const tail = endings[sex].indexOf(name.slice(stem.length))
    if (tail !== -1) return i * endings[sex].length + tail
  }
  return generateName(sex, name)
}
