import { clamp, fremenCamp, type Basin } from '../geography.ts'
import { atBasin } from '../works/operation.ts'
import type { Direction } from '../cycle.ts'
import type { Terrain } from '../terrain.ts'
import { Footing } from '../footing.ts'
import type { WormView } from '../worm.ts'
import type { Weapon } from '../arms.ts'

export type Role = 'keeper' | 'artisan' | 'guide' | 'adept' | 'rider' | 'marshal' | 'scout' | 'guard'
export const names: Record<Role, string> = {
  keeper: 'Water keeper',
  artisan: 'Arrakeen trader',
  guide: 'Chani',
  adept: 'Sister Jessica',
  rider: 'Stilgar',
  marshal: 'Captain Gurney',
  scout: 'Fremen scout',
  guard: 'Harkonnen sentinel',
}
export type Point = { x: number; z: number }
export interface Posting extends Point {
  sardaukar?: boolean
  id: string
  role: Role
  variant: number
  yaw: number
  route: Point[]
  weapon: Weapon
}
export function guardPost(site: Basin) {
  const out: Posting[] = []
  const put = (
    id: string,
    role: Role,
    variant: number,
    weapon: Weapon,
    yaw: number,
    ...path: number[]
  ) => {
    const [start, ...route] = Array.from({ length: path.length / 2 }, (_, i) =>
      atBasin(site, path[2 * i], path[2 * i + 1]),
    )
    out.push({
      ...start,
      id: Math.round(site.x) + ',' + Math.round(site.z) + '/' + id,
      role,
      variant,
      weapon,
      yaw: yaw - site.angle,
      route: route.length ? [...route, start] : [],
    })
  }
  if (site.rich) {
    put('flight', 'guard', 0, 'lasgun', 2.89, 64, -61)
    put('watch', 'guard', 1, 'maula', 1.3, 78, -61, 102, -41, 98, -29, 55, -29, 56, -52)
    put('patrol', 'guard', 0, 'lasgun', 1.6, -52, 44, 47, 39, 64, 63, -52, 56)
  } else {
    const tribe = fremenCamp(site)
    if (tribe) {
      put('guide', site.x === 224 ? 'guide' : 'scout', 0, 'crysknife', 2.97, -12, -58)
      put('lookout', 'scout', 1, 'maula', 2.53, -23, -63, -37, -57, -53, -59, -39, -48)
    } else {
      put('patrol', 'guard', 1, 'lasgun', 2.96, 13, 29, 19, 16, 49, 11, 27, 17)
      put('watch', 'guard', 0, 'lasgun', -1.6, 45, 29, 45, 5, 16, 1, 10, 19)
    }
  }
  return out
}
export function yawDelta(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}
export interface Obstacle {
  collide(p: Direction, radius?: number): void
  trace(p: Direction, v: Direction, range: number): number
}
// Route positions have no dependency on model LOD. A deactivated mesh
// can be brought back into view without resetting a patrol or its alert.
export class Person implements Direction {
  x: number
  z: number
  y = 0
  yaw: number
  // Present only on a render replica. No traveller runs through patrol AI.
  traveller?: {
    name: string
    tool?: import('../journey.ts').HandTool
    outfit: number
    woman: boolean
    suited: boolean
    crouch: number
    punch?: number
    shield: boolean
    riding: boolean
    hooks: boolean
    airborne: boolean
    climbing?: boolean
  }
  // A field exercise can supply a moving destination and sight line
  // without changing the patrol or its ordinary steering rules.
  duty?: { destination?: Point; aim?: Direction; intercept?: Point; pace: number }
  post: Posting
  route = 0
  // One phase per planted foot. Distant models and the sound mixer
  // consume the same phase even when the character is off screen.
  stride = 0
  replicaCharge = false
  replicaHostile?: boolean
  get charging() {
    return (
      this.hp > 0 &&
      !this.traveller &&
      !this.disarmed &&
      !this.fleeing &&
      !this.footing.down &&
      this.stunned <= 0 &&
      this.speed > 2.41 &&
      (this.replicaCharge || ((!!this.duty || this.alert > 0) && !this.order))
    )
  }
  get running() {
    return clamp((this.speed - 1.65) / 3.6)
  }
  get stepLength() {
    return (0.694 + this.running * 0.782) * this.scale
  }
  readonly footing = new Footing()
  speed = 0
  gaze = 0
  aiming = 0
  pitch = 0
  stunned = 0
  fleeing = false
  hurt = 0
  hp = 1
  fall = 0
  cooldown = 0
  // Drawn only after the guard sees their shot deflected. Keep the issue
  // weapon on the posting for when the shield goes down.
  drewBlade = false
  strike = 0
  get held(): Weapon {
    if (!this.drewBlade) return this.post.weapon
    return this.local && (!this.allied || this.liberated) ? 'crysknife' : 'sword'
  }
  alert = 0
  order: 'halt' | 'leave' | 'follow' | 'drop' | undefined
  orderTime = 0
  disarmed = false
  dropped = false
  constructor(post: Posting) {
    if (post.sardaukar) this.hp = 1.32
    this.disarmed = post.role === 'artisan' || post.role === 'keeper'
    this.post = post
    this.x = post.x
    this.z = post.z
    this.yaw = post.yaw
  }
  allied = false
  liberated = false
  get local() {
    return this.allied || this.post.role !== 'guard'
  }
  get scale() {
    if (this.traveller) return 1
    return this.local ? [0.965, 1.017, 1.06, 1][this.post.variant] : 1.052 + 0.018 * this.post.variant
  }
  get label() {
    if (this.post.sardaukar) return 'Sardaukar'
    if (this.post.id === 'prefect') return 'Prefect Ordan'
    if (this.post.id === 'tribe/0') return 'Sura'
    if (this.allied) return this.liberated ? 'Fremen guard' : 'Atreides guard'
    if (this.post.id?.startsWith('tribe/')) return 'Southern villager'
    return this.post.id === 'watch/0' ? 'Saira' : names[this.post.role]
  }
  // The head and chest turn forward around the hips. Shots clear a
  // crouched survivor where the standing collider used to be.
  target(h: number) {
    const f = this.footing
    const spine = Math.max(0, h - 0.946)
    const vertical = h - f.sink * Math.min(1, h / 0.946) + spine * (Math.cos(f.pitch) - 1)
    const forward = spine * Math.sin(f.pitch) + (h < 0.8 ? f.drop * (h < 0.4 ? -0.19 : 0.17) : 0)
    return {
      x: this.x + Math.sin(this.yaw) * forward * this.scale,
      y: this.y + vertical * this.scale,
      z: this.z + Math.cos(this.yaw) * forward * this.scale,
    }
  }
  rideSand(dt: number, ground: Terrain, before: WormView[], waves: WormView[]) {
    if (this.fall === 1 && this.footing.down) this.footing.reset()
    this.footing.sample(ground, this, waves)
    this.y = ground.sample(this.x, this.z) + this.footing.height - 0.031
    if (this.hp <= 0) return
    const stability = this.scale - 0.17 * this.running
    const reaction = this.footing.react(dt, ground, this, before, waves, stability)
    if (reaction === 'slip') this.speed = this.aiming = 0
    return reaction
  }
  update(
    dt: number,
    player: Direction,
    ground: Terrain,
    obstacles: Obstacle,
    focus: boolean,
    escape?: Point,
  ) {
    const { post } = this
    this.orderTime = Math.max(0, this.orderTime - dt)
    if (this.orderTime <= 0) this.order = undefined
    const bed = ground.sample(this.x, this.z)
    this.y = bed + this.footing.height - 0.031
    this.hurt = Math.max(0, this.hurt - dt)
    if (this.hp <= 0) {
      this.fall = clamp(this.fall + dt * 1.45)
      return
    }
    this.stunned = Math.max(0, this.stunned - dt)
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.strike = Math.max(0, this.strike - dt / 0.46)
    if (this.order || this.disarmed || (!this.alert && !this.duty)) this.drewBlade = false
    if (this.footing.down) return
    const dx = player.x - this.x,
      dz = player.z - this.z
    const distance = Math.hypot(dx, dz)
    // Keep patrols in their streamed district, even when chasing a
    // player in a straight line or compelled to follow.
    const outside =
      Math.hypot(this.x - post.x, this.z - post.z) > (post.id?.startsWith('lance/') ? 810 : 148)
    if (outside) {
      this.alert = 0
      this.order = undefined
    }
    this.fleeing = !!escape && !outside
    const directed = this.duty && !this.order ? this.duty : undefined
    const watch = !outside && !escape && (focus || (!directed && (distance < 4.4 || this.alert > 0)))
    const turn = 1 - Math.exp(-dt * 5)
    const target = outside
      ? post
      : escape
        ? escape
        : directed
          ? (directed.intercept ?? directed.destination)
          : this.alert > 0 && !this.order
            ? distance > 16 || (distance > 1.55 && this.alert > 3)
              ? player
              : undefined
            : this.order === 'follow'
              ? player
              : this.order === 'leave'
                ? { x: this.x - dx, z: this.z - dz }
                : post.route[this.route]
    let yaw = this.yaw,
      speed = 0
    if (
      this.stunned <= 0 &&
      (!focus || this.fleeing) &&
      target &&
      (this.fleeing || this.order !== 'halt') &&
      (!watch || this.order || this.alert > 0)
    ) {
      const next = Math.hypot(target.x - this.x, target.z - this.z)
      yaw = Math.atan2(target.x - this.x, target.z - this.z)
      if (next < 0.59 && !this.order && post.route.length)
        this.route = (this.route + 1) % post.route.length
      else if (directed ? next > (directed.intercept ? 1.55 : 0.31) : !this.order || next > 2.1)
        speed =
          (this.fleeing
            ? 5.48
            : directed
              ? directed.intercept
                ? 5.38
                : directed.pace
              : this.order
                ? 2.7
                : this.alert > 3
                  ? post.sardaukar
                    ? 6.6
                    : 5.38
                  : this.alert > 0
                    ? post.sardaukar
                      ? 4.85
                      : 3.6
                    : 1.22) * clamp(1.29 - Math.abs(yawDelta(yaw, this.yaw)))
    }
    if (watch && !speed) yaw = Math.atan2(dx, dz)
    const aim = directed?.aim
    if (aim && !focus && speed < 0.12) yaw = Math.atan2(aim.x - this.x, aim.z - this.z)
    this.yaw += turn * yawDelta(yaw, this.yaw)
    this.gaze +=
      turn * ((watch ? clamp(yawDelta(Math.atan2(dx, dz), this.yaw), -0.72, 0.72) : 0) - this.gaze)
    this.pitch +=
      turn *
      ((aim
        ? clamp(Math.atan2(this.y - aim.y, Math.hypot(aim.x - this.x, aim.z - this.z)), -0.7, 0.7)
        : watch
          ? clamp(Math.atan2(this.y - player.y, distance), -0.52, 0.52)
          : 0) -
        this.pitch)
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 7.6))
    if (this.speed > 0.01) {
      const length = this.speed * dt,
        oldX = this.x,
        oldZ = this.z
      this.x += length * Math.sin(this.yaw)
      this.z += length * Math.cos(this.yaw)
      obstacles.collide(this, 0.288)
      if (
        ground.sample(this.x, this.z) - bed > length * 1.28 + 0.019 ||
        Math.hypot(this.x - oldX, this.z - oldZ) < length * 0.25
      ) {
        this.x = oldX
        this.z = oldZ
        // Don't advance the route over and over on residual velocity.
        this.speed = 0
        if (target === post.route[this.route] && target)
          this.route = (this.route + 1) % post.route.length
      } else this.stride += Math.min(length, Math.hypot(this.x - oldX, this.z - oldZ)) / this.stepLength
    }
  }
}
