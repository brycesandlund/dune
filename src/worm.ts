import { cellSeed, clamp, mix, rand, smooth } from './geography.ts'
import type { Person } from './people/patrol.ts'
import { STEP, type Terrain } from './terrain.ts'

type Ground = Pick<Terrain, 'conditions' | 'sample'>
type Surface = Pick<ReturnType<Terrain['conditions']>, 'worm' | 'drum' | 'rock'>
type Traveller = {
  x: number
  z: number
  yaw: number
  airborne: boolean
  free: boolean
  mounted?: boolean
}

export const maxWormRadius = 225
export const riderPitch = 0.221
// Keep one approach available for movement even with every stake planted.
export const maxWorms = 6
export const sandwalkNoise = 0.1
export const encounterRate = 0.18
const maxThumpers = maxWorms - 1
// Up to 450 m to a crawler plus its remaining cut, within the 3.2 km charge budget.
const maxRunout = 560

export interface Hooks {
  time: number
  side: number
  roll: number
  speed: number
  exit: number
  across: number
  back: number
  height: number
  turn: number
  tilt: number
  // Vertical command in radii. An upward cast is a single arc,
  // even when the rider keeps the key down through touchdown.
  heave?: number
  arc?: number
  raised?: boolean
  secured?: boolean
  spilled?: boolean
}
export interface Charge {
  hooks?: Hooks
  x: number
  z: number
  dx: number
  dz: number
  radius: number
  speed: number
  age: number
  remaining: number
  locked: boolean
  dive: number
  // Pre-existing checkpoints have neither field and resume a straight run.
  strikeAt?: number
  below?: boolean
  thumper?: boolean
  // Metres from the planted stake to the committed strike along this line.
  runout?: number
  harvest?: boolean
  trackingCutter?: boolean
}
export const stakeDistance = (w: Charge) => w.remaining - (w.runout ?? 0)
type Lure = (seconds: number) => { x: number; z: number }
export interface WormState {
  pressure: number
  count: number
  charges: Charge[]
}
type LegacyState = {
  pressure: number
  count: number
  cooldown: number
  charge: Charge | null
}
export type WormCheckpoint = WormState | LegacyState

function activeCharges(state: WormCheckpoint) {
  if ('charges' in state) return state.charges
  return state.charge === null ? [] : [state.charge]
}

// Server checkpoints store metres, not a reference to the current terrain
// window. The same moving front survives streaming and page reloads.
export function validWorm(s: WormCheckpoint, hasThumper = true) {
  if (
    !s ||
    !Number.isFinite(s.pressure) ||
    s.pressure < 0 ||
    s.pressure > 1 ||
    !Number.isSafeInteger(s.count) ||
    s.count < 0
  )
    return false
  if ('charges' in s) {
    if ('charge' in s || !Array.isArray(s.charges)) return false
  } else if (!Number.isFinite(s.cooldown) || s.cooldown < 0 || s.cooldown > 30) return false
  const charges = activeCharges(s)
  return (
    charges.length <= Math.min(s.count, maxWorms) &&
    charges.every(validCharge) &&
    charges.filter((w) => w.hooks).length <= 1 &&
    charges.filter((w) => w.thumper).length <= (hasThumper ? maxThumpers : 0)
  )
}

