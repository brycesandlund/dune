import { releaseReserve, type Journey } from './journey.ts'
import {
  targetPoint,
  type Target,
  scarRadius,
  relayDuration,
  relayImpact,
  wavefront,
} from './strikes.ts'
import type { createWorld } from './world.ts'
import { clamp, smooth } from './geography.ts'
import type { Flash } from './combat.ts'
import type { Player } from './player.ts'
import { stormAt } from './storm.ts'
import type { heavens } from './cycle.ts'
import type { Terrain } from './terrain.ts'
import { burrows } from './landmarks.ts'

const opening = 2.24,
  duration = relayDuration
// Survey several sight lines once the actual target tile is resident. A
// valley wall between the observer and the mark must not hide the event.
export function outlook(terrain: Pick<Terrain, 'sample' | 'canopy'>, target: Target) {
  const p = targetPoint(target)
  let y = terrain.sample(p.x, p.z)
  if (burrows.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 130))
    y = Math.max(y, terrain.canopy(p.x, p.z))
  const preferred = target === 'city' ? 0.56 : target === 'harvester' ? 2.55 : 2.23
  const span = target === 'city' ? 1515 : 986
  let best = { height: Infinity, angle: preferred, span, y }
  for (let i = 0; i < 16; i++) {
    const angle = preferred + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8
    let height = 428
    for (let j = 1; j <= 12; j++) {
      const f = j / 12
      for (const a of [angle - 0.13, angle, angle + 0.13]) {
        const h = terrain.sample(p.x + span * f * Math.sin(a), p.z + span * f * Math.cos(a)) - y
        height = Math.max(height, (h + 93 * f - 12) / f)
      }
    }
    if (height < best.height) best = { height, angle, span, y }
    if (height <= 429) break
  }
  best.height = Math.min(best.height, 1250)
  return best
}
// Keep the plate and the impact both in frame as the column grows.
// Start close enough to read individual blocks. Accelerate away once
// the front has crossed the centre and ease into the high wide shot.
export function shotAt(place: ReturnType<typeof outlook>, age: number) {
  const t = clamp(age / duration)
  const travel = 0.31 * t + 0.69 * smooth(t)
  const rise = smooth(clamp((age + opening) / (duration + opening)))
  const approach = smooth(clamp((age + opening) / 7.4))
  const drift = smooth(clamp((age - 1.4) / 6.1)) * (1 - smooth(clamp((age - 11) / 14)))
  const distance = place.span + approach * 410 + (11450 - place.span) * travel + 460 * drift
  const altitude = Math.max(place.height, place.span * 0.57) + 2430 * rise + 560 * approach
  const focus = 55 + 4540 * rise + 536 * drift
  const a = place.angle + 0.089 - 0.27 * smooth(clamp((age + opening + 4) / (duration + opening + 6)))
  const kick = Math.max(0, age - relayImpact)
  const roll = age > relayImpact ? 0.0061 * Math.sin(kick * 31) * Math.exp(-kick * 1.51) : 0
  return {
    x: Math.sin(a) * distance,
    z: Math.cos(a) * distance,
    y: place.y + altitude,
    pitch: Math.atan2(altitude - focus, distance) + roll,
    yaw: a - Math.PI,
    roll: roll * 0.53,
    fov: 0.962 + 0.152 * rise + 0.066 * drift,
  }
}
// Unsaved field visit on the surviving side of the avenue. There is no
// camera override. The same front that drops the buildings delivers the
// delayed boom when it reaches the listener, even at diagnostic speeds.
export class StreetView {
  static readonly start = { x: -3550, z: 251, yaw: 1.568, pitch: -0.224 }
  readonly target = '@519,255'
  readonly point = targetPoint(this.target)
  private ignition: number
  private wave = new ShockWave(true)
  constructor(time: number) {
    this.ignition = time + 3
  }
  step(time: number, journey: Journey, player: Pick<Player, 'x' | 'z'>, sound: (f: Flash) => void) {
    const age = time - this.ignition
    if (age < 0) return
    if (journey.releasedAt === undefined && !releaseReserve(journey, this.target, this.ignition)) return
    return this.wave.observe(age, this.point, player, sound)
  }
}

