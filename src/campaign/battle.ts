import { approach, cityAge, elapsedAt, escort, type Siege, type War, stations } from './state.ts'
import { city, cityLevel, burrows, under } from '../landmarks.ts'
import { cellSeed, clamp, mix, rand, smooth } from '../geography.ts'
import type { Direction } from '../cycle.ts'
import type { Place } from './atlas.ts'

const rise = (x: number, a: number, b: number) => smooth(clamp((x - a) / (b - a)))
const tau = 2 * Math.PI
export const aircraftCount = 312,
  battalions = 32,
  ranks = 32
export const pairs = battalions * ranks
export const surface = cityLevel + 0.02
export type Side = 'hawk' | 'iron' | 'legion' | 'tribes'
export const hostileSide = (team: Side) => team === 'iron' || team === 'legion'
export type AirPose = Direction & {
  id: string
  yaw: number
  bank: number
  pitch: number
  team: Side
  scale: number
  wreck: number
}
export const stationAt = (i: number) => stations[i % stations.length]
export function battleKey(w: War) {
  return w.rallyAt === undefined ? 'inv' : 'lib'
}

// Relative battle time governs strategic movement. Fine motion continues
// while the army is waiting for an order from a player at a standard.
export function battleClock(w: War, t: number) {
  const age = cityAge(w, t)
  const reverse = w.rallyAt !== undefined
  return {
    age,
    w,
    now: t - (w.rallyAt ?? w.invasion),
    reverse,
    key: battleKey(w),
    active: age >= 0 && (reverse ? !w.victory || t < w.victory + 25 : t < w.occupied + 10),
  }
}
export type Clock = ReturnType<typeof battleClock>
// The returning army takes each district on command. The guard stays
// ahead of the last captured standard, even if the player needs time
// to regroup. Transports carry one whole file group per flight.
const liberation = [
  { front: 515, start: 2 },
  { front: 377, start: 67 },
  { front: 240, start: 136 },
  { front: 111, start: 174 },
]
const landingZones = liberation.map((_, i) => ({ front: 462 - 118 * i, start: 55 + 22 * i }))
export const columnAt = (reverse: boolean, wave: number) => (reverse ? liberation : landingZones)[wave]
const planes = Array.from({ length: aircraftCount }, (_, i) => {
  const dice = rand(cellSeed(4752, i, 81))
  return {
    offset: dice(),
    drift: dice(),
    phase: dice() * tau,
    bank: dice() - 0.5,
    h: dice(),
    crash: dice(),
    wave: dice(),
  }
})
export function flightLine(c: Clock, i: number): AirPose | undefined {
  const { age, now, reverse, key } = c
  const { offset, drift, phase, h, bank, crash, wave } = planes[i]
  const attacker = i < 224,
    landing = attacker && i < 24
  const team: Side = attacker
    ? reverse
      ? 'tribes'
      : i % 4
        ? 'iron'
        : 'legion'
    : reverse
      ? 'iron'
      : 'hawk'
  const wing = Math.floor((i % 224) / 8),
    lane = (i % 8) - 3.5
  const waveNumber = Math.floor(i / 6)
  const launch = attacker
    ? landing
      ? reverse
        ? liberation[waveNumber].start
        : 19 + waveNumber * 22
      : 2 + (wing % 6) * 7.7
    : 11 + offset * 44
  if (attacker && age < launch) return
  const tail = (reverse ? 25 : 0) + (attacker ? 172 + crash * 48 : 52 + crash * 136)
  const lost = !attacker || (!landing && wave < 0.245)
  if ((lost && age > tail + 5.8) || age > 243) return
  const span = Math.max(0, age - launch)
  const incoming = rise(span, 0, landing ? 28 : 32)
  const orbit = now * (0.104 + 0.034 * h) + phase
  const escape = rise(age, (reverse ? 202 : 174) + offset * 14, reverse ? 242 : 234)
  const col = wing % 6
  const t = now * (23 + h * 18)
  const x = city.x + (attacker ? 1 : -1) * ((1 - incoming) * (1720 + col * 61) + escape * 2640)
  let u = x + (attacker ? 475 : 80) + lane * 42 + 466 * Math.sin(orbit)
  let z = city.z + (col - 2.5) * 263 + lane * 47 + 222 * Math.cos(orbit)
  let y = 157 + h * 307 + 38 * Math.cos(orbit * 2) + (1 - incoming) * 284 + escape * 690
  let yaw = attacker ? -Math.PI / 2 : Math.PI / 2,
    pitch = 0.11 * Math.cos(orbit * 2)
  if (landing) {
    // One keel on the avenue lowers each wave. Outriders screen the
    // flanks above rooftop level, then climb away before the next drop.
    const escort = i % 6,
      side = escort % 2 ? 1 : -1
    const deploy = reverse ? launch + 27 : landingZones[waveNumber].start
    const egress = rise(age, deploy + 26, deploy + 63)
    const landingX = city.x + (reverse ? liberation[waveNumber].front : 536 - 118 * waveNumber)
    u = landingX + (1 - incoming) * (1950 + 91 * escort) - egress * (926 + 168 * escort)
    z = city.z + side * (escort ? 88 + 65 * escort : 0) + side * egress * 461
    y =
      surface +
      (escort || reverse ? 147 + h * 117 : 42) +
      (1 - incoming) * 369 +
      egress * 589 +
      1.8 * Math.sin(orbit)
    yaw += side * egress * 0.5
    pitch = 0.29 * (1 - incoming) - 0.38 * egress
  } else if (!attacker && span < 19) {
    const at = stationAt(i)
    u = mix(at.x + lane * 4, u, rise(span, 2, 19))
    z = mix(at.z + drift * 21, z, rise(span, 2, 19))
    y = mix(surface + 3 + Math.floor((i - 224) / 15) * 2, y, rise(span, 0, 17))
    if (age < launch && i < 292) return
  } else {
    const turn = rise(span, 18, 30)
    yaw = mix(yaw, orbit + Math.PI / 2, turn)
    u += 12 * Math.cos(t * 0.013)
  }
  const wreck = lost ? Math.max(0, now - elapsedAt(c.w, tail)) : 0
  if (wreck > 5.8) return
  return {
    id: key + '-air-' + i,
    x: u,
    y: Math.max(11, y - 19 * wreck * wreck),
    z,
    yaw,
    pitch: pitch + wreck * 0.28,
    bank: 0.42 * bank * Math.sin(orbit) + 1.62 * wreck,
    team,
    scale: landing ? 3.7 : 0.84 + offset * 0.55,
    wreck,
  }
}

