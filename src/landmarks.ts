import { otherHalls, south } from './campaign/atlas.ts'
import {
  type Basin,
  basinsIn,
  fremenCamp,
  noiseSeed,
  smooth,
  clamp,
  cellSeed,
  rand,
} from './geography.ts'
import { type Weapon, weapons } from './arms.ts'
import { atBasin } from './works/operation.ts'

import { city, wards } from './plateau.ts'
export { city }
export const pad = { x: 210, z: -281, yaw: -1.1 }
export const burrows = [
  { x: 272, z: 372, turn: 1, level: 2, vault: false, name: 'Sietch Tabr' },
  { x: 432, z: -770, turn: -1, level: 4, vault: false, name: 'Sietch Rih' },
  { x: -364, z: -261, turn: -1, level: 0, vault: true, name: 'The reserve' },
  ...otherHalls,
]
export type Burrow = (typeof burrows)[number]
export function under(b: Burrow, x: number, z: number) {
  return { x: b.x + b.turn * x, z: b.z + b.turn * z }
}
// In the entry gallery, well before the Water of Life at the far end.
export const fountain = { x: -2.85, z: -39, section: 91 }
export function fixturePoint(b: Burrow, section: number) {
  return section === fountain.section ? under(b, fountain.x, fountain.z) : under(b, 0, b.vault ? 11 : 27)
}
export function drinkingWater(p: { x: number; y: number; z: number }, b: Burrow) {
  if (b.vault) return false
  const at = fixturePoint(b, fountain.section)
  return Math.hypot(at.x - p.x, at.z - p.z, b.level - p.y) < 3.65
}
export function chamber(x: number, z: number) {
  return burrows.find(
    (b) => Math.abs(x - b.x) < 58 && Math.abs(z - b.z) < 115 && (z - b.z) * b.turn < 49,
  )
}
export function slopeFloor(b: Burrow, z: number) {
  return b.level + 21 * (1 - smooth(clamp((z + 145) / 96)))
}
export const supplies = {
  handbook: 'Atreides handbook',
  notes: 'Field notes',
  burner: 'Stone burner',
  beacon: 'Signal beacon',
  seeker: 'Hunter-Seeker',
  suspensor: 'Suspensor harness',
  stillsuit: 'Stillsuit',
  extractor: 'Deathstill siphon',
  shield: 'Shield belt',
  ...(Object.fromEntries(Object.entries(weapons).map(([id, w]) => [id, w.title])) as Record<
    Weapon,
    string
  >),
}
export type Supply = keyof typeof supplies
export type Find = { id: Supply; x: number; z: number }
export type Control = 'atreides' | 'harkonnen' | 'fremen'
export function camp(site: Basin): Find[] {
  return stores(site, 'atreides')
}
function stores(site: Basin, control: Control): Find[] {
  const tribe = fremenCamp(site) || control === 'fremen'
  const enemy = !tribe && control === 'harkonnen'
  const cache = (id: Supply, x: number, z: number) => ({ id, ...atBasin(site, x, z) })
  if (site.rich)
    return [
      cache(tribe ? 'extractor' : 'shield', 54, -56),
      cache('lasgun', 68, -58),
      cache('launcher', -47, 51),
      cache('maula', -42, 51),
      ...(enemy ? [cache('sword', 36, -56)] : []),
    ]
  const items = [
    cache('maula', 29, -51),
    cache(tribe ? 'extractor' : 'lasgun', -13, -14),
    cache(tribe && site.x !== 224 ? 'crysknife' : 'sword', 29, -13),
    cache(tribe ? 'launcher' : 'shield', 44, 18),
    cache('suspensor', 39, 18),
    // The downed courier still carries its original manual.
    ...(site.x === 224 || (!tribe && !enemy) ? [cache('handbook', 10, -51)] : []),
    ...(enemy ? [cache('seeker', 10, -51)] : []),
  ]
  // A surveyor's journal sometimes survives in an outlying salvage yard.
  // Use the yard, not its visitor count, so every traveller sees the same case.
  if (
    Math.hypot(site.x, site.z) > 1000 &&
    (cellSeed(0x6e6f7465, Math.round(site.x), Math.round(site.z)) >>> 0) % 5 === 0
  )
    items.push(cache('notes', 22, -58))
  return items
}
// Extra crew bring mixed cases to the perimeter of the yard. The order is
// fixed per site, so joining never moves a case or refills a looted slot.
const spareCases = [
  [36, -56],
  [58, 22],
  [-28, -47],
  [42, -20],
  [8, -57],
  [-37, -42],
  [59, 12],
  [50, -51],
  [-16, -49],
  [34, 26],
  [25, -27],
  [62, -35],
  [12, 22],
  [45, 27],
  [55, -59],
]
export function crewCamp(site: Basin, players: number, control: Control = 'atreides'): Find[] {
  const items = stores(site, control)
  if (players > 1 && !site.rich) items.push({ id: 'beacon', ...atBasin(site, -1, 3) })
  const roll = rand(cellSeed(0x8cac, Math.round(site.x), Math.round(site.z)))
  const knife = (fremenCamp(site) || control === 'fremen') && site.x !== 224
  const types: Weapon[] = ['maula', knife ? 'crysknife' : 'sword', 'lasgun', 'launcher']
  const stock = new Set(items.map((item) => item.id))
  let bag = types.filter((type) => !stock.has(type))
  for (let i = 0; i < Math.min(spareCases.length, players - 1); i++) {
    if (!bag.length) bag = types.slice()
    const id = bag.splice(Math.floor(roll() * bag.length), 1)[0]
    const [x, z] = spareCases[i]
    // Keep clear of the crawler's run down the centre of the spice bed.
    items.push({ id, ...atBasin(site, x, site.rich ? Math.sign(z) * (47 + Math.abs(z) * 0.55) : z) })
  }
  return items
}