function validCharge(w: Charge) {
  return (
    !!w &&
    (w.hooks === undefined ||
      (!!w.hooks &&
        w.locked &&
        !w.below &&
        [
          w.hooks.time,
          w.hooks.side,
          w.hooks.roll,
          w.hooks.speed,
          w.hooks.exit,
          w.hooks.across,
          w.hooks.back,
          w.hooks.height,
          w.hooks.turn,
          w.hooks.tilt,
        ].every(Number.isFinite) &&
        (w.hooks.spilled === undefined || (w.hooks.spilled === true && w.hooks.exit > 0)) &&
        Math.abs(w.hooks.back) <= 1.54 * w.radius &&
        Math.abs(w.hooks.across) <= 1.38 * w.radius + 2 &&
        Math.abs(w.hooks.turn) <= Math.PI &&
        // A cast looking straight up or down can rotate the view through the horizon.
        Math.abs(w.hooks.tilt - riderPitch) <= 1.541 &&
        Math.abs(w.hooks.height) < 4000 &&
        Math.abs(w.hooks.side) === 1 &&
        Math.abs(w.hooks.roll) <= 1.3 &&
        Math.abs(w.hooks.speed) < 9 &&
        w.hooks.time >= 0 &&
        w.hooks.time < 86400 &&
        Math.abs(w.hooks.heave ?? 0) <= 4 &&
        Math.abs(w.hooks.arc ?? 0) <= 1 &&
        w.hooks.exit >= 0 &&
        w.hooks.exit <= 2)) &&
    [w.x, w.z, w.dx, w.dz, w.age, w.radius, w.speed, w.remaining].every(Number.isFinite) &&
    Math.abs(w.x) < 1003500 &&
    Math.abs(w.z) < 1003500 &&
    Math.abs(Math.hypot(w.dx, w.dz) - 1) < 0.001 &&
    w.radius >= 8 &&
    w.radius <= maxWormRadius &&
    w.speed >= 8 &&
    w.speed <= 64 &&
    w.age >= 0 &&
    w.age <= (w.hooks ? 86400 : 340) &&
    Math.abs(w.remaining) < 3200 &&
    (w.strikeAt === undefined ||
      (Number.isFinite(w.strikeAt) && w.strikeAt >= 20 && w.strikeAt <= 300)) &&
    (w.below === undefined || typeof w.below === 'boolean') &&
    (w.thumper === undefined || typeof w.thumper === 'boolean') &&
    (w.runout === undefined ||
      (w.thumper === true && Number.isFinite(w.runout) && w.runout > 0 && w.runout <= maxRunout)) &&
    (w.harvest === undefined || (w.harvest === true && !w.thumper && w.below === true)) &&
    (w.trackingCutter === undefined || (w.trackingCutter === true && !w.harvest && !w.thumper)) &&
    typeof w.locked === 'boolean' &&
    Number.isFinite(w.dive) &&
    w.dive >= 0 &&
    w.dive <= 2.1
  )
}

// Seconds of actual movement, weighted by substrate and force. Stopping
// breaks the rhythm. A hard landing is an impulse even at zero speed.
export function disturbance(surface: Surface, speed: number, landing: number, dt: number) {
  const { worm, drum, rock } = surface
  if (rock || worm < 0.55) return -dt * 0.22
  const transmission = 0.36 + 0.64 * smooth((worm - 0.55) / 0.45)
  const noise = speed < 0.35 ? 0 : speed < 1.9 ? 0.18 : speed < 4 ? 1 : 1.92
  const step = noise ? dt * noise * (1 / 44 + drum * 0.31) : -dt / 14
  return transmission * (step + clamp(landing / 3.65) * (0.089 + drum * 0.85))
}

// The last run has a fixed bearing. Giants can cover it faster than a
// sprinter can cross the mouth. Diving strikes retain their own warning.
const lockRange = ({ below, speed, radius }: Pick<Charge, 'below' | 'speed' | 'radius'>) =>
  below
    ? // Allow the approaching mound to subside (1.5 s) before the full
      // upstroke, even on a giant. The target time stays the same.
      speed * Math.max(Math.min(14, 6.1 + radius * 0.05), 1.5 + 2.22 * biteScale(radius))
    : 78 + radius * 3.05 + Math.max(0, radius - 100) * 1.6
// Scale the surface stroke like a pendulum. Contact stays at t=0, so
// the travel clock, fixed target and existing checkpoints keep their meaning.
export function biteScale(r: number) {
  const swing = 1.33 + 0.29 * Math.sqrt(Math.max(0, r - 8))
  // The widest rims fold more slowly. Keep the jaw, the sinking bed and
  // anything trapped inside on one clock, with no pause at the crest.
  return swing * (1 + 0.1 * smooth(clamp((r - 48) / 74)))
}
export const bitePhase = (elapsed: number, r: number) => elapsed / biteScale(r)
const endOfStroke = 4.35
const lastBite = 0.93
// A late arrival can step onto the inside of an already closing rim.
// Fit the pull, muffling and blackout into the part of the stroke left.
export function swallowDuration(w: Charge) {
  const scale = biteScale(w.radius)
  const entry = clamp(-w.remaining / (w.speed * scale), 0, lastBite)
  return scale * (1.27 - entry)
}
const wakeLength = (r: number) => Math.max(110, 5 * r)

// Stalking time and final charge speed are separate. Keep long sightlines
// for the largest worms and cover the open desert at a faster cruise.
const sizeFactor = (radius: number) => clamp((radius - 9) / 66)
const approachDistance = (size: number, variation: number) =>
  555 + 1730 * size ** 1.32 + variation * (136 + 200 * size)

