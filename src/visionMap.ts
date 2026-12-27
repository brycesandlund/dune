import { council, trail, crossing, inSouth, rangeTo, type Place } from './campaign/atlas.ts'
import { burrows, chamber, city, under } from './landmarks.ts'
import type { Journey } from './journey.ts'
import type { Glimpse } from './spice.ts'
import type { Terrain } from './terrain.ts'

export type Sight = Place & { scene: Glimpse; hall?: number }
export const places: Record<Glimpse, string> = {
  palace: 'Arrakeen',
  sanctuary: 'Sietch Tabr',
  jaws: 'The maker',
  crossing: 'The southern council',
  reserves: 'The hidden reserve',
  night: 'The fall of Arrakeen',
  pool: 'The Water of Life',
}

// Look for real deep sand around the witness. A vision never spawns a
// worm or promises that a moving creature will still be there later.
function maker(p: Place, ground: Pick<Terrain, 'conditions'>) {
  for (const r of [140, 270, 440, 670, 920, 1300, 1800, 2600, 3800]) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + r * 0.01
      const x = Math.round(p.x + r * Math.sin(a)),
        z = Math.round(p.z + r * Math.cos(a))
      const sand = ground.conditions(x, z)
      if (!sand.rock && sand.wormTerritory) return { x, z }
    }
  }
  // The open southern pass is the route for riders on every world.
  return trail
}
export function rememberSight(
  j: Journey,
  scene: Glimpse,
  p: Place,
  terrain: Pick<Terrain, 'conditions'>,
  lost: number[] = [],
) {
  let point: Place
  let hall: number | undefined
  switch (scene) {
    case 'palace':
      point = city
      break
    case 'night':
      point = { x: city.x + 690, z: city.z }
      break
    case 'crossing':
      point = council
      break
    case 'jaws':
      point = maker(p, terrain)
      break
    case 'sanctuary':
      hall = 0
      point = under(burrows[0], 0, -148)
      break
    case 'reserves':
      hall = 2
      point = under(burrows[2], 0, -148)
      break
    case 'pool': {
      const open = burrows.map((h, i) => i).filter((i) => !burrows[i].vault && !lost.includes(i))
      hall = open.sort((a, b) => rangeTo(p, burrows[a]) - rangeTo(p, burrows[b]))[0] ?? 0
      point = under(burrows[hall], 0, 27)
      break
    }
  }
  const sight = { scene, x: point.x, z: point.z, hall }
  j.sights = [...(j.sights ?? []).filter((q) => q.scene !== scene), sight]
  return sight
}
// The last point in the book is the one shown at the edge of the map.
// Never accept a target position or reveal an undiscovered location.
export function pinSight(j: Journey, scene: Glimpse) {
  const sight = j.sights?.find((s) => s.scene === scene)
  if (!sight || !j.sights || j.sights.at(-1) === sight) return false
  j.sights = [...j.sights.filter((s) => s !== sight), sight]
  return true
}

export function sightName(q: ReturnType<typeof waypoint>) {
  const label = places[q.scene]
  if (label === q.name || q.scene === 'sanctuary' || q.scene === 'reserves') return q.name
  return label + ' · ' + q.name
}

// Target the accessible entrance, then the chamber. The two hemispheres
// use separate local grids, so guide travellers through the pass first.
export function waypoint(s: Sight, p: Place, lost: readonly number[] = []) {
  const area = places[s.scene]
  const goal = (q: Place, name: string) => ({ x: q.x, z: q.z, name, scene: s.scene })
  if (inSouth(p) !== inSouth(s)) {
    if (inSouth(p)) return goal(council, 'Return north via the council')
    return rangeTo(p, trail) > 800 && p.x > trail.x - 600
      ? goal(trail, 'Southern pass · ride south')
      : goal(crossing, 'Cross the storm on a worm')
  }
  if (s.hall !== undefined) {
    const hall = burrows[s.hall]
    const gate = under(hall, 0, -148)
    if (lost.includes(s.hall)) return goal(gate, hall.name + ' · ruins')
    if (chamber(p.x, p.z) !== hall) return goal(gate, hall.name + ' · entrance')
    if (s.scene === 'reserves') return goal(under(hall, 0, 11), 'Reserve · console')
    if (s.scene === 'sanctuary') return goal(under(hall, 0, -2), 'Sietch Tabr · hall')
  }
  return goal(s, s.scene === 'night' ? 'Eastern gate' : s.scene === 'jaws' ? 'Worm territory' : area)
}
