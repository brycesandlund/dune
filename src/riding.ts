import { latitude, belt, inSouth, type Place } from './campaign/atlas.ts'
import { clamp, mix, smooth } from './geography.ts'
import { riderPitch, wormView, type Charge, type Hooks, type Worm } from './worm.ts'
import { hookPoint } from './leviathan.ts'
import { sandShift } from './wake.ts'
import type { Player } from './player.ts'
import { has, hooksDrawn, type Journey } from './journey.ts'

export function flank(w: Charge, p: Pick<Player, 'x' | 'z'>) {
  if (!w.locked || w.below || w.dive || w.hooks || w.age >= 292 || w.remaining < -1.69 * w.radius)
    return 0
  const x = (p.x - w.x) / w.radius,
    z = (p.z - w.z) / w.radius
  const across = x * w.dz - z * w.dx
  const back = -x * w.dx - z * w.dz
  if (
    back < 0.18 ||
    back > 1.52 ||
    Math.abs(across) < 0.951 ||
    Math.abs(across) > 1.36 + 1.86 / w.radius
  )
    return 0
  return Math.sign(across)
}

// A missed cast near the jaws is dangerous too. Keep the danger zone
// tight so jumping at a pickup or using E on empty sand is always safe.
function nearCast(w: Charge, p: Player) {
  if (!w.locked || w.below || w.dive || w.hooks || w.age >= 292 || w.remaining < -2.2 * w.radius)
    return false
  const x = p.x - w.x,
    z = p.z - w.z
  const back = -x * w.dx - z * w.dz,
    side = Math.abs(x * w.dz - z * w.dx)
  return (
    back >= -0.55 * w.radius &&
    back <= 2.1 * w.radius &&
    side > 0.86 * w.radius &&
    side < 1.56 * w.radius + 3
  )
}

// An early throw spends less time on the flank than losing both lines at speed.
export function fallRisk(radius: number, riding: boolean) {
  const scale = Math.sqrt(clamp((radius - 8) / 217))
  return riding ? mix(0.42, 0.97, scale) : mix(0.16, 0.87, scale)
}

// An unstable balance with damping and changing load. A sustained pull
// in either direction is as dangerous as failing to correct a slip.
// The storm on the way south increases the crosswind from zero to full
// strength. Once riders pass through, they dismount at the southern camp.
export function crosswind(w: Place) {
  return inSouth(w) ? 0 : smooth(clamp((latitude(w.x, w.z) - belt + 175) / 260))
}
export function lean(h: Hooks, dt: number, correction: number, seed: number, wind = 0) {
  const t = h.time
  const buck =
    0.82 * Math.sin(t * 3.139 + seed) + 0.55 * Math.sin(t * 1.58) + 0.46 * Math.sin(t * 5.12 - seed)
  // The hooks tame the initial scramble, but don't hold the rider
  // upright. Longer swells give time to feel a slip and countersteer.
  // Use worm time and position, never local weather or camera state.
  if (h.secured) {
    const swell = Math.sin(t * 0.93 + seed) + 0.38 * Math.sin(t * 1.47 - seed)
    const gust = 1.22 * Math.sin(t * 2.28 + seed) + 0.59 * Math.sin(t * 3.73)
    const load = 0.29 * buck + 0.4 * swell + 0.117 * h.side + wind * gust
    const brace = clamp(-(h.heave ?? 0) * 1.72)
    const force = (0.415 + 0.78 * wind) * h.roll + load * (1 - 0.24 * brace) + correction * 3.58
    h.speed += (force - (2.43 - 0.48 * wind + 0.32 * brace) * h.speed) * dt
  } else {
    const force = h.roll * 2.6 + buck + 0.176 * h.side + correction * 3.25
    h.speed += (force - 1.67 * h.speed) * dt
  }
  h.roll += dt * h.speed
  return Math.abs(h.roll) >= 1
}
export function haul(h: Hooks, r: number, dt: number, keys: Set<string>) {
  const up = keys.has('KeyW') || keys.has('Space')
  const down = keys.has('KeyS') || keys.has('KeyC')
  let arc = h.arc ?? 0
  const lift = h.heave ?? 0
  if (h.secured && up && !h.raised && !arc && !h.exit) arc = 0.0001
  h.raised = !!h.secured && up
  if (arc) {
    arc += ((down ? 1.54 : 1) * dt) / (2.7 + 0.32 * Math.sqrt(r))
    h.arc = arc >= 1 ? 0 : arc
    // A rounded launch, free crest and weighted return to the sand.
    const wave = Math.sin(Math.PI * h.arc)
    h.heave = (1.35 + 4 / Math.sqrt(r)) * wave * wave + Math.min(lift, 0) * Math.exp(-dt * 3)
  } else {
    h.heave = mix(lift, down && !h.exit && h.secured ? -0.58 : 0, 1 - Math.exp(-dt * 2.35))
  }
}