function radiusRoll(random: () => number, strength = 1) {
  const band = random() ** (1 / strength)
  return band < 0.1
    ? 9 + random() * 5
    : band < 0.28
      ? 14 + random() * 11
      : band < 0.59
        ? 25 + random() * 21
        : band < 0.97
          ? 46 + random() * 29
          : 75 + (maxWormRadius - 75) * random() ** 1.4
}

function profile(random: () => number, diameter?: number, forRiding = false, strength = 1) {
  const r =
    diameter === undefined
      ? radiusRoll(random, strength)
      : mix(Math.max(9, diameter * 0.42), Math.min(maxWormRadius, diameter * 0.58), random())
  const size = sizeFactor(r)
  const below = random() < 0.27 + 0.13 * size && !forRiding
  const speed = 19 + random() * 3 - 3 * size
  const distance = approachDistance(size, random())
  const seconds = 25 + random() * 12 + (40 + random() * 27) * size ** 1.4
  return {
    radius: r,
    below,
    speed: below ? speed : speed + (12 + random() * 33) * size ** 1.3,
    distance,
    seconds,
  }
}

const pan = { start: { x: -65, z: 310, yaw: -1.66, pitch: -0.095 }, bearing: -1.565 }
// The drum-sand crest faces a continuous deep-sand corridor on seed 7109.
const ridge = { x: 5558, z: 16, yaw: -2.199, pitch: 0.086 }
export const encounters = {
  breach: { ...pan, radius: 19, below: false, speed: 21, distance: 565, seconds: 29 },
  // The westward crossing from the short test pan runs under Arrakeen.
  // Face southeast from a dune above a long, uninterrupted sand bed.
  colossus: {
    start: { x: 599, z: -416, yaw: (5 * Math.PI) / 6, pitch: -0.095 },
    bearing: (5 * Math.PI) / 6,
    radius: 74,
    below: false,
    speed: 56,
    distance: 2350,
    seconds: 69,
  },
  sinkhole: { ...pan, radius: 52, below: true, speed: 20, distance: 705, seconds: 36 },
  overlook: {
    start: ridge,
    bearing: ridge.yaw,
    radius: maxWormRadius,
    below: false,
    speed: 56,
    distance: approachDistance(1, 1),
    seconds: 80,
  },
}
export type Encounter = keyof typeof encounters

function course(
  ground: Ground,
  p: Pick<Traveller, 'x' | 'z'>,
  bearing: number,
  distance: number,
  radius: number,
) {
  const dx = Math.sin(bearing),
    dz = Math.cos(bearing)
  const eye = ground.sample(p.x, p.z) + 1.7
  let horizon = -Infinity,
    visible = 0,
    depth = 0
  const samples = Math.max(64, Math.ceil(distance / 14))
  for (let i = 1; i <= samples; i++) {
    const d = (distance * i) / samples
    const x = p.x + dx * d,
      z = p.z + dz * d
    const bed = ground.conditions(x, z)
    if (bed.rock || bed.worm < 0.22) return -Infinity
    const elevation = (ground.sample(x, z) - eye) / d
    if (i > samples * 0.2 && elevation + (3.6 * radius) / d > horizon)
      visible += i > samples * 0.8 ? 3 : 1
    horizon = Math.max(elevation, horizon)
    depth += bed.worm
  }
  return ((visible + depth * 0.36) * 64) / samples
}

// The player selects the direction of travel. Trace back from the stake
// for a spawn, and forward along the very same line for a second vibration.
function thumperCourse(
  ground: Ground,
  stake: Traveller,
  random: () => number,
  desired: number,
  lock: number,
  target?: { x: number; z: number },
) {
  const x = target ? target.x - stake.x : 0,
    z = target ? target.z - stake.z : 0
  const aim = Math.atan2(x, z) - stake.yaw
  const spread = Math.PI / 12
  const lead = clamp(Math.atan2(Math.sin(aim), Math.cos(aim)), (-spread * 2) / 3, (spread * 2) / 3)
  const open = (dx: number, dz: number, length: number) => {
    // Reject obstructed bearings cheaply before checking individual cells.
    for (const spacing of [12, STEP]) {
      const steps = Math.ceil(length / spacing)
      for (let i = 1; i <= steps; i++) {
        const d = (length * i) / steps
        const bed = ground.conditions(stake.x + d * dx, stake.z + d * dz, true)
        if (bed.rock || bed.worm < 0.22) return false
      }
    }
    return true
  }
  for (const length of [desired, desired * 0.8, desired * 0.6, Math.min(820, desired * 0.46), 0]) {
    for (let i = 0; i < 24; i++) {
      // Prefer open sand near the predicted crossing, with some scatter.
      // A narrow pass can still use the rest of the normal ±15° fan.
      const jitter = (2 * random() - 1) * spread
      const heading = stake.yaw + (target && i < 12 ? lead + jitter / 3 : jitter)
      const dx = Math.sin(heading),
        dz = Math.cos(heading)
      const runout = clamp(x * dx + z * dz, 0, maxRunout)
      const minimum = Math.max(255, lock + 50 - runout)
      if (length && length < minimum) continue
      const distance = length || minimum
      if (open(dx, dz, runout) && open(-dx, -dz, distance))
        return { bearing: heading + Math.PI, distance, runout }
    }
  }
}