// The victory escort peels off over the gate. Its bearings and relative
// velocity feed the sound mix and the rendered formation together.
export function flyover(elapsed: number, wing: number, lane: number) {
  const path = elapsed - 3.41 * wing - Math.abs(lane) * 0.361
  return {
    path,
    x: city.x - 415 + 95 * path,
    y: 285 - 176 * rise(path, 2.61, 5.86) + 99 * rise(path, 7, 11.5),
    z: city.z + 25 * lane + 64 * (wing - 1),
  }
}

// Infantry share a front and a clock. Pairs advance in uneven files,
// exchange blows, then break through if the opposing line drops. A player
// kill is authoritative and overrides the formation's expected casualty.
const files = Array.from({ length: pairs }, (_, i) => {
  const dice = rand(cellSeed(415, i, 153))
  return { a: dice(), b: dice(), c: dice(), d: dice(), e: dice(), f: dice() }
})
export type Fighter = Direction & {
  id: string
  team: Side
  yaw: number
  pace: number
  swing: number
  fall: number
  guard: number
  stride: number
}
export function infantry(
  c: Clock,
  w: War,
  i: number,
  incoming: boolean,
  t: number,
  showReserves = false,
): Fighter | undefined {
  const { age, now, key, reverse } = c
  const { a, b, c: j, d, e, f } = files[i]
  const unit = Math.floor(i / ranks)
  const line = unit % 8
  const wave = Math.floor(unit / 8)
  const file = i % ranks
  const { front, start: arrive } = columnAt(reverse, wave)
  const entry = arrive + line * (reverse ? 1.18 : 1.7) + a * 5.5
  const staging = reverse && incoming && age < entry
  if (age < (incoming ? entry : 0) && !(staging && showReserves && age >= 0)) return
  const transport = !reverse ? w.casualties[key + '-air-' + wave * 6] : undefined
  const cutOff = transport !== undefined && transport <= w.invasion + entry
  if (incoming && cutOff) return
  const meet = entry + 19 + b * 6
  const fight = rise(age, meet - 1, meet)
  const finish = meet + 5 + 16 * j
  const sign = incoming ? 1 : -1
  const victorious = incoming ? d > 0.21 : d <= 0.21
  const index = 2 * i + Number(incoming)
  const id = key + '-troop-' + index
  const dazed = w.dazzled?.battle === key && w.dazzled.until[index] > now
  const rival = key + '-troop-' + (2 * i + Number(!incoming))
  const lostAt = w.casualties[id]
  const enemyLost = cutOff ? w.invasion + meet : w.casualties[rival]
  const since = now - elapsedAt(w, finish)
  // Isolated defenders win individual duels but are outflanked by
  // reinforcements. They cannot camp at a captured standard forever.
  const counter = incoming || enemyLost !== undefined ? -1 : since - 10 - j * 6
  const fell =
    lostAt !== undefined ? t - lostAt : victorious || enemyLost !== undefined ? counter : since
  if (fell > 19) return
  const fall = rise(fell, 0, 0.67)
  const departure = incoming ? (reverse ? entry : entry + 6) : meet - 19
  const stage = clamp((age - departure) / (meet - departure))
  const away = 1 - stage
  const breakout = enemyLost !== undefined ? Math.min(t - enemyLost, now - elapsedAt(w, meet)) : since
  const advance = clamp(breakout / (incoming ? 25 : 17))
  const retreat = rise(breakout, 18, 30)
  if (!incoming && enemyLost !== undefined && retreat >= 1) return
  const swingPhase = (now * 1.12 + e + Number(incoming) * 0.48) % 1
  const engaged = fight > 0 && advance === 0 && fell <= 0
  // Breakthrough attacks have a visible wind-up and a short contact
  // window. The host uses this same pose for the reach of the blade.
  const cutting = fell < 0 && ((age >= meet - 10 && fight === 0) || (advance > 0 && advance < 1))
  const swing = dazed
    ? 0
    : engaged
      ? Math.sin(Math.PI * swingPhase) ** 4
      : cutting
        ? Math.sin(Math.PI * ((now * 0.71 + e) % 1)) ** 14
        : 0
  const side = line < 4 ? -1 : 1
  const lane = (line - 3.5) * 4.06 + side * 1.1 + ((file % 3) - 1) * 1.15 + (f - 0.5) * 0.71
  const stagger = (Math.floor(file / 3) - 5) * 2.41 + a * 1.2
  const gap = 0.88 + 0.28 * Math.cos(now * 2.3 + e * tau) - 0.31 * swing
  // The southern army is already on foot. The reserves move up the
  // avenue behind the previous wave and wait at the banners. Once
  // released, the same soldiers keep their identities and positions.
  const start = incoming ? (reverse ? 128 + 10 * b : 69 + 11 * b) : 73 + 7 * a
  const ranksAt = [0, 19, 67, 98][wave] + (wave ? line * 0.47 + a * 3 : 0)
  if (staging && age < ranksAt) return
  const stagingTime = [0, 30, 48, 66][wave]
  const toLine = wave && staging ? clamp((age - ranksAt) / stagingTime) : 1
  const fromGate = staging ? (666 + 4 * b - front - start) * (1 - toLine) : 0
  const march = incoming ? (wave === 3 ? 64 : 99) : reverse ? 12 + 13 * f : 54
  const moving = fell <= 0 ? advance : clamp((breakout - fell) / (incoming ? 25 : 17))
  const forward = sign * (gap + away * start - moving * march) + fromGate
  const x = city.x + front + stagger + forward
  const spread = !incoming && reverse ? rise(breakout, 0, 6) : rise(breakout, 8, 24)
  const marching = (toLine > 0 && toLine < 1) || (stage > 0 && stage < 1) || (advance > 0 && advance < 1)
  const wings = side * (7.3 + Math.abs(lane) * 0.69)
  const z =
    city.z +
    mix(lane, wings, spread) +
    sign * (away * 2.2 * (a - 0.5) + 0.162 * Math.sin(now * 1.9 + f * tau))
  const lift = incoming && !reverse ? (1 - rise(age, entry, entry + 6)) * 34 : 0
  const team: Side = incoming
    ? reverse
      ? 'tribes'
      : line % 3 === 0
        ? 'legion'
        : 'iron'
    : reverse
      ? 'iron'
      : 'hawk'
  if (incoming && !reverse && lift > 0) {
    // The centreline of the troop bay is narrower than the line on
    // the ground. Fan out in the last metres of the suspensor descent.
    const ship = flightLine(c, wave * 6)
    if (ship) {
      const s = smooth(lift / 34)
      return {
        x: mix(x, ship.x + stagger * 0.43, s),
        z: mix(z, ship.z + lane * 0.32, s),
        y: mix(surface, ship.y - 9, lift / 34),
        yaw: -Math.PI / 2,
        pace: 0,
        id,
        team,
        swing: 0,
        fall,
        guard: 0,
        stride: now + f * tau,
      }
    }
  }
  const watch = !marching && advance >= 1 && fell < 0
  const yaw =
    (-sign * Math.PI) / 2 +
    Math.sin(now + e * 14) * 0.15 -
    (watch ? sign * side * (0.93 + 0.32 * Math.sin(now * 0.71 + a * 11)) : 0)
  return {
    x,
    z,
    y: surface + lift,
    yaw,
    pace: marching && !lift && fell < 0 ? 1 : 0,
    id,
    team,
    swing,
    fall,
    guard: dazed ? 1.32 : engaged && swingPhase < 0.24 ? 1 : 0,
    stride: now * 10.9 + f * tau,
  }
}

