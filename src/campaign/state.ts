import { flank } from '../riding.ts'
import type { Charge } from '../worm.ts'
import { DAY, START, dayAtDawn, type Direction } from '../cycle.ts'
import { cellSeed, rand, clamp, smooth } from '../geography.ts'
import { burrows, city, under } from '../landmarks.ts'
import { council, inSouth, latitude, rangeTo, passage, trail, crossing, type Place } from './atlas.ts'

export const invasionLength = 224
export const siegeLength = 86
export const fuse = 12
export const attackTime = 245
export const rally = [
  { x: city.x + 535, z: city.z, name: 'Eastern gate', order: 'Send the riders through the gate' },
  { x: city.x + 295, z: city.z, name: 'The avenue', order: 'Commit the reserves' },
  { x: city.x + 36, z: city.z, name: 'Old court', order: 'Raise the desert standard' },
]
export const stations = [
  { x: city.x + 555, z: city.z + 37 },
  { x: city.x + 547, z: city.z - 47 },
  { x: city.x + 375, z: city.z + 27 },
  { x: city.x + 233, z: city.z - 27 },
  { x: city.x + 94, z: city.z + 29 },
]
export type Patrol = Direction & { id: string; at: number; yaw: number; count: number }
export type Siege = {
  id: string
  at: number
  index: number
  support?: boolean
  faces?: Direction[]
  sunk?: number
  stopped?: number
  razed?: number
  recalled?: number
}
export type Ambush = { at: number; id: string; site: Place }
export type Burner = Direction & { at: number; fired?: boolean }
export type Sight = { at: number; white: number; seconds: number; scar: number }
export type Detachment = Place & { name: string; count: number; id: string }
export type Garrison = {
  day: number
  harkonnen: number
  sardaukar: number
  units: Detachment[]
}
export type War = {
  garrison?: Garrison
  missingRider?: boolean
  invasion: number
  occupied: number
  sieges: number[]
  nextSiege: number
  siege?: Siege
  attempts: number
  lost: number[]
  delay: number
  sorties: number
  nextPatrol: number
  patrols: Patrol[]
  nextAmbush: number
  ambush?: Ambush
  burners: Burner[]
  rallyAt?: number
  orders: number[]
  victory?: number
  conquest?: number
  // Remaining fighters at each persistent position. Index 0 is the
  // airfield, index 1 the southern tribes, the rest follow the halls.
  resistance?: number[]
  petition?: boolean
  speakerLost?: boolean
  prefectLost?: boolean
  // A few shared exceptions to the procedural battle. The host and
  // clients can evaluate thousands of poses without sending them all.
  casualties: Record<string, number>
  dazzled?: { battle: string; until: number[] }
}
export function newWar(seed: number, epoch = START): War {
  const roll = rand(cellSeed(seed, 51, 715))
  // Late arrivals still get the warning. Even the latest battle ends before dawn.
  const late = roll()
  const last = Math.min(26.5 / 24, 1.25 - (invasionLength + 5) / DAY)
  const night = 19.5 / 24 + (last - 19.5 / 24) * late
  const invasion = (Math.ceil((epoch + 240) / DAY - night) + night) * DAY
  const occupied = invasion + invasionLength
  const interval = clamp(2.8 - late * 1.6 + (roll() - 0.5) * 0.65, 1, 3)
  const sieges = burrows.map((_, i) => i).filter((i) => !burrows[i].vault)
  for (let i = sieges.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1))
    ;[sieges[i], sieges[j]] = [sieges[j], sieges[i]]
  }
  return {
    invasion,
    occupied,
    sieges,
    nextSiege: occupied + interval * DAY,
    attempts: 0,
    lost: [],
    delay: 0,
    sorties: 0,
    nextPatrol: occupied + 85 + 193 * roll(),
    patrols: [],
    nextAmbush: occupied + 37 + 145 * roll(),
    burners: [],
    orders: [],
    casualties: {},
  }
}
export function chapter(w: War, time: number) {
  if (w.conquest !== undefined) return 'conquest'
  if (w.victory !== undefined) return 'free'
  if (w.rallyAt !== undefined) return 'liberation'
  if (time >= w.occupied) return 'occupation'
  return time >= w.invasion ? 'invasion' : 'peace'
}
export const hostile = (w: War | undefined, time: number) =>
  !w || (time >= w.occupied && w.victory === undefined)
// Occupation changes watch at the same sunrise that advances the player's
// day counter. A server restart or a newly joined player starts no new wave.
export const occupationDay = (w: War, time: number) =>
  time < w.occupied ? 0 : 1 + dayAtDawn(time) - dayAtDawn(w.occupied)
export const strength = (w: War, time: number) =>
  clamp(
    0.11 + (0.42 * w.lost.length) / w.sieges.length + 0.115 * Math.max(0, occupationDay(w, time) - 1),
  )