// Use the same closing speed for travel and the sound of the moving head.
function chargeSpeed(w: Charge, dt: number) {
  let velocity = w.speed
  if (!w.locked && w.strikeAt !== undefined) {
    const lock = lockRange(w)
    const cruising = w.strikeAt - w.age - lock / w.speed
    const needed = (w.remaining - lock) / Math.max(dt, cruising)
    const surge = w.below ? 5 : 2.2
    velocity = clamp(
      Math.max(needed, (w.remaining - 2650) * 0.17, w.speed * (1 - clamp(cruising / surge))),
      // A blocked bearing can leave only a few metres of stalking room.
      // Don't spread that short approach across a giant's full deadline.
      6 + 12 * sizeFactor(w.radius),
      // A diving worm has a slower final approach. Leave it enough
      // cruising speed to reach its dive point before it commits.
      Math.max(50, w.speed),
    )
  }
  // Legacy checkpoints can still have a five-minute pursuit in progress.
  if (w.locked && w.remaining > 0 && w.age > 240) {
    const minimum = w.remaining / Math.max(dt, 300 - w.age)
    velocity = clamp(minimum + (w.below ? 0 : 7.2), velocity, Math.max(32, w.speed))
  }
  if (w.hooks?.arc) velocity *= 1 + 0.46 * Math.sin(Math.PI * w.hooks.arc) ** 2
  return velocity
}

// Seconds to the mouth reaching its target. The cruise may be much slower
// than the final run, or shorter than the initial estimate on cramped sand.
export function secondsToStrike(w: Charge) {
  const cruise = w.locked ? 0 : Math.max(0, w.remaining - lockRange(w))
  const lip = w.below ? 0 : 0.08 * w.radius
  return cruise / chargeSpeed(w, 1 / 60) + (w.remaining - cruise - lip) / w.speed
}

