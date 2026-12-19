import { targetPoint, type Target, scarRadius } from './strikes.ts'
import type { createWorld } from './world.ts'
import { clamp, smooth } from './geography.ts'
import type { Flash } from './combat.ts'
import type { Player } from './player.ts'
import { stormAt } from './storm.ts'
import type { heavens } from './cycle.ts'
import type { Terrain } from './terrain.ts'
import { burrows } from './landmarks.ts'

const opening = 2.24,
  duration = 17.8
// Survey several sight lines once the actual target tile is resident. A
// valley wall between the observer and the mark must not hide the event.
export function outlook(terrain: Pick<Terrain, 'sample' | 'canopy'>, target: Target) {
  const p = targetPoint(target)
  let y = terrain.sample(p.x, p.z)
  if (burrows.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 130))
    y = Math.max(y, terrain.canopy(p.x, p.z))
  const preferred = target === 'city' ? 1.48 : target === 'harvester' ? 2.55 : 2.23
  const span = 986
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
export class Relay {
  time = 0
  target?: Target
  private flash?: Flash
  private orbit?: ReturnType<typeof outlook>
  private sounded = false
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
      world.burst.update([], world.camera.position)
      fade.style.opacity = ''
      fade.style.background = ''
      document.body.classList.remove('transmission')
      return false
    }
    if (status !== 'ready' || end) {
      fade.style.background = '#070606'
      fade.style.opacity = '1'
      return true
    }
    this.time += dt
    const age = t - opening
    const { camera, terrain } = world
    const { angle, span, height, y } = (this.orbit ??= outlook(terrain, k))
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
    const rise = smooth(clamp(age / 15.2))
    const a = angle + 0.116 - 0.232 * smooth(clamp(t / (duration + opening)))
    const kick = Math.max(0, age - 1.26)
    const roll = age > 1.26 ? 0.0068 * Math.sin(kick * 35) * Math.exp(-kick * 1.56) : 0
    const distance = span * (1 + 0.191 * rise)
    const altitude = height + 106 * rise
    const z = q.z + Math.cos(a) * distance
    camera.position.set(q.x + Math.sin(a) * distance, y + altitude, z)
    camera.rotation.set(
      Math.atan2(altitude - 86 - 384 * rise, distance) + roll,
      a - Math.PI,
      roll * 0.53,
    )
    camera.fov = 1.032 + 0.153 * rise
    world.works.delayed = age < 0
    this.flash.remaining = duration - age
    if (age >= 0 && !this.sounded) {
      this.thud(this.flash)
      this.sounded = true
    }
    world.burst.update([this.flash], camera.position)
    world.animate(player, clock, 0, windTime, wind, true)
    world.worms.update(new Map())
    world.render(windTime + wind * t, wind, 0.4, time + t, 0.14, stormAt(terrain.seed, time + t, z))
    const white = age >= 0 && age < 2.4
    fade.style.background = white ? '#fff4d6' : '#080605'
    fade.style.opacity = String(
      white
        ? 0.965 * Math.exp(-age * 2.38)
        : Math.max(1 - smooth(clamp(t / 0.53)), smooth(clamp((age - duration + 1.39) / 1.24))),
    )
    return true
  }
}
