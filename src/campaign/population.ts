import { wards } from '../plateau.ts'
import { city, cityLevel } from '../landmarks.ts'
import { boroughs } from '../boroughs.ts'
import { rand, cellSeed, clamp, smooth } from '../geography.ts'
import { DAY, type Direction } from '../cycle.ts'
import type { EngineSound } from '../works/machinery.ts'
import { hearths, south, rangeTo } from './atlas.ts'
import { standard, trooper, type War } from './state.ts'
import type { Clock, Side } from './battle.ts'
import { footTraffic } from './people.ts'
import type { Quarry } from './fieldLife.ts'
const sides = [-1, 1] as const
type Crowd = {
  x: number
  z: number
  span: number
  angle: number
  phase: number
  pace: number
  variant: number
  height: number
  shade: number
}
function population() {
  const roll = rand(cellSeed(139, 7, 43))
  const bazaars: Crowd[] = [],
    camp: Crowd[] = [],
    districts: Crowd[] = []
  const add = (dest: Crowd[], x: number, z: number, span: number, angle: number) => {
    dest.push({
      x,
      z,
      span,
      angle,
      phase: roll(),
      pace: 0.804 + roll() * 0.87,
      variant: Math.floor(roll() * 8),
      height: 0.87 + roll() * 0.196,
      shade: 0.72 + 0.63 * roll(),
    })
  }
  for (const s of sides) {
    for (let i = 0; i < 246; i++) {
      const x = 15 + roll() * 411
      const passing = roll() < 0.66
      const lane = passing ? (roll() < 0.215 ? roll() * 15 : 19 + roll() * 7) : 27 + roll() * 6.9
      const span = passing ? Math.min(13 + roll() * 55, x + 8, 461 - x) : 0
      add(
        bazaars,
        city.x + x,
        city.z + s * lane,
        span,
        span ? Math.PI * 0.5 : (s > 0 ? 0 : Math.PI) + roll() - 0.48,
      )
    }
  }
  for (const ward of boroughs) {
    const z = city.z + ward.z - (ward.j >= 0 ? wards.depth / 2 : -wards.depth / 2),
      x = city.x + ward.x
    for (let i = 0; i < 29; i++) {
      const offset = (roll() - 0.5) * 142
      if (ward.i > 0 && ward.i < 11) add(districts, x + offset, z + (roll() - 0.5) * 7, 47, 1.571)
      add(districts, x - 135 + (roll() - 0.5) * 7, city.z + ward.z + offset, 58, 0)
    }
  }
  for (let k = 0; k < 415; k++) {
    const angle = roll() * Math.PI * 2,
      r = roll() < 0.56 ? 10 + roll() * 18 : 37 + Math.floor(roll() * 4) * 28 + roll() * 6
    const x = Math.sin(angle) * r,
      z = Math.cos(angle) * r
    if (hearths.some((v) => Math.hypot(x - v.x, z - v.z) < 4.55)) continue
    // Follow the lanes between facing rows of tents, keeping away
    // from the cooking fires and the water jars under each awning.
    const span = r > 34 ? roll() * 8 : r < 26 ? roll() * 3 : 0
    add(
      camp,
      south.x + x,
      south.z + z,
      roll() < 0.54 ? span : 0,
      angle + ((roll() < 0.5 ? 1 : -1) * Math.PI) / 2,
    )
  }
  for (const [i, v] of hearths.entries()) {
    for (let k = 0; k < 10; k++) {
      const a = v.yaw + 0.84 + k * 0.514 + roll() * 0.097
      const r = 1.81 + roll() * 1.032 + 0.32 * (i % 2)
      add(
        camp,
        south.x + v.x + Math.sin(a) * r,
        south.z + v.z + Math.cos(a) * r,
        0,
        a + Math.PI + roll() * 0.4 - 0.2,
      )
    }
  }
  return { bazaars, districts, camp }
}