export type Shot = {
  from: Direction
  to: Direction
  start: number
  duration: number
  gun: boolean
  index: number
  ship: string
}
export const shotInterval = 0.35
export const stationFall = (i: number) => 38 + 27 * i
export function batteryAim(p: Place, target: Direction, index: number) {
  const dx = target.x - p.x,
    dz = target.z - (p.z - 1.31)
  const y = cityLevel + 5.68
  const yaw = Math.atan2(dx, dz)
  const pitch = -Math.atan2(target.y - y, Math.hypot(dx, dz))
  const reach = 15.13 * Math.cos(pitch)
  const side = index % 2 ? 1.41 : -1.41
  return {
    yaw,
    pitch,
    muzzle: {
      x: p.x + Math.sin(yaw) * reach + Math.cos(yaw) * side,
      y: y - 15.13 * Math.sin(pitch),
      z: p.z - 1.31 + Math.cos(yaw) * reach - Math.sin(yaw) * side,
    },
  }
}
export function barrage(c: Clock, index: number): Shot | undefined {
  const start = index * shotInterval
  const { w } = c
  const origin = w.rallyAt ?? w.invasion
  const age = cityAge(w, origin + start)
  if (age < 22 || age > 188) return
  const j = (index * 19) % aircraftCount
  const gun = index % 3 === 1
  // Aim ahead of moving craft, then leave the projectile in flight.
  const trackTime = start + (gun ? 1.12 : 0)
  const flight = flightLine(
    { ...c, age: cityAge(w, origin + trackTime), now: trackTime },
    gun ? 29 + (j % 191) : 24 + (j % 199),
  )
  if (!flight || flight.wreck) return
  if (gun && age > stationFall((index * 7) % stations.length)) return
  const p = stationAt(index * 7)
  const r = files[index % pairs]
  const target = {
    x: p.x + (r.a - 0.5) * (index % 7 ? 55 : 3),
    y: surface + 2,
    z: p.z + (r.b - 0.5) * (index % 7 ? 39 : 3),
  }
  return {
    index,
    start,
    gun,
    from: gun ? batteryAim(p, flight, index).muzzle : flight,
    to: gun ? flight : target,
    duration: gun ? 1.12 : 2.75 + r.d,
    ship: flight.id,
  }
}
// The procedural ridgeline behind each gate varies wildly from one seed
// to the next. Walk back from the approach until a bank has a target on
// the rock face. Record twelve aim points once, including for late joiners.
export function cliffTargets(s: Siege, height: (x: number, z: number) => number) {
  const b = burrows[s.index]
  return [77, -65, 51, -82, 0, 65, -24, -62, 81, 31, -54, 0].map((x, i) => {
    const u = files[i + 75]
    // The ravine has narrow shoulders, then a pair of high escarpments.
    // Trace along the approach so we strike the first exposed face.
    const distance = x === 0 ? 105 : Math.abs(x) < 52 ? 85 : 7
    const end = under(b, x, -distance)
    const h = height(end.x, end.z)
    const y = x === 0 ? h : Math.min(224, Math.max(22, h * (0.42 + 0.43 * u.c)))
    for (let d = 180; d >= distance; d -= 4) {
      const p = under(b, x, -d)
      if (height(p.x, p.z) >= y || d - distance < 4) {
        return { ...under(b, x, -d - 6), y: Math.round(Math.min(y, height(p.x, p.z))) + 3 }
      }
    }
    return { ...end, y }
  })
}