export class Worm {
  readonly state: WormState
  readonly seed: number
  caught = false
  private patrolSecond = -1
  constructor(seed: number, state?: WormCheckpoint) {
    this.seed = seed
    this.state = state
      ? { pressure: state.pressure, count: state.count, charges: activeCharges(state) }
      : { pressure: 0, count: 0, charges: [] }
  }
  // A cutter beating against deep sand can draw a strike at its pickup
  // point. The target is fixed from the start, even if the ship lifts it.
  extraction(ground: Ground, target: { x: number; z: number }, seconds: number, radius: number) {
    if (
      this.caught ||
      this.state.charges.length >= maxWorms ||
      this.state.charges.filter((w) => w.harvest).length >= 2 ||
      this.state.charges.some(
        (w) =>
          w.harvest &&
          Math.hypot(w.x + w.dx * w.remaining - target.x, w.z + w.dz * w.remaining - target.z) < 220,
      )
    )
      return false
    const bed = ground.conditions(target.x, target.z)
    if (bed.rock || bed.worm < 0.55) return false
    const speed = 19,
      remaining = seconds * speed
    // Probe a fan of bearings before committing. A protected basin may
    // have no path. Never punch a hole through a mountain to hit a cue.
    for (let i = 0; i < 24; i++) {
      const a = -Math.PI / 2 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 12
      if (!Number.isFinite(course(ground, target, a, remaining, radius))) continue
      const dx = -Math.sin(a),
        dz = -Math.cos(a)
      this.state.count++
      this.state.charges.push({
        x: target.x - dx * remaining,
        z: target.z - dz * remaining,
        dx,
        dz,
        radius,
        speed,
        age: 0,
        below: true,
        harvest: true,
        remaining,
        locked: false,
        dive: 0,
      })
      return true
    }
    return false
  }
  plant(ground: Ground, p: Traveller, diameter: number, lure?: Lure, forRiding = false) {
    const { charges } = this.state
    if (this.caught || charges.length >= maxWorms) return 'All worm approaches active'
    if (charges.filter((w) => w.thumper).length >= maxThumpers) return 'All thumpers active'
    if (p.free || p.mounted || p.airborne) return 'Plant the thumper on foot'
    if (!Number.isFinite(diameter) || diameter < 20 || diameter > 2 * maxWormRadius)
      return 'Invalid diameter'
    const target = { ...p, x: p.x + Math.sin(p.yaw) * 1.5, z: p.z + Math.cos(p.yaw) * 1.5 }
    const bed = ground.conditions(target.x, target.z)
    if (bed.rock || bed.worm < 0.55) return 'Move onto deep sand'
    if (!this.start(ground, target, undefined, diameter, lure, forRiding))
      return 'No clear sand route · Check behind you or try another bearing'
  }
  summon(ground: Ground, p: Traveller, preview?: Encounter, strength = 1) {
    if (this.caught || this.state.charges.length >= maxWorms) return false
    return this.start(ground, p, preview, undefined, undefined, false, strength)
  }
  private start(
    ground: Ground,
    p: Traveller,
    preview?: Encounter,
    diameter?: number,
    lure?: Lure,
    forRiding = false,
    strength = 1,
  ) {
    const state = this.state
    const rng = rand(cellSeed(this.seed ^ 3791, state.count, 7))
    const bait = diameter !== undefined
    const {
      radius,
      below,
      speed,
      seconds,
      distance: desired,
    } = preview ? encounters[preview] : profile(rng, diameter, forRiding, strength)
    let best = -Infinity
    let bearing = p.yaw,
      distance = 0,
      runout = 0
    // A narrow valley can force a shorter route. Never start a giant
    // already on top of a player or route it through exposed rock.
    if (preview) {
      bearing = encounters[preview].bearing
      distance = desired
    } else if (bait) {
      const route = thumperCourse(
        ground,
        p,
        rng,
        desired,
        lockRange({ below, speed, radius }),
        lure?.(seconds),
      )
      if (!route) return false
      bearing = route.bearing
      distance = route.distance
      runout = route.runout
    } else {
      const minimum = lockRange({ below, speed, radius }) + 50
      for (const length of [
        desired,
        desired * 0.8,
        desired * 0.6,
        Math.min(820, desired * 0.46),
        Math.max(minimum, 255),
      ]) {
        if (length < minimum) continue
        for (let i = 0; i < 24; i++) {
          const offset = (i % 2 ? 1 : -1) * (0.06 + i * 0.128 + rng() * 0.09)
          const heading = p.yaw + offset
          let value = course(ground, p, heading, length, radius) - 15 * Math.abs(offset)
          // Spread natural approaches across the open sand. A narrow pass
          // can still admit a second worm along the same route.
          if (value > best) {
            const sx = Math.sin(heading),
              sz = Math.cos(heading)
            for (const other of state.charges) {
              if (other.dive || other.remaining <= 0) continue
              const alignment = -sx * other.dx - sz * other.dz
              value -= 90 * Math.max(0, alignment - 0.5)
            }
          }
          if (value > best) {
            best = value
            bearing = heading
            distance = length
          }
        }
        if (distance) break
      }
    }
    if (!distance) return false
    const dx = -Math.sin(bearing),
      dz = -Math.cos(bearing)
    state.count++
    state.charges.push({
      x: p.x - distance * dx,
      z: p.z - distance * dz,
      dx,
      dz,
      radius,
      speed,
      age: 0,
      strikeAt: seconds,
      below,
      thumper: bait,
      ...(runout > 0 ? { runout } : {}),
      remaining: distance + runout,
      locked: false,
      dive: 0,
    })
    return true
  }
  // One roll per patch of sand and simulation second, independent of
  // how many players can hear this patrol. Concentrate the sound of a
  // charge on the loudest runner. A crowd is louder than a lone scout,
  // but cannot consume every approach in one update.
  patrol(ground: Ground, people: Iterable<Person>, time: number, dt: number) {
    const second = Math.floor(time)
    const { charges } = this.state
    if (this.caught || dt <= 0 || this.patrolSecond === second) return
    this.patrolSecond = second
    if (charges.length >= maxWorms - 2) return
    const patches = new Map<number, { lead: Person; peak: number; total: number }>()
    for (const p of people) {
      if (p.hp <= 0 || p.traveller || p.speed < 0.35 || p.footing.down || p.stunned > 0) continue
      const bed = ground.conditions(p.x, p.z)
      const volume = disturbance(bed, p.speed, 0, 1)
      if (volume <= 0) continue
      const trained = p.local && !p.allied && !p.fleeing && !p.charging
      const noise = volume * (trained ? sandwalkNoise : 1)
      const id = cellSeed(this.seed, Math.round(p.x / 140), Math.round(p.z / 140))
      const patch = patches.get(id)
      if (!patch) patches.set(id, { lead: p, peak: noise, total: noise })
      else {
        patch.total += noise
        if (noise > patch.peak) {
          patch.lead = p
          patch.peak = noise
        }
      }
    }
    for (const [id, { lead, peak, total }] of patches) {
      const signal = Math.min(0.19, peak + 0.31 * (total - peak))
      if ((cellSeed(id, second, 813) >>> 0) / 4294967296 >= -Math.expm1(-encounterRate * signal))
        continue
      if (
        charges.some(
          (w) => Math.hypot(w.x + w.remaining * w.dx - lead.x, w.z + w.remaining * w.dz - lead.z) < 180,
        )
      )
        continue
      if (
        this.summon(
          ground,
          { x: lead.x, z: lead.z, yaw: lead.yaw, free: false, airborne: false },
          undefined,
          0.36 + clamp(signal * 7),
        )
      )
        break
    }
  }
  advance(
    dt: number,
    ground: Ground,
    p: Traveller,
    speed: number,
    landing = 0,
    shield = false,
    cutter?: Lure,
    sandwalk = false,
  ) {
    if (this.caught || dt <= 0) return
    const state = this.state
    // In free flight each worm keeps its last target. A jump, in
    // contrast, quiets footfalls but can still end inside a mouth.
    const bed = p.free || p.mounted ? undefined : ground.conditions(p.x, p.z)
    if (shield && bed && !bed.rock && bed.worm >= 0.55) speed = Math.max(5, speed)
    const quiet = sandwalk && !shield && landing === 0
    const { charges } = state
    for (let i = 0; i < charges.length;) {
      const w = charges[i]
      const result = advanceCharge(
        w,
        dt,
        ground,
        p,
        bed,
        quiet ? speed * sandwalkNoise : speed,
        landing,
        cutter,
      )
      if (result === 'caught') {
        // The consuming mouth owns the final camera move and death save.
        if (i > 0) {
          charges.splice(i, 1)
          charges.unshift(w)
        }
        this.caught = true
        return
      }
      if (result === 'done') charges.splice(i, 1)
      else i++
    }
    if (!bed || p.airborne) return
    const delta =
      disturbance(bed, speed, landing, dt) + (shield && !bed.rock && bed.worm >= 0.55 ? dt * 0.162 : 0)
    state.pressure = clamp(state.pressure + (delta > 0 && quiet ? sandwalkNoise * delta : delta))
    // Only spending a full charge of movement resets the pressure.
    // At capacity the next footfall can draw a worm as soon as one leaves.
    if (state.pressure >= 1 && delta > 0 && charges.length < maxWorms) {
      const source = cutter?.(0)
      state.pressure = this.summon(ground, source ? { ...p, ...source } : p) ? 0 : 0.84
    }
  }
}

