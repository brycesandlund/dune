import { type Target, targets } from './journey.ts'
import type { createWorld } from './world.ts'
import { clamp, smooth } from './geography.ts'
import type { Flash } from './combat.ts'
import type { Player } from './player.ts'
import { stormAt } from './storm.ts'
import type { heavens } from './cycle.ts'

export const targetNames: Record<Target, string> = {
  city: 'Arrakeen',
  harvester: 'Spice field',
  refinery: 'Broken tower',
}
export class Relay {
  time = 0
  target?: Target
  private flash?: Flash
  private thud: (f: Flash) => void
  constructor(thud: (f: Flash) => void) {
    this.thud = thud
  }
  start(target: Target) {
    this.target = target
    this.time = 0
    document.body.classList.add('transmission')
    document.getElementById('relay')!.textContent = 'Relay   /   ' + targetNames[target]
  }
  // The observer is a remote camera only. Keep survival, movement,
  // exploration, worm pursuit and the server checkpoint in the vault.
  frame(
    world: Awaited<ReturnType<typeof createWorld>>,
    player: Player,
    dt: number,
    time: number,
    clock: number,
    wind: number,
    sky: ReturnType<typeof heavens>,
  ) {
    const k = this.target
    if (!k) return false
    const t = this.time
    const fade = document.getElementById('blackout')!
    const end = t >= 10.4
    const q = targets[k]
    const span = k === 'city' ? 689 : k === 'refinery' ? 348 : 385
    const angle = k === 'city' ? 1.488 : k === 'harvester' ? 2.55 : 2.23
    const x = q.x + Math.sin(angle) * span,
      z = q.z + Math.cos(angle) * span
    const status = world.advance(end ? player.x : x, end ? player.z : z, sky)
    if ((end && status === 'ready') || status === 'error') {
      this.target = this.flash = undefined
      world.works.delayed = false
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
    const age = t - 1.87
    const size = k === 'city' ? 413 : 185
    const { camera, terrain } = world
    const y = terrain.sample(q.x, q.z)
    if (!this.flash) {
      const point = { ...q, y: y + 0.47 * size }
      this.flash = {
        kind: 'atomic',
        from: point,
        to: point,
        size,
        mine: true,
        duration: 8.74,
        remaining: 8.74,
      }
    }
    const a = angle + (0.5 - smooth(clamp(t / 10.4))) * 0.163
    const roll = Math.sin(age * 49) * 0.008 * Math.exp(-Math.abs(age - 0.42) * 2.22)
    camera.position.set(q.x + Math.sin(a) * span, y + span * 0.496, q.z + Math.cos(a) * span)
    camera.rotation.set(0.396 - 0.236 * smooth(clamp(age / 5.6)) + roll, a - Math.PI, roll * 0.46)
    camera.fov = 1.06
    world.works.delayed = age < 0
    this.flash.remaining = this.flash.duration - Math.max(0, age)
    if (age < dt && age >= 0) this.thud(this.flash)
    world.burst.update(age >= 0 ? [this.flash] : [], camera.position)
    world.animate(player, clock, 0, clock, wind, true)
    world.worms.update(new Map())
    world.render(clock, wind, 0.4, time, 0.14, stormAt(terrain.seed, time, z))
    const white = age > 0 && age < 1.6
    fade.style.background = white ? '#fff4d6' : '#080605'
    fade.style.opacity = String(
      white
        ? Math.exp(-age * 3.14)
        : Math.max(1 - smooth(clamp(t / 0.51)), smooth(clamp((t - 9.1) / 1.2))),
    )
    return true
  }
}