const pickup = (w: Charge, time: number) =>
  smooth(clamp(time / (1.07 + Math.min(1.6, w.radius * 0.014))))
export class Riding {
  active?: Charge
  private fate: () => number
  private j: Journey
  private save: () => void
  private tell: (line: string, ms?: number) => void
  constructor(
    worm: Worm,
    p: Player,
    j: Journey,
    save: () => void,
    tell: (line: string, ms?: number) => void,
    fate: () => number = Math.random,
    resume = true,
  ) {
    this.fate = fate
    this.j = j
    this.save = save
    this.tell = tell
    if (resume) this.active = worm.state.charges.find((w) => w.hooks)
    if (this.active) {
      p.mounted = true
      this.pose(this.active, p)
    }
  }
  // A trained rider can plant the hooks in the sand against the
  // shoulder of a passing worm. Running, the mouth and an eruption
  // underfoot are just as hazardous as they are with empty hands.
  bracing(worm: Worm, p: Player) {
    if (
      !has(this.j, 'ride') ||
      !hooksDrawn(this.j) ||
      p.mounted ||
      p.airborne ||
      p.footing.down ||
      Math.hypot(p.vx, p.vz) > 1.35
    )
      return false
    let fixed = false
    for (const w of worm.state.charges) {
      if (!w.locked || w.dive || w.hooks) continue
      const dx = (p.x - w.x) / w.radius,
        dz = (p.z - w.z) / w.radius
      if (w.below) {
        if (Math.hypot(dx, dz) < 1.5) return false
        continue
      }
      const side = Math.abs(dx * w.dz - dz * w.dx),
        ahead = dx * w.dx + dz * w.dz
      if (ahead > -1.6 && ahead < 3.1 && side > 0.95 && side < 1.41 + 1.86 / w.radius) fixed = true
    }
    return fixed
  }
  prompt(worm: Worm, p: Player) {
    if (!has(this.j, 'ride') || p.free || p.mounted) return
    for (const w of worm.state.charges) {
      if (flank(w, p) && hooksDrawn(this.j))
        return p.airborne ? 'Throw hooks' : 'Jump, then throw  ·  Space + E'
    }
  }
  use(worm: Worm, p: Player) {
    if (this.active) {
      const hooks = this.active.hooks!
      if (hooks.arc) {
        this.tell('Release after landing', 1100)
        return true
      }
      if (!hooks.exit) hooks.exit = 0.001
      return true
    }
    if (!p.airborne || p.mounted || p.free || !has(this.j, 'ride') || !hooksDrawn(this.j)) return false
    for (const w of worm.state.charges) {
      const side = flank(w, p)
      if (!side) continue
      const x = p.x - w.x,
        z = p.z - w.z
      const turn = Math.atan2(w.dx, w.dz) - p.yaw
      // Store the actual grab, including the height of the jump. Blend
      // in body space so the first frame is continuous at any scale.
      w.hooks = {
        time: 0,
        side,
        roll: side * 0.167,
        speed: 0.039 * side,
        exit: 0,
        across: x * w.dz - z * w.dx,
        back: -x * w.dx - z * w.dz,
        height: p.y + p.eye + p.bob - 1.7,
        turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
        tilt: riderPitch - p.pitch,
      }
      this.active = w
      p.airborne = false
      p.mounted = true
      p.sprint = p.vx = p.vz = p.bob = 0
      p.eye = 1.7
      p.footing.reset()
      this.j.shield = false
      this.pose(w, p)
      this.save()
      this.tell('Cast both lines  ·  Lean to turn  ·  E to release', 2110)
      return true
    }
    const missed = worm.state.charges.find((w) => nearCast(w, p))
    if (!missed) return false
    const side = Math.sign((p.x - missed.x) * missed.dz - (p.z - missed.z) * missed.dx)
    if (this.fate() < fallRisk(missed.radius, false)) this.j.defeat = 'fall'
    else {
      p.airborne = false
      p.vx = p.vz = 0
      p.footing.topple(side)
      this.tell('The hooks slipped free', 1200)
    }
    this.save()
    return true
  }
  private pose(w: Charge, p: Player) {
    const h = w.hooks!
    const rising = pickup(w, h.time)
    const slide = smooth(clamp(h.exit / 1.38))
    const mount = rising * (1 - slide)
    const v = wormView(w, p.ground, p)
    const a = Math.PI * 0.5 + mix(h.side * 1.44, h.roll * 0.72, mount)
    const [u, high, d] = hookPoint(a, w.age, w.radius, v.lift, v.bow)
    const offset = u - h.side * w.radius * (0.255 * (1 - mount) + 0.25 * slide)
    const across = mix(h.across, -offset, rising)
    const back = mix(h.back, d, rising)
    p.x = w.x - back * w.dx + w.dz * across
    p.z = w.z - back * w.dz - w.dx * across
    const bed = p.ground.sample(p.x, p.z) + sandShift(v, p.x, p.z) * p.ground.sandWeight(p.x, p.z)
    const hold = clamp((mount - 0.08) * 1.9)
    const carry = smooth(clamp(rising * 3))
    p.y = Math.max(bed, mix(h.height, v.y + high + 0.094, hold))
    if (slide > 0) p.y = Math.max(bed, mix(bed, v.y + high + 0.094, hold))
    p.roll = carry * (h.roll * 0.236 + 0.018 * Math.sin(w.age * 4.167))
    p.bob = carry * 0.028 * Math.sin(w.age * 6.8)
  }
  step(worm: Worm, p: Player, dt: number, keys: Set<string>) {
    const w = this.active
    if (!w) return
    const h = w.hooks!
    const draw = pickup(w, h.time + dt) - pickup(w, h.time)
    p.yaw += draw * h.turn
    p.pitch = clamp(p.pitch + draw * h.tilt, -1.54, 1.54)
    h.time += dt
    const steer = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    if (!h.exit && h.time > 0.63 && lean(h, dt, steer, w.radius, crosswind(w))) {
      if (this.fate() < fallRisk(w.radius, true)) {
        this.j.defeat = 'fall'
        delete w.hooks
        this.active = undefined
        p.mounted = false
        return
      }
      h.side = Math.sign(h.roll)
      h.spilled = true
      h.exit = 0.001
      this.tell('Lost your grip', 1100)
    }
    if (h.time >= 3.3 && Math.abs(h.roll + h.speed * 0.42) < 0.83 && !h.exit) h.secured = true
    haul(h, w.radius, dt, keys)
    if (!h.exit) {
      // Pull the inside rope by shifting weight. Counter-steering checks
      // the lean. Free look is relative to the changing heading.
      const pressure = Math.sign(h.roll) * clamp((Math.abs(h.roll) - 0.07) / 0.62)
      const turn = pressure * dt * clamp(0.51 * Math.sqrt(36 / w.radius), 0.18, 0.65) * pickup(w, h.time)
      const angle = Math.atan2(w.dx, w.dz) + turn
      w.dx = Math.sin(angle)
      w.dz = Math.cos(angle)
      p.yaw += turn
    }
    if (w.dive) h.exit = Math.max(0.001, h.exit)
    if (h.exit) h.exit += dt
    this.pose(w, p)
    if (h.exit >= 1.38 || !worm.state.charges.includes(w)) {
      delete w.hooks
      w.age = Math.min(323, w.age)
      p.mounted = false
      p.y = p.ground.sample(p.x, p.z)
      p.roll = p.bob = 0
      w.dive = Math.max(0.001, w.dive)
      this.active = undefined
      if (h.spilled) p.footing.topple(h.side)
      else this.tell('Hooks free', 1080)
      this.save()
    }
  }
}