// Local coordinates of the fourteen under-bow tubes on the monitor.
export const muzzle = (side: number, n: number) => ({ x: side * (3.83 + n * 4.44), y: -25, z: 108.35 })

function volley(s: Siege, i: number) {
  const b = burrows[s.index],
    r = files[i % pairs]
  const bank = i % 7,
    group = Math.floor(i / 7),
    side = bank % 2 ? 1 : -1
  const start = 27 + group * 4.7 + bank * 0.091
  const ship = approach(s, s.at + start)
  const u = muzzle(side, (bank * 3 + group) % 7)
  const a = Math.sin(ship.yaw),
    c = Math.cos(ship.yaw)
  const aim = s.faces?.[group] ?? { ...under(b, 0, -117), y: b.level + 29 }
  return {
    start,
    from: { x: ship.x + u.z * a + u.x * c, y: ship.y + u.y, z: ship.z + u.z * c - u.x * a },
    to: {
      x: aim.x + side * (3 + bank * 2) * b.turn,
      y: aim.y + 27 * r.b - 3,
      z: aim.z - (r.c * 7 + 2) * b.turn,
    },
    duration: 1.86 + r.e * 0.18,
  }
}
export const salvoCount = (s: Siege) => (s.support ? 126 : 84)
// Follow the flagship with a stand-off wing after two failed sorties.
// Bringing down the lead still buys a last escape interval. Shells
// already in flight neither teleport nor disappear when a ship falls.
export function siegeShot(s: Siege, i: number) {
  const b = burrows[s.index],
    v = volley(s, i % 84)
  if (i < 84) {
    if (s.at + v.start < (s.sunk ?? s.stopped ?? s.recalled ?? Infinity)) return v
    return
  }
  const k = i - 84,
    bank = k % 6,
    side = k % 2 ? 1 : -1
  const ready = 30 + Math.floor(k / 6) * 7.8 + bank * 0.26
  const start = ready + (s.sunk !== undefined && ready + s.at >= s.sunk ? 32 : 0)
  if (s.recalled !== undefined && s.at + start >= s.recalled) return
  const ship = escort(s, s.at + start, side)
  const tube = muzzle(side, bank),
    a = Math.sin(ship.yaw),
    c = Math.cos(ship.yaw)
  return {
    start,
    from: {
      x: ship.x + (tube.z * a + tube.x * c) * 2.07,
      y: ship.y + tube.y * 2.07,
      z: ship.z + (tube.z * c - tube.x * a) * 2.07,
    },
    to: v.to,
    duration: v.duration + 2.6,
  }
}
export function tracer(a: Direction, b: Direction, k: number, arc = 0) {
  return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) + 4 * arc * k * (1 - k), z: mix(a.z, b.z, k) }
}
export function nearCourt(p: Place, pad: number) {
  return Math.abs(p.x - city.x - 250) < 330 + pad && Math.abs(p.z - city.z) < 40 + pad
}
