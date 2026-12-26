import { headwind } from './campaign/atlas.ts'
import { footfall, gait, sandPace, stepSpan, strideRise } from './gait.ts'
import { Terrain, clamp, mix } from './terrain.ts'
import { Footing } from './footing.ts'
import type { WormView } from './worm.ts'

export const SPRINT_SPEED = 7.7

// Side zero denotes a single landing impact centred between both boots.
export type Step = (x: number, z: number, yaw: number, side: number, speed: number) => void

export class Player {
  x = -1
  z = 101
  yaw = 0.04
  pitch = 0.046
  vx = 0
  vz = 0
  y: number
  stance = 1.7
  get eye() {
    const f = this.footing
    if (!f.down) return this.stance
    // Rise with the shoulders first. An eye tied only to the knee angle
    // would pass through the collar while pushing off the sand.
    return mix(this.stance, 1.7, f.drop) - f.sink - 0.729 * (1 - Math.cos(f.bend))
  }
  set eye(value: number) {
    this.stance = value
  }
  bob = 0
  roll = 0
  phase = 0
  shuffle = 0
  strideWeight = 1
  sprint = 0
  exposure = 1
  free = false
  mounted = false
  floating = false
  vy = 0
  airborne = false
  readonly footing = new Footing(true)
  readonly ground: Terrain
  private readonly collide?: (p: Player) => void
  constructor(ground: Terrain, collide?: (p: Player) => void) {
    this.collide = collide
    this.ground = ground
    this.y = ground.sample(this.x, this.z)
  }
  look(dx: number, dy: number, sensitivity: number) {
    this.yaw += dx * sensitivity
    this.pitch = clamp(this.pitch + dy * sensitivity, -1.54, 1.54)
  }
  arrowLook(dt: number, keys: Set<string>, zoom = 1) {
    this.look(
      (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * 1.8,
      (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))) * 1.35,
      dt / zoom,
    )
  }
  // Carry the player with the bed, preserving the relative jump and gait.
  // Sample from the original terrain each frame so a receding wave can't
  // leave a residual offset, including after a dive or a terrain shift.
  follow(...views: WormView[]) {
    const f = this.footing
    const previous = f.height
    if (this.free || this.mounted) {
      f.reset()
      return
    }
    f.sample(this.ground, this, views)
    if (this.airborne) this.y += f.height - previous
    else if (previous || f.height || f.down) this.y = this.ground.sample(this.x, this.z) + f.height
  }
  rideSand(dt: number, before: WormView[], waves: WormView[], braced = false) {
    this.follow(...waves)
    if (this.airborne || this.mounted || this.free) return
    const stability = braced ? 4 : 1 + 0.31 * clamp((1.7 - this.stance) / 0.68)
    const reaction = this.footing.react(dt, this.ground, this, before, waves, stability)
    if (reaction === 'slip') this.vx = this.vz = 0
    return reaction
  }
  surfaceAt(x: number, z: number) {
    const f = this.footing
    return this.ground.sample(x, z) + f.height + (x - this.x) * f.dx + (z - this.z) * f.dz
  }
  jump() {
    if (this.free || this.mounted || this.airborne || this.footing.down) return
    this.airborne = true
    this.y = this.surfaceAt(this.x, this.z)
    this.vy = 3.65
  }
  toggleFlight() {
    this.airborne = false
    this.vy = 0
    this.strideWeight = 1
    this.free = !this.free
    this.footing.reset()
    if (!this.free) this.y = this.ground.sample(this.x, this.z)
  }
  move(dt: number, keys: Set<string>, step: Step, motion: number, pace = 1, zoom = 1, sandwalk = false) {
    const pressed = (key: string) => Number(!this.footing.down && keys.has(key))
    const walk = pressed('KeyW') - pressed('KeyS'),
      strafe = pressed('KeyD') - pressed('KeyA')
    const crouch = keys.has('KeyC') || keys.has('ControlLeft')
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
    this.arrowLook(dt, keys, zoom)
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    if (this.floating && !this.mounted && !this.free) {
      const speed = (run ? 29 : 13) / Math.max(1, Math.hypot(strafe, walk))
      const f = 1 - Math.exp(-dt * 3.7)
      this.vx = mix(this.vx, speed * (sin * walk + cos * strafe), f)
      this.vz = mix(this.vz, speed * (cos * walk - sin * strafe), f)
      headwind(this)
      const up = pressed('Space') - Number(crouch)
      this.vy = mix(this.vy, (run ? 17 : 9) * up, 1 - Math.exp(-dt * 5))
      this.bob = mix(this.bob, 0, f)
      this.roll = mix(this.roll, -strafe * 0.071 * motion, f)
      this.sprint = 0
      this.stance = mix(this.stance, 1.7, f)
      const parts = Math.max(1, Math.ceil((dt * Math.hypot(this.vx, this.vz, this.vy)) / 0.34))
      for (let i = 0; i < parts; i++) {
        const x = this.x + (this.vx * dt) / parts,
          z = this.z + (this.vz * dt) / parts
        const floor = this.surfaceAt(x, z)
        if (floor <= this.y + 0.38) {
          this.x = x
          this.z = z
        }
        const bed = this.surfaceAt(this.x, this.z)
        const h = this.y + (this.vy * dt) / parts
        this.y = clamp(h, bed + 0.1, Math.max(850, bed + 4))
        if (this.y !== h) this.vy = 0
        this.collide?.(this)
      }
      this.airborne = true
      return
    }
    const shuffle = sandwalk && !crouch && !this.free && !this.airborne && !this.footing.down
    this.shuffle = mix(this.shuffle, Number(shuffle), 1 - Math.exp(-dt * 12))
    const speed = this.free
      ? run
        ? 44
        : 12
      : shuffle
        ? run
          ? SPRINT_SPEED * pace * (0.85 + 0.075 * sandPace(this.phase))
          : sandPace(this.phase)
        : crouch
          ? 1.55
          : run
            ? SPRINT_SPEED * pace
            : 3.05
    const f = speed / Math.max(1, Math.hypot(strafe, walk))
    const smooth = 1 - Math.exp(-dt * 10)
    const forward = walk * (this.free ? Math.cos(this.pitch) : 1)
    this.vx = mix(this.vx, (sin * forward + cos * strafe) * f, smooth)
    this.vz = mix(this.vz, (cos * forward - sin * strafe) * f, smooth)
    if (!this.free) headwind(this)
    const g = this.ground
    let dx = this.vx * dt,
      dz = this.vz * dt
    const current = g.sample(this.x, this.z)
    if (!this.free) {
      // Slide along steep cliff walls instead of climbing straight up.
      const gx = (g.sample(this.x + 0.4, this.z) - g.sample(this.x - 0.4, this.z)) / 0.8
      const gz = (g.sample(this.x, this.z + 0.4) - g.sample(this.x, this.z - 0.4)) / 0.8
      const norm = gx * gx + gz * gz
      if (norm > 1.55) {
        const into = Math.max(0, (dx * gx + dz * gz) / norm)
        dx -= gx * into
        dz -= gz * into
      }
      const dist = Math.hypot(dx, dz)
      const rise = g.sample(this.x + dx, this.z + dz) - current
      const drag = !this.airborne && dist > 0 ? clamp(1 - (0.42 * rise) / dist, 0.42, 1.08) : 1
      dx *= drag
      dz *= drag
      if (rise > dist * 1.5) {
        dx = 0
        dz = 0
      }
    }
    const oldX = this.x,
      oldZ = this.z
    this.x += dx
    this.z += dz
    let length = Math.hypot(dx, dz)
    if (!this.free && this.collide) {
      // Solve contact before sampling the floor or advancing the stride.
      // Keep sliding speed but never turn a push out of a solid into a step.
      this.collide(this)
      const nx = this.x - oldX - dx,
        nz = this.z - oldZ - dz
      const normal = nx * nx + nz * nz
      if (normal > 1e-14) {
        const into = Math.min(0, (this.vx * nx + this.vz * nz) / normal)
        this.vx -= into * nx
        this.vz -= into * nz
        // A glancing hit can leave an exponentially decaying slide even
        // when pressed squarely into the next crate. Settle below 0.1 mm/s.
        if (Math.hypot(this.vx, this.vz) < 0.0001) this.vx = this.vz = 0
        length = Math.min(length, Math.hypot(this.x - oldX, this.z - oldZ))
      }
    }
    const { x, z } = this
    const bed = g.sample(x, z)
    const h = bed + this.footing.height
    this.stance = mix(this.stance, crouch && !this.free ? 1.02 : shuffle ? 1.47 : 1.7, smooth)
    // Bring both feet under the hips before landing resets the phase,
    // then ease back into the stride. Prints and skin use the same weight.
    this.strideWeight = clamp(this.strideWeight + dt * (this.airborne ? -4 : 6))
    const stride = gait(this)
    if (this.free) {
      this.y = clamp(
        this.y + dt * speed * (pressed('Space') - Number(crouch) - walk * Math.sin(this.pitch)),
        h,
        1250,
      )
    } else {
      const oldPhase = this.phase
      const prev = Math.floor(oldPhase)
      const jumping = this.airborne
      if (this.airborne) {
        const gravity = 10.5
        this.y += this.vy * dt - 0.5 * gravity * dt * dt
        this.vy -= gravity * dt
        if (this.y <= h) {
          this.y = h
          this.airborne = false
          const impact = Math.max(length / dt, -this.vy)
          this.vy = 0
          this.phase = prev + 1
          step(x, z, this.yaw, 0, impact)
        }
      } else {
        this.y = clamp(mix(this.y, h, 1 - Math.exp(-dt * 19)), h - 0.22, h + 0.36)
        const span = stepSpan(stride.span, this.shuffle, prev)
        this.phase += length / span
      }
      if (!jumping && Math.floor(this.phase) > prev) {
        const side = prev % 2 ? 1 : -1
        const foot = footfall(this, side, prev + 1, stride)
        // Emit at the actual phase crossing, even at low frame rates.
        const overshoot = (this.phase - prev - 1) / (this.phase - oldPhase)
        if (this.shuffle) {
          this.phase = prev + 1 + (overshoot * length) / stepSpan(stride.span, this.shuffle, prev + 1)
        }
        step(
          mix(x, oldX, overshoot) + cos * foot.x + sin * foot.z,
          mix(z, oldZ, overshoot) - sin * foot.x + cos * foot.z,
          this.yaw + foot.yaw,
          side,
          length / dt,
        )
      }
    }
    const effort = this.free || this.airborne ? 0 : clamp(length / dt / 3)
    this.bob = mix(
      this.bob,
      strideRise(this.phase, stride.run) * effort * motion,
      1 - Math.exp(-dt * 20),
    )
    this.roll = mix(
      this.roll,
      (Math.sin(this.phase * Math.PI) * (0.007 + 0.018 * this.shuffle) * effort + strafe * 0.013) *
        motion,
      smooth,
    )
    this.sprint = mix(this.sprint, stride.run * effort, 1 - Math.exp(-dt * 6))
    const shelter = g.sample(x - 14, z - 3) - bed
    this.exposure = mix(this.exposure, clamp(0.83 - shelter * 0.08, 0.18, 1.23), dt * 2)
  }
}
