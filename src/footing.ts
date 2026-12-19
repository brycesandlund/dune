import { clamp, mix, smooth } from './geography.ts'
import type { Terrain } from './terrain.ts'
import { groundRise } from './wake.ts'
import type { WormView } from './worm.ts'

type Walker = { x: number; z: number; yaw: number }
const ease = (x: number) => smooth(clamp(x))

// One local plane for boots, vehicles and the visible sand. Sample the
// old and new waves at the SAME point: running downhill isn't an impact.
export class Footing {
  height = 0
  dx = 0
  dz = 0
  private strain = 0
  private settled = 0
  private latched = false
  private age = 0
  private recovery = 0
  private manual: boolean
  private rising = false
  constructor(manual = false) {
    this.manual = manual
  }
  get waiting() {
    return this.manual && this.landed && !this.rising
  }
  rise() {
    if (this.waiting) this.rising = true
  }
  topple(side: number, dt = 0.001) {
    this.rising = false
    this.recovery = this.settled = 0
    this.side = side
    this.age = dt
    this.latched = true
  }
  side = 1
  // Grade in the walker's frame, used to plant the knees and hands.
  grade = 0
  bank = 0
  get bend() {
    return 1.32 * this.lean + 0.133 * this.landing
  }
  get pitch() {
    return this.bend - Math.atan(this.grade) * this.lean
  }
  get roll() {
    return (0.092 * this.side + Math.atan(this.bank)) * this.lean
  }
  get sink() {
    return (0.49 - this.grade * 0.14) * this.drop + 0.043 * this.landing
  }
  get down() {
    return this.age > 0
  }
  get landed() {
    return this.age >= 0.43
  }
  // The hands go out first. Push the chest up before unfolding the legs.
  get brace() {
    return ease(this.age / 0.37) * (1 - ease(this.recovery / 0.63))
  }
  get drop() {
    return ease(this.age / 0.5) * (1 - ease((this.recovery - 0.19) / 0.85))
  }
  get landing() {
    return ease((this.age - 0.27) / 0.22) * (1 - ease((this.age - 0.49) / 0.24))
  }
  // The head follows the hands down and comes up a little later.
  // The body stays low until the sand can carry weight again.
  get nod() {
    return (
      0.116 * this.lean + 0.61 * ease((this.age - 0.154) / 0.382) * (1 - ease((this.age - 0.536) / 0.51))
    )
  }
  get lean() {
    return 0.69 * this.brace + 0.31 * this.drop
  }
  reset() {
    this.grade = this.bank = 0
    this.height = this.dx = this.dz = this.strain = this.settled = 0
    this.age = this.recovery = 0
    this.latched = this.rising = false
  }
  sample(terrain: Terrain, { x, z }: Walker, waves: WormView[]) {
    this.height = this.dx = this.dz = 0
    if (!waves.some((w) => Math.abs(w.x - x) < 6 * w.r && Math.abs(w.z - z) < 6 * w.r)) return
    // At a shelf the mask can change from open sand to solid rock
    // within one footprint. Don't extend a cliff as a support plane.
    if (!terrain.sandWeight(x, z)) return
    const e = 0.35
    this.height = groundRise(waves, terrain, x, z)
    this.dx = (groundRise(waves, terrain, x + e, z) - groundRise(waves, terrain, x - e, z)) / (2 * e)
    this.dz = (groundRise(waves, terrain, x, z + e) - groundRise(waves, terrain, x, z - e)) / (2 * e)
    const slope = Math.hypot(this.dx, this.dz)
    if (slope > 1) {
      this.dx /= slope
      this.dz /= slope
    }
  }
  react(
    dt: number,
    terrain: Terrain,
    { x, z, yaw }: Walker,
    before: WormView[],
    waves: WormView[],
    stability = 1,
  ) {
    if (dt <= 0) return
    if (!waves.length && !this.down) return this.reset()
    let load = 0
    if (waves.length && before.length) {
      const speed = Math.abs(this.height - groundRise(before, terrain, x, z)) / dt
      load = (speed / 12) * (1 + 0.32 * clamp(Math.hypot(this.dx, this.dz)))
      // The lip of an eruption also fails in shear, even at the crest
      // where the vertical speed briefly reaches zero.
      for (const w of waves) {
        if (!w.radial || w.impact < 0.01) continue
        const dist = Math.hypot(w.x - x, w.z - z) / w.r
        if (dist > 1.39) continue
        const shear = (1 - ease((dist - 0.81) / 0.58)) * (1.21 + 0.89 * ease(w.r / 90))
        load = Math.max(load, w.impact * shear * terrain.sandWeight(x, z))
      }
    }
    // Integrate over real simulation time. A single sharp sample or
    // a paused frame cannot trip someone. Re-arm only on quiet ground.
    this.strain = mix(this.strain, Math.min(2, load / stability), 1 - Math.exp(-dt / 0.105))
    if (this.strain < 0.001) this.strain = 0
    this.settled = this.strain < 0.42 ? this.settled + dt : 0
    if (this.down || this.strain >= 1) {
      const c = Math.cos(yaw),
        s = Math.sin(yaw)
      const gx = this.dx + terrain.sample(x + 0.5, z) - terrain.sample(x - 0.5, z)
      const gz = this.dz + terrain.sample(x, z + 0.5) - terrain.sample(x, z - 0.5)
      this.grade = clamp(gx * s + gz * c, -0.58, 0.58)
      this.bank = clamp(gx * c - gz * s, -0.42, 0.42)
    }
    if (!this.down) {
      // The far shoulder of the same ridge can be as steep as its
      // leading face. Give people time to regain control between waves.
      if (this.settled > 0.65 && Math.abs(this.height) < 0.25) this.latched = false
      if (this.latched || this.strain < 1) return
      this.topple(this.bank < 0 ? -1 : 1, dt)
      return 'slip'
    }
    const landed = this.landed
    this.age += dt
    if (!landed && this.landed) return 'land'
    if (this.manual && !this.rising) return
    if (this.recovery > 0 || this.age > 2.05 || (this.age > 0.95 && this.settled > 0.2)) {
      this.recovery += dt
      if (this.recovery >= 1.04) this.age = this.recovery = 0
    }
  }
}