// A shared charge travels once per tick. Test every walker against the
// same swept mouth, even after the intended target has gone down.
export function mouthContact(w: Charge, p: Traveller, bed: Surface | undefined, travel: number) {
  if (!w.locked || w.dive || p.free || p.mounted || (w.hooks?.heave ?? 0) > 1.06) return false
  const r = w.radius
  const forward = (p.x - w.x) * w.dx + (p.z - w.z) * w.dz + travel
  const across = (p.x - w.x) * w.dz - (p.z - w.z) * w.dx
  const elapsed = -w.remaining / w.speed
  const stroke = w.below ? bitePhase(elapsed, r) : 0
  const hit = w.below
    ? elapsed >= 0 &&
      stroke < lastBite &&
      Math.hypot(p.x - w.x - w.dx * w.remaining, p.z - w.z - w.dz * w.remaining) < r * 0.96
    : w.remaining > -2 * r &&
      forward >= -0.35 * r &&
      forward <= travel + 0.08 * r &&
      Math.abs(across) < r * 0.96
  return !!bed && !bed.rock && bed.worm >= 0.22 && hit
}

// Advance the shared path without the diagnostic camera's local death latch.
export function advanceCharge(
  w: Charge,
  dt: number,
  ground: Ground,
  p: Traveller,
  bed: Surface | undefined,
  speed: number,
  landing: number,
  cutter?: Lure,
) {
  const fixed = w.thumper || w.harvest
  const r = w.radius
  const vx = p.x - w.x,
    vz = p.z - w.z
  const range = Math.hypot(vx, vz)
  // Only fresh vibrations redirect the charge. The last few seconds
  // are ballistic, so flanking and slipping quietly away both work.
  if (!w.locked && !fixed) {
    // Lose the trail of footsteps shortly before committing to a strike.
    // Keep machinery audible and preserve the timing of the actual attack.
    const lastTrack = lockRange(w) / w.speed + 2.5
    const footsteps =
      w.remaining / w.speed > lastTrack &&
      (w.strikeAt === undefined || w.strikeAt - w.age > lastTrack) &&
      !p.airborne &&
      bed &&
      !bed.rock &&
      bed.worm >= 0.55 &&
      (landing > 0 || speed > 1.9 || (bed.drum > 0.35 && speed > 0.35))
    const machine = cutter?.((w.strikeAt ?? w.age + range / w.speed) - w.age)
    const source = machine ?? (footsteps ? p : undefined)
    if (source) {
      const tx = source.x - w.x,
        tz = source.z - w.z
      const distance = Math.hypot(tx, tz)
      if (distance < 3150) {
        const turn = Math.atan2(tx * w.dz - tz * w.dx, tx * w.dx + tz * w.dz)
        const angle = Math.atan2(w.dx, w.dz) + clamp(turn, -0.42 * dt, 0.42 * dt)
        w.dx = Math.sin(angle)
        w.dz = Math.cos(angle)
        w.remaining = distance
        w.trackingCutter = machine ? true : undefined
      }
    }
  }
  const forward = vx * w.dx + vz * w.dz
  const across = vx * w.dz - vz * w.dx
  const lock = lockRange(w)
  const cruising = (w.strikeAt ?? 0) - w.age - lock / w.speed
  if (w.remaining <= lock || (w.strikeAt !== undefined && cruising <= 0)) w.locked = true

  const travel = chargeSpeed(w, dt) * dt
  if (
    bed &&
    !fixed &&
    !w.trackingCutter &&
    w.locked &&
    !w.below &&
    w.remaining > 0 &&
    Math.abs(across) < r * 1.5 &&
    !w.dive
  ) {
    w.remaining += clamp(forward - w.remaining, -travel * 0.5, travel * 0.5)
  }
  // Once a vertical strike reaches the target, its path folds down
  // into the bed. Never sample a rock wall on the far side of the pit.
  const probe =
    w.below || (w.thumper && w.remaining > 0) ? Math.min(w.remaining, r + travel) : r + travel
  const ahead = ground.conditions(w.x + w.dx * probe, w.z + w.dz * probe)
  if (
    w.dive ||
    (ahead.rock && !w.hooks?.arc) ||
    (!w.hooks && ahead.worm < 0.15) ||
    (!w.hooks && bed && !fixed && !w.trackingCutter && range > 3000) ||
    (w.age >= 300 && w.remaining > 0)
  ) {
    w.dive += dt
    w.locked = true
  }
  w.age += dt
  const stride = travel * (1 - smooth(clamp((w.dive * w.speed) / (r * 1.5))))
  if (w.hooks) {
    // The hooks hold two rings open. Keep this section at the surface
    // while the rest of the body travels through the sand.
    const dest = -r * 0.91
    w.remaining += clamp(dest - w.remaining, -stride, stride)
  } else w.remaining -= stride
  w.x += stride * w.dx
  w.z += stride * w.dz
  // On a vertical strike x + dx*remaining is fixed once committed.
  // A player cannot drag the sinkhole along while escaping its radius.
  const elapsed = -w.remaining / w.speed
  const stroke = w.below ? bitePhase(elapsed, r) : 0
  if (mouthContact(w, p, bed, travel)) return 'caught'
  if (
    w.dive >= 2 ||
    (w.below ? stroke > endOfStroke : w.remaining < -wakeLength(r)) ||
    (!w.hooks && w.age > 335)
  )
    return 'done'
}

