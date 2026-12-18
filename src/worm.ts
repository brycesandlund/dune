import { cellSeed, clamp, mix, rand, smooth } from './geography.ts'
import type { Terrain } from './terrain.ts'

type Ground = Pick<Terrain, 'conditions' | 'sample'>
type Surface = Pick<ReturnType<Terrain['conditions']>, 'worm' | 'drum' | 'rock'>
type Traveller = { x: number; z: number; yaw: number; airborne: boolean; free: boolean }

export const maxWormRadius = 225

export interface Charge {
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
}
export interface WormState {
  pressure: number
  count: number
  cooldown: number
  charge: Charge | null
}

// Server checkpoints store metres, not a reference to the current terrain
// window. The same moving front survives streaming and page reloads.
export function validWorm(s: WormState) {
  if (
    !s ||
    !(s.pressure >= 0 && s.pressure <= 1 && Number.isFinite(s.pressure)) ||
    !Number.isSafeInteger(s.count) ||
    s.count < 0 ||
    !Number.isFinite(s.cooldown) ||
    s.cooldown < 0 ||
    s.cooldown > 30
  )
    return false
  const w = s.charge
  if (w === null) return true
  return (
    !!w &&
    [w.x, w.z, w.dx, w.dz, w.age, w.radius, w.speed, w.remaining].every(Number.isFinite) &&
    Math.abs(w.x) < 1003500 &&
    Math.abs(w.z) < 1003500 &&
    Math.abs(Math.hypot(w.dx, w.dz) - 1) < 0.001 &&
    w.radius >= 8 &&
    w.radius <= maxWormRadius &&
    w.speed >= 8 &&
    w.speed <= 64 &&
    w.age >= 0 &&
    w.age <= 340 &&
    Math.abs(w.remaining) < 3200 &&
    (w.strikeAt === undefined ||
      (Number.isFinite(w.strikeAt) && w.strikeAt >= 20 && w.strikeAt <= 300)) &&
    (w.below === undefined || typeof w.below === 'boolean') &&
    (w.thumper === undefined || typeof w.thumper === 'boolean') &&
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
    ? speed * Math.min(14, 6.1 + radius * 0.05)
    : 78 + radius * 3.05 + Math.max(0, radius - 100) * 1.6
const wakeLength = (r: number) => Math.max(110, 5 * r)

// Stalking time and final charge speed are separate. A long warning
// can end with a very fast breach. Only the giants can take five minutes.
const approachDistance = (size: number, variation: number) =>
  555 + 1730 * size ** 1.32 + variation * (136 + 200 * size)

function radiusRoll(random: () => number) {
  const band = random()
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

function profile(random: () => number, diameter?: number) {
  const r =
    diameter === undefined
      ? radiusRoll(random)
      : mix(Math.max(9, diameter * 0.42), Math.min(maxWormRadius, diameter * 0.58), random())
  // The rare largest mouths share the long pursuit distances and
  // deadlines of the previous giants. Only their physical size grows.
  const size = clamp((r - 9) / 66)
  const below = random() < 0.27 + 0.13 * size
  const speed = 19 + random() * 3 - 3 * size
  const distance = approachDistance(size, random())
  const seconds = Math.min(300, 25 + random() * 12 + (112 + random() * 165) * size ** 1.64)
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
  colossus: { ...pan, radius: 74, below: false, speed: 56, distance: 2350, seconds: 69 },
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

function course(ground: Ground, p: Traveller, bearing: number, distance: number, radius: number) {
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
      0.35,
      Math.max(32, w.speed),
    )
  }
  // Budget the final stretch against five minutes of active pursuit.
  if (w.locked && w.remaining > 0 && w.age > 240) {
    const minimum = w.remaining / Math.max(dt, 300 - w.age)
    velocity = clamp(minimum + (w.below ? 0 : 7.2), velocity, Math.max(32, w.speed))
  }
  return velocity
}

export class Worm {
  readonly state: WormState
  readonly seed: number
  caught = false
  constructor(seed: number, state?: WormState) {
    this.seed = seed
    this.state = state ?? { pressure: 0, count: 0, cooldown: 0, charge: null }
  }
  plant(ground: Ground, p: Traveller, diameter: number) {
    if (this.caught || this.state.charge) return 'Worm already approaching'
    if (this.state.cooldown > 0) return 'Wait for the sand to settle'
    if (p.free || p.airborne) return 'Plant the thumper on foot'
    if (!Number.isFinite(diameter) || diameter < 20 || diameter > 2 * maxWormRadius)
      return 'Invalid diameter'
    const target = { ...p, x: p.x + Math.sin(p.yaw) * 1.5, z: p.z + Math.cos(p.yaw) * 1.5 }
    const bed = ground.conditions(target.x, target.z)
    if (bed.rock || bed.worm < 0.55) return 'Move onto deep sand'
    this.start(ground, target, undefined, diameter)
    if (!this.state.charge) return 'No clear path through the sand · Try another bearing'
  }
  summon(ground: Ground, p: Traveller, preview?: Encounter) {
    this.start(ground, p, preview)
  }
  private start(ground: Ground, p: Traveller, preview?: Encounter, diameter?: number) {
    const state = this.state
    const rng = rand(cellSeed(this.seed ^ 3791, state.count, 7))
    const bait = diameter !== undefined
    const {
      radius,
      below,
      speed,
      seconds,
      distance: desired,
    } = preview ? encounters[preview] : profile(rng, diameter)
    let best = -Infinity
    let bearing = p.yaw,
      distance = 0
    // A narrow valley can force a shorter route. Never start a giant
    // already on top of a player or route it through exposed rock.
    if (preview) {
      bearing = encounters[preview].bearing
      distance = desired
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
          // A thumper takes the first viable approach within ±15° of aim.
          const offset = bait
            ? ((rng() - 0.5) * Math.PI) / 6
            : (i % 2 ? 1 : -1) * (0.06 + i * 0.128 + rng() * 0.09)
          const value = course(ground, p, p.yaw + offset, length, radius) - 15 * Math.abs(offset)
          if (value > best) {
            best = value
            bearing = p.yaw + offset
            distance = length
            if (bait) break
          }
        }
        if (distance) break
      }
    }
    if (!distance) {
      if (bait) return
      state.pressure = 0
      state.cooldown = 6
      return
    }
    state.pressure = 0
    const dx = -Math.sin(bearing),
      dz = -Math.cos(bearing)
    state.count++
    state.charge = {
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
      remaining: distance,
      locked: false,
      dive: 0,
    }
  }
  advance(dt: number, ground: Ground, p: Traveller, speed: number, landing = 0) {
    if (p.free || this.caught || dt <= 0) return
    const state = this.state
    const bed = ground.conditions(p.x, p.z)
    const w = state.charge
    if (!w) {
      state.cooldown = Math.max(0, state.cooldown - dt)
      if (state.cooldown > 0) return
      const delta = p.airborne ? 0 : disturbance(bed, speed, landing, dt)
      state.pressure = clamp(state.pressure + delta)
      if (state.pressure >= 1) this.summon(ground, p)
      return
    }
    const r = w.radius
    const vx = p.x - w.x,
      vz = p.z - w.z
    const range = Math.hypot(vx, vz)
    // Only fresh vibrations redirect the charge. The last few seconds
    // are ballistic, so flanking and slipping quietly away both work.
    if (
      !w.locked &&
      !w.thumper &&
      !p.airborne &&
      !bed.rock &&
      bed.worm >= 0.55 &&
      (landing > 0 || speed > 1.9 || (bed.drum > 0.35 && speed > 0.35))
    ) {
      const turn = Math.atan2(vx * w.dz - vz * w.dx, vx * w.dx + vz * w.dz)
      const angle = Math.atan2(w.dx, w.dz) + clamp(turn, -0.42 * dt, 0.42 * dt)
      w.dx = Math.sin(angle)
      w.dz = Math.cos(angle)
      w.remaining = range
    }
    const forward = vx * w.dx + vz * w.dz
    const across = vx * w.dz - vz * w.dx
    const lock = lockRange(w)
    const cruising = (w.strikeAt ?? 0) - w.age - lock / w.speed
    if (w.remaining <= lock || (w.strikeAt !== undefined && cruising <= 0)) w.locked = true

    const travel = chargeSpeed(w, dt) * dt
    if (!w.thumper && w.locked && !w.below && w.remaining > 0 && Math.abs(across) < r * 1.5 && !w.dive) {
      w.remaining += clamp(forward - w.remaining, -travel * 0.5, travel * 0.5)
    }
    const probe =
      w.below || (w.thumper && w.remaining > 0) ? clamp(w.remaining, 0, r + travel) : r + travel
    const ahead = ground.conditions(w.x + w.dx * probe, w.z + w.dz * probe)
    if (
      w.dive ||
      ahead.rock ||
      ahead.worm < 0.15 ||
      (!w.thumper && range > 3000) ||
      (w.age >= 300 && w.remaining > 0)
    ) {
      w.dive += dt
      w.locked = true
    }
    w.age += dt
    const stride = travel * (1 - smooth(clamp((w.dive * w.speed) / (r * 1.5))))
    w.remaining -= stride
    w.x += stride * w.dx
    w.z += stride * w.dz
    // On a vertical strike x + dx*remaining is fixed once committed.
    // A player cannot drag the sinkhole along while escaping its radius.
    const elapsed = -w.remaining / w.speed
    const hit = w.below
      ? elapsed >= 0 &&
        elapsed < 1.25 &&
        Math.hypot(p.x - w.x - w.dx * w.remaining, p.z - w.z - w.dz * w.remaining) < r * 0.96
      : w.remaining > -2 * r &&
        forward >= -0.35 * r &&
        forward <= travel + 0.08 * r &&
        Math.abs(across) < r * 0.96
    if (w.locked && !w.dive && !bed.rock && bed.worm >= 0.22 && hit) this.caught = true
    if (
      !this.caught &&
      (w.dive >= 2 || (w.below ? elapsed > 7 : w.remaining < -wakeLength(r)) || w.age > 335)
    ) {
      state.charge = null
      state.cooldown = 24
    }
  }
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
    const fade = visible * warning * (1 - ramp((elapsed - 3.2) / 3.8))
    // One continuous arc. Cross the bed at contact, turn at +0.45 s
    // and sink straight back down with no hold on the exposed jaw.
    const opening = Math.sin(Math.PI * clamp((elapsed + 2.55) / 6)) ** 2
    return {
      radial,
      near,
      lift: opening,
      fade,
      elapsed,
      impact: Math.exp(-(((elapsed + 0.65) / 0.66) ** 2)) * fade,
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
  return { radial, near, lift, fade, elapsed, impact }
}

export function wormView(w: Charge, ground: Ground, p: Traveller, engulfed = 0) {
  const { lift, fade, near, impact, radial, elapsed } = breach(w, engulfed)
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
  const y = radial
    ? height + r * (-1.17 + 1.37 * lift)
    : height + r * (-1.37 + lift * 1.52 + surge * 0.83 + 0.038 * Math.sin(age * 2.4))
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
    fade,
    range,
    shake,
    speed: w.dive ? 0 : chargeSpeed(w, 1 / 60),
    height,
    impact,
    radial,
    near,
    elapsed,
  }
}
export type WormView = ReturnType<typeof wormView>
