import { footfall } from './gait.ts'
import { Terrain, LIMIT, clamp, mix } from './terrain.ts'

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
  eye = 1.7
  bob = 0
  roll = 0
  phase = 0
  strideWeight = 1
  sprint = 0
  exposure = 1
  free = false
  private vy = 0
  airborne = false
  readonly ground: Terrain
  constructor(ground: Terrain) {
    this.ground = ground
    this.y = ground.sample(this.x, this.z)
  }
  look(dx: number, dy: number, sensitivity: number) {
    this.yaw += dx * sensitivity
    this.pitch = clamp(this.pitch + dy * sensitivity, -1.54, 1.54)
  }
  jump() {
    if (this.free || this.airborne) return
    this.airborne = true
    this.y = this.ground.sample(this.x, this.z)
    this.vy = 3.65
  }
  toggleFlight() {
    this.airborne = false
    this.vy = 0
    this.strideWeight = 1
    this.free = !this.free
    if (!this.free) this.y = this.ground.sample(this.x, this.z)
  }
  move(dt: number, keys: Set<string>, step: Step, motion: number) {
    const pressed = (key: string) => Number(keys.has(key))
    const walk = pressed('KeyW') - pressed('KeyS'),
      strafe = pressed('KeyD') - pressed('KeyA')
    const crouch = keys.has('KeyC') || keys.has('ControlLeft')
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
    this.yaw += (pressed('ArrowRight') - pressed('ArrowLeft')) * dt * 1.8
    this.pitch = clamp(this.pitch + (pressed('ArrowDown') - pressed('ArrowUp')) * dt * 1.35, -1.54, 1.54)
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    const speed = this.free ? (run ? 44 : 12) : crouch ? 1.55 : run ? 6.6 : 3.05
    const f = speed / Math.max(1, Math.hypot(strafe, walk))
    const smooth = 1 - Math.exp(-dt * 10)
    const forward = walk * (this.free ? Math.cos(this.pitch) : 1)
    this.vx = mix(this.vx, (sin * forward + cos * strafe) * f, smooth)
    this.vz = mix(this.vz, (cos * forward - sin * strafe) * f, smooth)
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
    const x = clamp(this.x + dx, -LIMIT, LIMIT),
      z = clamp(this.z + dz, -LIMIT, LIMIT)
    const length = Math.hypot(x - this.x, z - this.z)
    this.x = x
    this.z = z
    const h = g.sample(x, z)
    if (this.free) {
      this.y = clamp(
        this.y + dt * speed * (pressed('Space') - Number(crouch) - walk * Math.sin(this.pitch)),
        h,
        210,
      )
    } else {
      const oldPhase = this.phase
      const prev = Math.floor(oldPhase)
      const jumping = this.airborne
      // Bring both feet under the hips before the landing resets the step
      // phase, then ease back into the running stride.
      this.strideWeight = clamp(this.strideWeight + dt * (jumping ? -4 : 6))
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
        this.phase += length / (run && !crouch ? 1.39 : crouch ? 0.62 : 0.88)
      }
      if (!jumping && Math.floor(this.phase) > prev) {
        const side = prev % 2 ? 1 : -1
        const foot = footfall(this, side, prev + 1)
        // Emit at the actual phase crossing, even at low frame rates.
        const overshoot = (this.phase - prev - 1) / (this.phase - oldPhase)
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
    this.eye = mix(this.eye, crouch && !this.free ? 1.02 : 1.7, smooth)
    this.bob = mix(
      this.bob,
      -Math.cos(this.phase * Math.PI * 2) * effort * (run ? 0.054 : 0.034) * motion,
      smooth,
    )
    this.roll = mix(
      this.roll,
      (Math.sin(this.phase * Math.PI) * 0.007 * effort + strafe * 0.013) * motion,
      smooth,
    )
    this.sprint = mix(this.sprint, clamp((length / dt - 3.4) * 0.34) * effort, dt * 2)
    const shelter = g.sample(x - 14, z - 3) - h
    this.exposure = mix(this.exposure, clamp(0.83 - shelter * 0.08, 0.18, 1.23), dt * 2)
  }
}