const ramp = (x: number) => smooth(clamp(x))

// The last stretch of an ambush is underground. Fade the travelling
// plume before switching to the fixed place where the sand liquefies.
export function breach(w: Charge, engulfed = 0) {
  const lock = lockRange(w)
  const near = ramp(1 - w.remaining / lock)
  const elapsed = -w.remaining / w.speed + engulfed
  const committed = (lock - w.remaining) / w.speed
  const radial = !!w.below && w.locked && committed >= 1.5
  const visible = (1 - ramp(w.dive / 2)) * ramp(w.age / 1.8)
  if (radial) {
    const warning = ramp((committed - 1.5) / 1.5)
    const stroke = bitePhase(elapsed, w.radius)
    const fade = visible * warning * (1 - ramp((stroke - 2.15) / (endOfStroke - 2.15)))
    // One continuous arc through the surface. The lip pulls in while
    // the crown is still rising and stays shut through the downstroke.
    const lift = Math.sin(Math.PI * clamp((stroke + 2.22) / 5.64)) ** 2
    const closure = ramp((stroke - 0.08) / 1.04)
    return {
      radial,
      near,
      lift,
      closure,
      stroke,
      fade,
      elapsed,
      impact: Math.exp(-(((stroke + 0.11) / 0.226) ** 2)) * fade,
    }
  }
  // The head clears the crest, then slams down through the surface.
  // A second, lower surge ploughs straight through the falling sand.
  const rise = ramp((1 - w.remaining / lock) / 0.4)
  const sink = ramp(-w.remaining / (4 * w.radius))
  const lift = w.below ? 0 : (1 - ramp(w.dive / 1.24)) * rise * (1 - sink)
  const fade =
    visible * (w.below ? 1 - ramp(committed / 1.5) : 1 - ramp(-w.remaining / wakeLength(w.radius)))
  const impact = w.below ? 0 : Math.exp(-(((near - 0.51) / 0.118) ** 2)) * fade * (1 - ramp(w.dive))
  return { radial, near, lift, fade, elapsed, impact, closure: 0, stroke: elapsed }
}

