import { headwind } from './campaign/atlas.ts'
import { clamp, mix, smooth } from './geography.ts'
import { released, type Journey } from './journey.ts'
import { struck, scarOf } from './strikes.ts'
import type { Player } from './player.ts'
import { burrows, pad, canyonWidth, slopeFloor, vaultHeight } from './landmarks.ts'
import { cover, distance, toward, type Battle, type Hull } from './combat.ts'
import type { Direction } from './cycle.ts'
import type { Terrain } from './terrain.ts'
import type { Structure } from './works/space.ts'

export { pad }
export const cruise = 42,
  boost = 77,
  seat = 3.39
export interface Airframe extends Direction {
  yaw: number
  piloted: boolean
}
type Ground = Pick<Terrain, 'sample' | 'canopy'>
export function flightFloor(terrain: Ground, x: number, z: number) {
  const h = terrain.sample(x, z)
  for (const b of burrows) {
    const v = (z - b.z) * b.turn
    if (v < -140 || v > 61 || Math.abs(x - b.x) > canyonWidth(v) + 14) continue
    return Math.max(h, terrain.canopy(x, z), slopeFloor(b, v) + vaultHeight(v) * 1.19 + 6)
  }
  return h
}
export function validAirframe(
  last: Airframe | undefined,
  now: Airframe | undefined,
  p: { x: number; z: number },
  dt: number,
) {
  if (now === undefined) return !last
  if (!now || Array.isArray(now)) return false
  if (
    typeof now !== 'object' ||
    Object.keys(now).length !== 5 ||
    typeof now.piloted !== 'boolean' ||
    ![now.x, now.y, now.z, now.yaw].every(Number.isFinite) ||
    now.y < -250 ||
    now.y > 1400 ||
    Math.max(Math.abs(now.x), Math.abs(now.z)) > 1e6
  )
    return false
  const from = last ?? pad
  const changed = Math.hypot(now.x - from.x, now.z - from.z)
  if (changed > boost * dt + 1) return false
  if (!last?.piloted && !now.piloted && changed > 1) return false
  if (!last?.piloted && !now.piloted && last)
    return now.x === last.x && now.z === last.z && now.yaw === last.yaw && now.y === last.y
  return Math.hypot(now.x - p.x, now.z - p.z) <= (now.piloted ? 0.01 : 7)
}

