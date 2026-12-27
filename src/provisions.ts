import { weapons } from './arms.ts'
import { refitId } from './stores.ts'
import { south } from './campaign/atlas.ts'
import type { Basin } from './geography.ts'
import { burrows, city, pad, under, type Burrow } from './landmarks.ts'
import type { Site } from './sites.ts'
import { atBasin } from './works/operation.ts'

// Slot zero keeps the existing save key. Each pickup has its own refill
// time. A later arrival opens another slot without clearing any old ones.
export interface Stock {
  provisions: number
  spent: ReadonlySet<string> | ReadonlyMap<string, number>
}
export function supply(stock: Stock, id: string, water = false) {
  return slots(stock, id, stock.provisions + (water ? 3 : 0))
}
// Weapons and field notes have one copy per case. Crews open mixed cases elsewhere
// in the yard. Ammo and fuel still have separate service stocks per crew.
export function rackSupply(stock: Stock, id: string, item: string, service = false) {
  if (service) return supply(stock, refitId(id))
  return slots(
    stock,
    id,
    Object.hasOwn(weapons, item) || item === 'burner' || item === 'seeker' || item === 'notes'
      ? 1
      : stock.provisions,
  )
}
function slots(stock: Stock, id: string, capacity: number) {
  let count = 0,
    next: string | undefined
  for (let i = 0; i < capacity; i++) {
    const key = i === 0 ? id : id + '#' + i
    if (stock.spent.has(key)) continue
    next ??= key
    count++
  }
  return { count, next }
}

export const hallWater = (b: Burrow) => under(b, 5.5, -25)
export function hallWaterKey(b: Burrow) {
  const p = hallWater(b)
  return 'p' + Math.round(p.x) + ',' + Math.round(p.z) + '.0'
}
const settled = [
  { x: pad.x + 17, z: pad.z + 13 },
  ...burrows.map(hallWater),
  ...[39, 162, 284, 404, 494].flatMap((x) =>
    [-1, 1].map((side) => ({ x: city.x + x, z: city.z + side * 17 })),
  ),
  ...[-1, 1].flatMap((s) => [
    { x: south.x + 19 * s, z: south.z + 2.5 },
    { x: south.x - 2.5, z: south.z + 19 * s },
  ]),
]
// Place bottles along the same aisles as the equipment, out of the
// crawler's path. Both the renderer and host also use these coordinates
// for collision, damage, bearings and pickup range.
export function waterStores(sites: Iterable<Basin>): Site[] {
  const points = settled.slice()
  for (const b of sites)
    points.push(
      ...(b.rich
        ? [atBasin(b, 61, -57), atBasin(b, -53, 51)]
        : [atBasin(b, 16, -51), atBasin(b, -18, -14)]),
    )
  return points.map(({ x, z }) => ({ x, z, id: 'flask/' + Math.round(x) + ',' + Math.round(z) }))
}