export function wormView(w: Charge, ground: Ground, p: Traveller, engulfed = 0) {
  const { lift, fade, near, impact, radial, elapsed, closure, stroke } = breach(w, engulfed)
  const { dx, dz, radius: r } = w
  const x = w.x + (radial ? dx * w.remaining : 0)
  const z = w.z + (radial ? dz * w.remaining : 0)
  const range = Math.hypot(x - p.x, z - p.z)
  // Keep the crown advancing above the bow wave while the lower jaw
  // ploughs into the bed. A deep dip hides the whole head behind the ridge.
  const surge = lift * (1 - ramp((near - 0.35) / 0.39))
  const height = radial
    ? ground.sample(x, z)
    : (2 * ground.sample(x, z) +
        ground.sample(x + dx * r * 0.6, z + dz * r * 0.6) +
        ground.sample(x - dx * r * 0.6, z - dz * r * 0.6)) *
      0.25
  const age = w.age + engulfed
  const heave = w.hooks?.heave ?? 0
  const vault = w.hooks?.arc ?? 0
  // Pitch up off the dune, tip over at the crest and reach for the
  // surface on the downstroke. Ducking pulls the leading ring under.
  const bow = 0.282 * Math.sin(2 * Math.PI * vault) + 0.217 * Math.min(heave, 0)
  const splash = vault ? ramp((vault - 0.79) / 0.2) : 0
  const y = radial
    ? height + r * (-1.17 + 1.37 * lift)
    : height + r * (-1.37 + lift * 1.52 + surge * 0.83 + 0.038 * Math.sin(age * 2.4) + heave)
  // Distance to the rim matters more than distance to a giant's centre.
  const clearance = Math.max(0, range - r)
  const proximity = ramp(1 - clearance / 42)
  const shake =
    fade * proximity * (radial ? ramp((elapsed + 2.5) / 2.3) : 1) * mix(0.21, 0.36, clamp(r / 75))
  return {
    x,
    y,
    z,
    dx,
    dz,
    r,
    age,
    lift,
    heave,
    bow,
    fade: fade * (1 - 0.84 * ramp(heave * 0.83)),
    range,
    closure,
    stroke,
    swallowed: radial && engulfed > 0 ? clamp(engulfed / swallowDuration(w)) : 0,
    bites:
      heave < 1.06 &&
      w.locked &&
      !w.dive &&
      (radial ? stroke >= 0 && stroke < lastBite : !w.below && w.remaining > -2 * r && lift > 0.65),
    shake: shake * (1 - ramp(heave)),
    speed: w.dive ? 0 : chargeSpeed(w, 1 / 60),
    height,
    impact: Math.max(impact, splash),
    radial,
    near,
    elapsed,
  }
}
export type WormView = ReturnType<typeof wormView>