export class Flight {
  readonly j: Journey
  readonly terrain: Ground
  readonly ship: Airframe
  readonly sentry = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, live: true }
  readonly hull: Hull = {
    id: 'gunship',
    title: 'Gunship',
    shield: true,
    time: 0,
    strength: 2,
    site: { x: 0, z: 0, cos: 1, sin: 0 },
    boxes: [{ x: 0, z: -1, a: 3, b: 8, low: 0, high: 0 }],
    reach: 13,
  }
  readonly dock: Structure = {
    site: { x: 0, z: 0, cos: 1, sin: 0 },
    boxes: [{ x: 0, z: -1.7, a: 1.8, b: 4.68, low: 0, high: 0 }],
    reach: 14,
  }
  bank = 0
  pitch = 0
  blades = 0
  climb = 0
  above = 0
  power = 0
  threat = 0
  private turnRate = 0
  private wingTime = 0
  private cooldown = 0
  private attack = 0
  private shot = 0
  constructor(j: Journey, ground: Ground) {
    this.terrain = ground
    this.j = j
    this.ship = j.flight ? { ...j.flight } : { ...pad, y: ground.sample(pad.x, pad.z), piloted: false }
    this.blades = Number(this.ship.piloted)
    this.alignDock()
  }
  remote = false
  get active() {
    return this.ship.piloted && !this.remote
  }
  get wrecked() {
    return this.j.marks.includes('wreck/scout') || this.broken
  }
  get broken() {
    return (this.j.damage?.['dock.0'] ?? 0) >= 100
  }
  get consumed() {
    return this.j.damage?.['dock.0'] === 101
  }
  nearby(p: Player) {
    if (this.ship.piloted || this.wrecked || p.free || p.airborne || p.mounted) return false
    return distance(p, this.ship) < 5.47
  }
  // A parked craft keeps its saved landing spot. Its gear and collision
  // hull follow temporary waves, then settle into any remaining trough.
  settle(y: number) {
    if (this.ship.piloted || y === this.ship.y) return
    this.ship.y = y
    this.alignDock()
  }
  alignDock() {
    const s = this.ship
    Object.assign(this.dock.site, { x: s.x, z: s.z, cos: Math.cos(s.yaw), sin: -Math.sin(s.yaw) })
    Object.assign(this.dock.boxes[0], { low: s.y - 0.3, high: s.y + 4.4 })
  }
  attach(p: Player) {
    p.mounted = true
    p.airborne = false
    p.x = this.ship.x
    p.z = this.ship.z
    p.eye = 1.7
    p.y = this.ship.y + seat - p.eye
    p.yaw = this.ship.yaw
    p.pitch = 0.044
    p.vx = p.vz = p.roll = p.bob = p.sprint = 0
    p.footing.reset()
    this.above = Math.max(0, this.ship.y - flightFloor(this.terrain, p.x, p.z))
    this.j.flight = this.ship
    this.ship.piloted = true
    this.j.shield = false
  }
  exit(p: Player, trace: Battle['world']['trace']) {
    if (this.above > 0.45 || Math.hypot(p.vx, p.vz, this.climb) > 3.5)
      return 'Slow down and use C to land'
    const s = this.ship
    for (const a of [1.57, -1.57, 0]) {
      const v = { x: Math.sin(s.yaw + a), y: 0, z: Math.cos(s.yaw + a) }
      if (trace({ x: s.x, y: s.y + 1, z: s.z }, v, 5.92) < 5.88) continue
      const x = s.x + v.x * 4.46,
        z = s.z + v.z * 4.46
      const at = this.terrain.sample(x, z)
      if (Math.abs(at - s.y) > 1.33 || Math.abs(at - flightFloor(this.terrain, x, z)) > 1) continue
      s.piloted = p.mounted = false
      this.j.flight = { ...s }
      p.x = x
      p.z = z
      p.y = at
      this.pitch = this.climb = this.bank = this.blades = this.turnRate = this.power = 0
      p.vx = p.vz = p.roll = p.sprint = 0
      p.pitch = 0.055
      this.alignDock()
      return ''
    }
    return 'Find a clear landing site'
  }
  // Inertial lateral movement. A low hover follows rolling terrain but
  // vertical obstacles require the pilot to climb above them first.
  fly(dt: number, p: Player, keys: Set<string>, trace: Battle['world']['trace'], motion = 1) {
    const pressed = (k: string) => Number(keys.has(k))
    const walk = pressed('KeyW') - pressed('KeyS')
    const strafe = pressed('KeyD') - pressed('KeyA')
    const fast = pressed('ShiftLeft') || pressed('ShiftRight')
    const lift = pressed('Space') - Number(keys.has('KeyC') || keys.has('ControlLeft'))
    const s = this.ship
    const spooling = this.above > 0.13 || walk || strafe || lift > 0
    this.blades = clamp(this.blades + dt * (spooling ? 1.23 : -0.43))
    const spin = smooth(this.blades)
    const velocity = (spin * (fast ? boost : cruise)) / Math.max(1, Math.hypot(walk, strafe))
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    const turn = Math.atan2(Math.sin(p.yaw - s.yaw), Math.cos(p.yaw - s.yaw))
    const acc = 1 - Math.exp(-dt * (walk || strafe ? 1.32 : 2.77))
    const f = 1 - Math.exp(-dt * 4.32)
    // Steering is angular speed. A frame's mouse delta alone would
    // leave high-refresh players almost level through the same turn.
    const yawRate = clamp(turn / Math.max(dt, 0.0001), -3.6, 3.6)
    this.turnRate = mix(this.turnRate, yawRate, 1 - Math.exp(-dt * 8.5))
    const lean = -0.23 * strafe - this.turnRate * 0.24 * clamp(2.3 * this.power)
    this.bank = mix(this.bank, spin * clamp(lean, -0.46, 0.46), f)
    this.pitch = mix(this.pitch, spin * (0.036 * walk - 0.054 * lift), f)
    this.climb = mix(this.climb, lift * (fast ? 38 : 20) * spin, f)
    p.vx = mix(p.vx, velocity * (sin * walk + cos * strafe), acc)
    p.vz = mix(p.vz, velocity * (cos * walk - sin * strafe), acc)
    headwind(p)
    const speed = Math.hypot(p.vx, p.vz)
    const top = 1240
    const forward = { x: speed > 0 ? p.vx / speed : 0, z: speed > 0 ? p.vz / speed : 0, y: 0 }
    const floor = (x: number, z: number) => flightFloor(this.terrain, x, z)
    let y = s.y + dt * this.climb
    const ledge = trace({ x: s.x, y: Math.max(y, s.y) + 1.3, z: s.z }, forward, speed * dt + 4.1)
    const x = s.x + p.vx * dt,
      z = s.z + p.vz * dt
    const ground = floor(x, z)
    if (ground > y + Math.max(1.1, speed * dt * 1.42) || ledge < speed * dt + 4) {
      p.vx *= 0.48
      p.vz *= 0.48
    } else {
      s.x = x
      s.z = z
    }
    const stone = floor(s.x, s.z)
    const down = trace(
      { x: s.x, y: s.y + 1, z: s.z },
      { x: 0, y: -1, z: 0 },
      Math.max(0, s.y + 1 - stone),
    )
    const surface = Math.max(stone, s.y + 1 - down)
    const clearance = walk || strafe ? Math.min(5, speed * 0.14) : 0
    y = Math.max(
      surface,
      Math.min(top, Math.max(y, surface + Math.min(s.y - surface + dt * 9, clearance))),
    )
    if (y <= surface + 0.005) this.climb = Math.max(0, this.climb)
    s.y = y
    s.yaw = p.yaw
    p.x = s.x
    p.z = s.z
    p.y = y + seat - p.eye
    this.power = speed / boost
    p.sprint = this.power * 0.89
    p.roll = this.bank * 0.45 * motion
    this.wingTime += dt
    p.bob = spin * motion * 0.004 * Math.sin(26.4 * this.wingTime)
    this.above = Math.max(0, y - stone)
  }
  patrol(
    seconds: number,
    dt: number,
    p: Player,
    battle: Battle,
    active: boolean,
    sortie?: { x: number; z: number; active: boolean },
    airborneTarget = this.active,
  ) {
    const ship = this.sentry
    const lost = Number(
      this.j.marks.find((k) => k.startsWith('wreck/gunship@'))?.split('@')[1] ?? Infinity,
    )
    const age = Math.max(0, seconds - lost)
    const a = (seconds - age) * 0.128
    const station = sortie ?? { x: -173, z: 348 }
    ship.x = station.x + 142 * Math.sin(a)
    ship.z = station.z + 101 * Math.cos(a)
    ship.yaw = Math.atan2(142 * Math.cos(a), -101 * Math.sin(a))
    const floor = flightFloor(this.terrain, ship.x, ship.z)
    ship.y = Math.max(floor - 0.43, 115 + 14 * Math.sin(0.73 * a) - 4.9 * age * age)
    ship.bank = -0.31 - smooth(clamp(age / 4)) * 1.52
    ship.live = lost === Infinity && !struck(released(this.j), -173, 348, scarOf(this.j))
    if (!ship.live) return
    this.hull.time = seconds
    Object.assign(this.hull.site, {
      x: ship.x,
      z: ship.z,
      sin: -Math.sin(ship.yaw),
      cos: Math.cos(ship.yaw),
    })
    Object.assign(this.hull.boxes[0], { low: ship.y - 2.4, high: ship.y + 2.65 })
    if (!active || p.free) return
    if (sortie) this.attack = sortie.active ? 4 : 0
    else if (airborneTarget)
      this.attack = Math.max(this.attack, Math.hypot(p.x - station.x, p.z - station.z) < 320 ? 7 : 0)
    else if (battle.hot > 0) this.attack = 4
    this.attack = Math.max(0, this.attack - dt)
    this.cooldown -= dt
    const target = { x: p.x, y: p.y + p.eye, z: p.z }
    const d = distance(ship, target)
    const seen =
      this.attack > 0 && d < 276 && cover(battle.world, ship, toward(ship, target), d) >= d - 1
    this.threat = clamp(this.threat + dt * (seen ? 0.33 : -0.67))
    if (this.threat < 1 || !seen || this.cooldown > 0) return
    this.shot++
    const hit = !airborneTarget ? this.shot % 2 === 0 : this.power < 0.6 || this.shot % 3 === 0
    if (!hit) {
      target.x -= 6
      target.y -= 4
    }
    if (battle.incoming('lasgun', ship, target, 0.21, hit))
      battle.wound(airborneTarget ? 0.18 : 0.146, p, false, !airborneTarget && battle.j.shield, ship)
    this.cooldown = 1.91
  }
}