export const atWar = (w: War, t: number) =>
  (t >= w.invasion && t < w.occupied) || (w.rallyAt !== undefined && w.victory === undefined)
export const orderAges = [66, 134, attackTime]
// Translate between seconds since the rally and the army's progress.
// An order can be issued late. Crossing a checkpoint never skips a
// wave and looking up a past launch never uses a future order.
export function cityAge(w: War, t: number) {
  if (w.rallyAt === undefined) return t - w.invasion
  let progress = 0,
    since = w.rallyAt
  for (let i = 0; i < orderAges.length; i++) {
    const gate = orderAges[i],
      at = w.orders[i]
    if (at === undefined || t <= at) return Math.min(gate, progress + t - since)
    since = at
    progress = gate
  }
  return progress + t - since
}
export function elapsedAt(w: War, age: number) {
  let origin = w.rallyAt ?? w.invasion
  for (let i = 0; i < orderAges.length && age > orderAges[i]; i++) {
    if (w.rallyAt === undefined) break
    const at = w.orders[i]
    if (at === undefined) return Infinity
    origin = at - orderAges[i]
  }
  return origin + age - (w.rallyAt ?? w.invasion)
}
export const standard = (w: War, t: number) =>
  w.victory !== undefined ? 'Fremen' : t >= w.occupied ? 'Harkonnen' : 'Atreides'