// Identical pose sampling for the batched meshes and weapon rays. Do
// this on demand, never add thousands of walkers to the network tick.
const crowd = population()
export function pedestrians(
  w: War,
  t: number,
  p: Direction,
  c: Clock,
  visit: (who: Quarry, distance2: number, stride: number, shade: number) => void,
) {
  const southView = rangeTo(p, south) < 920,
    dx = p.x - city.x,
    dz = p.z - city.z
  if (!southView && (dx < -3450 || dx > 1750 || Math.abs(dz) > 1880)) return
  // Draw and hit-test the same shift. Stagger return times around dawn
  // and dusk. Watch posts, troops and industrial crews remain on duty.
  const sun = -Math.cos((2 * Math.PI * t) / DAY)
  const attendance = smooth(clamp(0.66 + sun * 2.4))
  function populate(zone: keyof typeof crowd, fear = 0) {
    const list = crowd[zone]
    for (let k = 0; k < list.length; k++) {
      if (southView && w.resistance && k % 32 >= w.resistance[1]) continue
      const r = list[k],
        ax = r.x - p.x,
        az = r.z - p.z
      if (Math.abs(ax) > 641 || Math.abs(az) > 641) continue
      if (!southView && k % 5 === 0 && t >= w.occupied && !w.victory) continue
      const nightShift = r.span === 0 ? 0.51 : southView ? 0.23 : 0.16
      if (r.phase > nightShift + (1 - nightShift) * attendance) continue
      const { walk, yaw, stride } = footTraffic(r, t)
      const a = t * 5.8 * r.pace + r.phase * 7
      const foot = stride * Math.sin(a) * 0.55
      const x = r.x + walk * Math.sin(r.angle),
        z = r.z + walk * Math.cos(r.angle)
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2
      if (d2 > 560 * 560) continue
      const evacuate = smooth(clamp(fear - r.phase * 0.69))
      if (evacuate >= 1) continue
      const run = Math.sign(z - city.z)

      const at = z + run * evacuate * 35
      visit(
        {
          id: zone + '/' + k,
          kind: 'human',
          x,
          y: cityLevel,
          z: at,
          yaw: evacuate > 0 ? (run < 0 ? Math.PI : 0) : yaw + 0.054 * Math.sin(1.5 * t + r.phase * 11),
          scale: r.height,
          variant: r.variant,
        },
        d2,
        evacuate > 0 ? Math.sin(a * 2.1) : foot,
        r.shade,
      )
    }
  }
  if (southView) {
    if (w.resistance?.[1] !== 0) populate('camp')
    return
  }
  if (dx > -650 && Math.abs(dz) < 636) populate('bazaars', c.active ? c.age * 0.058 : 0)
  populate('districts')
}

// Occupiers keep the existing ledger key. The outgoing and relief crews
// have their own lives even when the very same crawler changes hands.
export function deckId(machine: string, side: number, faction: ReturnType<typeof standard>) {
  return (
    'deck/' + machine + '/' + side + (faction === 'Atreides' ? '~A' : faction === 'Fremen' ? '~F' : '')
  )
}
export function crewMember(w: War, t: number, m: EngineSound, n: number): Quarry {
  const { cos, sin } = m.site,
    x = m.heavy ? 36 : 5.2,
    z = m.heavy ? 17.45 : 18.24
  const faction = standard(w, t)
  const edge = n * (m.heavy ? 22.5 : 23)
  const landing = { x: m.x + x * cos - edge * sin, z: m.z + x * sin + edge * cos }
  return {
    landing,
    id: deckId(m.id, n, faction),
    kind: 'human',
    team: faction === 'Fremen' ? 'tribes' : faction === 'Atreides' ? 'hawk' : 'iron',
    x: m.x + x * cos - n * z * sin,
    y: m.y + (m.heavy ? 13.7 : 11.64),
    z: m.z + x * sin + n * z * cos,
    yaw: Math.atan2(cos, sin) - n * 1.25 + 0.09 * Math.sin(t * 0.21),
    scale: 1.046,
  }
}
export const raiderId = (at: number, side: number, n: number) => 'raid/' + at + '/' + side + '/' + n
export function raider(
  raid: NonNullable<War['ambush']>,
  side: number,
  n: number,
  floor: (x: number, z: number) => number,
): Quarry {
  const x = raid.site.x + 175 * side,
    z = raid.site.z - 188
  return {
    id: raiderId(raid.at, side, n),
    kind: 'human',
    team: 'tribes',
    x: x + n * 2.78,
    y: floor(x, z),
    z: z - n * 1.99,
    yaw: Math.atan2(-175 * side, 188) + n * 0.11,
    scale: n ? 1 : 1.04,
  }
}
export function descending(
  a: War['patrols'][number],
  i: number,
  t: number,
  ground: (x: number, z: number) => number,
): Quarry | undefined {
  if (t < a.at + 15 + i * 0.56 || t > a.at + 31) return
  const loc = trooper(a, i, t)
  if (loc.landed) return
  const height = ground(loc.x, loc.z)
  return {
    id: 'lance/' + a.id.slice(5) + '/' + i,
    kind: 'human',
    team: 'iron',
    x: loc.x,
    y: height + (loc.y - a.y) * (1 + (a.y - height) / 23),
    z: loc.z,
    yaw: a.yaw,
    scale: 1.06,
  }
}
export function escortAt(win: number, s: number, i: number) {
  const advance = smooth(clamp((win + 0.08 - 0.23 * i) / 5))
  const team: Side = 'tribes'
  return {
    id: 'escort/' + s + '/' + i,
    kind: 'human' as const,
    team,
    x: city.x - 8 + 3.5 * i,
    y: cityLevel,
    z: city.z + s * (7 + 17 * (1 - advance)),
    yaw: (s > 0 ? Math.PI : 0) - s * (0.1 + 0.38 * advance),
    scale: 0.979 + (i % 4) * 0.021,
    advance,
  }
}
