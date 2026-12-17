import { cellSeed, clamp, mix, rand, smooth } from './geography.ts'
import type { Terrain } from './terrain.ts'

type Ground = Pick<Terrain, 'conditions' | 'sample'>
type Surface = Pick<ReturnType<Terrain['conditions']>, 'worm' | 'drum' | 'rock'>
type Traveller = { x: number; z: number; yaw: number; airborne: boolean; free: boolean }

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
    Math.abs(w.x) < 1001500 &&
    Math.abs(w.z) < 1001500 &&
    Math.abs(Math.hypot(w.dx, w.dz) - 1) < 0.001 &&
    w.radius >= 8 &&
    w.radius <= 30 &&
    w.speed >= 12 &&
    w.speed <= 32 &&
    w.age >= 0 &&
    w.age < 90 &&
    Math.abs(w.remaining) < 900 &&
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

// The creature commits far enough out for a lateral sprint to clear
// even the widest head. It can still run down someone fleeing straight.
const lockRange = (radius: number) => 98 + radius * 3.2

function course(ground: Ground, p: Traveller, bearing: number, distance: number, radius: number) {
  const dx = Math.sin(bearing),
    dz = Math.cos(bearing)
  const eye = ground.sample(p.x, p.z) + 1.7
  let horizon = -Infinity,
    visible = 0,
    depth = 0
  for (let i = 1; i <= 32; i++) {
    const d = (distance * i) / 32
    const x = p.x + dx * d,
      z = p.z + dz * d
    const bed = ground.conditions(x, z)
    if (bed.rock || bed.worm < 0.22) return -Infinity
    const elevation = (ground.sample(x, z) - eye) / d
    if (i > 8 && elevation + (1.5 * radius) / d > horizon) visible++
    horizon = Math.max(elevation, horizon)
    depth += bed.worm
  }
  return visible + depth * 0.42
}

export class Worm {
  readonly state: WormState
  readonly seed: number
  caught = false
  constructor(seed: number, state?: WormState) {
    this.seed = seed
    this.state = state ?? { pressure: 0, count: 0, cooldown: 0, charge: null }
  }
  summon(ground: Ground, p: Traveller, demo = false) {
    const state = this.state
    const rng = rand(cellSeed(this.seed ^ 3791, state.count, 7))
    const size = rng()
    const radius = demo ? 19 : (size < 0.32 ? 9 : size < 0.8 ? 14 : 21) + 4 * rng()
    const speed = 17 + 0.22 * radius + rng() * 3
    let best = -Infinity
    let bearing = p.yaw,
      distance = 0
    // Favor visible approaches in deep sand. Shorten the run-up in a
    // pocket bounded by cliffs rather than charging through a massif.
    for (const length of [340 + rng() * 90, 245, 155]) {
      for (let i = 0; i < 20; i++) {
        const offset = (i % 2 ? 1 : -1) * (0.08 + i * 0.15 + rng() * 0.1)
        const value = course(ground, p, p.yaw + offset, length, radius) - 10 * Math.abs(offset)
        if (value > best) {
          best = value
          bearing = p.yaw + offset
          distance = length
        }
      }
      if (distance) break
    }
    if (demo) {
      bearing = p.yaw + 0.14
      distance = 330
    }
    state.pressure = 0
    if (!distance) {
      state.cooldown = 6
      return
    }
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
    if (Math.min(w.remaining, range) < lockRange(r)) w.locked = true
    const travel = w.speed * dt
    // The attack runs through the last target along a fixed bearing.
    // Keep the mouth at sand level until it actually crosses that line.
    if (w.locked && w.remaining > 0 && Math.abs(across) < r * 1.5 && !w.dive) {
      w.remaining += clamp(forward - w.remaining, -travel * 0.5, travel * 0.5)
    }
    const ahead = ground.conditions(w.x + w.dx * (r + travel), w.z + w.dz * (r + travel))
    if (w.dive || ahead.rock || ahead.worm < 0.15) {
      w.dive += dt
      w.locked = true
    }
    w.age += dt
    const stride = travel * (1 - smooth(clamp((w.dive * w.speed) / (r * 1.5))))
    w.remaining -= stride
    w.x += stride * w.dx
    w.z += stride * w.dz
    if (
      w.locked &&
      !w.dive &&
      !bed.rock &&
      bed.worm >= 0.22 &&
      w.remaining > -2 * r &&
      forward >= -0.35 * r &&
      forward <= travel + 0.08 * r &&
      Math.abs(across) < r * 0.96
    ) {
      this.caught = true
    }
    if (w.dive >= 2 || w.remaining < -Math.max(105, 6 * r) || w.age > 60) {
      state.charge = null
      state.cooldown = 24
    }
  }
}

export function breach(w: Charge) {
  const r = w.radius
  const near = smooth(clamp(1 - w.remaining / lockRange(r)))
  const rise = smooth(clamp((near - 0.055) / 0.57))
  const sink = smooth(clamp(-w.remaining / (4 * r)))
  const fade =
    (1 - smooth(w.dive / 2)) *
    smooth(clamp(w.age / 1.8)) *
    (1 - smooth(clamp(-w.remaining / Math.max(105, 6 * r))))
  const lift = (1 - smooth(clamp(w.dive / 1.24))) * rise * (1 - sink)
  return { lift, fade, near }
}

// A single view of the charge drives the skin, wake, acoustics and shake.
export function wormView(w: Charge, ground: Ground, p: Traveller) {
  const { lift, fade, near } = breach(w)
  const { x, z, dx, dz, age, radius: r } = w
  const range = Math.hypot(x - p.x, z - p.z)
  const pan = (Math.cos(p.yaw) * (x - p.x) - Math.sin(p.yaw) * (z - p.z)) / Math.max(1, range)
  const surge = lift * (1 - smooth(clamp((near - 0.62) / 0.38)))
  const height =
    (2 * ground.sample(x, z) +
      ground.sample(x + dx * r * 0.6, z + dz * r * 0.6) +
      ground.sample(x - dx * r * 0.6, z - dz * r * 0.6)) *
    0.25
  const y = height + r * (-1.37 + lift * 1.52 + surge * 0.48 + 0.038 * Math.sin(age * 2.4))
  const proximity = clamp(1 - range / (185 + 3 * r))
  const shake = fade * (0.018 + 0.982 * proximity ** 2) * mix(0.65, 1.1, clamp((r - 9) / 15))
  const impact = Math.exp(-(((near - 0.31) / 0.088) ** 2)) * fade * (1 - smooth(clamp(w.dive)))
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
    pan,
    shake: shake + impact * 0.31,
    height,
    impact,
  }
}
export type WormView = ReturnType<typeof wormView>