export function orderReady(w: War, t: number) {
  return (
    w.rallyAt !== undefined &&
    w.victory === undefined &&
    cityAge(w, t) >= orderAges[w.orders.length] - 1e-6
  )
}
export function siegeUnderway(w: War) {
  const s = w.siege
  return s && !s.razed && !s.stopped && !s.recalled ? s : undefined
}
// Scouts report a formation once it is close enough to intercept.
// The journal can be opened again after the short in-world warning.
export function scouts(w: War, t: number) {
  if (w.victory !== undefined || w.conquest !== undefined) return
  const peaceful = t < w.invasion
  const left = Math.ceil((peaceful ? w.invasion : w.nextSiege) - t)
  if (left <= 0 || left > 240 || (!peaceful && (t < w.occupied || siegeUnderway(w)))) return
  const index = w.sieges.find((i) => !w.lost.includes(i))
  const point = peaceful ? rally[0] : index !== undefined ? under(burrows[index], 0, -145) : undefined
  if (!point) return
  return {
    left,
    point,
    name: peaceful ? 'Incoming fleet   ·   Arrakeen' : 'Siege fleet   ·   ' + burrows[index!].name,
    info:
      'Arrival in ' +
      Math.floor(left / 60) +
      ':' +
      String(left % 60).padStart(2, '0') +
      '   ·   ' +
      (peaceful ? 'Reinforce the eastern gate' : 'Intercept the siege ship'),
  }
}
export const lastHooks = (w: War) => w.lost.includes(0) || !!w.missingRider || w.resistance?.[2] === 0
export const councilLost = (w: War) => w.resistance?.[1] === 0 && w.rallyAt === undefined
export function objective(w: War, t: number, p: Place, trained: boolean) {
  const stage = chapter(w, t)
  if (stage === 'conquest')
    return { point: city, name: 'Garrison of Arrakeen', task: 'House Harkonnen holds the planet' }
  if (stage === 'free')
    return inSouth(p)
      ? { point: council, name: 'Southern cistern', task: 'Return to the north' }
      : { point: city, name: 'Free Arrakeen', task: 'The north is yours' }
  if (councilLost(w))
    return inSouth(p)
      ? { point: council, name: 'Southern cistern', task: 'Return to South Pass' }
      : { point: city, name: 'Occupied Arrakeen', task: 'Eliminate the occupiers' }
  if (inSouth(p))
    return {
      point: council,
      name: 'Southern council',
      task:
        stage === 'peace' || stage === 'invasion'
          ? 'Meet the elders'
          : w.rallyAt
            ? 'Return to the north'
            : 'Recruit the southern tribes',
    }
  if (stage === 'liberation') {
    const post = rally[w.orders.length]
    return {
      point: post,
      name: post.name,
      task: orderReady(w, t) ? post.order : 'Hold with the southern columns',
    }
  }
  const raid = siegeUnderway(w)
  if (stage === 'occupation' && raid) {
    const b = burrows[raid.index]
    return {
      point: under(b, 0, -180),
      name: b.name,
      task: raid.sunk
        ? 'Leave the sietch'
        : raid.support
          ? 'Hold off the fleet'
          : 'Bring down the siege ship',
    }
  }
  if (stage === 'invasion')
    return { point: rally[0], name: 'Eastern gate', task: 'Defend the Atreides line' }
  if (!trained && !lastHooks(w))
    return { point: under(burrows[0], 0, -148), name: 'Sietch Tabr', task: 'Ask Stilgar about riding' }
  if (latitude(p.x, p.z) > passage - 650)
    return { point: crossing, name: 'The storm belt', task: 'Ride through the wall' }
  const close = rangeTo(p, trail) < 80 || (p.x < trail.x - 60 && p.z < -2530)
  return {
    point: close ? crossing : trail,
    name: close ? 'The storm belt' : 'South pass',
    task: close
      ? 'Ride through the wall'
      : trained
        ? 'Call a worm beyond the mountains'
        : 'Recover the abandoned maker hooks',
  }
}
// A traveller has no rangefinder. The cache at the pass aligns the
// travelling beat to a flank, then the rider must time the actual cast.
export function castGuide(worms: Charge[], p: Place & { airborne: boolean }) {
  let best: Charge | undefined
  let nearest = 400
  for (const w of worms) {
    if (!w.thumper || w.below || w.dive || w.hooks || w.age >= 292 || w.remaining < -1.69 * w.radius)
      continue
    const stake = { x: w.x + w.remaining * w.dx, z: w.z + w.remaining * w.dz }
    if (rangeTo(stake, trail) > 83) continue
    const distance = rangeTo(stake, p)
    if (distance < nearest) {
      nearest = distance
      best = w
    }
  }
  if (!best) return
  const w = best
  const offset = (p.x - w.x) * w.dz - (p.z - w.z) * w.dx
  const sign = offset < -1.8 ? -1 : 1
  const gap = 1.145 * w.radius - Math.abs(offset)
  const ready = flank(w, p)
  if (ready)
    return {
      heading: 'Cast now',
      info: p.airborne ? 'E   ·   Throw both hooks' : 'Space to jump   ·   E to cast',
    }
  if (gap > w.radius * 0.098 || gap < -0.14 * w.radius)
    return {
      heading: 'Reach the flank   ·   ' + Math.ceil(Math.abs(gap)) + ' m',
      info: gap > 0 ? 'Move sideways out of its path' : 'Close the distance to its side',
      direction: Math.atan2(w.dz * sign * Math.sign(gap), -w.dx * sign * Math.sign(gap)),
    }
  return {
    heading: 'Hold the flank',
    info: 'Jump as the head passes   ·   E to cast',
    direction: Math.atan2(w.x - p.x, w.z - p.z),
  }
}
export const blindness = (s: Sight | undefined, time: number) => {
  if (!s || time < s.at) return 0
  return s.scar + (s.white - s.scar) * (1 - smooth(clamp(((time - s.at) / s.seconds - 0.38) / 0.62)))
}
export const siegeEnds = (s: Siege) => s.at + siegeLength + (s.sunk === undefined ? 0 : 32)
// On surrender a monitor turns back from its current position, even
// midway through arrival. Never advance a recalled ship up to the cliff.
function station(s: Siege, t: number, arrival: number) {
  const leave = s.recalled ?? siegeEnds(s)
  return smooth(clamp((Math.min(t, leave) - s.at) / arrival)) * (1 - smooth(clamp((t - leave) / 30)))
}
export function escort(s: Siege, t: number, side: number) {
  const b = burrows[s.index]
  const sweep = 1 - station(s, t, 24)
  return {
    ...under(b, side * (920 + 458 * sweep), -1715 - 860 * sweep),
    y: 645 + 150 * sweep + 87 * side,
    yaw: (b.turn === 1 ? 0 : Math.PI) - side * 0.467,
  }
}
export const approach = (s: Siege, t: number) => {
  const b = burrows[s.index]
  const slide = station(s, t, 28)
  const a = t - s.at
  return {
    ...under(b, 87 + 850 * (1 - slide), -472 - 540 * (1 - slide)),
    y: 188 + 245 * (1 - slide) + 5 * Math.sin(0.154 * a),
    yaw: (b.turn === 1 ? 0 : Math.PI) - 0.22,
    age: a,
  }
}
export function dropShip(p: Patrol, time: number) {
  const a = time - p.at
  const far = 1 - smooth(clamp(a / 16)) + smooth(clamp((a - 32) / 16))
  return {
    x: p.x - 410 * Math.sin(p.yaw) * far,
    z: p.z - 410 * Math.cos(p.yaw) * far,
    y: p.y + 28 + 145 * far + Math.sin(a * 0.61),
    yaw: p.yaw,
    age: a,
  }
}
export function trooper(p: Patrol, i: number, time: number) {
  const u = ((i % 4) - 1.5) * 3.3,
    v = (Math.floor(i / 4) - 1) * 4
  const a = clamp((time - p.at - 15 - i * 0.56) / 6.6)
  return {
    x: p.x + u * Math.cos(p.yaw) + v * Math.sin(p.yaw),
    z: p.z - u * Math.sin(p.yaw) + v * Math.cos(p.yaw),
    y: p.y + 23 * (1 - smooth(a)),
    landed: a === 1,
  }
}