// Paired quartermaster posts on the processional avenue. Identical case
// positions keep the depletion ledger intact during a change of watch.
export function armory(control: Control): Find[] {
  const kit: Record<Control, Supply[]> = {
    atreides: ['handbook', 'sword', 'shield', 'lasgun'],
    harkonnen: ['seeker', 'lasgun', 'suspensor', 'launcher'],
    fremen: ['extractor', 'crysknife', 'maula', 'launcher'],
  }
  return kit[control].map((id, i) => ({
    id,
    x: city.x + (i < 2 ? 48 : 410),
    z: city.z + (i % 2 ? -15 : 15),
  }))
}

export function buriedLoot(): Find[] {
  return burrows.flatMap<Find>((b) =>
    b.vault
      ? [
          { id: 'burner', ...under(b, 9, -15) },
          { id: 'seeker', ...under(b, -9, -15) },
        ]
      : [
          { id: 'stillsuit', ...under(b, -7.8, -16) },
          { id: 'crysknife', ...under(b, 10, -14) },
          { id: 'cutter', ...under(b, -10, -9) },
          { id: 'extractor', ...under(b, 9, -22) },
          // Keep one reliable copy in the Rih archive, even in a sparse world.
          ...(b === burrows[1] ? [{ id: 'notes' as const, ...under(b, 13, -21) }] : []),
        ],
  )
}
export function localBasins(seed: number, x: number, z: number) {
  return basinsIn(seed, x, z, 486, noiseSeed(seed)).filter((b) => Math.hypot(x - b.x, z - b.z) < 402)
}
// The second sentry stands in the open aisle in both layouts. The
// workshops have a full-height furnace where other halls have a bench.
export const riderPost = (b: Burrow) => under(b, 15, b.turn === 1 ? 12 : 10.9)
export function mentors() {
  const b = burrows[0]
  return {
    guide: { x: 226.13, z: -252.19 },
    adept: under(b, -14, 8),
    rider: riderPost(b),
    marshal: { x: city.x, z: city.z - 85 },
  }
}

export function canyonWidth(z: number) {
  return 5.6 + 39.4 * smooth(clamp((z + 55) / 30)) - 14 * smooth(clamp((z - 27) / 22))
}
export function vaultHeight(z: number) {
  return 8.8 + 33 * smooth(clamp((z + 58) / 34))
}
export function shelter(x: number, y: number, z: number) {
  for (const b of burrows) {
    const d = (z - b.z) * b.turn
    if (d < -138 || d > 45 || Math.abs(x - b.x) > canyonWidth(d) + 4) continue
    if (y > slopeFloor(b, d) + vaultHeight(d) + 2) continue
    return smooth(clamp((d + 138) / 27))
  }
  return 0
}
export const cityLevel = 9
// Ease the apron into the surrounding erg. Level aprons extend
// out through each gate. Both terrain meshes use this function.
export function urbanFoundation(x: number, z: number) {
  if (Math.abs(x - south.x) < 370 && Math.abs(z - south.z) < 370)
    return 1 - smooth(clamp((Math.hypot(x - south.x, z - south.z) - 209) / 138))
  const u = x - city.x,
    v = Math.abs(z - city.z)
  if (u < wards.left - 158 || u > wards.right + 308 || v > wards.side + 158) return 0
  const road = 1 - smooth(clamp((v - 27) / 48))
  const crossRoad = 1 - smooth(clamp((Math.abs(u) - 22) / 44))
  const edge = Math.max(
    wards.left - u - 40 - 20 * road,
    u - wards.right - 45 - 138 * road,
    v - wards.side - 38 - 22 * crossRoad,
  )
  return 1 - smooth(clamp(edge / 96))
}