// Each observer hears the front at their own position. Joining inside
// an old scar must never replay the impact.
export class ShockWave {
  private arrival = Infinity
  private observed: boolean
  constructor(presentAtRelease = false) {
    this.observed = presentAtRelease
  }
  observe(
    age: number,
    point: { x: number; z: number },
    player: Pick<Player, 'x' | 'z'>,
    sound: (f: Flash) => void,
  ) {
    const d = Math.hypot(player.x - point.x, player.z - point.z)
    if (age < 0 || d > 20600) return
    if (!this.observed && age > 0.16 && wavefront(age - 0.16) > d) this.arrival = -Infinity
    this.observed = true
    if (age < relayDuration && this.arrival === Infinity && wavefront(age) >= d) {
      this.arrival = age
      const from = { ...point, y: 0 }
      sound({
        kind: 'atomic',
        mine: false,
        from,
        to: from,
        remaining: relayDuration,
        duration: relayDuration,
      })
    }
    return { age, impact: age - this.arrival }
  }
}

export class Relay {
  time = 0
  get untilImpact() {
    return opening - this.time
  }
  target?: Target
  private flash?: Flash
  private orbit?: ReturnType<typeof outlook>
  private sounded = false
  private lens?: { minZ: number; maxZ: number; fov: number }
  private thud: (f: Flash) => void
  constructor(thud: (f: Flash) => void) {
    this.thud = thud
  }
  start(target: Target) {
    this.target = target
    this.time = 0
    this.sounded = false
    document.body.classList.add('transmission')
    document.getElementById('relay')!.textContent = 'Relay   /   ' + targetPoint(target).label
  }
  // The observer is a remote camera only. Keep survival, movement,
  // exploration, worm pursuit and the server checkpoint in the vault.
  frame(
    world: Awaited<ReturnType<typeof createWorld>>,
    player: Player,
    dt: number,
    time: number,
    clock: number,
    windTime: number,
    wind: number,
    sky: ReturnType<typeof heavens>,
  ) {
    const k = this.target
    if (!k) return false
    const t = this.time
    const fade = document.getElementById('blackout')!
    const end = t >= opening + duration
    const q = targetPoint(k)
    const status = world.advance(end ? player.x : q.x, end ? player.z : q.z, sky)
    if ((end && status === 'ready') || status === 'error') {
      this.target = this.flash = this.orbit = undefined
      world.works.delayed = false
      world.works.age = Infinity
      if (this.lens) Object.assign(world.camera, this.lens)
      this.lens = undefined
      world.burst.update([], world.camera.position)
      fade.style.opacity = ''
      fade.style.background = ''
      document.body.classList.remove('transmission')
      return false
    }
    if (status !== 'ready' || end) {
      if (!end) world.burst.prepare(q)
      fade.style.background = '#070606'
      fade.style.opacity = '1'
      return true
    }
    this.time += dt
    const age = t - opening
    const { camera, terrain } = world
    const { y } = (this.orbit ??= outlook(terrain, k))
    if (!this.flash) {
      const point = { x: q.x, z: q.z, y }
      this.flash = {
        kind: 'atomic',
        from: point,
        to: point,
        size: scarRadius,
        mine: true,
        duration,
        remaining: duration,
      }
    }
    this.lens ??= { minZ: camera.minZ, maxZ: camera.maxZ, fov: camera.fov }
    const view = shotAt(this.orbit, age)
    const z = q.z + view.z
    camera.position.set(q.x + view.x, view.y, z)
    camera.rotation.set(view.pitch, view.yaw, view.roll)
    camera.minZ = 3
    camera.maxZ = 42000
    camera.fov = view.fov
    world.works.delayed = age < 0
    world.works.age = age
    this.flash.remaining = duration - age
    if (age >= 0 && !this.sounded) {
      this.thud(this.flash)
      this.sounded = true
    }
    world.burst.update([this.flash], camera.position)
    world.animate(player, clock, 0, windTime, wind, true)
    world.worms.update(new Map(), world.camera, 1)
    world.render(
      windTime + wind * t,
      wind,
      0.4,
      time + t,
      0.14,
      stormAt(terrain.seed, time + t, z),
      true,
    )
    const white = age >= 0 && age < 2.4
    fade.style.background = white ? '#fff4d6' : '#080605'
    fade.style.opacity = String(
      white
        ? 0.908 * Math.exp(-age * 3.63)
        : Math.max(1 - smooth(clamp(t / 0.53)), smooth(clamp((age - duration + 1.39) / 1.24))),
    )
    return true
  }
}
